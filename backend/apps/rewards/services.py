"""Бонусы «кирпичи»: баланс меняется только записью в Ledger (правило 7 ТЗ)."""
import uuid
from datetime import timedelta

from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.utils import timezone

from apps.core.models import tr
from apps.core.utils import ApiError, audit, notify

from .models import Balance, LedgerEntry, Quest, QuestProgress, Referral, RewardItem


def get_balance(account):
    bal = Balance.objects.filter(account=account).first()
    return bal.amount if bal else 0


def recalc_balance(account):
    total = LedgerEntry.objects.filter(account=account).aggregate(s=Sum("amount"))["s"] or 0
    Balance.objects.update_or_create(account=account, defaults={"amount": total})
    return total


def post_entry(account, amount, kind, idempotency_key, title="", reference=None, created_by=None,
               comment="", related_entry=None, allow_negative=False):
    """Атомарно добавляет запись и обновляет баланс. Повтор ключа возвращает существующую запись."""
    existing = LedgerEntry.objects.filter(idempotency_key=idempotency_key).first()
    if existing:
        return existing
    try:
        with transaction.atomic():
            bal, _ = Balance.objects.select_for_update().get_or_create(account=account)
            if amount < 0 and bal.amount + amount < 0 and not allow_negative:
                raise ApiError("insufficient_bonus", "Недостаточно кирпичей", 422,
                               {"balance": bal.amount, "required": -amount})
            entry = LedgerEntry.objects.create(
                account=account, amount=amount, kind=kind, title=title, idempotency_key=idempotency_key,
                reference_type=reference.__class__.__name__ if reference is not None else "",
                reference_id=str(reference.pk) if reference is not None else "",
                created_by=created_by, comment=comment, related_entry=related_entry)
            bal.amount += amount
            bal.save()
            return entry
    except IntegrityError:
        return LedgerEntry.objects.get(idempotency_key=idempotency_key)


def _audience_ok(quest, account):
    if quest.audience in ("ALL", "B2C"):
        return True
    has_pro = account.role_profiles.filter(status="APPROVED").exists()
    return has_pro


def track(account, event, amount=1):
    """Триггер события для заданий: обновляет прогресс, автозадания начисляются сразу."""
    if account is None or not getattr(account, "is_authenticated", True):
        return
    now = timezone.now()
    quests = Quest.objects.filter(status="ACTIVE", trigger_event=event)
    for q in quests:
        if (q.starts_at and q.starts_at > now) or (q.ends_at and q.ends_at < now) or not _audience_ok(q, account):
            continue
        with transaction.atomic():
            qp, _ = QuestProgress.objects.select_for_update().get_or_create(quest=q, account=account)
            if qp.status in ("DONE", "ON_REVIEW") and q.kind != "REPEATABLE":
                continue
            per_account = (q.limits or {}).get("per_account")
            if per_account and qp.completions >= per_account:
                continue
            qp.progress += amount
            qp.status = "IN_PROGRESS"
            if qp.progress >= q.target:
                if q.verification == "AUTO":
                    _award(qp)
                else:
                    qp.status = "ON_REVIEW"
            qp.save()


def _award(qp, staff=None):
    q = qp.quest
    key = f"quest:{q.id}:{qp.account_id}:{qp.completions + 1}"
    entry = post_entry(qp.account, q.reward, "TASK", key, title=tr(q.names), reference=q, created_by=staff)
    qp.ledger_entry = entry
    qp.completions += 1
    if q.kind == "REPEATABLE":
        qp.progress, qp.status = 0, "IN_PROGRESS"
    else:
        qp.status = "DONE"
    notify(qp.account, "bonus_earned", f"+{q.reward} кирпичей", f"Задание «{tr(q.names)}» выполнено",
           "/rewards", "b2c")


def review_quest(qp, approve, staff, comment=""):
    with transaction.atomic():
        qp = QuestProgress.objects.select_for_update().get(pk=qp.pk)
        if qp.status != "ON_REVIEW":
            raise ApiError("invalid_state", "Задание не на проверке", 422)
        if approve:
            _award(qp, staff)
        else:
            qp.status = "REJECTED"
        qp.save()
    audit("quest.review", qp, staff, None, {"status": qp.status}, comment)
    return qp


