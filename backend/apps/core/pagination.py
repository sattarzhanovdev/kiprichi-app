import base64

from rest_framework.pagination import BasePagination
from rest_framework.response import Response


class CursorPagination(BasePagination):
    """Курсорная пагинация в формате ТЗ: {results, next, previous}.

    Курсор — непрозрачная строка (смещение в base64), работает с любой сортировкой.
    """

    page_size = 20
    max_page_size = 50

    def _decode(self, cursor):
        try:
            return max(0, int(base64.urlsafe_b64decode(cursor.encode()).decode()))
        except Exception:
            return 0

    def _encode(self, offset):
        return base64.urlsafe_b64encode(str(offset).encode()).decode()

    def paginate_queryset(self, queryset, request, view=None):
        try:
            self.limit = min(int(request.query_params.get("page_size", self.page_size)), self.max_page_size)
        except ValueError:
            self.limit = self.page_size
        self.offset = self._decode(request.query_params.get("cursor", "")) if request.query_params.get("cursor") else 0
        items = list(queryset[self.offset: self.offset + self.limit + 1])
        self.has_next = len(items) > self.limit
        return items[: self.limit]

    def get_paginated_response(self, data):
        return Response({
            "results": data,
            "next": self._encode(self.offset + self.limit) if self.has_next else None,
            "previous": self._encode(max(0, self.offset - self.limit)) if self.offset > 0 else None,
        })

    def get_paginated_response_schema(self, schema):
        return {"type": "object", "properties": {
            "results": schema, "next": {"type": "string", "nullable": True},
            "previous": {"type": "string", "nullable": True}}}
