Bible import format (JSON), one file can hold many languages:
{"en": {"Psalms": {"23": {"1": "The LORD is my shepherd...", "2": "..."}}},
 "yo": {"John": {"3": {"16": "..."}}}}
Book names must match app.py (e.g. "Psalms", "1 Samuel", "Song of Solomon").
Load with:  python seed.py data/yourfile.json
The KJV is public domain. Other translations are licensed: get permission from the publisher
(Bible Society, Biblica, Wycliffe/Bible.is) before loading them.
