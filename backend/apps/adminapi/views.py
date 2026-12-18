"""API админ-панели (экраны A-00…A-16). Доступ только сотрудникам платформы, права — по staff_role."""
import os
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.core import signing
from django.db.models import Count, Q, Sum
from django.http import FileResponse
from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Account, Organization, RoleDocument, RoleProfile
from apps.accounts.services import approve_role, check_otp, normalize_phone, request_otp
from apps.accounts.views import RoleProfileSerializer, tokens_for
from apps.billing.models import Order, PaymentEvent, Plan, Product, Promotion, Subscription
from apps.billing.services import refund as do_refund
from apps.core.models import (AttributeDefinition, AttributeOption, AuditEvent, Category, City, ConfigKey,
                              ContentBlock, Dictionary, District, Notification, NotificationTemplate, tr)
from apps.core.pagination import CursorPagination
from apps.core.permissions import STAFF_PERMS, StaffPermission, staff_can
from apps.core.utils import ApiError, abs_url, audit, client_ip, notify
from apps.listings.models import Comment, Complaint, Listing, Reel
from apps.listings.services import approve_listing, reject_listing
from apps.rewards.models import LedgerEntry, Quest, QuestProgress, Referral, RewardItem
from apps.rewards.services import get_balance, post_entry, reverse_entry, review_quest


class StaffView(APIView):
    permission_classes = [StaffPermission]
    staff_perm = None


def page(request, qs, fn):
    p = CursorPagination()
    items = p.paginate_queryset(qs, request)
    resp = p.get_paginated_response([fn(x) for x in items])
    resp.data["count"] = qs.count()
    return resp


# ---------------- A-00 Вход (пароль + код = 2FA) ----------------
@api_view(["POST"])
@permission_classes([AllowAny])
def login(request):
    if not settings.DEBUG and settings.SMS_PROVIDER == "fake" and not settings.ADMIN_TEST_OTP_CODE:
        raise ApiError("sms_unavailable", "SMS-сервис пока недоступен", 503)
    phone = normalize_phone(request.data.get("phone", ""))
    acc = Account.objects.filter(phone=phone, is_staff=True, is_active=True, deleted_at__isnull=True).first()
    if not acc or not acc.check_password(request.data.get("password", "")):
        audit("admin.login_failed", acc, None, comment=phone[-4:], request=request)
        raise ApiError("invalid_credentials", "Неверный телефон или пароль", 400)
    if acc.is_blocked:
        raise ApiError("account_blocked", "Аккаунт заблокирован", 403)
    request_otp(phone, client_ip(request), purpose="admin")
    response = Response({"otp_required": True, "phone": phone, "test_otp": bool(settings.ADMIN_TEST_OTP_CODE)})
    response.set_signed_cookie(
        "admin_login", str(acc.pk), salt="admin-login", max_age=settings.OTP_TTL_SECONDS,
        path="/admin-api/auth/verify/", secure=request.is_secure(), httponly=True, samesite="Strict",
    )
    return response


@api_view(["POST"])
@permission_classes([AllowAny])
def verify(request):
    try:
        account_id = request.get_signed_cookie("admin_login", salt="admin-login", max_age=settings.OTP_TTL_SECONDS)
    except (KeyError, signing.BadSignature):
        raise ApiError("login_required", "Сначала введите пароль сотрудника", 400)
    phone = normalize_phone(request.data.get("phone", ""))
    acc = Account.objects.filter(pk=account_id, phone=phone, is_staff=True, is_active=True,
                                 is_blocked=False, deleted_at__isnull=True).first()
    if not acc:
        raise ApiError("staff_required", "Нет доступа", 403)
    check_otp(phone, str(request.data.get("code", "")), purpose="admin")
    audit("admin.login", acc, acc, request=request)
    response = Response({**tokens_for(acc), "staff": staff_dict(acc)})
    response.delete_cookie("admin_login", path="/admin-api/auth/verify/", samesite="Strict")
    return response


def staff_dict(a):
    perms = STAFF_PERMS.get(a.staff_role or "", set())
    return {"id": a.id, "name": a.name, "phone": a.phone, "role": a.staff_role,
            "permissions": sorted(perms) if "*" not in perms else ["*"]}


@api_view(["GET"])
@permission_classes([StaffPermission])
def me(request):
    return Response(staff_dict(request.user))


@api_view(["GET"])
@permission_classes([StaffPermission])
def maps_config(request):
    """Ключ Яндекс Карт для браузера сотрудника. Пустой — карта грузится без ключа."""
    return Response({"yandex_key": settings.YANDEX_MAPS_API_KEY})


