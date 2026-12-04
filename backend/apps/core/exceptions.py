from django.core.exceptions import PermissionDenied, ValidationError as DjangoValidationError
from django.http import Http404
from rest_framework import exceptions
from rest_framework.views import exception_handler

from .utils import ApiError

CODES = {
    400: "validation_error",
    401: "not_authenticated",
    403: "permission_denied",
    404: "not_found",
    405: "method_not_allowed",
    409: "conflict",
    429: "throttled",
}


def api_exception_handler(exc, context):
    """Единый формат ошибок (раздел 9.1 ТЗ)."""
    if isinstance(exc, ApiError):
        from rest_framework.response import Response

        return Response({"error": {"code": exc.code, "message": exc.message, "details": exc.details}},
                        status=exc.status_code)
    if isinstance(exc, DjangoValidationError):
        exc = exceptions.ValidationError(exc.message_dict if hasattr(exc, "message_dict") else exc.messages)
    if isinstance(exc, Http404):
        exc = exceptions.NotFound()
    if isinstance(exc, PermissionDenied):
        exc = exceptions.PermissionDenied()

    response = exception_handler(exc, context)
    if response is None:
        return None
    code = CODES.get(response.status_code, "error")
    fields = None
    message = ""
    data = response.data
    if isinstance(exc, exceptions.ValidationError):
        fields = data if isinstance(data, dict) else {"non_field_errors": data}
        first = next(iter(fields.values()), [""]) if fields else [""]
        message = str(first[0] if isinstance(first, list) and first else first)
    elif isinstance(data, dict):
        message = str(data.get("detail", ""))
        if getattr(exc, "default_code", None) == "token_not_valid":
            code = "token_not_valid"
    body = {"error": {"code": code, "message": message or "Ошибка", "details": {}}}
    if fields:
        body["error"]["fields"] = fields
    response.data = body
    return response
