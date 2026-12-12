import re

from django.db.models import Q
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (AnalyticsEvent, AttributeDefinition, Category, City, ConfigKey, ContentBlock, Dictionary, District,
                     Notification, tr)
from .utils import ApiError, lang_of


@api_view(["GET"])
@permission_classes([AllowAny])
def app_config(request):
    """AUTH-01 / AUTH-09: минимальная версия, техработы, флаги, лимиты медиа."""
    return Response({
        "min_version": ConfigKey.get("min_app_version", "1.0.0"),
        "latest_version": ConfigKey.get("latest_app_version", "1.0.0"),
        "maintenance": ConfigKey.get("maintenance", {"enabled": False, "message": ""}),
        "features": ConfigKey.get("features", {}),
        "media_limits": ConfigKey.get("media_limits", {"photos_max": 30, "video_max_sec": 60, "photo_max_mb": 15}),
        "usd_kgs_rate": ConfigKey.get("usd_kgs_rate", 87.5),
        "support_phone": ConfigKey.get("support_phone", "+996 555 000 000"),
        "show_phone_to_guest": ConfigKey.get("show_phone_to_guest", False),
        "consent_version": ConfigKey.get("consent_version", "1.0"),
        "server_time": timezone.now(),
    })


def _city(c, lang):
    return {"id": c.id, "name": c.name(lang), "slug": c.slug, "lat": c.lat, "lng": c.lng}


@api_view(["GET"])
@permission_classes([AllowAny])
def cities(request):
    lang = lang_of(request)
    return Response([_city(c, lang) for c in City.objects.filter(is_active=True)])


@api_view(["GET"])
@permission_classes([AllowAny])
def districts(request):
    lang = lang_of(request)
    qs = District.objects.filter(is_active=True)
    if request.query_params.get("city"):
        qs = qs.filter(city_id=request.query_params["city"])
    return Response([{"id": d.id, "name": d.name(lang), "city_id": d.city_id, "lat": d.lat, "lng": d.lng} for d in qs])


@api_view(["GET"])
@permission_classes([AllowAny])
def geo_suggest(request):
    """Подсказки: районы, ЖК, улицы из опубликованных объявлений."""
    from apps.listings.models import Complex, Listing

    q = (request.query_params.get("q") or "").strip()
    lang = lang_of(request)
    if len(q) < 2:
        return Response([])
    out = []
    for d in District.objects.filter(name_ru__icontains=q, is_active=True)[:5]:
        out.append({"type": "district", "id": d.id, "title": d.name(lang), "subtitle": d.city.name(lang)})
    for c in Complex.objects.filter(name__icontains=q)[:5]:
        out.append({"type": "complex", "id": c.id, "title": c.name, "subtitle": "ЖК"})
    seen = set()
    for addr in Listing.objects.filter(status="PUBLISHED", snapshot__address__icontains=q) \
            .values_list("snapshot__address", flat=True)[:20]:
        street = (addr or "").split(",")[0].strip()
        if street and street not in seen:
            seen.add(street)
            out.append({"type": "street", "id": street, "title": street, "subtitle": "Улица"})
        if len(seen) >= 5:
            break
    return Response(out)


def category_dict(c, lang):
    return {"id": c.id, "code": c.code, "name": tr(c.names, lang), "deal_types": c.deal_types, "icon": c.icon}


@api_view(["GET"])
@permission_classes([AllowAny])
def categories(request):
    lang = lang_of(request)
    return Response([category_dict(c, lang) for c in Category.objects.filter(is_active=True)])


@api_view(["GET"])
@permission_classes([AllowAny])
def category_form(request, code):
    """8.3: JSON-схема динамической формы категории (SELL-03, R-03, C-03)."""
    lang = lang_of(request)
    cat = Category.objects.filter(code=code).first()
    if not cat:
        raise ApiError("not_found", "Категория не найдена", 404)
    fields = []
    for d in AttributeDefinition.objects.filter(category=cat).prefetch_related("options"):
        fields.append({
            "code": d.code, "label": tr(d.names, lang), "type": d.type, "unit": d.unit, "required": d.required,
            "filterable": d.filterable, "public": d.public, "key": d.key, "validation": d.validation,
            "options": [{"code": o.code, "label": tr(o.names, lang)} for o in d.options.all()],
        })
    return Response({"category": category_dict(cat, lang), "fields": fields})