# ---------------- A-01 Дашборд ----------------
class Dashboard(StaffView):
    def get(self, request):
        now = timezone.now()
        day = now - timedelta(days=1)
        month = now - timedelta(days=30)
        paid = Order.objects.filter(status="PAID")
        series = []
        for i in range(13, -1, -1):
            d0 = (now - timedelta(days=i)).replace(hour=0, minute=0, second=0, microsecond=0)
            d1 = d0 + timedelta(days=1)
            series.append({"date": d0.date().isoformat(),
                           "users": Account.objects.filter(date_joined__gte=d0, date_joined__lt=d1).count(),
                           "listings": Listing.objects.filter(submitted_at__gte=d0, submitted_at__lt=d1).count(),
                           "revenue": float(paid.filter(paid_at__gte=d0, paid_at__lt=d1).aggregate(s=Sum("amount"))["s"] or 0)})
        return Response({
            "users_total": Account.objects.filter(is_staff=False).count(),
            "users_new_24h": Account.objects.filter(date_joined__gte=day).count(),
            "listings_published": Listing.objects.filter(status="PUBLISHED").count(),
            "queue_listings": Listing.objects.filter(status="PENDING").count(),
            "queue_reels": Reel.objects.filter(status="PENDING").count(),
            "queue_roles": RoleProfile.objects.filter(status="PENDING").count(),
            "queue_complaints": Complaint.objects.filter(status__in=["NEW", "IN_PROGRESS", "APPEAL"]).count(),
            "queue_quests": QuestProgress.objects.filter(status="ON_REVIEW").count(),
            "revenue_24h": paid.filter(paid_at__gte=day).aggregate(s=Sum("amount"))["s"] or 0,
            "revenue_30d": paid.filter(paid_at__gte=month).aggregate(s=Sum("amount"))["s"] or 0,
            "orders_30d": paid.filter(paid_at__gte=month).count(),
            "active_subscriptions": Subscription.objects.filter(status="ACTIVE", ends_at__gt=now).count(),
            "bonus_issued_30d": LedgerEntry.objects.filter(amount__gt=0, created_at__gte=month).aggregate(s=Sum("amount"))["s"] or 0,
            "bonus_spent_30d": -(LedgerEntry.objects.filter(amount__lt=0, created_at__gte=month).aggregate(s=Sum("amount"))["s"] or 0),
            "series": series,
        })


# ---------------- A-02 Пользователи ----------------
ROLE_NAME = {"REALTOR": "Риелтор", "AGENCY": "Агентство", "COMPANY": "Компания", "DEVELOPER": "Застройщик"}


def user_dict(a, request=None):
    return {"id": a.id, "phone": a.phone, "name": a.name, "email": a.email, "city": a.city.name_ru if a.city else None,
            "is_blocked": a.is_blocked, "blocked_reason": a.blocked_reason, "is_staff": a.is_staff,
            "staff_role": a.staff_role, "date_joined": a.date_joined, "last_login": a.last_login,
            "roles": [{"type": r.type, "status": r.status} for r in a.role_profiles.all()],
            "balance": get_balance(a), "deleted": bool(a.deleted_at)}


class Users(StaffView):
    staff_perm = "users"

    def get(self, request):
        qs = Account.objects.all().select_related("city").prefetch_related("role_profiles")
        q = request.query_params.get("q")
        if q:
            qs = qs.filter(Q(phone__icontains=q) | Q(name__icontains=q) | Q(email__icontains=q))
        f = request.query_params.get("filter")
        if f == "blocked":
            qs = qs.filter(is_blocked=True)
        elif f == "pro":
            qs = qs.filter(role_profiles__status="APPROVED").distinct()
        elif f == "staff":
            qs = qs.filter(is_staff=True)
        return page(request, qs.order_by("-date_joined"), user_dict)


