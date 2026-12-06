"""Extract named streets and house numbers for the cities served by the app."""
import argparse
import gzip
import json
from pathlib import Path

import osmium


CITIES = {
    "bishkek": (42.8746, 74.5698, 0.125, 0.17),
    "osh": (40.5283, 72.7985, 0.10, 0.13),
    "karakol": (42.4907, 78.3936, 0.075, 0.11),
}
LOCAL_ROADS = {"residential", "tertiary", "secondary", "primary", "living_street", "unclassified", "pedestrian", "service"}


def add_result(directory, lat, lng, street, house=""):
    for city, (center_lat, center_lng, latitude_span, longitude_span) in CITIES.items():
        if abs(lat - center_lat) > latitude_span or abs(lng - center_lng) > longitude_span:
            continue
        distance = (lat - center_lat) ** 2 + (lng - center_lng) ** 2
        key = (street.casefold(), house.casefold())
        existing = directory[city].get(key)
        if not existing or distance < existing[0]:
            directory[city][key] = (distance, [street, house, round(lat, 6), round(lng, 6)])


def build(source):
    directory = {city: {} for city in CITIES}
    for item in osmium.FileProcessor(source).with_locations():
        tags = item.tags
        house = tags.get("addr:housenumber")
        street = tags.get("addr:street") or tags.get("addr:place")
        is_address = house and street
        is_named_street = item.is_way() and tags.get("highway") in LOCAL_ROADS and (tags.get("name:ru") or tags.get("name"))
        if not is_address and not is_named_street:
            continue
        if item.is_node() and item.location.valid():
            lat, lng = item.location.lat, item.location.lon
        elif item.is_way():
            points = [(node.location.lat, node.location.lon) for node in item.nodes if node.location.valid()]
            if not points:
                continue
            if is_address:
                lat = sum(point[0] for point in points) / len(points)
                lng = sum(point[1] for point in points) / len(points)
            else:
                lat, lng = points[len(points) // 2]
        else:
            continue
        if is_address:
            add_result(directory, lat, lng, street, house)
        if is_named_street:
            add_result(directory, lat, lng, tags.get("name:ru") or tags.get("name"))

    target = Path(__file__).with_name("addresses-kg.json.gz")
    with gzip.open(target, "wt", encoding="utf-8") as output:
        json.dump({city: sorted(row for _, row in records.values()) for city, records in directory.items()},
                  output, ensure_ascii=False, separators=(",", ":"))
    print({city: len(records) for city, records in directory.items()})


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source")
    build(parser.parse_args().source)
