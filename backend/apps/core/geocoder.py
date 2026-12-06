"""Адаптер геокодинга (ТЗ 12: «Карты и геокодинг — адаптер на backend»).

По умолчанию — Nominatim (OpenStreetMap). Провайдер меняется переменной GEOCODER без правок клиента.
Ответы кешируются, запросы к Nominatim — не чаще 1 в секунду (их правила использования).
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
    if getattr(settings, "GEOCODER", "nominatim") != "nominatim":
        return []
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