class UserDetail(StaffView):
    staff_perm = "users"

    def get(self, request, pk):
        a = Account.objects.filter(pk=pk).first()
        if not a:
            raise ApiError("not_found", "Не найден", 404)
        from .catalog import CARD_RELATED, listing_card

        now = timezone.now()
        listings = Listing.objects.filter(author=a)
        orders = Order.objects.filter(account=a)
        ledger = LedgerEntry.objects.filter(account=a)
        data = user_dict(a)
        data["photo"] = abs_url(request, a.avatar.url) if a.avatar else None
        data["roles"] = [{"type": r.type, "name": ROLE_NAME.get(r.type, r.type), "status": r.status} for r in a.role_profiles.all()]
        data["stats"] = {
            "listings": listings.count(), "published": listings.filter(status="PUBLISHED").count(),
            "views": listings.aggregate(s=Sum("views_count"))["s"] or 0,
            "orders": orders.count(), "paid": orders.filter(status="PAID").aggregate(s=Sum("amount"))["s"] or 0,
            "ledger": ledger.count(),
        }
        data["listings"] = [listing_card(l, request) for l in listings.select_related(*CARD_RELATED).order_by("-created_at")[:50]]
        data["reels"] = [reel_admin_dict(r, request) for r in Reel.objects.filter(author=a).exclude(status="DELETED")
                         .select_related("media", "author", "listing").order_by("-created_at")[:12]]
        # Неоплаченный заказ с вышедшим сроком показываем истёкшим: статус в базе меняется, только когда его откроют в приложении.
        data["orders"] = [{"id": o.id, "title": o.title, "amount": o.amount, "created_at": o.created_at,
                           "status": "EXPIRED" if o.status == "PENDING" and o.expires_at and o.expires_at < now else o.status}
                          for o in orders.order_by("-created_at")[:50]]
        data["ledger"] = [{"id": e.id, "amount": e.amount, "kind": e.kind, "title": e.title, "created_at": e.created_at}
                          for e in ledger.order_by("-created_at")[:50]]
        data["memberships"] = [{"id": m.organization_id, "organization": m.organization.name, "role": m.org_role, "status": m.status}
                               for m in a.memberships.select_related("organization")]
        audit("pd.view_account", a, request.user, request=request)
        return Response(data)

    def post(self, request, pk):
        a = Account.objects.filter(pk=pk).first()
        act = request.data.get("action")
        reason = request.data.get("reason", "")
        if not a:
            raise ApiError("not_found", "Не найден", 404)
        if act in ("block", "unblock"):
            if act == "block" and not reason:
                raise ApiError("validation_error", "Укажите причину блокировки", 400)
            a.is_blocked = act == "block"
            a.blocked_reason = reason if act == "block" else ""
            a.save(update_fields=["is_blocked", "blocked_reason"])
            if act == "block":
                Listing.objects.filter(author=a, status="PUBLISHED").update(status="PAUSED")
        elif act == "set_staff_role":
            if not staff_can(request.user, "*"):
                raise ApiError("permission_denied", "Только суперадмин", 403)
            role = request.data.get("staff_role") or ""
            a.is_staff = bool(role)
            a.staff_role = role
            if request.data.get("password"):
                a.set_password(request.data["password"])
            a.save()
        else:
            raise ApiError("validation_error", "Неизвестное действие", 400)
        audit(f"account.{act}", a, request.user, comment=reason, request=request)
        return Response(user_dict(a))


# ---------------- A-03 Заявки на роли ----------------
class RoleApps(StaffView):
    staff_perm = "roles"

    def get(self, request):
        st = request.query_params.get("status", "PENDING")
        qs = RoleProfile.objects.filter(status__in=st.split(",")).select_related("account").prefetch_related("documents")
        return page(request, qs.order_by("submitted_at"), lambda r: {
            **RoleProfileSerializer(r, context={"request": request}).data,
            "account": {"id": r.account_id, "phone": r.account.phone, "name": r.account.name},
            "districts": [d.name_ru for d in r.districts.all()]})


# Показываем в браузере только эти форматы; остальное (html, svg…) отдаём файлом, чтобы чужой скрипт не выполнился в админке.
DOC_INLINE = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".pdf": "application/pdf"}


class RoleAppDocument(StaffView):
    """Документ заявителя. Прямые ссылки /media/private/ закрыты, файл отдаётся только сотруднику с правом на заявки."""
    staff_perm = "roles"

    def get(self, request, pk, doc_id):
        doc = RoleDocument.objects.filter(pk=doc_id, role_profile_id=pk).select_related("role_profile").first()
        try:
            f = doc and doc.file.open("rb")
        except FileNotFoundError:
            f = None
        if not f:
            raise ApiError("not_found", "Документ не найден", 404)
        ctype = DOC_INLINE.get(os.path.splitext(doc.file.name)[1].lower())
        audit("pd.view_document", doc.role_profile, request.user, comment=doc.name, request=request)
        r = FileResponse(f, content_type=ctype or "application/octet-stream", as_attachment=not ctype,
                         filename=doc.name or os.path.basename(doc.file.name))
        r["Cache-Control"] = "private, no-store"
        r["X-Content-Type-Options"] = "nosniff"
        return r


