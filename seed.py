"""Load Bible text already in this app's format:  python seed.py data/yourfile.json
For the full KJV use import_kjv.py instead."""
import os, sys, app
if len(sys.argv) != 2 or not os.path.exists(sys.argv[1]):
    sys.exit("File not found. For the KJV, download it and run:  python import_kjv.py en_kjv.json")
app.load_bible(sys.argv[1]); print("Loaded", sys.argv[1])