@api_view(["GET"])
@permission_classes([AllowAny])
def dictionary(request, kind):
    lang = lang_of(request)
    return Response([{"id": d.id, "code": d.code, "name": tr(d.names, lang)}
                     for d in Dictionary.objects.filter(kind=kind, is_active=True)])


@api_view(["GET"])
@permission_classes([AllowAny])
def content(request, kind):
    lang = lang_of(request)
    kind_map = {"onboarding": "ONBOARDING", "home": "HOME_BLOCK", "faq": "FAQ", "banners": "BANNER"}
    if kind not in kind_map:
        raise ApiError("not_found", "Нет такого раздела", 404)
    return Response([{"code": b.code, "title": tr(b.title, lang), "body": tr(b.body, lang), "payload": b.payload}
                     for b in ContentBlock.objects.filter(kind=kind_map[kind], is_active=True)])


@api_view(["GET"])
@permission_classes([AllowAny])
def legal(request, doc):
    lang = lang_of(request)
    b = ContentBlock.objects.filter(kind="LEGAL", code=doc, is_active=True).order_by("-created_at").first()
    if not b:
        raise ApiError("not_found", "Документ не найден", 404)
    return Response({"code": b.code, "version": b.version, "title": tr(b.title, lang), "body": tr(b.body, lang)})


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "type", "title", "body", "deep_link", "cabinet", "read_at", "created_at"]


class NotificationsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from .pagination import CursorPagination

        qs = Notification.objects.filter(account=request.user)
        cabinet = request.query_params.get("cabinet")
        if cabinet:
            qs = qs.filter(cabinet=cabinet)
        p = CursorPagination()
        page = p.paginate_queryset(qs, request, self)
        resp = p.get_paginated_response(NotificationSerializer(page, many=True).data)
        resp.data["unread"] = qs.filter(read_at__isnull=True).count()
        return resp


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def notifications_read_all(request):
    ids = request.data.get("ids")
    qs = Notification.objects.filter(account=request.user, read_at__isnull=True)
    if ids:
        qs = qs.filter(id__in=ids)
    n = qs.update(read_at=timezone.now())
    return Response({"updated": n})


@api_view(["POST"])
@permission_classes([AllowAny])
def events_batch(request):
    """13.6: события аналитики пишутся батчем."""
    events = request.data.get("events", []) if isinstance(request.data, dict) else []
    acc = request.user if request.user.is_authenticated else None
    device = request.headers.get("X-Device-Id", "")
    objs = []
    for e in events[:200]:
        at = parse_datetime(e.get("at") or "") or timezone.now()
        objs.append(AnalyticsEvent(event=str(e.get("event", ""))[:60], account=acc, device_id=device,
                                   entity=str(e.get("entity", ""))[:100], props=e.get("props") or {}, at=at))
    AnalyticsEvent.objects.bulk_create(objs)
    return Response({"accepted": len(objs)})


def legal_page(request, doc):
    """HTML-версия юридических документов для WebView/браузера."""
    from django.http import Http404, HttpResponse
    from django.utils.html import escape, linebreaks

    b = ContentBlock.objects.filter(kind="LEGAL", code=doc, is_active=True).order_by("-created_at").first()
    if not b:
        raise Http404
    lang = lang_of(request)
    return HttpResponse(
        f"""<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(tr(b.title, lang))}</title><style>body{{font-family:-apple-system,Inter,sans-serif;max-width:640px;margin:0 auto;padding:24px;color:#000;line-height:1.5}}
h1{{font-size:24px;letter-spacing:-.24px}}.v{{color:#6F737B;font-size:12px}}</style></head>
<body><h1>{escape(tr(b.title, lang))}</h1><div class="v">Версия {escape(b.version)}</div>{linebreaks(tr(b.body, lang))}</body></html>""")