class RoleAppAction(StaffView):
    staff_perm = "roles"

    def post(self, request, pk, act):
        rp = RoleProfile.objects.filter(pk=pk).first()
        if not rp:
            raise ApiError("not_found", "Заявка не найдена", 404)
        comment = request.data.get("comment", "")
        if rp.status not in ("PENDING", "APPROVED") and act != "approve":
            raise ApiError("invalid_state", "Заявка не на проверке", 422)
        if act == "approve":
            approve_role(rp, request.user, comment)
        elif act in ("reject", "request-info", "revoke"):
            if not comment:
                raise ApiError("validation_error", "Укажите комментарий для заявителя", 400)
            new = {"reject": "REJECTED", "request-info": "NEEDS_INFO", "revoke": "REVOKED"}[act]
            before = rp.status
            rp.status, rp.decision_comment = new, comment
            rp.reviewed_by, rp.reviewed_at = request.user, timezone.now()
            rp.save()
            audit(f"role.{act}", rp, request.user, {"status": before}, {"status": new}, comment, request)
            title = {"REJECTED": "Заявка отклонена", "NEEDS_INFO": "Нужны уточнения по заявке",
                     "REVOKED": "Роль отозвана"}[new]
            notify(rp.account, "role_" + new.lower(), title, comment, "/role/status")
        else:
            raise ApiError("not_found", "Неизвестное действие", 404)
        return Response(RoleProfileSerializer(rp, context={"request": request}).data)


# ---------------- A-04 Модерация ----------------
def listing_admin_dict(l, request):
    from apps.listings.serializers import media_url

    from .catalog import AUTHOR, DEAL, attributes_ru

    p = l.property
    return {"id": l.id, "title": l.title, "description": l.description, "status": l.status, "version": l.version,
            "price": l.price, "currency": l.currency, "price_usd": l.price_usd, "price_m2_usd": l.price_m2_usd,
            "category": l.category.code if l.category else None, "deal_type": l.deal_type,
            "address": l.snapshot.get("address"), "district": l.district.name_ru if l.district else None,
            "city": l.city.name_ru if l.city else None, "attributes": l.snapshot.get("attributes", {}),
            "media": [media_url(request, m) for m in l.public_media], "flags": l.moderation_flags,
            "attributes_list": attributes_ru(l), "category_name": tr(l.category.names) if l.category else "—",
            "deal_type_name": DEAL.get(l.deal_type, l.deal_type),
            "author": {"id": l.author_id, "name": l.author.name, "phone": l.author.phone, "type": AUTHOR.get(l.author_type, l.author_type)},
            "submitted_at": l.submitted_at, "published_at": l.published_at, "is_verified": l.is_verified,
            "rejection_comment": l.rejection_comment, "views": l.views_count,
            "author_listings": Listing.objects.filter(author=l.author).count(),
            "author_rejected": Listing.objects.filter(author=l.author, status="REJECTED").count(),
            "complaints": Complaint.objects.filter(listing=l).count()}


class ModerationListings(StaffView):
    staff_perm = "moderation"

    def get(self, request):
        st = request.query_params.get("status", "PENDING")
        qs = Listing.objects.filter(status__in=st.split(",")).select_related("author", "category", "district", "city",
                                                                            "property")
        if request.query_params.get("q"):
            q = request.query_params["q"]
            qs = qs.filter(Q(title__icontains=q) | Q(author__phone__icontains=q))
        if request.query_params.get("flagged") == "1":
            qs = qs.exclude(moderation_flags=[])
        order = "submitted_at" if st == "PENDING" else "-updated_at"
        return page(request, qs.order_by(order), lambda l: listing_admin_dict(l, request))


class ModerationListingAction(StaffView):
    staff_perm = "moderation"

    def post(self, request, pk, act):
        l = Listing.objects.filter(pk=pk).select_related("author").first()
        if not l:
            raise ApiError("not_found", "Не найдено", 404)
        comment = request.data.get("comment", "")
        if act == "approve":
            if l.status != "PENDING":
                raise ApiError("invalid_state", "Объявление не на модерации", 422)
            approve_listing(l, request.user, comment)
        elif act == "reject":
            reason = Dictionary.objects.filter(kind="reject_reason", code=request.data.get("reason")).first()
            if not reason:
                raise ApiError("validation_error", "Выберите причину отказа", 400)
            reject_listing(l, request.user, reason, comment)
        elif act == "hide":
            before = l.status
            l.status = "PAUSED"
            l.save(update_fields=["status"])
            audit("listing.hide", l, request.user, {"status": before}, {"status": "PAUSED"}, comment, request)
            notify(l.author, "listing_hidden", "Объявление скрыто модератором", comment, f"/my-listings/{l.property_id}")
        else:
            raise ApiError("not_found", "Неизвестное действие", 404)
        return Response(listing_admin_dict(l, request))


