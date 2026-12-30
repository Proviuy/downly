"""Downly's local-only video engine. Only use with content you're authorized to download."""
from __future__ import annotations

import os
import re
import secrets
import shutil
import tempfile
import threading
import time
from pathlib import Path
from urllib.parse import urlsplit

from flask import Flask, Response, jsonify, request, send_from_directory
from yt_dlp import YoutubeDL

ROOT = Path(__file__).resolve().parent
app = Flask(__name__, static_folder=None)
app.config["MAX_CONTENT_LENGTH"] = 8192
HOSTS = (
    "youtube.com", "youtu.be", "tiktok.com", "instagram.com",
    "twitter.com", "x.com", "twitch.tv", "kick.com",
)
FORMATS = {"mp4", "webm", "mkv", "mov", "m4v", "flv", "ts"}
MAX_SIZE = 1024 * 1024 * 1024
MAX_DURATION = 2 * 60 * 60
TOKEN_TTL = 15 * 60
cache = {}
cache_lock = threading.Lock()
work_lock = threading.Lock()


def validate_url(raw):
    if not isinstance(raw, str) or len(raw) > 2048:
        raise ValueError("Enlace inválido.")
    try:
        u = urlsplit(raw.strip())
        host = u.hostname or ""
        if (u.scheme != "https" or u.username or u.password or u.port is not None
                or not any(host == h or host.endswith("." + h) for h in HOSTS)):
            raise ValueError
    except ValueError:
        raise ValueError("Ingresá un enlace HTTPS válido de una plataforma compatible.") from None
    return raw.strip()


def options(info, ffmpeg):
    """Return exact available video variants, never audio-only or DRM formats."""
    available = []
    seen = set()
    for f in info.get("formats", []):
        vcodec = f.get("vcodec")
        acodec = f.get("acodec")
        ext = f.get("ext")
        fid = str(f.get("format_id") or "")
        if (not vcodec or vcodec == "none" or f.get("has_drm")
                or ext not in FORMATS or not re.fullmatch(r"[A-Za-z0-9_.-]+", fid)):
            continue
        height = f.get("height")
        if not height or f.get("protocol") in {"mhtml", "images"}:
            continue
        estimate = f.get("filesize") or f.get("filesize_approx")
        if estimate and estimate > MAX_SIZE:
            continue
        fps = f.get("fps") or 0
        has_audio = bool(acodec and acodec != "none")
        # Select an existing unprotected audio stream for separate video tracks.
        audio = None
        if not has_audio and ffmpeg:
            expected_ext = "m4a" if ext == "mp4" else "webm" if ext == "webm" else None
            matching = [
                a for a in info.get("formats", [])
                if expected_ext and a.get("ext") == expected_ext
                and a.get("vcodec") == "none" and a.get("acodec") not in {None, "none"}
                and not a.get("has_drm")
                and re.fullmatch(r"[A-Za-z0-9_.-]+", str(a.get("format_id") or ""))
            ]
            if matching:
                audio = max(matching, key=lambda a: a.get("abr") or a.get("tbr") or 0)
        if not has_audio and not audio:
            continue
        fmt_id = fid + ("+" + str(audio["format_id"]) if audio else "")
        codec = str(vcodec).split(".")[0]
        bitrate = round(f.get("tbr") or f.get("vbr") or 0)
        key = (height, fps, ext, codec, bitrate, has_audio)
        if key in seen:
            continue
        seen.add(key)
        label = f"{height}p" + (f" · {fps:g} fps" if fps else "")
        label += f" · {ext.upper()} · {codec.upper()}"
        if bitrate:
            label += f" · {bitrate} kbps"
        available.append((height, fps, bitrate, {
            "id": fmt_id, "label": label, "ext": ext,
            "merge": bool(audio),
        }))
    return [f for _, _, _, f in sorted(available, key=lambda x:x[:3], reverse=True)]


def ydl_options():
    return {
        "quiet": True, "no_warnings": True, "noplaylist": True,
        "socket_timeout": 25, "retries": 1, "fragment_retries": 1,
        "cachedir": False, "allow_unplayable_formats": False,
        # No user credentials, browser cookies, proxy, or access-control bypass.
        "max_filesize": MAX_SIZE,
    }


def check_info(info):
    if not isinstance(info, dict) or info.get("_type") in {"playlist", "multi_video"} or info.get("entries"):
        raise ValueError("Ingresá el enlace de un único video, no una lista.")
    if info.get("is_live") or info.get("live_status") in {"is_live", "is_upcoming"}:
        raise ValueError("Por ahora solo se admiten videos y clips publicados, no directos.")
    if info.get("duration", 0) and info["duration"] > MAX_DURATION:
        raise ValueError("La primera versión admite videos de hasta 2 horas.")
    if info.get("availability") in {"private", "premium_only", "subscriber_only", "needs_auth"}:
        raise ValueError("Este video requiere acceso restringido; usá las opciones oficiales de tu cuenta.")
    return info


