"""Load a Bible translation into KOIN's Bible reader.

Usage:
  python import_bible.py LANG FILE                 # eBible "VPL" text: one verse per line, e.g.  GEN 1:1 In the beginning...
  python import_bible.py LANG FILE --vref vref.txt # verse-per-line file aligned to a vref.txt (BibleNLP/ebible corpus)

LANG is the code used by the language picker: en, es, sw, pcm, ha, ig, yo ...
Example (Nigerian Pidgin): download pcm_vpl.zip from https://ebible.org/pcm/, unzip it, then
  python import_bible.py pcm pcm_vpl.txt
The database used is walk.db (or DB_PATH). Existing verses of that language are replaced.
"""
import re, sys, sqlite3, argparse
import app

CODES = ("GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL "
         "MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV").split()
NAME = {c: b[0] for c, b in zip(CODES, app.BOOKS)}
REF = re.compile(r"^([1-3]?[A-Za-z]{2,3})\s+(\d+):(\d+)$")

def rows_from(path, vref):
    lines = open(path, encoding="utf-8-sig").read().split("\n")
    if vref:
        refs = open(vref, encoding="utf-8-sig").read().split("\n")
        if len(refs) != len(lines): sys.exit(f"{path} has {len(lines)} lines but {vref} has {len(refs)}; they must match.")
        pairs = zip(refs, lines)
    else:
        pairs = (ln.strip().split(None, 2)[:2] and (" ".join(ln.strip().split(None, 2)[:2]), ln.strip().split(None, 2)[2] if len(ln.strip().split(None, 2)) > 2 else "") for ln in lines if ln.strip() and not ln.startswith("#"))
    for ref, text in pairs:
        m = REF.match(ref.strip()); text = text.strip()
        if not m or not text or text == "<range>": continue
        code = m.group(1).upper()
        if code in NAME: yield (NAME[code], int(m.group(2)), int(m.group(3)), text)

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("lang"); ap.add_argument("file"); ap.add_argument("--vref")
    a = ap.parse_args()
    if not re.fullmatch(r"[a-z]{2,3}", a.lang): sys.exit("LANG must be 2-3 lowercase letters, e.g. pcm")
    rows = list(rows_from(a.file, a.vref))
    books = {r[0] for r in rows}
    if len(books) < 27: sys.exit(f"Only {len(books)} books recognised. Is this the right file/format? (expected 27 for a New Testament, 66 for a full Bible)")
    con = sqlite3.connect(app.DB)
    con.execute("delete from verses where lang=?", (a.lang,))
    con.executemany("insert or replace into verses values(?,?,?,?,?)", [(b, c, v, a.lang, t) for b, c, v, t in rows]); con.commit()
    print(f"Loaded {len(rows)} verses in {len(books)} books as '{a.lang}' into {app.DB}.")
    if len(books) < 66: print("Note: this is a partial Bible; missing books will show as empty in the reader.")
