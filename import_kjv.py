"""Convert a downloaded KJV JSON file and load it into the app.

Expected input: a JSON list of 66 books, each like {"name": "...", "chapters": [["verse 1", "verse 2"], ...]}
(for example en_kjv.json from the public GitHub project thiagobodruk/bible).

Usage:  python import_kjv.py path\\to\\en_kjv.json
"""
import json, os, sys
import app

if len(sys.argv) != 2 or not os.path.exists(sys.argv[1]):
    sys.exit("Give the path to the downloaded KJV json file, e.g.  python import_kjv.py en_kjv.json")

books = json.load(open(sys.argv[1], encoding="utf-8-sig"))
if len(books) != 66:
    sys.exit(f"Expected 66 books but found {len(books)}. This is not the right file.")

out = {}
for (name, n_ch), b in zip(app.BOOKS, books):
    chs = b["chapters"]
    if len(chs) != n_ch:
        print(f"Warning: {name} has {len(chs)} chapters in the file, expected {n_ch}")
    out[name] = {str(i + 1): {str(j + 1): v.strip() for j, v in enumerate(ch)} for i, ch in enumerate(chs)}

os.makedirs("data", exist_ok=True)
json.dump({"en": out}, open("data/kjv.json", "w", encoding="utf-8"), ensure_ascii=False)
app.load_bible("data/kjv.json")
print("Done. Full KJV loaded. Restart the app and open the Bible tab.")
