"""Адаптер геокодинга (ТЗ 12: «Карты и геокодинг — адаптер на backend»).

Провайдер — Яндекс Геокодер, если задан YANDEX_GEOCODER_API_KEY, иначе Nominatim (OpenStreetMap).
Подсказки при вводе — Яндекс Геосаджест (YANDEX_SUGGEST_API_KEY). Если Яндекс недоступен,
используется Nominatim. Ответы кешируются, запросы к Nominatim — не чаще 1 в секунду.
"""
import hashlib
import math
import re
import threading
import time

import requests
from django.conf import settings
from django.core.cache import cache

from .models import District

UA = "Kirpichi/1.0 (real-estate platform; dev)"
_lock = threading.Lock()
_last = [0.0]


def _nominatim(path, params):
    with _lock:
        wait = 1.0 - (time.time() - _last[0])
        if wait > 0:
            time.sleep(wait)
        _last[0] = time.time()
    r = requests.get(f"https://nominatim.openstreetmap.org/{path}", timeout=8,
                     params={**params, "format": "jsonv2", "addressdetails": 1, "accept-language": "ru"},
                     headers={"User-Agent": UA})
    r.raise_for_status()
    return r.json()


def _cached(key, fn, ttl=86400):
    k = "geo:" + hashlib.md5(key.encode()).hexdigest()
    v = cache.get(k)
    if v is None:
        v = fn()
        cache.set(k, v, ttl)
    return v


def _short_address(a: dict):
    road = a.get("road") or a.get("pedestrian") or a.get("residential") or a.get("neighbourhood") or ""
    road = road.replace(" көчөсү", "").replace("улица ", "ул. ")
    if road and not road.startswith(("ул.", "пр.", "мкр", "бул.", "пер.")) and "проспект" not in road:
        road = f"ул. {road}"
    num = a.get("house_number")
    locality = a.get("suburb") or a.get("quarter") or a.get("neighbourhood") or ""
    street = road or locality
    return f"{street}, {num}" if street and num else street


def match_district(city_id, lat, lng, address: dict | None = None):
    qs = District.objects.filter(is_active=True)
    if city_id:
        qs = qs.filter(city_id=city_id)
    names = " ".join(str(v) for v in (address or {}).values()).lower()
    for d in qs:
        if d.name_ru.lower()[:6] in names:
            return d
    best, dist = None, 1e9
    for d in qs:
        x = math.hypot(d.lat - lat, (d.lng - lng) * math.cos(math.radians(lat)))
        if x < dist:
            best, dist = d, x
    return best if dist < 0.08 else None


def _item(raw, city_id):
    a = raw.get("address", {})
    lat, lng = float(raw["lat"]), float(raw["lon"])
    d = match_district(city_id, lat, lng, a)
    short = _short_address(a)
    return {
        "type": "address",
        "title": short or raw.get("name") or raw["display_name"].split(",")[0],
        "subtitle": ", ".join(x for x in [d.name_ru + " р-н" if d else a.get("suburb"), a.get("city") or a.get("town") or a.get("village")] if x),
        "address": short or raw["display_name"].split(",")[0],
        "has_house": bool(a.get("house_number")),
        "lat": lat, "lng": lng,
        "district_id": str(d.id) if d else None,
        "district_name": d.name_ru if d else None,
    }


def _house_key(value):
    return re.sub(r"\s+", "", str(value or "")).casefold()


def search(q, city=None, limit=6):
    """Подсказки адресов с координатами."""
    if _use_yandex():
        found = yandex_search(q, city, limit)
        if found is not None:
            return found
    q = q.strip()
    match = re.search(r"\b(\d+[a-zа-я]?(?:[/\-]\d+[a-zа-я]?)?)$", q, re.IGNORECASE)
    requested_house = _house_key(match.group(1)) if match else ""
    city_name = city.name_ru if city else ""
    query = q if not city_name or city_name.lower() in q.lower() else f"{q}, {city_name}"
    params = {"q": query, "countrycodes": "kg", "limit": max(limit, 12)}
    if city:
        params["bounded"] = 1
        params["viewbox"] = f"{city.lng - 0.25},{city.lat + 0.2},{city.lng + 0.25},{city.lat - 0.2}"
    try:
        raw = _cached(f"s2:{city.id if city else ''}:{query}:{params['limit']}", lambda: _nominatim("search", params))
    except Exception:
        return []
    seen, out = set(), []
    if requested_house:
        raw = sorted(raw, key=lambda item: _house_key(item.get("address", {}).get("house_number")) != requested_house)
    for r in raw:
        it = _item(r, city.id if city else None)
        it["matches_house"] = bool(requested_house and _house_key(r.get("address", {}).get("house_number")) == requested_house)
        key = (it["title"], round(it["lat"], 5), round(it["lng"], 5))
        if key not in seen:
            seen.add(key)
            out.append(it)
    return out[:limit]