def reel_admin_dict(r, request):
    return {"id": r.id, "caption": r.caption, "status": r.status, "kind": r.media.kind,
            "url": abs_url(request, r.media.file.url) if r.media.file else None,
            "poster": abs_url(request, r.media.poster.url) if r.media.poster else None,
            "author": {"id": r.author_id, "name": r.author.name, "phone": r.author.phone},
            "listing": {"id": r.listing_id, "title": r.listing.title} if r.listing else None,
            "created_at": r.created_at, "views": r.views}


class ModerationReels(StaffView):
    staff_perm = "moderation"

    def get(self, request):
        st = request.query_params.get("status", "PENDING")
        qs = Reel.objects.filter(status__in=st.split(",")).select_related("media", "author", "listing")
        return page(request, qs.order_by("created_at"), lambda r: reel_admin_dict(r, request))


class ModerationReelAction(StaffView):
    staff_perm = "moderation"

    @transaction.atomic
    def post(self, request, pk, act):
        r = Reel.objects.select_for_update().filter(pk=pk).exclude(status="DELETED").first()
        if not r:
            raise ApiError("not_found", "Не найдено", 404)
        new = {"approve": "PUBLISHED", "reject": "REJECTED", "hide": "HIDDEN", "delete": "DELETED"}.get(act)
        if not new:
            raise ApiError("not_found", "Неизвестное действие", 404)
        before = r.status
        comment = request.data.get("comment", "")
        if act == "delete":
            # Удаление — полное: Reels, его лайки, жалобы и видео пропадают из базы. В аудите остаётся запись.
            from apps.listings.services import purge_reel

            author, rid = r.author, r.id
            audit("reel.delete", r, request.user, {"status": before, "caption": r.caption}, None, comment, request)
            purge_reel(r)
            notify(author, "reel_delete", "Reels удалён модератором", comment, "/b2b/reels", "b2b")
            return Response({"id": rid, "deleted": True})
        r.status, r.rejection_comment = new, comment
        r.save()
        audit(f"reel.{act}", r, request.user, {"status": before}, {"status": new}, r.rejection_comment, request)
        title = {"PUBLISHED": "Reels опубликован"}.get(new, "Reels отклонён")
        notify(r.author, f"reel_{act}", title, r.rejection_comment, "/b2b/reels", "b2b")
        return Response(reel_admin_dict(r, request))


# ---------------- A-05 Жалобы ----------------
def complaint_dict(c, request):
    target = None
    if c.listing_id:
        from .catalog import cover
        target = {"type": "listing", "id": c.listing_id, "title": c.listing.title, "status": c.listing.status,
                  "cover": cover(c.listing, request), "price": c.listing.price, "currency": c.listing.currency}
    elif c.reel_id:
        target = {"type": "reel", "id": c.reel_id, "title": c.reel.caption or "Reels без подписи", "status": c.reel.status,
                  "cover": abs_url(request, c.reel.media.poster.url) if c.reel.media.poster else None}
    elif c.pro_id:
        target = {"type": "profile", "id": c.pro_id, "title": c.pro.full_name, "status": c.pro.status, "account_id": c.pro.account_id}
    elif c.content_comment_id:
        cm = c.content_comment
        target = {"type": "comment", "id": cm.id, "title": cm.text, "status": cm.status, "account_id": cm.author_id}
    return {"id": c.id, "status": c.status, "reason": tr(c.reason.names) if c.reason else None, "comment": c.comment,
            "author": {"name": c.author.name, "phone": c.author.phone}, "target": target, "decision": c.decision,
            "handled_by": c.handled_by.name if c.handled_by else None, "created_at": c.created_at,
            "same_target": Complaint.objects.filter(listing_id=c.listing_id, reel_id=c.reel_id, pro_id=c.pro_id,
                                                     content_comment_id=c.content_comment_id).count()}


