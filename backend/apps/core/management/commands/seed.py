"""Демо-данные: python manage.py seed [--reset]."""
import random
from datetime import datetime, timedelta
from decimal import Decimal

from django.core.files.base import ContentFile
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import Account, Membership, Organization, RoleDocument, RoleProfile, Workspace
from apps.billing.models import Plan, Product, Subscription
from apps.core.models import (AttributeDefinition, AttributeOption, Category, City, ConfigKey, ContentBlock, Dictionary,
                              District, Notification)
from apps.crm.models import Activity, Contact, Lead, Task
from apps.listings.models import (Building, Complex, Favorite, Layout, Listing, ListingEvent, Media, PriceHistory,
                                  Property, Reel)
from apps.listings.services import apply_snapshot, approve_listing, auto_flags
from apps.rewards.models import Quest, QuestProgress, RewardItem
from apps.rewards.services import post_entry

from . import _images as gen


def n(ru, en=None, ky=None):
    return {"ru": ru, "en": en or ru, "ky": ky or ru}


class Command(BaseCommand):
    help = "Заполняет базу демо-данными «Кирпичи»"

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Пересоздать БД (flush)")

    def handle(self, *args, **opts):
        if opts["reset"]:
            call_command("flush", "--noinput")
        if Account.objects.filter(phone="+996700123456").exists():
            self.stdout.write(self.style.WARNING("Данные уже есть. Используйте --reset"))
            return
        random.seed(42)
        with transaction.atomic():
            self.config()
            self.geo()
            self.dicts()
            self.billing()
            self.rewards()
            self.people()
            self.complexes()
            self.listings()
            self.crm()
            self.extras()
        call_command("demo_media")
        self.stdout.write(self.style.SUCCESS("Готово. Логины — см. README.md"))

    # ------------------------------------------------------------------
    def config(self):
        for k, v, d in [
            ("usd_kgs_rate", 87.5, "Курс USD→KGS для пересчёта цен"),
            ("private_free_listings", 2, "Бесплатных публикаций у частника"),
            ("pro_free_listings", 3, "Бесплатных публикаций у риелтора без тарифа"),
            ("listing_ttl_days", 30, "Срок публикации, дней"),
            ("significant_price_change_pct", 10, "Порог существенной правки цены, %"),
            ("min_listing_photos", 1, "Минимум фото для публикации"),
            ("min_app_version", "1.0.0", "Минимальная версия приложения"),
            ("latest_app_version", "1.0.0", "Актуальная версия приложения"),
            ("maintenance", {"enabled": False, "message": "Идут технические работы"}, "Режим техработ"),
            ("media_limits", {"photos_max": 30, "video_max_sec": 60, "photo_max_mb": 15, "video_max_mb": 200}, "Лимиты медиа"),
            ("referral_rewards", {"referrer": 200, "referee": 100}, "Награды реферальной программы"),
            ("show_phone_to_guest", False, "Показывать номер гостю без входа"),
            ("consent_version", "1.0", "Версия пользовательских документов"),
            ("support_phone", "+996 555 000 000", "Телефон поддержки"),
            ("features", {"reels": True, "map": True, "realtor_request": True}, "Feature flags"),
        ]:
            ConfigKey.objects.create(key=k, value=v, description=d, critical=k in ("usd_kgs_rate", "maintenance"))
        for i, (code, t, b) in enumerate([
            ("search", "Тысячи объектов в одном месте", "Квартиры, дома, участки и новостройки Бишкека и Оша"),
            ("reels", "Смотрите квартиры в Reels", "Короткие видео от риелторов и собственников"),
            ("bricks", "Получайте «кирпичи»", "Бонусы за действия — тратьте на продвижение и аналитику"),
        ]):
            ContentBlock.objects.create(kind="ONBOARDING", code=code, title=n(t), body=n(b), sort=i,
                                        payload={"icon": ["search", "play", "gift"][i]})
        for i, (code, t) in enumerate([("reels", "Reels рядом с вами"), ("new", "Новые объекты"),
                                       ("complexes", "Новостройки"), ("realtor_banner", "Персональный риелтор"),
                                       ("quests_banner", "Получите кирпичи")]):
            ContentBlock.objects.create(kind="HOME_BLOCK", code=code, title=n(t), sort=i)
        ContentBlock.objects.create(kind="LEGAL", code="terms", title=n("Пользовательское соглашение"),
                                    body=n("Текст пользовательского соглашения «Кирпичи». Версия 1.0."), version="1.0")
        ContentBlock.objects.create(kind="LEGAL", code="privacy", title=n("Политика конфиденциальности"),
                                    body=n("Мы обрабатываем персональные данные в соответствии с законодательством КР."),
                                    version="1.0")
        for i, (q, a) in enumerate([("Что такое кирпичи?", "Внутренние бонусы платформы. Не деньги, не выводятся."),
                                    ("Как стать риелтором?", "Профиль → Подключить профессиональную роль.")]):
            ContentBlock.objects.create(kind="FAQ", code=f"faq{i}", title=n(q), body=n(a), sort=i)

    def geo(self):
        self.bishkek = City.objects.create(name_ru="Бишкек", name_ky="Бишкек", name_en="Bishkek", slug="bishkek",
                                           lat=42.8746, lng=74.5698, sort=0)
        self.osh = City.objects.create(name_ru="Ош", name_ky="Ош", name_en="Osh", slug="osh", lat=40.5283,
                                       lng=72.7985, sort=1)
        City.objects.create(name_ru="Каракол", name_en="Karakol", slug="karakol", lat=42.4907, lng=78.3936, sort=2)
        self.d = {}
        for i, (name, slug, lat, lng) in enumerate([("Октябрьский", "oktyabrsky", 42.848, 74.62),
                                                    ("Свердловский", "sverdlovsky", 42.875, 74.63),
                                                    ("Первомайский", "pervomaysky", 42.880, 74.58),
                                                    ("Ленинский", "leninsky", 42.860, 74.55)]):
            self.d[slug] = District.objects.create(city=self.bishkek, name_ru=name, name_en=name, slug=slug,
                                                   lat=lat, lng=lng, sort=i)
        for i, (name, slug) in enumerate([("Центр", "center"), ("Черёмушки", "cheremushki")]):
            District.objects.create(city=self.osh, name_ru=name, slug=slug, lat=40.53, lng=72.80, sort=i)

    def dicts(self):
        self.cats = {}
        for i, (code, ru, deals, icon) in enumerate([
            ("apartment", "Квартиры", ["SALE", "RENT"], "building"), ("house", "Дома и участки", ["SALE", "RENT"], "home"),
            ("commercial", "Коммерческая", ["SALE", "RENT"], "store"), ("new_building", "Новостройки", ["SALE"], "crane"),
            ("room", "Комнаты", ["SALE", "RENT"], "door"), ("land", "Участки", ["SALE"], "map")]):
            self.cats[code] = Category.objects.create(code=code, names=n(ru), deal_types=deals, icon=icon, sort=i)

        BT = [("brick", "Кирпич"), ("panel", "Панель"), ("monolith", "Монолит"), ("block", "Блочный")]
        RN = [("euro", "Евроремонт"), ("good", "Хороший"), ("pso", "ПСО"), ("needs", "Требует ремонта")]
        HEAT = [("central", "Центральное"), ("gas", "Газовое"), ("electric", "Электрическое"), ("autonomous", "Автономное")]
        DOCS = [("red_book", "Красная книга"), ("tech", "Техпаспорт"), ("ddu", "ДДУ")]

        def attr(cat, code, ru, typ, sort, unit="", req=False, filt=False, key=False, opts=None, public=True, val=None):
            a = AttributeDefinition.objects.create(category=self.cats[cat], code=code, names=n(ru), type=typ, unit=unit,
                                                   required=req, filterable=filt, key=key, sort=sort, public=public,
                                                   validation=val or {})
            for j, (oc, on) in enumerate(opts or []):
                AttributeOption.objects.create(attribute=a, code=oc, names=n(on), sort=j)

        for cat in ("apartment", "new_building"):
            attr(cat, "rooms", "Комнат", "int", 0, req=True, filt=True, key=True, val={"min": 1, "max": 10})
            attr(cat, "area_total", "Общая площадь", "decimal", 1, "м²", req=True, filt=True, key=True, val={"min": 8, "max": 1000})
            attr(cat, "area_living", "Жилая площадь", "decimal", 2, "м²")
            attr(cat, "area_kitchen", "Площадь кухни", "decimal", 3, "м²")
            attr(cat, "floor", "Этаж", "int", 4, req=True, filt=True, key=True, val={"min": -1, "max": 60})
            attr(cat, "floors_total", "Этажей в доме", "int", 5, req=True, filt=True, val={"min": 1, "max": 60})
            attr(cat, "building_type", "Тип дома", "enum", 6, filt=True, key=True, opts=BT)
            attr(cat, "renovation", "Ремонт", "enum", 7, filt=True, opts=RN if cat == "apartment" else
                 [("pso", "ПСО"), ("whitebox", "White box"), ("turnkey", "Под ключ")])
            attr(cat, "year_built", "Год постройки", "int", 8, val={"min": 1900, "max": 2035})
            attr(cat, "heating", "Отопление", "enum", 9, opts=HEAT)
            attr(cat, "bathroom", "Санузел", "enum", 10, opts=[("separate", "Раздельный"), ("combined", "Совмещённый"),
                                                                ("two", "Два и более")])
            attr(cat, "balcony", "Балкон", "bool", 11)
            attr(cat, "furniture", "Мебель", "bool", 12)
            attr(cat, "parking", "Парковка", "bool", 13)
            attr(cat, "documents", "Документы", "enum", 14, opts=DOCS)
        attr("house", "area_total", "Площадь дома", "decimal", 0, "м²", req=True, filt=True, key=True)
        attr("house", "land_area", "Площадь участка", "decimal", 1, "сот.", filt=True, key=True)
        attr("house", "rooms", "Комнат", "int", 2, filt=True)
        attr("house", "floors_total", "Этажей", "int", 3)
        attr("house", "building_type", "Материал", "enum", 4, opts=BT, key=True)
        attr("house", "renovation", "Ремонт", "enum", 5, opts=RN)
        attr("house", "year_built", "Год постройки", "int", 6)
        attr("house", "heating", "Отопление", "enum", 7, opts=HEAT)
        attr("house", "water", "Вода", "bool", 8)
        attr("house", "sewer", "Канализация", "bool", 9)
        attr("land", "land_area", "Площадь", "decimal", 0, "сот.", req=True, filt=True, key=True)
        attr("land", "purpose", "Назначение", "enum", 1, filt=True, opts=[("izhs", "ИЖС"), ("commercial", "Коммерческое"),
                                                                       ("agro", "Сельхоз")])
        attr("land", "communications", "Коммуникации", "multienum", 2,
             opts=[("electricity", "Электричество"), ("gas", "Газ"), ("water", "Вода")])
        attr("commercial", "area_total", "Площадь", "decimal", 0, "м²", req=True, filt=True, key=True)
        attr("commercial", "floor", "Этаж", "int", 1)
        attr("commercial", "purpose", "Назначение", "enum", 2, filt=True,
             opts=[("office", "Офис"), ("retail", "Торговое"), ("warehouse", "Склад"), ("cafe", "Общепит")])
        attr("commercial", "separate_entrance", "Отдельный вход", "bool", 3)
        attr("room", "area_total", "Площадь комнаты", "decimal", 0, "м²", req=True, key=True)
        attr("room", "floor", "Этаж", "int", 1, key=True)
        attr("room", "floors_total", "Этажей в доме", "int", 2)
        attr("room", "rooms_in_flat", "Комнат в квартире", "int", 3)

        for kind, items in {
            "complaint_reason": [("fake", "Объект не существует"), ("sold", "Уже продано / сдано"),
                                 ("wrong_price", "Неверная цена"), ("wrong_photos", "Чужие или неверные фото"),
                                 ("fraud", "Мошенничество"), ("agent_as_owner", "Риелтор выдаёт себя за собственника"),
                                 ("other", "Другое")],
            "reject_reason": [("bad_photos", "Плохие или чужие фото"), ("contacts_in_text", "Контакты в описании"),
                              ("wrong_category", "Неверная категория"), ("wrong_price", "Неправдоподобная цена"),
                              ("duplicate", "Дубликат"), ("rules", "Нарушение правил")],
            "lost_reason": [("price", "Не устроила цена"), ("other_agent", "Ушёл к другому риелтору"),
                            ("no_answer", "Не выходит на связь"), ("changed_mind", "Передумал")],
            "document_type": [("passport", "Паспорт"), ("certificate", "Свидетельство ИП / регистрация"),
                              ("license", "Договор / доверенность"), ("other", "Другое")],
        }.items():
            for j, (c, ru) in enumerate(items):
                Dictionary.objects.create(kind=kind, code=c, names=n(ru), sort=j)

    def billing(self):
        self.pro = Plan.objects.create(code="PRO", names=n("Pro"), sort=0, prices={"1": 1500, "3": 4000, "12": 15000},
                                       limits={"listings": 25, "reels": 10, "pdf": 30, "seats": 1, "export": False},
                                       features=["25 объявлений", "10 Reels в месяц", "PDF-презентации", "Статистика"])
        Plan.objects.create(code="MAX", names=n("Max"), sort=1, prices={"1": 3500, "3": 9500, "12": 35000},
                            limits={"listings": 100, "reels": 40, "pdf": 200, "seats": 5, "export": True},
                            features=["100 объявлений", "40 Reels", "До 5 сотрудников", "Экспорт данных"])
        Plan.objects.create(code="ULTRA", names=n("Ultra"), sort=2, prices={"1": 9000, "3": 25000, "12": 90000},
                            limits={"listings": 500, "reels": 200, "pdf": 1000, "seats": 25, "export": True},
                            features=["500 объявлений", "200 Reels", "До 25 сотрудников", "Приоритетная модерация"])
        for code, ru, price, params, desc in [
            ("analytics_report", "Аналитика объекта", 200, {"days": 30}, "Цена vs район, срок продажи, динамика"),
            ("promo_raise", "Поднятие в поиске", 150, {"days": 1}, "Объявление поднимается наверх выдачи"),
            ("promo_highlight", "Выделение и метка «Продвижение»", 400, {"days": 7}, "7 дней в топе подборок"),
            ("promo_ads", "Реклама на главной", 1200, {"days": 7}, "Показ в блоке «Новые объекты»"),
            ("extra_listing", "Дополнительное объявление", 300, {"qty": 1}, "Ещё одна публикация сверх лимита"),
        ]:
            Product.objects.create(code=code, names=n(ru), description=n(desc), price=Decimal(price), params=params)

    def rewards(self):
        for i, (ru, desc, ev, target, reward, aud, ver, icon, kind) in enumerate([
            ("Заполните профиль", "Имя, город и фото профиля", "profile_completed", 1, 50, "ALL", "AUTO", "user", "ONE_TIME"),
            ("Добавьте 3 объекта в избранное", "Сохраняйте понравившиеся квартиры", "favorite_added", 3, 30, "B2C", "AUTO", "heart", "ONE_TIME"),
            ("Сохраните поиск", "Получайте уведомления о новых объектах", "saved_search_created", 1, 20, "B2C", "AUTO", "bell", "ONE_TIME"),
            ("Свяжитесь с автором", "Позвоните или напишите по объявлению", "contact_author", 1, 25, "B2C", "AUTO", "phone", "ONE_TIME"),
            ("Пригласите друга", "Друг регистрируется по вашей ссылке", "referral_qualified", 1, 200, "ALL", "AUTO", "users", "REPEATABLE"),
            ("Опубликуйте объявление", "Объявление прошло модерацию", "listing_published", 1, 100, "ALL", "AUTO", "upload", "REPEATABLE"),
            ("Оставьте отзыв о приложении", "Отправьте ссылку на отзыв в App Store / Google Play", "manual_review", 1, 150, "ALL", "MANUAL", "star", "ONE_TIME"),
            ("Зафиксируйте 5 обращений", "Ручные лиды в CRM", "lead_manual", 5, 100, "REALTOR", "AUTO", "check", "ONE_TIME"),
        ]):
            Quest.objects.create(names=n(ru), description=n(desc), trigger_event=ev, target=target, reward=reward,
                                 audience=aud, verification=ver, icon=icon, kind=kind, sort=i,
                                 limits={"per_account": 1} if kind == "ONE_TIME" else {"per_account": 50})
        for i, (code, ru, cost, kind, target, desc, params) in enumerate([
            ("raise", "Поднять объявление", 100, "raise", True, "Поднимем в выдаче на сутки", {}),
            ("highlight", "Метка «Продвижение» на 7 дней", 300, "highlight", True, "Выделение в подборках", {"days": 7}),
            ("extra_listing", "Дополнительное объявление", 250, "extra_listing", False, "+1 слот публикации", {}),
            ("analytics_report", "Аналитика объекта", 180, "analytics_report", True, "Отчёт по любому объекту", {}),
            ("partner_coupon", "Купон партнёра: −10% на переезд", 500, "partner_coupon", False, "Промокод придёт в уведомлении", {}),
        ]):
            RewardItem.objects.create(code=code, names=n(ru), cost=cost, kind=kind, needs_target=target,
                                      description=n(desc), params=params, sort=i)

    def people(self):
        A = Account.objects
        self.admin = A.create_superuser("+996555000001", "admin12345", name="Суперадмин")
        A.create_user("+996555000002", "moder12345", name="Модератор Асель", is_staff=True, staff_role="MODERATOR")
        A.create_user("+996555000003", "finance12345", name="Финансист Тимур", is_staff=True, staff_role="FINANCE")
        A.create_user("+996555000004", "content12345", name="Контент Алина", is_staff=True, staff_role="CONTENT")

        self.client = A.create_user("+996555123456", name="Азамат Исаев", city=self.bishkek)
        self.client.avatar.save("client.jpg", ContentFile(gen.avatar_bg(3)), save=True)
        self.nurlan = A.create_user("+996555111222", name="Нурлан Касымов", city=self.bishkek)
        self.aigerim = A.create_user("+996555333444", name="Айгерим Сыдыкова", city=self.bishkek)
        self.seller = A.create_user("+996555777888", name="Бакыт Осмонов", city=self.bishkek)

        # Айбек — руководитель АН «Ордо», риелтор
        self.aibek = A.create_user("+996700123456", name="Айбек Токтогулов", city=self.bishkek,
                                   last_active_role="b2b")
        self.ordo = Organization.objects.create(type="AGENCY", name="АН «Ордо»", inn="02305199910123", legal_form="ОсОО",
                                                legal_address="Бишкек, ул. Токтогула, 98", phone="+996312900900",
                                                contact_person="Айбек Токтогулов", verification_status="APPROVED")
        self.ordo_ws = Workspace.objects.create(kind="ORGANIZATION", organization=self.ordo, name=self.ordo.name)
        Membership.objects.create(account=self.aibek, organization=self.ordo, org_role="OWNER", joined_at=timezone.now())
        self.aibek.last_active_role = f"org:{self.ordo_ws.id}"
        self.aibek.last_workspace_id = self.ordo_ws.id
        self.aibek.save()
        self.aibek_rp = RoleProfile.objects.create(
            account=self.aibek, type="REALTOR", status="APPROVED", organization=self.ordo, full_name="Айбек Токтогулов",
            experience_years=8, specializations=["SALE", "RENT", "NEW_BUILDING"], public_phone="+996700123456",
            whatsapp="+996700123456", telegram="aibek_ordo", rating=Decimal("4.9"), reviews_count=37,
            about="Помогаю купить и продать квартиры в Октябрьском и Свердловском районах. Сопровождаю сделку до ключей.",
            reviewed_at=timezone.now())
        self.aibek_rp.districts.set([self.d["oktyabrsky"], self.d["sverdlovsky"]])
        Subscription.objects.create(workspace=self.ordo_ws, plan=self.pro, period=3,
                                    started_at=timezone.make_aware(datetime(2026, 10, 12)),
                                    ends_at=timezone.make_aware(datetime(2027, 1, 12, 23, 59)))
        # сотрудник агентства
        self.emp = A.create_user("+996700555666", name="Жанара Бекова", city=self.bishkek)
        Membership.objects.create(account=self.emp, organization=self.ordo, org_role="REALTOR", invited_by=self.aibek,
                                  joined_at=timezone.now())
        RoleProfile.objects.create(account=self.emp, type="REALTOR", status="APPROVED", organization=self.ordo,
                                   full_name="Жанара Бекова", experience_years=3, specializations=["RENT"],
                                   public_phone="+996700555666", rating=Decimal("4.7"), reviews_count=12)

        # частный риелтор
        self.meerim = A.create_user("+996700222333", name="Мээрим Садыкова", city=self.bishkek)
        self.meerim_rp = RoleProfile.objects.create(
            account=self.meerim, type="REALTOR", status="APPROVED", full_name="Мээрим Садыкова", experience_years=5,
            specializations=["SALE", "RENT"], public_phone="+996700222333", whatsapp="+996700222333",
            rating=Decimal("4.8"), reviews_count=21, about="Аренда и продажа квартир в Первомайском районе.",
            reviewed_at=timezone.now())
        self.meerim_rp.districts.set([self.d["pervomaysky"], self.d["leninsky"]])
        Workspace.objects.get_or_create(kind="PERSONAL", account=self.meerim, defaults={"name": self.meerim.name})

        # застройщик
        self.dev = A.create_user("+996700999000", name="Тимур Абдиев", city=self.bishkek)
        self.dev_org = Organization.objects.create(type="DEVELOPER", name="Тянь-Шань Девелопмент", inn="01504200810456",
                                                   legal_form="ОсОО", verification_status="APPROVED")
        self.dev_ws = Workspace.objects.create(kind="ORGANIZATION", organization=self.dev_org, name=self.dev_org.name)
        Membership.objects.create(account=self.dev, organization=self.dev_org, org_role="OWNER", joined_at=timezone.now())
        self.dev_rp = RoleProfile.objects.create(account=self.dev, type="DEVELOPER", status="APPROVED",
                                                 organization=self.dev_org, full_name="Тянь-Шань Девелопмент",
                                                 experience_years=12, rating=Decimal("4.6"), reviews_count=58)
        Subscription.objects.create(workspace=self.dev_ws, plan=Plan.objects.get(code="MAX"), period=12,
                                    started_at=timezone.now() - timedelta(days=30),
                                    ends_at=timezone.now() + timedelta(days=335))

        # заявка на роль на проверке
        erlan = A.create_user("+996555444333", name="Эрлан Жумабеков", city=self.bishkek)
        rp = RoleProfile.objects.create(account=erlan, type="REALTOR", status="PENDING", full_name="Эрлан Жумабеков",
                                        experience_years=2, specializations=["RENT"], public_phone=erlan.phone,
                                        about="Аренда квартир в центре", submitted_at=timezone.now() - timedelta(hours=5))
        rp.districts.set([self.d["leninsky"]])
        RoleDocument.objects.create(role_profile=rp, kind="passport", name="passport.jpg",
                                    file=ContentFile(gen.avatar_bg(7), name="passport.jpg"))
        agency_rp = RoleProfile.objects.create(
            account=self.seller, type="AGENCY", status="PENDING", full_name="Бакыт Осмонов",
            org_data={"name": "АН «Ала-Тоо Хоум»", "inn": "02209201810777", "legal_form": "ИП",
                      "legal_address": "Бишкек, ул. Киевская, 77"}, submitted_at=timezone.now() - timedelta(hours=26))
        RoleDocument.objects.create(role_profile=agency_rp, kind="certificate", name="svidetelstvo.jpg",
                                    file=ContentFile(gen.avatar_bg(9), name="svidetelstvo.jpg"))

    def complexes(self):
        self.cx = []
        for i, (name, dist, addr, lat, lng, klass, deadline, m2) in enumerate([
            ("ЖК «Ала-Арча Парк»", "oktyabrsky", "ул. Байтик Баатыра, 112", 42.835, 74.605, "business", "IV кв. 2027", 1150),
            ("ЖК «Тянь-Шань Сити»", "sverdlovsky", "ул. Жибек Жолу, 455", 42.885, 74.635, "comfort", "II кв. 2027", 980),
            ("ЖК «Орто-Сай»", "leninsky", "ул. Ахунбаева, 210", 42.842, 74.560, "comfort", "Сдан", 890),
        ]):
            cx = Complex.objects.create(organization=self.dev_org, name=name, city=self.bishkek, district=self.d[dist],
                                        address=addr, lat=lat, lng=lng, klass=klass, deadline=deadline,
                                        price_m2_from=m2, infrastructure=["Школа", "Детский сад", "Парк", "Паркинг"],
                                        description=f"{name} — современный жилой комплекс с закрытым двором, "
                                                    "подземным паркингом и коммерцией на первых этажах.")
            cx.cover.save(f"cx{i}.jpg", ContentFile(gen.facade(500 + i)), save=True)
            b = Building.objects.create(complex=cx, name="Блок А", floors=12, deadline_quarter=deadline)
            for j, (rooms, area) in enumerate([(1, 42), (2, 64), (3, 86)]):
                lay = Layout.objects.create(complex=cx, building=b, rooms=rooms, area_total=area,
                                            area_living=round(area * 0.6), area_kitchen=round(area * 0.18),
                                            finishing="pso", price_from=round(area * m2), units_free=random.randint(2, 14))
                lay.scheme.save(f"lay{i}{j}.jpg", ContentFile(gen.plan(700 + i * 10 + j)), save=True)
            self.cx.append(cx)

    def _media(self, prop, seed, count, user):
        for k in range(count):
            data = gen.facade(seed * 31 + k) if k % 3 != 1 else gen.interior(seed * 17 + k)
            m = Media(uploaded_by=user, property=prop, kind="photo", status="READY", width=1280, height=960, sort=k,
                      is_cover=k == 0, mime="image/jpeg")
            m.file.save(f"p{seed}_{k}.jpg", ContentFile(data), save=False)
            m.save()
        p = Media(uploaded_by=user, property=prop, kind="plan", status="READY", width=1280, height=960, sort=count,
                  mime="image/jpeg")
        p.file.save(f"plan{seed}.jpg", ContentFile(gen.plan(seed)), save=False)
        p.save()

    def _listing(self, seed, ws, author, cat, deal, district, address, price, attrs, title="", desc="", pro=None,
                 org=None, status="PUBLISHED", photos=5, days_ago=0, complex=None, currency="USD", promoted=False,
                 owner=None, lat=None, lng=None):
        d = self.d[district]
        prop = Property.objects.create(
            workspace=ws, created_by=author, responsible=author, category=self.cats[cat], deal_type=deal,
            city=self.bishkek, district=d, complex=complex, address=address, attributes=attrs, price=Decimal(price),
            currency=currency, title=title, lat=lat or d.lat + random.uniform(-0.012, 0.012),
            lng=lng or d.lng + random.uniform(-0.015, 0.015),
            description=desc or "Светлая квартира в хорошем состоянии. Рядом школа, детский сад, остановки и магазины. "
                                "Тихий двор, развитая инфраструктура. Документы готовы к сделке.",
            contact_name=author.name, contact_phone=author.phone, channels=["call", "whatsapp", "telegram"],
            owner_name=owner[0] if owner else "", owner_phone=owner[1] if owner else "",
            commission="2%" if pro else "", source="Звонок" if pro else "", internal_notes="Ключи у консьержа" if pro else "",
            completeness_pct=85)
        self._media(prop, seed, photos, author)
        listing = Listing(property=prop, author=author, author_pro=pro, organization=org,
                          author_type="DEVELOPER" if org and org.type == "DEVELOPER" else ("REALTOR" if pro else "OWNER"),
                          is_verified=bool(pro), placement_type="PLAN" if pro else "FREE_SLOT",
                          channels=prop.channels, show_in_reels=True)
        apply_snapshot(listing, prop)
        listing.status = "PENDING"
        listing.submitted_at = timezone.now() - timedelta(days=days_ago, hours=1)
        listing.save()
        listing.moderation_flags = auto_flags(listing)
        listing.save()
        if status != "PENDING":
            approve_listing(listing, self.admin)
            ts = timezone.now() - timedelta(days=days_ago, hours=random.randint(0, 12))
            Listing.objects.filter(pk=listing.pk).update(published_at=ts, raised_at=ts, status=status,
                                                         promoted_until=timezone.now() + timedelta(days=5) if promoted else None)
            listing.refresh_from_db()
        return listing

    def listings(self):
        ab, ordo, ws = self.aibek, self.ordo, self.ordo_ws
        streets_okt = ["ул. Ахунбаева", "ул. Токтогула", "ул. Байтик Баатыра", "мкр. Асанбай", "ул. Масалиева"]
        streets_sv = ["ул. Жибек Жолу", "мкр. Восток-5", "ул. Алма-Атинская", "ул. Ден Сяопина"]
        # Главный объект из макета C-10
        self.main = self._listing(
            1, ws, ab, "apartment", "SALE", "oktyabrsky", "ул. Ахунбаева, 119", 82000,
            {"rooms": 2, "area_total": 64, "area_living": 38, "area_kitchen": 12, "floor": 5, "floors_total": 9,
             "building_type": "brick", "renovation": "euro", "year_built": 2021, "heating": "central",
             "bathroom": "separate", "balcony": True, "furniture": True, "parking": True, "documents": "red_book"},
            title="2-комн. квартира, евроремонт", pro=self.aibek_rp, org=ordo, photos=11, days_ago=1, promoted=True,
            owner=("Канат Мамытов", "+996555909090"),
            desc="Продаётся светлая 2-комнатная квартира с евроремонтом в кирпичном доме 2021 года. "
                 "Остаётся вся мебель и техника. Раздельный санузел, большая кухня-гостиная, балкон. "
                 "Во дворе детская площадка и парковка. Рядом Ала-Арча, школа №69, остановки. Красная книга, один собственник.",
            lat=42.8455, lng=74.6202)
        # Снижение цены 82 000 → 78 500 (метка «Цена снижена»)
        prop = self.main.property
        PriceHistory.objects.create(listing=self.main, old_price=Decimal(82000), new_price=Decimal(78500))
        prop.price = Decimal(78500)
        prop.save()
        apply_snapshot(self.main, prop)
        self.main.save()

        rnd = random.Random(7)
        for i in range(17):
            rooms = rnd.choice([1, 1, 2, 2, 3, 3, 4])
            area = rooms * rnd.randint(19, 26) + rnd.randint(8, 16)
            floors = rnd.choice([5, 9, 9, 12, 16])
            dist, streets = rnd.choice([("oktyabrsky", streets_okt), ("sverdlovsky", streets_sv)])
            deal = "RENT" if i % 5 == 4 else "SALE"
            price = (rnd.randint(500, 1400) if deal == "RENT" else area * rnd.randint(950, 1400))
            status = "PUBLISHED" if i < 13 else ("PENDING" if i < 15 else "PAUSED")
            self._listing(10 + i, ws, ab if i % 4 else self.emp, "apartment", deal, dist,
                          f"{rnd.choice(streets)}, {rnd.randint(1, 220)}", price,
                          {"rooms": rooms, "area_total": area, "floor": rnd.randint(1, floors), "floors_total": floors,
                           "building_type": rnd.choice(["brick", "panel", "monolith"]),
                           "renovation": rnd.choice(["euro", "good", "pso"]), "year_built": rnd.randint(1975, 2024),
                           "bathroom": rnd.choice(["separate", "combined"])},
                          pro=self.aibek_rp, org=ordo, status=status, days_ago=rnd.randint(0, 20),
                          owner=("Собственник", "+99655500" + str(1000 + i)))
        # Мээрим — частный риелтор
        for i in range(4):
            rooms = i % 3 + 1
            area = rooms * 22 + 12
            self._listing(40 + i, self.meerim.personal_workspace, self.meerim, "apartment", "RENT" if i % 2 else "SALE",
                          "pervomaysky", f"ул. Московская, {40 + i * 13}", 450 + i * 120 if i % 2 else area * 1100,
                          {"rooms": rooms, "area_total": area, "floor": 3 + i, "floors_total": 9,
                           "building_type": "panel", "renovation": "good", "year_built": 1985 + i * 7},
                          pro=self.meerim_rp, days_ago=i * 2)
        # Собственник из макета C-01: 52 000 $, 1 комн, 50 м²
        self.owner_listing = self._listing(
            60, self.seller.personal_workspace, self.seller, "apartment", "SALE", "sverdlovsky", "ул. Жибек Жолу, 32",
            52000, {"rooms": 1, "area_total": 50, "floor": 3, "floors_total": 9, "building_type": "brick",
                    "renovation": "good", "year_built": 2012}, title="1-комн. квартира", days_ago=0)
        self._listing(61, self.seller.personal_workspace, self.seller, "house", "SALE", "leninsky", "с. Орто-Сай, ул. Садовая, 14",
                      145000, {"area_total": 180, "land_area": 6, "rooms": 5, "floors_total": 2, "building_type": "brick",
                               "year_built": 2016, "water": True, "sewer": True}, title="Дом 180 м² на 6 сотках",
                      status="PENDING", desc="Дом с ремонтом, гараж, сад. Звоните +996 555 777 888")
        self._listing(62, self.seller.personal_workspace, self.seller, "commercial", "RENT", "pervomaysky",
                      "ул. Киевская, 77", 1200, {"area_total": 85, "floor": 1, "purpose": "retail", "separate_entrance": True},
                      title="Торговое помещение 85 м²", status="ARCHIVED", days_ago=40)
        # Новостройки застройщика
        for i, cx in enumerate(self.cx):
            for j, (rooms, area) in enumerate([(1, 42), (2, 64), (3, 86)][: 2 + (i == 0)]):
                self._listing(80 + i * 5 + j, self.dev_ws, self.dev, "new_building", "SALE", cx.district.slug,
                              cx.address, int(area * float(cx.price_m2_from)),
                              {"rooms": rooms, "area_total": area, "floor": 3 + j * 3, "floors_total": 12,
                               "building_type": "monolith", "renovation": "pso", "year_built": 2027},
                              title=f"{rooms}-комн. в {cx.name}", pro=self.dev_rp, org=self.dev_org, complex=cx,
                              days_ago=i + j, lat=cx.lat, lng=cx.lng)
        # Участок и комната
        self._listing(95, self.meerim.personal_workspace, self.meerim, "land", "SALE", "leninsky", "с. Кой-Таш",
                      18000, {"land_area": 8, "purpose": "izhs", "communications": ["electricity", "water"]},
                      title="Участок 8 соток под ИЖС", pro=self.meerim_rp, days_ago=6)
        self._listing(96, self.meerim.personal_workspace, self.meerim, "room", "RENT", "pervomaysky", "ул. Исанова, 58",
                      9000, {"area_total": 16, "floor": 2, "floors_total": 5, "rooms_in_flat": 3},
                      title="Комната 16 м²", pro=self.meerim_rp, currency="KGS", days_ago=3)

        # Статистика за 14 дней для дашборда (≈ как в макете R-01)
        ordo_listings = list(Listing.objects.filter(property__workspace=ws, status="PUBLISHED"))
        events = []
        now = timezone.now()
        viewers = [self.client, self.nurlan, self.aigerim, None, None, None]
        for day in range(14):
            k = 1.0 if day < 7 else 0.89
            for kind, per_day in [("impression", 688), ("view", 132), ("call_click", 4), ("whatsapp_click", 2),
                                  ("favorite", 9)]:
                for _ in range(int(per_day * k * random.uniform(0.85, 1.15))):
                    at = now - timedelta(days=day, hours=random.randint(0, 23), minutes=random.randint(0, 59))
                    events.append(ListingEvent(listing=random.choice(ordo_listings), kind=kind, at=at,
                                               account=random.choice(viewers)))
        ListingEvent.objects.bulk_create(events, batch_size=2000)
        for l in ordo_listings:
            l.views_count = ListingEvent.objects.filter(listing=l, kind="view").count()
            l.favorites_count = ListingEvent.objects.filter(listing=l, kind="favorite").count()
            l.save(update_fields=["views_count", "favorites_count"])

        # Reels — из фото объектов
        for i, l in enumerate(Listing.objects.filter(status="PUBLISHED").order_by("-published_at")[:8]):
            cover = l.property.media.filter(kind="photo").first()
            r = Reel.objects.create(author=l.author, author_pro=l.author_pro, listing=l, media=cover, city=self.bishkek,
                                    caption=f"{l.title} · {l.snapshot.get('address')}", status="PUBLISHED",
                                    is_new_building=bool(l.complex_id), views=random.randint(200, 4000))
            Reel.objects.filter(pk=r.pk).update(created_at=now - timedelta(hours=i * 5))
        m = Media.objects.filter(property=self.owner_listing.property, kind="photo").first()
        Reel.objects.create(author=self.seller, listing=self.owner_listing, media=m, caption="Обзор квартиры на Жибек Жолу",
                            status="PENDING", city=self.bishkek)

    def crm(self):
        ws, ab, now = self.ordo_ws, self.aibek, timezone.now()
        from apps.accounts.models import Consent

        def contact(name, phone, account=None):
            c = Consent.objects.create(account=account, type="contact_transfer", source="C-12") if account else None
            return Contact.objects.create(workspace=ws, account=account, name=name, phone=phone, responsible=ab,
                                          legal_basis="CONSENT_APP" if c else "CONSENT_VERBAL", consent=c,
                                          source="catalog")

        nur = contact("Нурлан К.", self.nurlan.phone, self.nurlan)
        aig = contact("Айгерим С.", self.aigerim.phone, self.aigerim)
        aig.request = {"deal": "SALE", "rooms": 3, "budget_max": 110000, "districts": [str(self.d["oktyabrsky"].id)]}
        aig.save()
        l1 = Lead.objects.create(workspace=ws, contact=nur, listing=self.main, property=self.main.property,
                                 source="CATALOG_WHATSAPP", responsible=ab, summary="2-комн., Ахунбаева 119 · 78 500 $")
        Lead.objects.filter(pk=l1.pk).update(created_at=now - timedelta(minutes=12))
        Activity.objects.create(lead=l1, kind="note", payload={"text": "Лид создан. Источник: Кирпичи: WhatsApp"})
        l2 = Lead.objects.create(workspace=ws, contact=aig, source="REALTOR_REQUEST", responsible=ab,
                                 summary="Подбор: 3-комн. до 110 000 $")
        Lead.objects.filter(pk=l2.pk).update(created_at=now - timedelta(hours=1))
        Activity.objects.create(lead=l2, kind="note", payload={"text": "Лид создан. Источник: Подбор риелтора"})
        names = ["Санжар М.", "Елена П.", "Улан Т.", "Гульнара А.", "Руслан Б.", "Динара К.", "Марат Э.", "Асель Ж."]
        stages = ["NEW", "NEW", "NEW", "FIRST_CONTACT", "VIEWING", "NEGOTIATION", "WON", "LOST", "NEW", "NEW", "VIEWING"]
        listings = list(Listing.objects.filter(property__workspace=ws, status="PUBLISHED"))
        for i, st in enumerate(stages):
            c = contact(names[i % len(names)], f"+99677{7000000 + i * 137}")
            l = random.choice(listings)
            lead = Lead.objects.create(workspace=ws, contact=c, listing=l, property=l.property, stage=st, responsible=ab,
                                       source=random.choice(["CATALOG_CALL", "CATALOG_WHATSAPP", "MANUAL", "REELS"]),
                                       summary=f"{l.title} · {int(l.price):,} $".replace(",", " "),
                                       deal_amount=l.price if st == "WON" else None,
                                       lost_reason="Не устроила цена" if st == "LOST" else "")
            Lead.objects.filter(pk=lead.pk).update(created_at=now - timedelta(days=random.randint(0, 6), hours=i))
        today = timezone.localtime().replace(hour=0, minute=0, second=0, microsecond=0)
        Task.objects.create(workspace=ws, title="Показ квартиры · Ахунбаева 119", kind="viewing",
                            due_at=today + timedelta(hours=15, minutes=30), lead=l1, contact=nur,
                            property=self.main.property, assignee=ab, created_by=ab)
        Task.objects.create(workspace=ws, title="Перезвонить по 1-комн. в 12 мкр", kind="call",
                            due_at=today + timedelta(hours=11), assignee=ab, created_by=ab, done_at=now - timedelta(hours=1))
        Task.objects.create(workspace=ws, title="Подобрать варианты для Айгерим", kind="other",
                            due_at=today + timedelta(hours=18), lead=l2, contact=aig, assignee=ab, created_by=ab,
                            done_at=now - timedelta(minutes=20))
        Task.objects.create(workspace=ws, title="Подготовить договор задатка", kind="docs",
                            due_at=today + timedelta(days=1, hours=10), assignee=ab, created_by=ab)
        Task.objects.create(workspace=ws, title="Позвонить собственнику по цене", kind="call",
                            due_at=today - timedelta(days=1, hours=-14), assignee=ab, created_by=ab)
        Notification.objects.create(account=ab, type="lead_new", title="Новый лид",
                                    body=f"Новое обращение по объекту №{str(l1.id)[:6]}", cabinet="b2b",
                                    deep_link=f"/b2b/lead/{l1.id}")

    def extras(self):
        c = self.client
        post_entry(c, 50, "TASK", "seed:c:1", title="Заполните профиль")
        post_entry(c, 1000, "PROMO", "seed:c:2", title="Подарок за участие в бета-тесте")
        post_entry(c, 30, "TASK", "seed:c:3", title="Добавьте 3 объекта в избранное")
        post_entry(c, 200, "REFERRAL", "seed:c:4", title="Приглашённый друг")
        post_entry(c, -40, "SPEND", "seed:c:5", title="Списание: тест")  # итого 1240
        for q in Quest.objects.filter(trigger_event__in=["profile_completed", "favorite_added"]):
            QuestProgress.objects.create(quest=q, account=c, progress=q.target, status="DONE", completions=1)
        q = Quest.objects.get(trigger_event="saved_search_created")
        QuestProgress.objects.create(quest=q, account=c, progress=0, status="IN_PROGRESS")
        post_entry(self.aibek, 450, "TASK", "seed:a:1", title="Опубликуйте объявление")
        for l in [self.main, self.owner_listing] + list(Listing.objects.filter(complex__isnull=False)[:1]):
            Favorite.objects.create(account=c, listing=l)
        Notification.objects.create(account=c, type="price_drop", title="Цена снижена",
                                    body="2-комн. квартира, евроремонт: 78 500 $", deep_link=f"/listing/{self.main.id}")
        Notification.objects.create(account=c, type="bonus_earned", title="+200 кирпичей",
                                    body="Ваш друг присоединился к Кирпичам", deep_link="/rewards")