def reverse(lat, lng, city=None):
    if _use_yandex():
        found = yandex_reverse(lat, lng, city)
        if found is not None:
            return found
    try:
        raw = _cached(f"r:{lat:.5f},{lng:.5f}", lambda: _nominatim("reverse", {"lat": lat, "lon": lng, "zoom": 18}))
    except Exception:
        return None
    if not raw or "lat" not in raw:
        return None
    it = _item(raw, city.id if city else None)
    # Reverse lookup returns a nearby mapped feature. Preserve the selected pin.
    distance_m = 111_200 * math.hypot(it["lat"] - lat, (it["lng"] - lng) * math.cos(math.radians(lat)))
    if distance_m > 45:
        it["address"] = ""
        it["has_house"] = False
    it["lat"], it["lng"] = lat, lng
    return it


# ---------------- Яндекс ----------------
YANDEX_GEOCODER_URL = "https://geocode-maps.yandex.ru/v1/"
YANDEX_SUGGEST_URL = "https://suggest-maps.yandex.ru/v1/suggest"
_STREET_PREFIXES = (("улица ", "ул. "), ("проспект ", "пр. "), ("бульвар ", "бул. "), ("переулок ", "пер. "),
                    ("микрорайон ", "мкр "), ("площадь ", "пл. "))


def _use_yandex():
    return getattr(settings, "GEOCODER", "") == "yandex" and bool(settings.YANDEX_GEOCODER_API_KEY)


def _city_box(city, dlng=0.25, dlat=0.2):
    """Область поиска вокруг города: Яндекс ищет внутри неё в первую очередь."""
    if not city:
        return None
    return f"{city.lng - dlng},{city.lat - dlat}~{city.lng + dlng},{city.lat + dlat}"


def _near_city(it, city, km=18):
    """Яндекс не строго держит область поиска: отсекаем соседние города (Кара-Балта, сёла)."""
    if not city:
        return True
    locality = (it.get("locality") or "").casefold()
    if locality and city.name_ru.casefold() not in locality:
        return False  # село рядом с городом — другой населённый пункт
    return 111.2 * math.hypot(it["lat"] - city.lat, (it["lng"] - city.lng) * math.cos(math.radians(city.lat))) <= km


def _yandex_geocode(**params):
    r = requests.get(YANDEX_GEOCODER_URL, timeout=6, params={
        "apikey": settings.YANDEX_GEOCODER_API_KEY, "format": "json", "lang": "ru_RU", **params,
    })
    r.raise_for_status()
    return r.json()["response"]["GeoObjectCollection"]["featureMember"]


def _street_short(name):
    for long, short in _STREET_PREFIXES:
        if name.casefold().startswith(long):
            return short + name[len(long):]
    for long, short in (("улица", "ул."), ("проспект", "пр.")):
        if name.casefold().endswith(" " + long):  # «Токтогула улица» встречается у Яндекса
            return f"{short} {name[:-len(long)].strip()}"
    return name


def _yandex_item(geo, city_id):
    meta = geo["metaDataProperty"]["GeocoderMetaData"]
    parts = {}
    for c in meta.get("Address", {}).get("Components", []):
        parts.setdefault(c["kind"], c["name"])  # первое (крупное) значение каждого вида
        if c["kind"] in ("district", "street", "house"):
            parts[c["kind"]] = c["name"]  # для района/улицы/дома важно самое точное
    lng, lat = (float(x) for x in geo["Point"]["pos"].split())
    street = _street_short(parts.get("street") or parts.get("district") or "")
    house = parts.get("house")
    short = f"{street}, {house}" if street and house else (street or geo.get("name", ""))
    d = match_district(city_id, lat, lng, {"district": parts.get("district", ""), "text": meta.get("text", "")})
    return {
        "type": "address",
        "title": short,
        "subtitle": ", ".join(x for x in [d.name_ru + " р-н" if d else parts.get("district"), parts.get("locality")] if x),
        "address": short,
        "has_house": bool(house),
        "lat": lat, "lng": lng,
        "district_id": str(d.id) if d else None,
        "district_name": d.name_ru if d else None,
        "source": "yandex",
        "locality": parts.get("locality") or "",
    }


