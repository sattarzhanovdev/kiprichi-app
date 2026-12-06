from django.db import migrations


def forward(apps, schema_editor):
    Product = apps.get_model("billing", "Product")
    ConfigKey = apps.get_model("core", "ConfigKey")
    Product.objects.get_or_create(code="wallet_topup", defaults={
        "names": {"ru": "Пополнение баланса", "ky": "Балансты толуктоо", "en": "Balance top-up"},
        "price": 0, "currency": "KGS", "params": {"variable_amount": True}})
    ConfigKey.objects.get_or_create(key="exchange_commission_pct", defaults={
        "value": 10, "description": "Комиссия биржи контактов, % от цены контакта (удерживается у продавца)"})


class Migration(migrations.Migration):
    dependencies = [
        ("exchange", "0001_initial"),
        ("billing", "0001_initial"),
        ("core", "0001_initial"),
    ]
    operations = [migrations.RunPython(forward, migrations.RunPython.noop)]
