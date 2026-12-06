"""Проверка SMS-шлюза на сервере: python manage.py send_test_sms +996XXXXXXXXX"""
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from apps.accounts.services import SmsProvider, normalize_phone
from apps.core.utils import ApiError, mask_phone


class Command(BaseCommand):
    help = "Отправляет тестовое SMS через настроенный провайдер (SMS_PROVIDER)"

    def add_arguments(self, parser):
        parser.add_argument("phone")

    def handle(self, phone, **opts):
        phone = normalize_phone(phone)
        self.stdout.write(f"Провайдер: {settings.SMS_PROVIDER}, отправитель: {settings.SMS_NIKITA_SENDER or '—'}")
        if settings.SMS_PROVIDER == "fake":
            raise CommandError("SMS_PROVIDER=fake — реальная отправка выключена. Задайте SMS_PROVIDER=nikita или nikita_otp в .env")
        try:
            if settings.SMS_PROVIDER == "nikita_otp":
                SmsProvider.send_otp(phone)
            else:
                SmsProvider.send(phone, "Кирпичи: тестовое сообщение. SMS-шлюз подключён.")
        except ApiError as e:
            raise CommandError(f"Шлюз не принял сообщение: {e.message}. Проверьте настройки Nikita")
        self.stdout.write(self.style.SUCCESS(f"Отправлено на {mask_phone(phone)}"))
