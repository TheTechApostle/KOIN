"""Saving uploaded photos, audio and short videos with basic checks, plus the allowed colour blends."""
import os, re, shutil, subprocess, uuid

IMG = (".jpg", ".jpeg", ".png", ".webp", ".gif")
AUD = (".mp3", ".m4a", ".aac", ".wav", ".ogg", ".webm", ".mp4")
VID = (".mp4", ".mov", ".m4v", ".webm")
LIMIT_MB = {"image": 8, "audio": 10, "video": 25}
MAX_VIDEO_SECONDS = 30
BG_IDS = {"dawn", "ocean", "royal", "grace", "ember", "forest", "night", "amethyst", "gold", "rose"}

def valid_bg(v):
    return v in BG_IDS or bool(re.fullmatch(r"c:#[0-9a-fA-F]{6},#[0-9a-fA-F]{6}", v or ""))

def mp4_seconds(path):
    """Read the length from an MP4/MOV header (the 'mvhd' box)."""
    with open(path, "rb") as f: data = f.read()
    i = data.find(b"mvhd")
    if i < 0 or len(data) < i + 36: return None
    if data[i + 4] == 1: ts, dur = int.from_bytes(data[i + 24:i + 28], "big"), int.from_bytes(data[i + 28:i + 36], "big")
    else: ts, dur = int.from_bytes(data[i + 16:i + 20], "big"), int.from_bytes(data[i + 20:i + 24], "big")
    return dur / ts if ts else None

def probe_seconds(path):
    """Use ffprobe if it is installed."""
    if not shutil.which("ffprobe"): return None
    try:
        out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path], capture_output=True, text=True, timeout=15).stdout.strip()
        return float(out)
    except Exception:
        return None

def save(file, kind, folder):
    """Returns (url, error). kind is 'image', 'audio' or 'video'."""
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in {"image": IMG, "audio": AUD, "video": VID}[kind]: return None, f"That {kind} format isn’t supported"
    os.makedirs(folder, exist_ok=True)
    name = uuid.uuid4().hex + ext; path = os.path.join(folder, name); file.save(path)
    if os.path.getsize(path) > LIMIT_MB[kind] * 1024 * 1024:
        os.remove(path); return None, f"That {kind} file is too large (maximum {LIMIT_MB[kind]} MB)"
    if kind == "video":
        sec = mp4_seconds(path) if ext in (".mp4", ".mov", ".m4v") else None
        if sec is None: sec = probe_seconds(path)
        if sec is not None and sec > MAX_VIDEO_SECONDS + 1:
            os.remove(path); return None, "Videos can be 30 seconds at most"
    return "/static/uploads/" + name, None
