import hmac
import json

from django.http import HttpResponse, HttpResponseRedirect, JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.models import tr
from apps.core.permissions import IsAuthenticatedActive
from apps.core.utils import ApiError, lang_of

from . import services
from .models import Entitlement, Order, Plan, Product


def order_dict(o: Order, request=None):
    return {"id": o.id, "title": o.title, "amount": o.amount, "currency": o.currency, "status": o.status,
            "payment_url": (o.payment_url or None) if o.provider != "fake" and o.status == "PENDING" else
                           ((request.build_absolute_uri(f"/pay/fake/{o.id}/") if request else f"{_base()}/pay/fake/{o.id}/")
                            if o.provider == "fake" and o.status in ("CREATED", "PENDING") else None),
            "product": o.product.code if o.product else None, "plan": o.plan.code if o.plan else None,
            "period": o.period, "target_id": o.target_id, "created_at": o.created_at, "paid_at": o.paid_at}


class AppRedirect(HttpResponseRedirect):
    """Редирект обратно в приложение (deep link kirpichi:// или exp:// в Expo Go)."""
    allowed_schemes = ["http", "https", "kirpichi", "exp", "exps"]


def _base():
    from django.conf import settings

    return settings.PUBLIC_BASE_URL.rstrip("/")


@api_view(["GET"])
@permission_classes([AllowAny])
def plans(request):
    lang = lang_of(request)
    return Response([{"code": p.code, "name": tr(p.names, lang), "prices": p.prices, "limits": p.limits,
                      "features": p.features} for p in Plan.objects.filter(is_active=True)])


@api_view(["GET"])
@permission_classes([AllowAny])
def products(request):
    lang = lang_of(request)
    return Response([{"code": p.code, "name": tr(p.names, lang), "description": tr(p.description, lang),
                      "price": p.price, "currency": p.currency, "params": p.params}
                     for p in Product.objects.filter(is_active=True)])


class Orders(APIView):
    permission_classes = [IsAuthenticatedActive]

    def post(self, request):
        """PAY-01: создание заказа. Idempotency-Key обязателен."""
        ws = None
        if request.data.get("plan") or request.headers.get("X-Workspace-Id"):
            from apps.accounts.services import resolve_workspace
            from apps.core.permissions import require_org_perm

            ws = resolve_workspace(request)
            if request.data.get("plan"):
                require_org_perm(request, "billing")
        o = services.create_order(request.user, ws, product_code=request.data.get("product"),
                                  plan_code=request.data.get("plan"), period=int(request.data.get("period") or 1),
                                  target_id=request.data.get("target_id") or None,
                                  idempotency_key=request.headers.get("Idempotency-Key"),
                                  return_url=request.data.get("return_url", ""))
        from apps.core.models import AnalyticsEvent

        AnalyticsEvent.objects.create(event="order_created", account=request.user, entity=str(o.id), at=timezone.now())
        return Response(order_dict(o, request), status=201)


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def order_detail(request, pk):
    """PAY-03: polling статуса."""
    o = Order.objects.filter(pk=pk, account=request.user).select_related("product", "plan").first()
    if not o:
        raise ApiError("not_found", "Заказ не найден", 404)
    if o.status == "PENDING" and o.expires_at and o.expires_at < timezone.now():
        o.status = "EXPIRED"
        o.save(update_fields=["status"])
    return Response(order_dict(o, request))


@api_view(["POST"])
@permission_classes([AllowAny])
def webhook(request, provider):
    payload = request.data if isinstance(request.data, dict) else {}
    o = services.handle_webhook(provider, payload, request.headers.get("X-Signature", ""))
    return Response({"ok": True, "status": o.status})


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticatedActive])
def subscription(request):
    from apps.accounts.services import resolve_workspace

    ws = resolve_workspace(request)
    sub = services.active_subscription(ws)
    if request.method == "PATCH" and sub:
        sub.auto_renew = bool(request.data.get("auto_renew"))
        sub.save(update_fields=["auto_renew"])
    if not sub:
        return Response({"active": False})
    return Response({"active": True, "plan": sub.plan.code, "plan_name": tr(sub.plan.names), "ends_at": sub.ends_at,
                     "started_at": sub.started_at, "auto_renew": sub.auto_renew, "limits": sub.plan.limits,
                     "period": sub.period})


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def purchases(request):
    """P-04: мои покупки и чеки."""
    out = []
    for o in Order.objects.filter(account=request.user).exclude(status="CREATED").select_related("product", "plan"):
        ent = Entitlement.objects.filter(source_order=o).first()
        out.append({**order_dict(o, request), "entitlement": {"kind": ent.kind, "target_id": ent.target_id,
                                                      "valid_until": ent.valid_until, "revoked": bool(ent.revoked_at)}
                    if ent else None})
    return Response(out)


