from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.models import ConfigKey, tr
from apps.core.pagination import CursorPagination
from apps.core.permissions import IsAuthenticatedActive
from apps.core.utils import ApiError, lang_of

from . import services
from .models import LedgerEntry, Quest, QuestProgress, Referral, RewardItem


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def balance(request):
    from django.db.models import Sum

    earned = LedgerEntry.objects.filter(account=request.user, amount__gt=0).aggregate(s=Sum("amount"))["s"] or 0
    spent = -(LedgerEntry.objects.filter(account=request.user, amount__lt=0).aggregate(s=Sum("amount"))["s"] or 0)
    return Response({"balance": services.get_balance(request.user), "earned": earned, "spent": spent,
                     "rules": ConfigKey.get("bonus_rules_text", "Кирпичи — бонусы платформы. Не выводятся в деньги.")})


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def ledger(request):
    qs = LedgerEntry.objects.filter(account=request.user).order_by("-created_at")
    kind = request.query_params.get("kind")
    if kind == "earn":
        qs = qs.filter(amount__gt=0)
    elif kind == "spend":
        qs = qs.filter(amount__lt=0)
    p = CursorPagination()
    page = p.paginate_queryset(qs, request)
    return p.get_paginated_response([{"id": e.id, "amount": e.amount, "kind": e.kind, "title": e.title,
                                      "comment": e.comment, "created_at": e.created_at} for e in page])


def quest_dict(q, qp, lang):
    return {"id": q.id, "title": tr(q.names, lang), "description": tr(q.description, lang), "icon": q.icon,
            "reward": q.reward, "kind": q.kind, "target": q.target, "verification": q.verification,
            "progress": qp.progress if qp else 0, "status": qp.status if qp else "AVAILABLE",
            "ends_at": q.ends_at, "trigger_event": q.trigger_event}


def _quests_for(account):
    has_pro = account.role_profiles.filter(status="APPROVED").exists()
    aud = ["ALL", "B2C"] + (["REALTOR", "AGENCY"] if has_pro else [])
    return Quest.objects.filter(status="ACTIVE", audience__in=aud)


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def quests(request):
    lang = lang_of(request)
    prog = {qp.quest_id: qp for qp in QuestProgress.objects.filter(account=request.user)}
    return Response([quest_dict(q, prog.get(q.id), lang) for q in _quests_for(request.user)])


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def quest_detail(request, pk):
    q = Quest.objects.filter(pk=pk).first()
    if not q:
        raise ApiError("not_found", "Задание не найдено", 404)
    return Response(quest_dict(q, QuestProgress.objects.filter(quest=q, account=request.user).first(),
                               lang_of(request)))


@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def quest_claim(request, pk):
    q = Quest.objects.filter(pk=pk, status="ACTIVE").first()
    if not q:
        raise ApiError("not_found", "Задание не найдено", 404)
    qp = services.claim_quest(request.user, q, request.data.get("proof", ""))
    return Response(quest_dict(q, qp, lang_of(request)))


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def items(request):
    lang = lang_of(request)
    return Response([{"code": i.code, "title": tr(i.names, lang), "description": tr(i.description, lang),
                      "cost": i.cost, "kind": i.kind, "needs_target": i.needs_target, "params": i.params}
                     for i in RewardItem.objects.filter(is_active=True)])


class Redeem(APIView):
    permission_classes = [IsAuthenticatedActive]

    def post(self, request):
        key = request.headers.get("Idempotency-Key")
        if not key:
            raise ApiError("idempotency_key_required", "Нужен Idempotency-Key", 400)
        item = RewardItem.objects.filter(code=request.data.get("item")).first()
        if not item:
            raise ApiError("not_found", "Вознаграждение не найдено", 404)
        entry = services.redeem(request.user, item, request.data.get("target_id"), key)
        return Response({"entry_id": entry.id, "amount": entry.amount, "balance": services.get_balance(request.user)},
                        status=201)


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def referrals(request):
    cfg = ConfigKey.get("referral_rewards", {"referrer": 200, "referee": 100})
    refs = Referral.objects.filter(referrer=request.user).select_related("referee")
    return Response({
        "code": request.user.referral_code,
        "link": f"https://kirpichi.kg/ref/{request.user.referral_code}",
        "reward_referrer": cfg["referrer"], "reward_referee": cfg["referee"],
        "invited": refs.count(), "rewarded": refs.filter(status="REWARDED").count(),
        "earned": refs.filter(status="REWARDED").count() * cfg["referrer"],
        "items": [{"name": (r.referee.name or "Новый пользователь").split(" ")[0], "status": r.status,
                   "created_at": r.created_at} for r in refs[:50]],
    })


@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def topup(request):
    """Пополнение кошелька «кирпичей» деньгами: 1 сом = 1 кирпич. Начисление — только после оплаты (webhook)."""
    from decimal import Decimal, InvalidOperation

    from apps.billing.services import create_order

    try:
        amount = Decimal(str(request.data.get("amount")))
    except (InvalidOperation, TypeError):
        raise ApiError("validation_error", "Укажите сумму", 400)
    order = create_order(request.user, None, product_code="bricks_topup", amount=amount,
                         idempotency_key=request.headers.get("Idempotency-Key"),
                         return_url=request.data.get("return_url", ""))
    return Response({"order_id": str(order.id), "amount": str(order.amount), "bricks": int(order.amount),
                     "payment_url": getattr(order, "payment_url", None)}, status=201)
