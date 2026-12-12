import base64
import mimetypes
import re
from contextlib import closing
from io import BytesIO
from pathlib import Path
from threading import Lock
from urllib.parse import unquote
from uuid import uuid4

import pypdfium2 as pdfium

from django.db import transaction
from django.db.models import Count, OuterRef, Q, Subquery
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.pagination import CursorPagination
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.response import Response

from apps.accounts.models import Membership
from apps.core.media_serve import serve_file
from apps.core.permissions import IsAuthenticatedActive
from apps.core.utils import ApiError, abs_url, notify
from apps.crm.models import RealtorRequest
from apps.crm.services import lead_from_contact_event

from .models import ChatMessage, Conversation, Listing, ListingCoauthor, Reel
from .serializers import media_url


class MessagePage(CursorPagination):
    page_size = 50
    ordering = ("-created_at", "-id")


class MessageInput(serializers.Serializer):
    client_id = serializers.UUIDField(required=False)
    text = serializers.CharField(required=False, allow_blank=True, max_length=4000)
    attachment = serializers.FileField(required=False)
    consent = serializers.BooleanField(required=False, default=False)

    def validate_attachment(self, value):
        if value.size > 25 * 1024 * 1024:
            raise serializers.ValidationError("Максимальный размер файла — 25 МБ.")
        return value

    def validate(self, data):
        if not data.get("text") and not data.get("attachment"):
            raise serializers.ValidationError("Добавьте текст или вложение.")
        return data


def conversations_for(user):
    return Conversation.objects.filter(Q(buyer=user) | Q(seller=user)).select_related("listing", "buyer", "seller", "realtor_request__chosen_pro")


def match_is_active(match, seller_id):
    return bool(match.status == "CHOSEN" and match.chosen_pro and match.chosen_pro.account_id == seller_id)


def conversation_data(conversation, request):
    listing = conversation.listing
    peer = conversation.seller if conversation.buyer_id == request.user.id else conversation.buyer
    photo = getattr(peer, "avatar", None)
    match = conversation.realtor_request
    pro_id = listing.author_pro_id if listing and peer.id == listing.author_id else None
    if match and match.chosen_pro and match.chosen_pro.account_id == peer.id:
        pro_id = match.chosen_pro_id
    return {
        "id": conversation.id,
        "peer": {
            "name": peer.name or "Пользователь", "photo": abs_url(request, photo.url) if photo else None,
            "pro_id": pro_id,
        },
        "subject": "Подбор риелтора" if match else "Чат по объявлению",
        "can_send": not match or match_is_active(match, conversation.seller_id),
        "listing": {
            "id": listing.id, "title": listing.title, "price": listing.price, "currency": listing.currency,
            "rooms": listing.rooms, "area": listing.area, "floor": listing.floor, "floors_total": listing.floors_total,
            "category_code": listing.category.code if listing.category_id else None,
            "category_label": (listing.category.names or {}).get("ru", "") if listing.category_id else "",
            "district_name": listing.district.name() if listing.district_id else None,
            "photo": next((media_url(request, item)["url"] for item in listing.public_media if item.get("kind") == "photo"), None),
        } if listing else None,
        "can_share_contact": listing is not None and conversation.buyer_id == request.user.id and not conversation.lead_id and listing.author_pro_id is not None,
        "updated_at": conversation.last_message_at,
        "unread_count": getattr(conversation, "unread_count", 0),
        "last_message": _preview(getattr(conversation, "last_text", None), getattr(conversation, "last_kind", None)),
    }


def _preview(text, kind):
    if text:
        return text[:140]
    return {"image": "Фото", "video": "Видео", "audio": "Голосовое сообщение", "file": "Файл"}.get(kind or "", "")


def display_filename(name):
    if re.search(r"%[c-fC-F][0-9a-fA-F]%[89a-bA-B][0-9a-fA-F]", name):
        try:
            name = unquote(name, errors="strict")
        except UnicodeDecodeError:
            pass
    return re.sub(r"[\x00-\x1f\x7f]", "", name.replace("\\", "/").rsplit("/", 1)[-1])


