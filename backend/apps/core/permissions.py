"""Порядок проверки доступа (раздел 5.2 ТЗ) и матрица разрешений организации (5.3)."""
from rest_framework.permissions import BasePermission

from .utils import ApiError

# Матрица по умолчанию. Значения: True / False / "own" (свои) / "team" (своя команда).
DEFAULT_ORG_MATRIX = {
    "view_all_properties": {"OWNER": True, "MANAGER": "team", "REALTOR": "own", "ASSISTANT": True, "OBSERVER": True},
    "edit_properties": {"OWNER": True, "MANAGER": True, "REALTOR": "own", "ASSISTANT": True, "OBSERVER": False},
    "publish": {"OWNER": True, "MANAGER": True, "REALTOR": "own", "ASSISTANT": False, "OBSERVER": False},
    "view_clients": {"OWNER": True, "MANAGER": "team", "REALTOR": "own", "ASSISTANT": True, "OBSERVER": False},
    "export": {"OWNER": True, "MANAGER": False, "REALTOR": False, "ASSISTANT": False, "OBSERVER": False},
    "manage_members": {"OWNER": True, "MANAGER": False, "REALTOR": False, "ASSISTANT": False, "OBSERVER": False},
    "billing": {"OWNER": True, "MANAGER": False, "REALTOR": False, "ASSISTANT": False, "OBSERVER": False},
    "sharing": {"OWNER": True, "MANAGER": True, "REALTOR": "own", "ASSISTANT": False, "OBSERVER": False},
    "audit": {"OWNER": True, "MANAGER": False, "REALTOR": False, "ASSISTANT": False, "OBSERVER": False},
}


def org_perm(membership, perm):
    """Возвращает True / 'own' / 'team' / False для членства в организации. None = личное пространство (всё можно)."""
    if membership is None:
        return True
    overrides = (membership.organization.policies or {}).get("permissions", {})
    matrix = {**DEFAULT_ORG_MATRIX.get(perm, {}), **overrides.get(perm, {})}
    return matrix.get(membership.org_role, False)


def require_org_perm(request, perm):
    value = org_perm(getattr(request, "membership", None), perm)
    if not value:
        raise ApiError("permission_denied", "Недостаточно прав в организации", 403, {"permission": perm})
    return value


class IsAuthenticatedActive(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        if user.is_blocked:
            raise ApiError("account_blocked", "Аккаунт заблокирован", 403, {"reason": user.blocked_reason})
        return True


class B2BAccess(IsAuthenticatedActive):
    """Шаги 1–3: аутентификация, одобренная роль, членство. Кладёт request.workspace и request.membership."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False  # без входа — 401, а не ошибка при поиске кабинета
        from apps.accounts.services import resolve_workspace

        resolve_workspace(request)  # бросает ApiError с кодом причины
        return True


STAFF_PERMS = {
    "SUPERADMIN": {"*"},
    "SENIOR_MODERATOR": {"moderation", "roles", "complaints", "users", "dictionaries", "content", "quests"},
    "MODERATOR": {"moderation", "roles", "complaints"},
    "FINANCE": {"finance", "ledger", "plans", "users"},
    "CONTENT": {"content", "dictionaries", "quests", "notifications"},
    "SUPPORT": {"users", "complaints"},
}


def staff_can(user, perm):
    if not (user and user.is_authenticated and user.is_staff):
        return False
    perms = STAFF_PERMS.get(user.staff_role or "", set())
    return "*" in perms or perm in perms


class StaffPermission(BasePermission):
    """Права сотрудников админки. Вьюха задаёт staff_perm."""

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.is_staff):
            raise ApiError("staff_required", "Только для сотрудников платформы", 403)
        perm = getattr(view, "staff_perm", None)
        if perm and not staff_can(user, perm):
            raise ApiError("permission_denied", "Нет права: " + perm, 403, {"permission": perm})
        return True