class Complaints(StaffView):
    staff_perm = "complaints"

    def get(self, request):
        st = request.query_params.get("status", "NEW,IN_PROGRESS,APPEAL")
        qs = Complaint.objects.filter(status__in=st.split(",")).select_related("reason", "author", "listing", "reel",
                                                                               "pro", "handled_by", "content_comment")
        return page(request, qs.order_by("created_at"), lambda c: complaint_dict(c, request))


class ComplaintAction(StaffView):
    staff_perm = "complaints"

    def post(self, request, pk, act):
        c = Complaint.objects.filter(pk=pk).first()
        if not c:
            raise ApiError("not_found", "Не найдено", 404)
        decision = request.data.get("decision", "")
        before = c.status
        if act == "take":
            c.status = "IN_PROGRESS"
        elif act == "confirm":
            c.status = "CONFIRMED"
            if c.listing:
                c.listing.status = "PAUSED"
                c.listing.save(update_fields=["status"])
                notify(c.listing.author, "listing_hidden", "Объявление скрыто по жалобе", decision,
                       f"/my-listings/{c.listing.property_id}")
            if c.reel_id:
                Reel.objects.filter(pk=c.reel_id).exclude(status="DELETED").update(status="HIDDEN")
            if c.content_comment_id:
                Comment.objects.filter(pk=c.content_comment_id).update(status="HIDDEN")
        elif act == "dismiss":
            c.status = "DISMISSED"
        elif act == "restore":
            c.status = "RESTORED"
            if c.listing and c.listing.status == "PAUSED":
                c.listing.status = "PUBLISHED"
                c.listing.save(update_fields=["status"])
            if c.reel_id:
                Reel.objects.filter(pk=c.reel_id, status="HIDDEN").update(status="PUBLISHED")
            if c.content_comment_id:
                Comment.objects.filter(pk=c.content_comment_id).update(status="PUBLISHED")
        else:
            raise ApiError("not_found", "Неизвестное действие", 404)
        c.decision, c.handled_by, c.handled_at = decision, request.user, timezone.now()
        c.save()
        audit(f"complaint.{act}", c, request.user, {"status": before}, {"status": c.status}, decision, request)
        return Response(complaint_dict(c, request))


# ---------------- A-06/A-07/A-08/A-12/A-13/A-16: справочники и конфигурация (CRUD) ----------------
def crud(model_cls, perm, ordering=None, filter_fields=()):
    class S(serializers.ModelSerializer):
        class Meta:
            model = model_cls
            fields = "__all__"

    class VS(viewsets.ModelViewSet):
        permission_classes = [StaffPermission]
        staff_perm = perm
        serializer_class = S
        pagination_class = None

        def get_queryset(self):
            qs = model_cls.objects.all()
            for f in filter_fields:
                v = self.request.query_params.get(f)
                if v:
                    qs = qs.filter(**{f: v})
            return qs.order_by(*(ordering or ["-created_at"]))

        def perform_create(self, ser):
            obj = ser.save()
            audit(f"{model_cls.__name__.lower()}.create", obj, self.request.user, after=ser.data, request=self.request)

        def perform_update(self, ser):
            before = S(ser.instance).data
            obj = ser.save(**({"updated_by": self.request.user} if model_cls is ConfigKey else {}))
            audit(f"{model_cls.__name__.lower()}.update", obj, self.request.user, before, ser.data, request=self.request)

        def perform_destroy(self, obj):
            audit(f"{model_cls.__name__.lower()}.delete", obj, self.request.user, before=S(obj).data, request=self.request)
            obj.delete()

    VS.__name__ = f"{model_cls.__name__}Admin"
    return VS


CityAdmin = crud(City, "dictionaries", ["sort", "name_ru"])
DistrictAdmin = crud(District, "dictionaries", ["city", "sort"], ["city"])
CategoryAdmin = crud(Category, "dictionaries", ["sort"])
AttributeAdmin = crud(AttributeDefinition, "dictionaries", ["category", "sort"], ["category"])
OptionAdmin = crud(AttributeOption, "dictionaries", ["attribute", "sort"], ["attribute"])
DictionaryAdmin = crud(Dictionary, "dictionaries", ["kind", "sort"], ["kind"])
PlanAdmin = crud(Plan, "plans", ["sort"])
ProductAdmin = crud(Product, "plans", ["code"])
QuestAdmin = crud(Quest, "quests", ["sort"])
RewardItemAdmin = crud(RewardItem, "quests", ["sort"])
ContentAdmin = crud(ContentBlock, "content", ["kind", "sort"], ["kind"])
TemplateAdmin = crud(NotificationTemplate, "notifications", ["event"])
ConfigAdmin = crud(ConfigKey, "*", ["key"])