def claim_quest(account, quest, proof=""):
    """Ручное задание: пользователь отправляет подтверждение на проверку."""
    qp, _ = QuestProgress.objects.get_or_create(quest=quest, account=account)
    if qp.status in ("DONE", "ON_REVIEW"):
        raise ApiError("already_claimed", "Задание уже отправлено", 409)
    if quest.verification == "AUTO":
        if qp.progress < quest.target:
            raise ApiError("not_completed", "Условие задания ещё не выполнено", 422)
        with transaction.atomic():
            _award(qp)
            qp.save()
        return qp
    qp.status, qp.proof = "ON_REVIEW", proof
    qp.save()
    return qp


def redeem(account, item: RewardItem, target_id, idempotency_key):
    """Списание «кирпичей» на вознаграждение (BON-07). Двойное нажатие не создаёт двойного списания."""
    from apps.billing.models import Entitlement, Promotion
    from apps.listings.models import Listing

    if not item.is_active:
        raise ApiError("item_inactive", "Вознаграждение недоступно", 422)
    listing = None
    if item.needs_target:
        listing = Listing.objects.filter(id=target_id).first()
        if not listing:
            raise ApiError("target_required", "Выберите объявление", 400)
        if item.kind in ("raise", "highlight") and (listing.author_id != account.id or listing.status != "PUBLISHED"):
            raise ApiError("not_owner", "Можно продвигать только свои опубликованные объявления", 403)
    key = f"redeem:{account.id}:{idempotency_key}"
    with transaction.atomic():
        already = LedgerEntry.objects.filter(idempotency_key=key).exists()
        entry = post_entry(account, -item.cost, "SPEND", key, title=tr(item.names), reference=item)
        if not already:
            now = timezone.now()
            days = (item.params or {}).get("days", 7)
            if item.kind == "extra_listing":
                Entitlement.objects.create(account=account, kind="EXTRA_LISTINGS", quantity=1,
                                           source_ledger_id=entry.id)
            elif item.kind == "raise":
                Promotion.objects.create(listing=listing, kind="RAISE", starts_at=now, ends_at=now + timedelta(days=1),
                                         paid_with="BONUS", ledger_id=entry.id)
                listing.raised_at = now
                listing.save(update_fields=["raised_at"])
            elif item.kind == "highlight":
                Promotion.objects.create(listing=listing, kind="HIGHLIGHT", starts_at=now,
                                         ends_at=now + timedelta(days=days), paid_with="BONUS", ledger_id=entry.id)
                listing.highlighted_until = now + timedelta(days=days)
                listing.promoted_until = now + timedelta(days=days)
                listing.save(update_fields=["highlighted_until", "promoted_until"])
            elif item.kind == "analytics_report":
                Entitlement.objects.create(account=account, kind="REPORT", target_id=listing.id,
                                           valid_until=now + timedelta(days=30), source_ledger_id=entry.id)
    return entry


def reverse_entry(entry, staff, reason):
    key = f"reversal:{entry.id}"
    return post_entry(entry.account, -entry.amount, "REVERSAL", key, title=f"Отмена: {entry.title}",
                      created_by=staff, comment=reason, related_entry=entry, allow_negative=True)


def register_referral(referee, code, device_id=""):
    from apps.accounts.models import Account, Device

    referrer = Account.objects.filter(referral_code=(code or "").strip().upper()).first()
    if not referrer or referrer.id == referee.id or Referral.objects.filter(referee=referee).exists():
        return None
    flags = []
    if device_id and Device.objects.filter(account=referrer, device_id=device_id).exists():
        flags.append("same_device")
    ref = Referral.objects.create(referrer=referrer, referee=referee, fraud_flags=flags,
                                  status="BLOCKED" if flags else "REGISTERED")
    referee.referred_by = referrer
    referee.save(update_fields=["referred_by"])
    return ref


def qualify_referral(referee):
    """Реферал квалифицирован (заполнил профиль / первое действие) → награды обеим сторонам."""
    from apps.core.models import ConfigKey

    ref = Referral.objects.filter(referee=referee, status="REGISTERED").first()
    if not ref:
        return
    cfg = ConfigKey.get("referral_rewards", {"referrer": 200, "referee": 100})
    post_entry(ref.referrer, cfg["referrer"], "REFERRAL", f"ref:{ref.id}:referrer", title="Приглашённый друг",
               reference=ref)
    post_entry(referee, cfg["referee"], "REFERRAL", f"ref:{ref.id}:referee", title="Бонус за регистрацию по приглашению",
               reference=ref)
    ref.status = "REWARDED"
    ref.save(update_fields=["status"])
    notify(ref.referrer, "bonus_referral", f"+{cfg['referrer']} кирпичей", "Ваш друг присоединился к Кирпичам",
           "/rewards/referral", "b2c")
    track(ref.referrer, "referral_qualified")


def new_key():
    return str(uuid.uuid4())
