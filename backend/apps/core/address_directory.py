import gzip
import json
import re
from collections import defaultdict
from functools import lru_cache
from pathlib import Path


def address_terms(text):
    stop_words = {"ул", "улица", "көчөсү", "көчө", "пр", "проспект", "дом", "д", "пер", "переулок"}
    normalized = re.sub(r"(?<=[^\W\d_])[-–](?=[^\W\d_])", " ", text.casefold().replace("ё", "е"))
    return [
        word for word in re.findall(r"[^\W_]+(?:[/\-][^\W_]+)*", normalized)
        if word not in stop_words
    ]


@lru_cache(maxsize=1)
def _directory():
    path = Path(__file__).with_name("data") / "addresses-kg.json.gz"
    cities = defaultdict(lambda: defaultdict(list))
    if not path.exists():
        return cities
    with gzip.open(path, "rt", encoding="utf-8") as source:
        for city, rows in json.load(source).items():
            for street, house, lat, lng in rows:
                if house and not re.fullmatch(r"\d+\s*[a-zа-я]?(?:[/\-]\d+\s*[a-zа-я]?)*", house, re.IGNORECASE):
                    continue
                terms = address_terms(street)
                for prefix in {word[:2] for word in terms}:
                    cities[city][prefix].append((street, house, lat, lng, terms))
    return cities


def suggestions(words, cities, limit=8):
    street_terms = [word for word in words if not word[0].isdigit()]
    house_terms = [word for word in words if word[0].isdigit()]
    token = next((word for word in street_terms if len(word) >= 2), "")
    if not token:
        return []
    house_number = house_terms[-1] if house_terms else ""
    ranked = []
    for city in cities:
        for street, house, lat, lng, terms in _directory().get(city.slug, {}).get(token[:2], ()):
            if not all(any(part.startswith(word) for part in terms) for word in street_terms):
                continue
            house_key = house.casefold()
            if house_number and house and not house_key.startswith(house_number):
                continue
            exact = bool(house and house_key == house_number)
            title = f"{street}, {house}" if house else street
            score = (0 if exact else 1, bool(house) == (not house_number), not terms[0].startswith(token), title.casefold())
            ranked.append((score, {
                "title": title, "address": title, "subtitle": city.name_ru, "has_house": bool(house),
                "matches_house": exact, "lat": lat, "lng": lng, "district_id": None, "source": "osm",
            }))
    distinct = {}
    for _, row in sorted(ranked, key=lambda result: result[0]):
        key = (tuple(address_terms(row["address"])), row["subtitle"])
        distinct.setdefault(key, row)
        if len(distinct) >= limit:
            break
    return list(distinct.values())