class QuestReviews(StaffView):
    staff_perm = "quests"

    def get(self, request):
        qs = QuestProgress.objects.filter(status="ON_REVIEW").select_related("quest", "account")
        return page(request, qs.order_by("updated_at"), lambda qp: {
            "id": qp.id, "quest": tr(qp.quest.names), "reward": qp.quest.reward, "proof": qp.proof,
            "account": {"id": qp.account_id, "name": qp.account.name, "phone": qp.account.phone},
            "updated_at": qp.updated_at})

    def post(self, request):
        qp = QuestProgress.objects.filter(pk=request.data.get("id")).first()
        if not qp:
            raise ApiError("not_found", "Не найдено", 404)
        review_quest(qp, request.data.get("approve") is True, request.user, request.data.get("comment", ""))
        return Response({"status": qp.status})


# ---------------- A-09 Ledger ----------------
class Ledger(StaffView):
    staff_perm = "ledger"

    def get(self, request):
        qs = LedgerEntry.objects.select_related("account", "created_by")
        if request.query_params.get("q"):
            q = request.query_params["q"]
            qs = qs.filter(Q(account__phone__icontains=q) | Q(account__name__icontains=q))
        if request.query_params.get("kind"):
            qs = qs.filter(kind=request.query_params["kind"])
        return page(request, qs.order_by("-created_at"), lambda e: {
            "id": e.id, "account": {"id": e.account_id, "name": e.account.name, "phone": e.account.phone},
            "amount": e.amount, "kind": e.kind, "title": e.title, "comment": e.comment,
            "created_by": e.created_by.name if e.created_by else "система", "created_at": e.created_at,
            "related_entry": e.related_entry_id})

    def post(self, request):
        """Ручная операция: начисление-компенсация или сторно. Причина обязательна."""
        reason = request.data.get("reason", "").strip()
        if not reason:
            raise ApiError("validation_error", "Укажите причину", 400)
        if request.data.get("reverse_entry"):
            e = LedgerEntry.objects.filter(pk=request.data["reverse_entry"]).first()
            if not e:
                raise ApiError("not_found", "Запись не найдена", 404)
            entry = reverse_entry(e, request.user, reason)
        else:
            acc = Account.objects.filter(pk=request.data.get("account_id")).first() or \
                Account.objects.filter(phone=request.data.get("phone")).first()
            amount = int(request.data.get("amount") or 0)
            if not acc or amount == 0:
                raise ApiError("validation_error", "Укажите пользователя и сумму", 400)
            key = request.headers.get("Idempotency-Key") or f"adjust:{acc.id}:{timezone.now().timestamp()}"
            repeat = LedgerEntry.objects.filter(idempotency_key=key).exists()
            entry = post_entry(acc, amount, "COMPENSATION" if amount > 0 else "REVERSAL", key,
                               title="Начисление от Кирпичей" if amount > 0 else "Списание кирпичей",
                               created_by=request.user, comment=reason)
            if not repeat:
                # Причина — внутренняя (для аудита), пользователю её не показываем.
                if amount > 0:
                    notify(acc, "bonus_earned", f"+{amount} кирпичей", "Команда Кирпичей пополнила ваш баланс", "/rewards")
                else:
                    notify(acc, "bonus_spent", f"{amount} кирпичей", "С вашего баланса списаны кирпичи", "/rewards/history")
        audit("ledger.adjust", entry, request.user, after={"amount": entry.amount}, comment=reason, request=request)
        return Response({"id": entry.id, "amount": entry.amount, "balance": get_balance(entry.account)}, status=201)


# ---------------- A-10 Финансы ----------------
class Orders(StaffView):
    staff_perm = "finance"

    def get(self, request):
        qs = Order.objects.select_related("account", "product", "plan")
        if request.query_params.get("status"):
            qs = qs.filter(status__in=request.query_params["status"].split(","))
        if request.query_params.get("q"):
            q = request.query_params["q"]
            qs = qs.filter(Q(account__phone__icontains=q) | Q(title__icontains=q) | Q(provider_payment_id__icontains=q))
        return page(request, qs.order_by("-created_at"), lambda o: {
            "id": o.id, "title": o.title, "amount": o.amount, "currency": o.currency, "status": o.status,
            "account": {"id": o.account_id, "name": o.account.name, "phone": o.account.phone},
            "provider": o.provider, "provider_payment_id": o.provider_payment_id, "created_at": o.created_at,
            "paid_at": o.paid_at, "events": PaymentEvent.objects.filter(order=o).count()})