def message_data(message, request):
    return {
        "id": message.id, "mine": message.sender_id == request.user.id, "text": message.text,
        "kind": message.kind, "filename": display_filename(message.filename), "mime_type": message.mime_type,
        "created_at": message.created_at, "read_at": message.read_at,
        "attachment": f"/api/v1/chat/{message.conversation_id}/attachments/{message.id}/" if message.attachment else None,
    }


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def inbox(request):
    conversations = conversations_for(request.user).filter(last_message_at__isnull=False)
    listing_id = request.query_params.get("listing")
    if listing_id:
        listing_id = serializers.UUIDField().run_validation(listing_id)
        conversations = conversations.filter(listing_id=listing_id, seller=request.user)
    last = ChatMessage.objects.filter(conversation=OuterRef("pk")).order_by("-created_at")
    conversations = conversations.annotate(unread_count=Count(
        "messages", filter=Q(messages__read_at__isnull=True) & ~Q(messages__sender=request.user),
    ), last_text=Subquery(last.values("text")[:1]), last_kind=Subquery(last.values("kind")[:1]))
    conversations = conversations.select_related("listing__category", "listing__district")
    return Response([conversation_data(item, request) for item in conversations.order_by("-last_message_at")[:100]])


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def chat_unread(request):
    incoming = ChatMessage.objects.filter(
        Q(conversation__buyer=request.user) | Q(conversation__seller=request.user),
    ).exclude(sender=request.user)
    latest = incoming.order_by("-created_at", "-id").values("id", "conversation_id", "created_at", "read_at").first()
    return Response({"count": incoming.filter(read_at__isnull=True).count(), "latest": latest})


@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def start_chat(request, pk):
    listing = get_object_or_404(Listing, pk=pk, status="PUBLISHED")
    if listing.author.is_blocked or not listing.author.is_active:
        raise ApiError("author_unavailable", "Автор недоступен", 422)
    if listing.author_id == request.user.id:
        raise ApiError("own_listing", "Это ваше объявление", 422)
    origin = "CATALOG"
    reel = request.data.get("reel")
    if reel:
        try:
            reel_id = serializers.UUIDField().run_validation(reel)
        except serializers.ValidationError:
            reel_id = None
        if reel_id and Reel.objects.filter(pk=reel_id, listing=listing, status="PUBLISHED").exists():
            origin = "REELS"
    conversation, _ = Conversation.objects.get_or_create(
        listing=listing, buyer=request.user, seller=listing.author, defaults={"origin": origin},
    )
    return Response(conversation_data(conversation, request))


@api_view(["GET", "POST"])
@parser_classes([JSONParser, MultiPartParser])
@permission_classes([IsAuthenticatedActive])
def chat_messages(request, pk):
    conversation = get_object_or_404(conversations_for(request.user), pk=pk)
    if request.method == "GET":
        page = MessagePage()
        items = page.paginate_queryset(conversation.messages.all(), request)
        response = page.get_paginated_response([message_data(item, request) for item in items])
        response.data["conversation"] = conversation_data(conversation, request)
        return response

    peer = conversation.seller if conversation.buyer_id == request.user.id else conversation.buyer
    if peer.is_blocked or not peer.is_active:
        raise ApiError("recipient_unavailable", "Собеседник недоступен", 422)
    payload = MessageInput(data=request.data)
    payload.is_valid(raise_exception=True)
    data = payload.validated_data
    upload = data.get("attachment")
    client_id = data.get("client_id")
    message = ChatMessage(conversation=conversation, sender=request.user, text=data.get("text", ""),
                          client_id=client_id)
    if upload:
        filename = Path(upload.name).name[:180]
        mime = mimetypes.guess_type(filename)[0] or "application/octet-stream"
        media = {
            "image/jpeg": "image", "image/png": "image", "image/webp": "image", "image/heic": "image",
            "video/mp4": "video", "video/quicktime": "video", "video/webm": "video",
            "audio/mp4": "audio", "audio/mpeg": "audio", "audio/wav": "audio", "audio/webm": "audio",
        }
        if Path(filename).suffix.lower() == ".m4a":
            mime = "audio/mp4"
        if mime == "video/webm" and upload.content_type == "audio/webm":
            mime = "audio/webm"
        message.kind = media.get(mime, "file")
        message.filename = filename
        message.mime_type = mime if message.kind != "file" else "application/octet-stream"

    try:
        with transaction.atomic():
            if conversation.realtor_request_id:
                match = RealtorRequest.objects.select_for_update().get(pk=conversation.realtor_request_id)
                if not match_is_active(match, conversation.seller_id):
                    raise ApiError("chat_closed", "Переписка по этой заявке завершена", 422)
            conversation = Conversation.objects.select_for_update().get(pk=pk)
            message.conversation = conversation
            if client_id:
                previous = conversation.messages.filter(sender=request.user, client_id=client_id).first()
                if previous:
                    return Response(message_data(previous, request), status=201)
            if upload:
                message.attachment.save(uuid4().hex, upload, save=False)
            if (data["consent"] and conversation.buyer_id == request.user.id
                    and not conversation.lead_id and conversation.listing_id and conversation.listing.author_pro_id):
                kind = "reels_click" if conversation.origin == "REELS" else "chat_message"
                conversation.lead = lead_from_contact_event(conversation.listing, request.user, kind)
            message.save()
            conversation.last_message_at = message.created_at
            conversation.save(update_fields=["lead", "last_message_at", "updated_at"])
    except Exception:
        if message.attachment:
            message.attachment.delete(save=False)
        raise
    recipient = conversation.seller if request.user.id == conversation.buyer_id else conversation.buyer
    notify(recipient, "chat_message", "Новое сообщение", deep_link=f"/messages/{conversation.id}")
    return Response(message_data(message, request), status=201)


