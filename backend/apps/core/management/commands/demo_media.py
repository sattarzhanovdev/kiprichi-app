"""Чинит абсолютные ссылки в снимках объявлений и делает видео для демо-Reels: python manage.py demo_media"""
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand

from apps.listings.models import Listing, Media, Reel


class Command(BaseCommand):
    def handle(self, *args, **opts):
        fixed = 0
        for l in Listing.objects.all():
            changed = False
            for m in l.public_media:
                for k in ("url", "poster"):
                    if m.get(k) and m[k].startswith("http") and "/media/" in m[k]:
                        m[k] = m[k][m[k].index("/media/"):]
                        changed = True
            if changed:
                Listing.objects.filter(pk=l.pk).update(public_media=l.public_media)
                fixed += 1
        self.stdout.write(f"Ссылки исправлены в {fixed} объявлениях")

        import os
        import tempfile

        from apps.core import video

        done = 0
        for r in Reel.objects.select_related("media", "listing__property").filter(media__kind="photo"):
            photos = list(r.listing.property.media.filter(kind="photo", status="READY")[:4]) if r.listing else [r.media]
            paths = [p.file.path for p in photos if p.file]
            if not paths:
                continue
            with tempfile.TemporaryDirectory() as tmp:
                out, jpg = os.path.join(tmp, "r.mp4"), os.path.join(tmp, "r.jpg")
                video.slideshow(paths, out)
                video.poster(out, jpg)
                vm = Media(uploaded_by=r.author, kind="video", status="READY", mime="video/mp4", width=720, height=1280,
                           duration=video.duration(out))
                with open(out, "rb") as f:
                    vm.file.save(f"reel_{r.id}.mp4", ContentFile(f.read()), save=False)
                with open(jpg, "rb") as f:
                    vm.poster.save(f"reel_{r.id}.jpg", ContentFile(f.read()), save=False)
                vm.save()
            r.media = vm
            r.save(update_fields=["media"])
            done += 1
            self.stdout.write(f"  Reel {str(r.id)[:8]} → видео {vm.duration:.0f} с")
        self.stdout.write(self.style.SUCCESS(f"Видео для Reels: {done}"))