@csrf_exempt
@require_POST
def finik_webhook(request, order_id, token):
    """Уведомление Finik об оплате. 200 — принято, иначе Finik повторит отправку."""
    finik = services.PROVIDERS["finik"]
    order = Order.objects.filter(pk=order_id, provider="finik").first()
    if not order or not hmac.compare_digest(token, finik.webhook_token(order_id)):
        return JsonResponse({"ok": False}, status=404)
    try:
        payload = json.loads(request.body)
    except ValueError:
        payload = None
    if not isinstance(payload, dict):
        return JsonResponse({"ok": False}, status=400)
    try:
        services.handle_finik_webhook(order, payload, finik.verify_request(request, payload))
    except ApiError as e:
        return JsonResponse({"ok": False}, status=e.status_code)
    return JsonResponse({"ok": True})


def finik_return(request, order_id):
    """Возврат со страницы Finik в приложение. Сам ничего не начисляет: приложение спросит статус у сервера."""
    order = Order.objects.filter(pk=order_id, provider="finik").first()
    target = order.return_url if order else ""
    if not target.startswith(("kirpichi://", "exp://", "exps://")):
        target = "kirpichi://pay/return"
    return AppRedirect(f"{target}{'&' if '?' in target else '?'}order_id={order_id}")


@csrf_exempt
def fake_payment_page(request, order_id):
    """PAY-02 (dev): страница фейкового провайдера. Кнопки шлют подписанный webhook, затем редирект обратно."""
    o = Order.objects.filter(pk=order_id).first()
    if not o or o.provider != "fake":
        return HttpResponse("Заказ не найден", status=404)
    if request.method == "POST":
        event = "payment.succeeded" if request.POST.get("result") == "ok" else "payment.failed"
        payload = {"event": event, "payment_id": o.provider_payment_id, "amount": str(o.amount),
                   "at": timezone.now().isoformat()}
        services.handle_webhook("fake", payload, services.FakeProvider.sign(payload))
        target = o.return_url or "kirpichi://pay/return"
        sep = "&" if "?" in target else "?"
        return AppRedirect(f"{target}{sep}order_id={o.id}")
    amount = f"{int(o.amount):,}".replace(",", " ")
    html = f"""<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Оплата</title>
<style>body{{font-family:-apple-system,Inter,sans-serif;background:#F3F3F7;margin:0;padding:24px;color:#000}}
.card{{background:#fff;border-radius:12px;padding:24px;max-width:420px;margin:40px auto;border:1px solid #B9BBC6}}
h1{{font-size:20px;margin:0 0 4px;letter-spacing:-.2px}}.muted{{color:#60646C;font-size:14px}}
.sum{{font-size:32px;font-weight:600;margin:24px 0;letter-spacing:-.8px}}
button{{width:100%;height:52px;border-radius:12px;font-size:16px;font-weight:600;border:0;margin-top:12px;cursor:pointer}}
.ok{{background:#FF5900;color:#fff}}.no{{background:#fff;border:1px solid #B9BBC6;color:#D92D20}}
.tag{{display:inline-block;background:#FFFAEB;color:#B54708;border-radius:6px;padding:4px 8px;font-size:12px;font-weight:600}}</style>
</head><body><div class="card"><span class="tag">Тестовый провайдер</span><h1 style="margin-top:16px">{o.title}</h1>
<div class="muted">Заказ № {str(o.id)[:8]}</div><div class="sum">{amount} сом</div>
<form method="post"><input type="hidden" name="result" value="ok"><button class="ok">Оплатить</button></form>
<form method="post"><input type="hidden" name="result" value="fail"><button class="no">Отказ банка</button></form>
</div></body></html>"""
    return HttpResponse(html)
