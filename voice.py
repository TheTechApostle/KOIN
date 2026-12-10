"""Serves narrated chapter audio if it exists (your voice), otherwise the app falls back to the browser voice."""
import os, re
from flask import jsonify, request

def register(app, books):
    valid = {n for n, _ in books}
    base = app.static_folder

    @app.get("/api/audio/<book>/<int:ch>")
    def audio(book, ch):
        lang = request.args.get("lang", "en")
        url = None
        if book in valid and re.fullmatch(r"[a-z]{2,3}", lang):
            fn = f"{book.replace(' ', '_')}_{ch}_{lang}.mp3"
            if os.path.exists(os.path.join(base, "audio", fn)): url = "/static/audio/" + fn
        bed = "/static/music/bed.mp3" if os.path.exists(os.path.join(base, "music", "bed.mp3")) else None
        return jsonify(url=url, bed=bed)