def yandex_search(q, city=None, limit=6):
    """Поиск адреса Яндекс Геокодером. None — Яндекс недоступен (тогда работает запасной провайдер)."""
    q = q.strip()
    match = re.search(r"\b(\d+[a-zа-я]?(?:[/\-]\d+[a-zа-я]?)?)$", q, re.IGNORECASE)
    wanted = _house_key(match.group(1)) if match else ""
    city_name = city.name_ru if city else ""
    query = q if not city_name or city_name.lower() in q.lower() else f"{city_name}, {q}"
    params = {"geocode": query, "results": max(limit, 10)}
    if city:
        params.update(bbox=_city_box(city), rspn=1)
    try:
        raw = _cached(f"ys:{city.id if city else ''}:{query}", lambda: _yandex_geocode(**params))
    except Exception:
        return None
    out, seen = [], set()
    for m in raw:
        geo = m["GeoObject"]
        kind = geo["metaDataProperty"]["GeocoderMetaData"].get("kind")
        if kind not in ("house", "street", "district", "metro", "other"):
            continue  # город/страна целиком — не адрес
        it = _yandex_item(geo, city.id if city else None)
        it["matches_house"] = bool(wanted and it["has_house"] and _house_key(it["address"].rsplit(", ", 1)[-1]) == wanted)
        key = (it["address"], round(it["lat"], 5), round(it["lng"], 5))
        if it["address"] and key not in seen and _near_city(it, city):
            seen.add(key)
            out.append(it)
    out.sort(key=lambda it: not it["matches_house"])
    return out[:limit]


def yandex_reverse(lat, lng, city=None):
    """Ближайший дом к точке. None — Яндекс недоступен."""
    try:
        raw = _cached(f"yr:{lat:.5f},{lng:.5f}", lambda: _yandex_geocode(geocode=f"{lng},{lat}", kind="house", results=1))
    except Exception:
        return None
    if not raw:
        try:
            raw = _cached(f"yrs:{lat:.5f},{lng:.5f}", lambda: _yandex_geocode(geocode=f"{lng},{lat}", kind="street", results=1))
        except Exception:
            return None
    if not raw:
        return None
    it = _yandex_item(raw[0]["GeoObject"], city.id if city else None)
    distance_m = 111_200 * math.hypot(it["lat"] - lat, (it["lng"] - lng) * math.cos(math.radians(lat)))
    if it["has_house"] and distance_m > 45:  # дом далеко от пина — точный адрес не подставляем
        it["address"], it["title"], it["has_house"] = "", "", False
    it["lat"], it["lng"] = lat, lng
    return it


def yandex_suggest(q, city=None, limit=5):
    """Подсказки Яндекс Геосаджеста с координатами (координаты — через Геокодер по uri подсказки).

    Пустой список — ничего не нашлось или ключа нет; вызывающий код дополняет своими источниками.
    """
    if not settings.YANDEX_SUGGEST_API_KEY or not settings.YANDEX_GEOCODER_API_KEY:
        return []
    params = {"apikey": settings.YANDEX_SUGGEST_API_KEY, "text": q, "lang": "ru", "results": limit + 3,
              "types": "house,street,district", "attrs": "uri", "print_address": 1}
    if city:
        params.update(ll=f"{city.lng},{city.lat}", spn="0.5,0.4", strict_bounds=1)

    def fetch():
        r = requests.get(YANDEX_SUGGEST_URL, params=params, timeout=4)
        r.raise_for_status()
        return r.json().get("results", [])

    try:
        raw = _cached(f"yg:{city.id if city else ''}:{q.casefold()}", fetch, ttl=3600)
    except Exception:
        return []
    match = re.search(r"\b(\d+[a-zа-я]?(?:[/\-]\d+[a-zа-я]?)?)$", q.strip(), re.IGNORECASE)
    wanted = _house_key(match.group(1)) if match else ""
    out = []
    for s in raw[:limit + 3]:
        if len(out) >= limit:
            break
        uri = s.get("uri")
        if not uri:
            continue
        try:
            geo = _cached(f"yu:{uri}", lambda: _yandex_geocode(uri=uri, results=1), ttl=7 * 86400)
        except Exception:
            continue
        if not geo:
            continue
        it = _yandex_item(geo[0]["GeoObject"], city.id if city else None)
        if not _near_city(it, city):
            continue
        it["matches_house"] = bool(wanted and it["has_house"] and _house_key(it["address"].rsplit(", ", 1)[-1]) == wanted)
        out.append(it)
    return out
