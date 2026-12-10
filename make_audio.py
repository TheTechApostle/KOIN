"""Create the Bible audio in YOUR cloned voice (ElevenLabs), in a dramatic reading style.

Setup (Windows):
  set ELEVENLABS_API_KEY=your_key
  set ELEVENLABS_VOICE_ID=your_cloned_voice_id
Usage:
  python make_audio.py --estimate --all      (count characters, no cost, no key needed)
  python make_audio.py Psalms 23             (one chapter)
  python make_audio.py Psalms                (one book)
  python make_audio.py --all                 (everything; safe to stop and run again, finished chapters are skipped)
Dramatic feel: lower STABILITY and higher STYLE. Tune with  set EL_STABILITY=0.3  and  set EL_STYLE=0.65
"""
import json, os, sqlite3, sys, time, urllib.error, urllib.request
import app

KEY, VOICE = os.environ.get("ELEVENLABS_API_KEY"), os.environ.get("ELEVENLABS_VOICE_ID")
MODEL = os.environ.get("ELEVENLABS_MODEL", "eleven_multilingual_v2")
SETTINGS = {"stability": float(os.environ.get("EL_STABILITY", 0.30)), "similarity_boost": 0.85,
            "style": float(os.environ.get("EL_STYLE", 0.65)), "use_speaker_boost": True}
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static", "audio")
ORD = {"1": "First", "2": "Second", "3": "Third"}

def title(book, ch):
    w = book.split(" ", 1)
    name = (ORD[w[0]] + " " + w[1]) if w[0] in ORD and len(w) > 1 else book
    return f"Psalm {ch}." if book == "Psalms" else f"{name}, chapter {ch}."

def verses(book, ch):
    con = sqlite3.connect(app.DB)
    rows = con.execute("select text from verses where book=? and chapter=? and lang='en' order by verse", (book, ch)).fetchall()
    con.close(); return [r[0] for r in rows]

def chunks(parts, limit=4000):
    out, cur = [], ""
    for p in parts:
        if cur and len(cur) + len(p) > limit: out.append(cur); cur = ""
        cur += (" " if cur else "") + p
    if cur: out.append(cur)
    return out

def tts(text, prev="", nxt=""):
    body = {"text": text, "model_id": MODEL, "voice_settings": SETTINGS}
    if prev: body["previous_text"] = prev
    if nxt: body["next_text"] = nxt
    req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}?output_format=mp3_44100_128",
        json.dumps(body).encode(), {"xi-api-key": KEY, "Content-Type": "application/json", "Accept": "audio/mpeg"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=180) as r: return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503) and attempt < 3: time.sleep(6 * (attempt + 1)); continue
            sys.exit(f"ElevenLabs error {e.code}: {e.read().decode(errors='ignore')[:300]}")

def path_for(book, ch): return os.path.join(OUT, f"{book.replace(' ', '_')}_{ch}_en.mp3")

def do_chapter(book, ch):
    path = path_for(book, ch)
    if os.path.exists(path): return 0
    vs = verses(book, ch)
    if not vs: print(f"  {book} {ch}: no text loaded, skipped"); return 0
    parts = chunks([title(book, ch)] + vs)
    audio = b"".join(tts(t, parts[i - 1][-200:] if i else "", parts[i + 1][:200] if i + 1 < len(parts) else "") for i, t in enumerate(parts))
    os.makedirs(OUT, exist_ok=True); open(path + ".part", "wb").write(audio); os.replace(path + ".part", path)
    print(f"  done {book} {ch}"); return sum(map(len, parts))

def targets(args):
    if not args: sys.exit(__doc__)
    if args[0] == "--all": return [(n, c) for n, k in app.BOOKS for c in range(1, k + 1)]
    names = {n.lower(): (n, k) for n, k in app.BOOKS}
    if args[0].lower() not in names: sys.exit(f"Unknown book: {args[0]}")
    n, k = names[args[0].lower()]
    return [(n, int(args[1]))] if len(args) > 1 else [(n, c) for c in range(1, k + 1)]

def main():
    args = sys.argv[1:]; est = "--estimate" in args; args = [a for a in args if a != "--estimate"]
    todo = targets(args)
    if est:
        chars = sum(len(title(b, c)) + sum(map(len, verses(b, c))) for b, c in todo)
        have = sum(1 for b, c in todo if verses(b, c))
        print(f"{have} of {len(todo)} chapters have text loaded. About {chars:,} characters to narrate."); return
    if not (KEY and VOICE): sys.exit("Set ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID first (see the top of this file).")
    used = sum(do_chapter(b, c) for b, c in todo)
    print(f"Finished. Characters sent this run: {used:,}")

if __name__ == "__main__": main()