@api_view(["POST"])
@permission_classes([IsAuthenticatedActive])
def mark_chat_read(request, pk):
    conversation = get_object_or_404(conversations_for(request.user), pk=pk)
    message_id = serializers.UUIDField().run_validation(request.data.get("message_id"))
    incoming = conversation.messages.exclude(sender=request.user)
    latest = get_object_or_404(incoming, pk=message_id)
    incoming.filter(read_at__isnull=True).filter(
        Q(created_at__lt=latest.created_at) | Q(created_at=latest.created_at, pk__lte=latest.pk),
    ).update(read_at=timezone.now())
    return Response(status=204)


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def chat_attachment(request, pk, message_id):
    conversation = get_object_or_404(conversations_for(request.user), pk=pk)
    message = get_object_or_404(conversation.messages.exclude(attachment=""), pk=message_id)
    try:
        attachment = message.attachment.open("rb")
    except FileNotFoundError as error:
        raise ApiError("not_found", "Вложение не найдено", 404) from error
    response = serve_file(request, attachment, attachment.size, message.mime_type,
                          filename=display_filename(message.filename), as_attachment=message.kind == "file")
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


# PDFium requires serialized access within each worker process.
pdf_render_lock = Lock()


@api_view(["GET"])
@permission_classes([IsAuthenticatedActive])
def chat_pdf_preview(request, pk, message_id, page_number):
    conversation = get_object_or_404(conversations_for(request.user), pk=pk)
    message = get_object_or_404(conversation.messages.exclude(attachment=""), pk=message_id, kind="file")
    if not message.filename.lower().endswith(".pdf"):
        raise ApiError("preview_unsupported", "Предпросмотр доступен для PDF", 415)
    try:
        with message.attachment.open("rb") as attachment, pdf_render_lock:
            with pdfium.PdfDocument(attachment) as document:
                page_count = len(document)
                if not 1 <= page_number <= page_count:
                    raise ApiError("page_not_found", "Страница не найдена", 404)
                with closing(document[page_number - 1]) as page:
                    scale = min(3, 1800 / max(page.get_size()))
                    with closing(page.render(scale=scale)) as bitmap:
                        buffer = BytesIO()
                        bitmap.to_pil().convert("RGB").save(buffer, format="JPEG", quality=88)
    except FileNotFoundError as error:
        raise ApiError("not_found", "Вложение не найдено", 404) from error
    except (pdfium.PdfiumError, ValueError, ZeroDivisionError) as error:
        raise ApiError("preview_failed", "Не удалось прочитать PDF", 422) from error
    return Response(
        {"image": base64.b64encode(buffer.getvalue()).decode("ascii"), "page_count": page_count},
        headers={"Cache-Control": "private, no-store"},
    )


def active_coauthors(listing):
    return listing.coauthors.filter(membership__status="ACTIVE", membership__account__is_active=True, membership__account__is_blocked=False).select_related(
        "membership__account",
    )


@api_view(["GET", "PUT"])
@permission_classes([IsAuthenticatedActive])
def listing_coauthors(request, pk):
    listing = get_object_or_404(Listing.objects.select_related("property__workspace"), pk=pk, author=request.user)
    organization_id = listing.property.workspace.organization_id
    candidates = Membership.objects.none()
    if organization_id:
        candidates = Membership.objects.filter(organization_id=organization_id, status="ACTIVE",
                                               account__is_active=True, account__is_blocked=False, org_role__in=["OWNER", "MANAGER", "REALTOR"]
                                               ).exclude(account=request.user).select_related("account")
    if request.method == "PUT":
        field = serializers.ListField(child=serializers.UUIDField(), max_length=20)
        ids = set(field.run_validation(request.data.get("memberships")))
        selected = list(candidates.filter(pk__in=ids))
        if len(selected) != len(ids):
            raise ApiError("invalid_coauthors", "Выберите действующих участников команды", 400)
        with transaction.atomic():
            Listing.objects.select_for_update().get(pk=listing.pk)
            listing.coauthors.exclude(membership_id__in=ids).delete()
            ListingCoauthor.objects.bulk_create(
                [ListingCoauthor(listing=listing, membership=member) for member in selected], ignore_conflicts=True,
            )
    return Response({
        "selected": list(active_coauthors(listing).values_list("membership_id", flat=True)),
        "candidates": [{"id": item.id, "name": item.account.name} for item in candidates],
    })
