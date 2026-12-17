"""CRM: создание лидов (правило 11.3), этапы, подбор риелтора."""
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import Consent, Workspace
from apps.core.utils import ApiError, audit, notify

from .models import Activity, Contact, Lead, RealtorRequest

SOURCE_TITLES = {
    "CATALOG_CALL": "Кирпичи: звонок", "CATALOG_WHATSAPP": "Кирпичи: WhatsApp", "CATALOG_TELEGRAM": "Кирпичи: Telegram",
    "CATALOG_CHAT": "Кирпичи: чат", "REELS": "Reels", "REALTOR_REQUEST": "Подбор риелтора", "MANUAL": "Вручную", "RECOMMENDATION": "Рекомендация",
    "COMPLEX_FORM": "Форма ЖК", "EXCHANGE": "Биржа контактов",
}
STAGE_ORDER = ["NEW", "FIRST_CONTACT", "VIEWING", "NEGOTIATION", "WON"]


def find_or_create_contact(workspace, name, phone, account=None, source="", legal_basis="CONSENT_APP", consent=None,
                           responsible=None):
    contact = Contact.objects.filter(workspace=workspace, phone=phone, deleted_at__isnull=True).first()
    if contact:
        if consent and not contact.consent_id:
            contact.consent, contact.legal_basis = consent, legal_basis
            contact.save(update_fields=["consent", "legal_basis"])
        return contact, False
    return Contact.objects.create(workspace=workspace, account=account, name=name or "Клиент", phone=phone,
                                  source=source, legal_basis=legal_basis, consent=consent,
                                  responsible=responsible), True


@transaction.atomic
def create_lead(workspace, contact, source, listing=None, property=None, responsible=None, consent=None, actor=None,
                summary=""):
    # дубль: открытый лид того же контакта по тому же объекту
    dup = Lead.objects.filter(workspace=workspace, contact=contact, listing=listing, property=property,
                              stage__in=["NEW", "FIRST_CONTACT", "VIEWING", "NEGOTIATION"]).first()
    if dup and source != "REALTOR_REQUEST":
        Activity.objects.create(lead=dup, kind="note", actor=actor,
                                payload={"text": f"Повторное обращение ({SOURCE_TITLES.get(source, source)})"})
        return dup, False
    lead = Lead.objects.create(workspace=workspace, contact=contact, source=source, listing=listing,
                               property=property or (listing.property if listing else None),
                               responsible=responsible, client_consent=consent, summary=summary)
    Activity.objects.create(lead=lead, kind="note", actor=actor,
                            payload={"text": f"Лид создан. Источник: {SOURCE_TITLES.get(source, source)}"})
    target = responsible or (workspace.account if workspace.kind == Workspace.PERSONAL else None)
    recipients = [target] if target else [m.account for m in workspace.organization.memberships.filter(
        status="ACTIVE", org_role__in=["OWNER", "MANAGER"])]
    num = str(lead.id)[:6]
    for r in recipients:
        # push без персональных данных клиента (правило 11.12)
        body = "Клиент выбрал вас в подборе риелтора. Ответьте ему в чате приложения." if source == "REALTOR_REQUEST" \
            else f"Новое обращение по объекту №{num}"
        notify(r, "lead_new", "Новый лид", body, f"/b2b/lead/{lead.id}", "b2b")
    return lead, True


def lead_from_contact_event(listing, account, kind):
    """C-12: клиент дал согласие на передачу контакта → лид у автора."""
    source = {"call_click": "CATALOG_CALL", "reveal_phone": "CATALOG_CALL", "whatsapp_click": "CATALOG_WHATSAPP",
              "telegram_click": "CATALOG_TELEGRAM", "reels_click": "REELS", "chat_message": "CATALOG_CHAT"}.get(kind, "CATALOG_CALL")
    consent = Consent.objects.create(account=account, type="contact_transfer", source="chat" if kind == "chat_message" else "C-12",
                                     payload={"listing_id": str(listing.id)})
    ws = listing.property.workspace
    contact, _ = find_or_create_contact(ws, account.name, account.phone, account=account, source=source,
                                        consent=consent, responsible=listing.property.responsible or listing.author)
    from apps.listings.services import _num  # noqa

    lead, _ = create_lead(ws, contact, source, listing=listing, property=listing.property, responsible=listing.property.responsible or listing.author,
                          consent=consent, summary=f"{listing.title} · {int(listing.price):,} {listing.currency}".replace(",", " "))
    return lead