class OrderDetail(StaffView):
    staff_perm = "finance"

    def get(self, request, pk):
        o = Order.objects.filter(pk=pk).first()
        if not o:
            raise ApiError("not_found", "Не найдено", 404)
        return Response({"id": o.id, "title": o.title, "amount": o.amount, "status": o.status,
                         "events": [{"type": e.event_type, "valid": e.signature_valid, "payload": e.raw_payload,
                                     "at": e.created_at} for e in o.events.order_by("created_at")],
                         "refunds": [{"amount": r.amount, "reason": r.reason, "at": r.created_at,
                                      "by": r.initiated_by.name} for r in o.refunds.all()]})

    def post(self, request, pk):
        o = Order.objects.filter(pk=pk).first()
        if not o:
            raise ApiError("not_found", "Не найдено", 404)
        do_refund(o, request.data.get("amount") or o.amount, request.data.get("reason", ""), request.user)
        return Response({"status": o.status})


class Promotions(StaffView):
    staff_perm = "finance"

    def get(self, request):
        qs = Promotion.objects.select_related("listing")
        return page(request, qs.order_by("-created_at"), lambda p: {
            "id": p.id, "kind": p.kind, "listing": {"id": p.listing_id, "title": p.listing.title},
            "starts_at": p.starts_at, "ends_at": p.ends_at, "paid_with": p.paid_with,
            "active": p.ends_at > timezone.now()})


# ---------------- A-12 Рассылка ----------------
class Broadcast(StaffView):
    staff_perm = "notifications"

    def post(self, request):
        title, body = request.data.get("title", ""), request.data.get("body", "")
        if not title:
            raise ApiError("validation_error", "Заголовок обязателен", 400)
        seg = request.data.get("segment", "all")
        qs = Account.objects.filter(is_staff=False, is_blocked=False, deleted_at__isnull=True)
        if seg == "pro":
            qs = qs.filter(role_profiles__status="APPROVED").distinct()
        elif seg == "city" and request.data.get("city"):
            qs = qs.filter(city_id=request.data["city"])
        n = 0
        for a in qs.iterator():
            notify(a, "broadcast", title, body, request.data.get("deep_link", ""))
            n += 1
        audit("notification.broadcast", None, request.user, after={"segment": seg, "count": n, "title": title},
              request=request)
        return Response({"sent": n})


# ---------------- A-14 Сотрудники, A-15 Аудит ----------------
class Staff(StaffView):
    staff_perm = "*"

    def get(self, request):
        return Response([{**staff_dict(a), "last_login": a.last_login, "is_blocked": a.is_blocked}
                         for a in Account.objects.filter(is_staff=True)])

    def post(self, request):
        phone = normalize_phone(request.data.get("phone", ""))
        role = request.data.get("staff_role")
        if role not in STAFF_PERMS:
            raise ApiError("validation_error", "Выберите роль", 400)
        pwd = request.data.get("password", "")
        if len(pwd) < 8:
            raise ApiError("validation_error", "Пароль минимум 8 символов", 400)
        a, _ = Account.objects.get_or_create(phone=phone, defaults={"name": request.data.get("name", "")})
        a.is_staff, a.staff_role = True, role
        a.name = request.data.get("name") or a.name
        a.set_password(pwd)
        a.save()
        audit("staff.create", a, request.user, after={"role": role}, request=request)
        return Response(staff_dict(a), status=201)


class Audit(StaffView):
    staff_perm = "*"

    def get(self, request):
        qs = AuditEvent.objects.select_related("actor")
        for f in ("action", "entity_type", "entity_id"):
            v = request.query_params.get(f)
            if v:
                qs = qs.filter(**{f"{f}__icontains": v})
        return page(request, qs.order_by("-created_at"), lambda e: {
            "id": e.id, "action": e.action, "entity_type": e.entity_type, "entity_id": e.entity_id,
            "actor": e.actor.name or e.actor.phone if e.actor else "система", "before": e.before, "after": e.after,
            "comment": e.comment, "ip": e.ip, "created_at": e.created_at})


class Organizations(StaffView):
    staff_perm = "users"

    def get(self, request):
        qs = Organization.objects.annotate(members=Count("memberships"))
        return page(request, qs.order_by("-created_at"), lambda o: {
            "id": o.id, "type": o.type, "name": o.name, "inn": o.inn, "phone": o.phone, "members": o.members,
            "verification_status": o.verification_status, "created_at": o.created_at})