@api_view(["GET"])
@permission_classes([AllowAny])
def address_suggestions(request):
    """Быстрые подсказки из публичных адресов каталога, без внешнего геокодера."""
    from apps.listings.models import Listing

    from .address_directory import address_terms, suggestions

    query = (request.query_params.get("q") or "").strip()[:100]
    words = address_terms(query)
    if len(query) < 2 or not words:
        return Response([])
    city = request.query_params.get("city")
    exact_locations = Listing.objects.filter(
        status="PUBLISHED", property__hide_exact_address=False, lat__isnull=False, lng__isnull=False,
    ).filter(Q(snapshot__location_approximate=False) | Q(snapshot__location_approximate__isnull=True))
    cities = City.objects.filter(is_active=True)
    if city:
        city_id = serializers.UUIDField().run_validation(city)
        cities = cities.filter(id=city_id)
        exact_locations = exact_locations.filter(city_id=city_id)
    directory = suggestions(words, cities)
    from . import geocoder
    city_obj = cities.first() if city else None
    # Яндекс Геосаджест — первым: у него самая полная база домов Кыргызстана.
    directory = geocoder.yandex_suggest(query, city_obj) + directory

    token = next((word for word in words if len(word) > 1 and not word[0].isdigit()), words[0])
    locality = Q()
    for spelling in {token, token.capitalize(), token.upper()}:
        locality |= Q(snapshot__address__icontains=spelling)

    rows = exact_locations.filter(locality).values(
        "snapshot__address", "lat", "lng", "district_id", "district__name_ru", "city__name_ru",
    )[:150]
    found = {}
    for row in rows:
        address = row["snapshot__address"] or ""
        address_words = address_terms(address)
        if not all(any(part.startswith(word) for part in address_words) for word in words):
            continue
        key = (address.casefold(), row["city__name_ru"])
        house = bool(re.search(r"\b\d+[а-яa-z]?(?:[/\-]\d+[а-яa-z]?)?$", address, re.IGNORECASE))
        whole_house = house and words[-1][0].isdigit() and address_words[-1] == words[-1]
        found.setdefault(key, (not whole_house, address.casefold(), {
            "title": address, "address": address,
            "subtitle": ", ".join(filter(None, [row["district__name_ru"], row["city__name_ru"]])),
            "lat": row["lat"], "lng": row["lng"], "district_id": row["district_id"],
            "has_house": house, "matches_house": whole_house,
        }))
    merged = {}
    for item in directory + [row[2] for row in sorted(found.values(), key=lambda item: item[:2])]:
        key = (tuple(address_terms(item["address"])), item["subtitle"].split(", ")[-1])
        merged.setdefault(key, item)
    return Response(sorted(merged.values(), key=lambda item: not item["matches_house"])[:6])


@api_view(["GET"])
@permission_classes([AllowAny])
def geocode(request):
    """Подсказки адресов с координатами и районом (SELL-03, R-03)."""
    from . import geocoder

    q = (request.query_params.get("q") or "").strip()
    if len(q) < 3:
        return Response([])
    city = City.objects.filter(id=request.query_params.get("city") or None).first()
    return Response(geocoder.search(q, city))


@api_view(["GET"])
@permission_classes([AllowAny])
def reverse_geocode(request):
    """Адрес по точке на карте (перетаскивание пина)."""
    from . import geocoder

    try:
        lat, lng = float(request.query_params["lat"]), float(request.query_params["lng"])
    except (KeyError, ValueError):
        raise ApiError("validation_error", "Нужны lat и lng", 400)
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        raise ApiError("validation_error", "Координаты вне диапазона", 400)
    city = City.objects.filter(id=request.query_params.get("city") or None).first()
    r = geocoder.reverse(lat, lng, city)
    if not r:
        d = geocoder.match_district(city.id if city else None, lat, lng)
        r = {"address": "", "lat": lat, "lng": lng, "has_house": False, "district_id": str(d.id) if d else None,
             "district_name": d.name_ru if d else None}
    return Response(r)


@api_view(["GET"])
@permission_classes([AllowAny])
def map_pin(request):
    """PNG-метка для Яндекс-карты: ?label=85 тыс $&style=price|active|group|pin."""
    from django.http import HttpResponse

    from .map_pins import STYLES, render

    style = request.query_params.get("style", "price")
    if style not in STYLES:
        raise ApiError("validation_error", "Неизвестный стиль метки", 400)
    response = HttpResponse(render(request.query_params.get("label", ""), style), content_type="image/png")
    response["Cache-Control"] = "public, max-age=2592000, immutable"
    return response
