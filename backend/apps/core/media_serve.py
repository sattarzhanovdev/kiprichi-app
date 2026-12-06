"""Раздача /media/ в dev с поддержкой HTTP Range (без неё AVPlayer на iOS не проигрывает видео).

В prod медиа отдаёт S3/CDN или Nginx — они Range поддерживают сами.
"""
import hashlib
import mimetypes
import os
import re
import tempfile
from pathlib import Path

from PIL import Image, ImageOps

from django.conf import settings
from django.http import FileResponse, Http404, HttpResponse
from django.utils._os import safe_join

RANGE_RE = re.compile(r"bytes=(\d*)-(\d*)")


PREVIEW_EDGE = {"card": 640, "detail": 960}
PREVIEW_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}


def photo_preview(path, edge):
    stat = os.stat(path)
    key = hashlib.sha256(f"{path}:{stat.st_mtime_ns}:{stat.st_size}:{edge}:v1".encode()).hexdigest()
    directory = Path(tempfile.gettempdir()) / "kirpichi-photo-previews"
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    target = directory / f"{key}.webp"
    if not target.is_file():
        with Image.open(path) as original:
            if original.width * original.height > 25_000_000 or getattr(original, "is_animated", False):
                return None
            original.draft("RGB", (edge, edge))
            image = ImageOps.exif_transpose(original)
            image.thumbnail((edge, edge), Image.Resampling.LANCZOS)
            with tempfile.NamedTemporaryFile(dir=directory) as temporary:
                image.save(temporary, format="WEBP", quality=77, method=3)
                temporary.flush()
                # Publish the finished file atomically and allow simultaneous requests.
                try:
                    os.link(temporary.name, target)
                except FileExistsError:
                    pass
    return target


def serve_media(request, path):
    try:
        full = safe_join(settings.MEDIA_ROOT, path)
    except Exception:
        raise Http404
    if not os.path.isfile(full):
        raise Http404
    edge = PREVIEW_EDGE.get(request.GET.get("preview"))
    if edge and Path(full).suffix.lower() in PREVIEW_SUFFIXES and not path.startswith("private/"):
        try:
            variant = photo_preview(full, edge)
            if variant and variant.stat().st_size < os.path.getsize(full):
                full = variant
        except (OSError, ValueError, Image.DecompressionBombError):
            pass
    size = os.path.getsize(full)
    ctype = mimetypes.guess_type(full)[0] or "application/octet-stream"
    response = serve_file(request, open(full, "rb"), size, ctype)
    response["Cache-Control"] = "public, max-age=86400"
    return response


def serve_file(request, file, size, content_type, filename="", as_attachment=False):
    rng = request.headers.get("Range")
    m = RANGE_RE.fullmatch(rng or "")
    if m and (m.group(1) or m.group(2)):
        if m.group(1):
            start = int(m.group(1))
            end = int(m.group(2)) if m.group(2) else size - 1
        else:  # bytes=-N — последние N байт
            start = max(0, size - int(m.group(2)))
            end = size - 1
        end = min(end, size - 1)
        if start > end or start >= size:
            file.close()
            resp = HttpResponse(status=416)
            resp["Content-Range"] = f"bytes */{size}"
            return resp
        with file as f:
            f.seek(start)
            data = f.read(end - start + 1)
        resp = HttpResponse(data, status=206, content_type=content_type)
        resp["Content-Range"] = f"bytes {start}-{end}/{size}"
        resp["Content-Length"] = str(len(data))
    else:
        resp = FileResponse(file, content_type=content_type, filename=filename, as_attachment=as_attachment)
        resp["Content-Length"] = str(size)
    resp["Accept-Ranges"] = "bytes"
    return resp