def error(message, status=400):
    return jsonify(error=message), status


@app.before_request
def local_access():
    # This first release is a personal local tool, not a public extraction service.
    if request.host not in {"127.0.0.1:8765", "localhost:8765"}:
        return error("Host no autorizado.", 403)
    if request.path.startswith("/api/") and request.method == "POST":
        origin = request.headers.get("Origin")
        if origin and origin != "http://" + request.host:
            return error("Origen no autorizado.", 403)
        if request.headers.get("Sec-Fetch-Site") == "cross-site":
            return error("Origen no autorizado.", 403)
        if not request.is_json:
            return error("Se esperaba JSON.")


@app.get("/")
def frontend():
    return send_from_directory(ROOT, "index.html")


@app.get("/<any(style.css,script.js):filename>")
def static_file(filename):
    return send_from_directory(ROOT, filename)


@app.get("/api/health")
def health():
    return jsonify(ready=True)


@app.post("/api/inspect")
def inspect():
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or data.get("authorized") is not True:
        return error("Confirmá que tenés autorización para descargar este video.")
    try:
        url = validate_url(data.get("url"))
    except ValueError as exc:
        return error(str(exc))
    if not work_lock.acquire(blocking=False):
        return error("El motor está ocupado. Volvé a intentar en unos segundos.", 429)
    try:
        with YoutubeDL(ydl_options()) as ydl:
            info = check_info(ydl.extract_info(url, download=False))
        available = options(info, bool(shutil.which("ffmpeg")))
        if not available:
            return error("No hay formatos de video compatibles. Puede requerir FFmpeg o una opción oficial de descarga.", 422)
        token = secrets.token_urlsafe(32)
        now = time.monotonic()
        with cache_lock:
            for key in list(cache):
                if now - cache[key]["created"] > TOKEN_TTL:
                    cache.pop(key, None)
            while len(cache) >= 20:
                cache.pop(next(iter(cache)))
            cache[token] = {"url":url, "formats":{f["id"]:f for f in available}, "created":now}
        return jsonify(token=token, title=str(info.get("title") or "Video"),
                       uploader=str(info.get("uploader") or ""),
                       duration=info.get("duration"), thumbnail=info.get("thumbnail"),
                       formats=available)
    except ValueError as exc:
        return error(str(exc))
    except Exception:
        return error("No se pudo consultar el video. Es posible que la plataforma no permita acceder al archivo.", 422)
    finally:
        work_lock.release()


@app.post("/api/download")
def download():
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or data.get("authorized") is not True:
        return error("Confirmá que tenés autorización para descargar este video.")
    token, format_id = data.get("token"), data.get("format")
    if not isinstance(token, str) or not isinstance(format_id, str):
        return error("Selección inválida.")
    with cache_lock:
        entry = cache.get(token)
        if not entry or time.monotonic() - entry["created"] > TOKEN_TTL:
            return error("La consulta expiró. Buscá el video nuevamente.", 410)
        selected = entry["formats"].get(format_id)
    if not selected:
        return error("La calidad seleccionada no está disponible.")
    if not work_lock.acquire(blocking=False):
        return error("El motor está ocupado. Volvé a intentar más tarde.", 429)
    folder = tempfile.TemporaryDirectory(prefix="downly-")
    path = Path(folder.name)
    try:
        opts = ydl_options()
        opts.update({"format":format_id,"outtmpl":str(path / "video.%(ext)s")})
        if selected["merge"]:
            opts["merge_output_format"] = selected["ext"]
        with YoutubeDL(opts) as ydl:
            check_info(ydl.extract_info(entry["url"], download=True))
        files = [p for p in path.iterdir() if p.is_file() and p.suffix.lstrip(".").lower() in FORMATS]
        if len(files) != 1 or files[0].stat().st_size > MAX_SIZE:
            raise ValueError("El archivo no pudo prepararse o supera el límite de 1 GB.")
        file = files[0]
        size = file.stat().st_size
        def stream():
            try:
                with file.open("rb") as handle:
                    while chunk := handle.read(1024 * 1024):
                        yield chunk
            finally:
                folder.cleanup()
        response = Response(stream(), mimetype="application/octet-stream",
                            headers={"Content-Disposition":f'attachment; filename="downly-video{file.suffix}"',
                                     "Content-Length":str(size), "Cache-Control":"no-store"})
        response.call_on_close(folder.cleanup)
        return response
    except ValueError as exc:
        folder.cleanup()
        return error(str(exc), 422)
    except Exception:
        folder.cleanup()
        return error("No se pudo descargar esta calidad. Probá otra opción autorizada.", 422)
    finally:
        work_lock.release()


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8765, debug=False)
