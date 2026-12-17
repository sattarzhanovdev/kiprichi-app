"""Настройки backend «Кирпичи».

Dev по умолчанию: SQLite, фейковые SMS (код 0000) и фейковый платёжный провайдер.
Prod: DATABASE_URL на PostgreSQL, реальные адаптеры через переменные окружения.
"""
import os
from datetime import timedelta
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "dev-insecure-kirpichi-secret-change-me")
DEBUG = os.environ.get("DJANGO_DEBUG", "1") == "1"
ALLOWED_HOSTS = os.environ.get("DJANGO_ALLOWED_HOSTS", "*").split(",")

# Базовый адрес API, который видят клиенты (нужен для ссылок на медиа и страницу оплаты).
PUBLIC_BASE_URL = os.environ.get("PUBLIC_BASE_URL", "http://localhost:8010")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "django_filters",
    "corsheaders",
    "drf_spectacular",
    "apps.core",
    "apps.accounts",
    "apps.listings",
    "apps.crm",
    "apps.billing",
    "apps.rewards",
    "apps.exchange",
    "apps.adminapi",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ]
        },
    }
]
WSGI_APPLICATION = "config.wsgi.application"

if os.environ.get("POSTGRES_DB"):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": os.environ["POSTGRES_DB"],
            "USER": os.environ.get("POSTGRES_USER", "postgres"),
            "PASSWORD": os.environ.get("POSTGRES_PASSWORD", ""),
            "HOST": os.environ.get("POSTGRES_HOST", "localhost"),
            "PORT": os.environ.get("POSTGRES_PORT", "5432"),
        }
    }
else:
    DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": BASE_DIR / "db.sqlite3"}}

AUTH_USER_MODEL = "accounts.Account"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

LANGUAGE_CODE = "ru"
TIME_ZONE = "Asia/Bishkek"
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = Path(os.environ.get("MEDIA_ROOT", BASE_DIR / "media"))

if os.environ.get("DJANGO_BEHIND_HTTPS_PROXY") == "1":
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
DATA_UPLOAD_MAX_MEMORY_SIZE = 200 * 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = 20 * 1024 * 1024

CORS_ALLOW_ALL_ORIGINS = True
CORS_ALLOW_HEADERS = [
    "accept", "authorization", "content-type", "accept-language", "x-device-id",
    "x-app-version", "x-workspace-id", "idempotency-key",
]

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework_simplejwt.authentication.JWTAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticatedOrReadOnly"],
    "DEFAULT_PAGINATION_CLASS": "apps.core.pagination.CursorPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_FILTER_BACKENDS": ["django_filters.rest_framework.DjangoFilterBackend"],
    "EXCEPTION_HANDLER": "apps.core.exceptions.api_exception_handler",
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_THROTTLE_RATES": {"search": "60/min", "otp_ip": "20/hour"},
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=int(os.environ.get("JWT_ACCESS_MIN", "15"))),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=30),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "USER_ID_FIELD": "id",
    "AUTH_HEADER_TYPES": ("Bearer",),
}

SPECTACULAR_SETTINGS = {
    "TITLE": "Кирпичи API",
    "VERSION": "1.0.0",
    "DESCRIPTION": "REST API платформы недвижимости «Кирпичи»",
    "SERVE_INCLUDE_SCHEMA": False,
}

# Адаптеры интеграций (раздел 12 ТЗ). fake — для dev/stage.
SMS_PROVIDER = os.environ.get("SMS_PROVIDER", "fake")
OTP_FAKE_CODE = os.environ.get("OTP_FAKE_CODE", "0000")  # работает только при SMS_PROVIDER=fake
OTP_LENGTH = 4
# Номера с фиксированным кодом OTP_FAKE_CODE в prod (через запятую, E.164): для ревью App Store/Google Play.
OTP_TEST_PHONES = {p.strip() for p in os.environ.get("OTP_TEST_PHONES", "").split(",") if p.strip()}
# ВРЕМЕННО для тестов: код OTP_FAKE_CODE для всех номеров, SMS не отправляются. В проде выключить!
OTP_FIXED_FOR_ALL = os.environ.get("OTP_FIXED_FOR_ALL", "") == "1"
OTP_TTL_SECONDS = 300
# Яндекс: Геокодер (поиск адреса, координаты, адрес по точке) и Геосаджест (подсказки при вводе).
YANDEX_GEOCODER_API_KEY = os.environ.get("YANDEX_GEOCODER_API_KEY", "")
YANDEX_SUGGEST_API_KEY = os.environ.get("YANDEX_SUGGEST_API_KEY", "")
# Ключ «JavaScript API и HTTP Геокодер» для карт в админке (ключ геокодера для JS API не подходит).
YANDEX_MAPS_API_KEY = os.environ.get("YANDEX_MAPS_API_KEY", "")
# Адаптер геокодинга: yandex при наличии ключа, иначе nominatim (OpenStreetMap).
GEOCODER = os.environ.get("GEOCODER") or ("yandex" if YANDEX_GEOCODER_API_KEY else "nominatim")
PAYMENT_PROVIDER = os.environ.get("PAYMENT_PROVIDER", "fake")
PAYMENT_WEBHOOK_SECRET = os.environ.get("PAYMENT_WEBHOOK_SECRET", "fake-webhook-secret")
# Finik: оплата пополнения «кирпичей». Без приватного ключа не включается.
FINIK_ACCOUNT_ID = os.environ.get("FINIK_ACCOUNT_ID", "")
FINIK_API_KEY = os.environ.get("FINIK_API_KEY", "")
FINIK_BETA = os.environ.get("FINIK_BETA", "0") == "1"
FINIK_TIMEOUT_SECONDS = int(os.environ.get("FINIK_TIMEOUT_SECONDS") or 15)
# PEM одной строкой: переносы записаны как \\n.
FINIK_PRIVATE_KEY = os.environ.get("FINIK_PRIVATE_KEY", "").replace("\\n", "\n")
EXPO_PUSH_ENABLED = os.environ.get("EXPO_PUSH_ENABLED", "0") == "1"

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "handlers": {"console": {"class": "logging.StreamHandler"}},
    "loggers": {"kirpichi": {"handlers": ["console"], "level": "INFO"}},
}

# Separate from MEDIA_ROOT, which is served publicly.
CHAT_MEDIA_ROOT = os.environ.get("CHAT_MEDIA_ROOT", BASE_DIR / "private_chat_media")

ADMIN_TEST_OTP_CODE = os.environ.get("ADMIN_TEST_OTP_CODE", "")

SMS_NIKITA_LOGIN = os.environ.get("SMS_NIKITA_LOGIN", "")
SMS_NIKITA_PASSWORD = os.environ.get("SMS_NIKITA_PASSWORD", "")
SMS_NIKITA_SENDER = os.environ.get("SMS_NIKITA_SENDER", "")
SMS_NIKITA_OTP_API_KEY = os.environ.get("SMS_NIKITA_OTP_API_KEY", "")

CHATFLOW_API_TOKEN = os.environ.get("CHATFLOW_API_TOKEN", "")
CHATFLOW_INSTANCE_ID = os.environ.get("CHATFLOW_INSTANCE_ID", "")
