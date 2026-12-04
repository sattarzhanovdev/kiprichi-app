"""Резервная Django-админка (основная — Next.js в /admin). Регистрирует все модели проекта."""
from django.apps import apps
from django.contrib import admin

for model in apps.get_models():
    if model._meta.app_label in {"core", "accounts", "listings", "crm", "billing", "rewards"}:
        try:
            admin.site.register(model)
        except admin.sites.AlreadyRegistered:
            pass
