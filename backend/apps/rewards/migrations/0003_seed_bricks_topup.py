from django.db import migrations


def forward(apps, schema_editor):
    Product = apps.get_model("billing", "Product")
    Product.objects.get_or_create(code="bricks_topup", defaults={
        "names": {"ru": "Пополнение кошелька", "ky": "Капчыкты толуктоо", "en": "Wallet top-up"},
        "price": 0, "currency": "KGS", "params": {"variable_amount": True, "bricks_per_som": 1}})


class Migration(migrations.Migration):
    dependencies = [
        ("rewards", "0002_topup_kind"),
        ("billing", "0001_initial"),
    ]
    operations = [migrations.RunPython(forward, migrations.RunPython.noop)]