def change_stage(lead: Lead, stage, actor, lost_reason="", deal_amount=None):
    if stage not in dict(Lead.STAGES):
        raise ApiError("invalid_stage", "Неизвестный этап", 400)
    if stage == "LOST" and not lost_reason:
        raise ApiError("validation_error", "Укажите причину проигрыша", 400, {"fields": {"lost_reason": ["Обязательно"]}})
    if stage == "WON" and deal_amount in (None, ""):
        raise ApiError("validation_error", "Укажите сумму сделки", 400, {"fields": {"deal_amount": ["Обязательно"]}})
    before = lead.stage
    lead.stage = stage
    if stage == "LOST":
        lead.lost_reason = lost_reason
    if stage == "WON":
        lead.deal_amount = deal_amount
    if before == "NEW" and not lead.first_response_at:
        lead.first_response_at = timezone.now()
    lead.save()
    Activity.objects.create(lead=lead, kind="stage_change", actor=actor, payload={"from": before, "to": stage,
                                                                                  "lost_reason": lost_reason})
    audit("lead.stage", lead, actor, {"stage": before}, {"stage": stage}, workspace_id=lead.workspace_id)
    return lead


def match_pros(req):
    """Подбор риелторов под запрос (C-42): одобренные, по районам и специализации, с рейтингом."""
    from django.db.models import Count, Q

    from apps.accounts.models import RoleProfile

    qs = RoleProfile.objects.filter(status="APPROVED", type__in=["REALTOR", "AGENCY", "COMPANY"]) \
        .exclude(account=req.client).select_related("account", "organization")
    districts = (req.params or {}).get("districts") or []
    qs = qs.annotate(dmatch=Count("districts", filter=Q(districts__id__in=districts)) if districts else Count("id"))
    goal_spec = {"BUY": "SALE", "SELL": "SALE", "RENT": "RENT", "RENT_OUT": "RENT"}.get(req.goal)
    pros = sorted(qs[:50], key=lambda p: (-(p.dmatch or 0), -(goal_spec in (p.specializations or [])),
                                          -float(p.rating), -p.experience_years))
    return pros[:5]


@transaction.atomic
def choose_pro(req, pro, actor):
    """Клиент выбрал риелтора → лид «Подбор риелтора». Смена риелтора отзывает прежнее согласие."""
    from apps.listings.models import Conversation

    req = RealtorRequest.objects.select_for_update().get(pk=req.pk)
    if pro.account_id == req.client_id or not pro.account.is_active or pro.account.is_blocked:
        raise ApiError("recipient_unavailable", "Специалист недоступен", 422)
    if req.status in ("CANCELLED", "CLOSED"):
        raise ApiError("invalid_state", "Запрос отменён", 422)
    if req.status == "CHOSEN" and req.chosen_pro_id == pro.id and req.lead_id:
        return req
    if req.lead_id:
        _revoke(req)
    consent = Consent.objects.create(account=req.client, type="contact_transfer", source="C-42",
                                     payload={"pro_id": str(pro.id), "request_id": str(req.id)})
    if pro.organization_id:
        ws = Workspace.objects.get(organization=pro.organization)
    else:
        ws = pro.account.personal_workspace
    contact, _ = find_or_create_contact(ws, req.client.name, req.client.phone, account=req.client,
                                        source="REALTOR_REQUEST", consent=consent, responsible=pro.account)
    contact.request = req.params
    contact.save(update_fields=["request"])
    p = req.params or {}
    summary = f"Подбор: {p.get('rooms', '')}{'-комн. ' if p.get('rooms') else ''}" \
              f"{'до ' + str(p.get('budget_max')) + ' $' if p.get('budget_max') else ''}".strip()
    lead, _ = create_lead(ws, contact, "REALTOR_REQUEST", responsible=pro.account, consent=consent, actor=actor,
                          summary=summary)
    if req.comment:
        # «Напишите ваши требования»: текст клиента должен дойти до выбранного специалиста.
        lead.comment = req.comment
        lead.save(update_fields=["comment"])
    req.chosen_pro, req.lead, req.consent, req.status = pro, lead, consent, "CHOSEN"
    req.save()
    Conversation.objects.update_or_create(
        realtor_request=req, buyer=req.client, seller=pro.account,
        defaults={"lead": lead, "origin": "REALTOR_REQUEST"},
        create_defaults={"lead": lead, "origin": "REALTOR_REQUEST", "last_message_at": timezone.now()},
    )
    return req


def _revoke(req):
    if req.consent_id:
        Consent.objects.filter(pk=req.consent_id).update(revoked_at=timezone.now())
    if req.lead_id:
        lead = req.lead
        if lead.stage not in ("WON", "LOST"):
            lead.stage, lead.lost_reason = "LOST", "Клиент выбрал другого специалиста / отменил запрос"
            lead.save(update_fields=["stage", "lost_reason"])
            Activity.objects.create(lead=lead, kind="stage_change", payload={"to": "LOST", "auto": True})


@transaction.atomic
def cancel_request(req):
    req = RealtorRequest.objects.select_for_update().get(pk=req.pk)
    _revoke(req)
    req.status = "CANCELLED"
    req.save(update_fields=["status"])
    return req
