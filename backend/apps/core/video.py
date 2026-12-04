"""Обработка видео через ffmpeg (бинарник из imageio-ffmpeg или системный).

- transcode(): H.264/AAC MP4 с faststart — играет в AVPlayer и ExoPlayer, до 720p.
- poster(): кадр-обложка JPEG.
- slideshow(): демо-ролик из фото с плавным наездом (для seed-данных).
"""
import logging
import os
import shutil
import subprocess
import tempfile

log = logging.getLogger("kirpichi")


def ffmpeg_exe():
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return shutil.which("ffmpeg")


def _run(args, timeout=300):
    exe = ffmpeg_exe()
    if not exe:
        raise RuntimeError("ffmpeg не найден")
    r = subprocess.run([exe, "-y", "-loglevel", "error", *args], capture_output=True, timeout=timeout)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.decode(errors="ignore")[-500:])


def transcode(src, dst):
    _run(["-i", src, "-vf", "scale='min(720,iw)':-2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "26",
          "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", "-t", "65", dst])


def poster(src, dst):
    _run(["-ss", "0.5", "-i", src, "-frames:v", "1", "-q:v", "3", dst])


def duration(src):
    exe = ffmpeg_exe()
    r = subprocess.run([exe, "-i", src], capture_output=True)
    for line in r.stderr.decode(errors="ignore").splitlines():
        if "Duration:" in line:
            h, m, s = line.split("Duration:")[1].split(",")[0].strip().split(":")
            return int(h) * 3600 + int(m) * 60 + float(s)
    return None


def slideshow(image_paths, dst, seconds_per=3):
    """Вертикальный ролик 720x1280 из фото с эффектом Ken Burns."""
    tmp = tempfile.mkdtemp()
    try:
        parts = []
        fps = 30
        frames = seconds_per * fps
        for i, img in enumerate(image_paths):
            part = os.path.join(tmp, f"p{i}.mp4")
            zoom = "min(zoom+0.0012,1.25)" if i % 2 == 0 else "if(eq(on,1),1.25,max(zoom-0.0012,1))"
            _run(["-loop", "1", "-i", img, "-vf",
                  f"scale=-2:2560,crop=1440:2560,zoompan=z='{zoom}':d={frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=720x1280:fps={fps}",
                  "-t", str(seconds_per), "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", part])
            parts.append(part)
        lst = os.path.join(tmp, "list.txt")
        with open(lst, "w") as f:
            f.writelines(f"file '{p}'\n" for p in parts)
        _run(["-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", "-movflags", "+faststart", dst])
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
