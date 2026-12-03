#!/usr/bin/env python3
"""Stamp the service-worker cache name with a hash of the site's CODE files.

Usage:
  python scripts/stamp_sw.py           rewrite the CACHE line in site/sw.js
  python scripts/stamp_sw.py --check   print the would-be value, change nothing

The hash covers code only (every .js file under site/, including site/js/, plus style.css, index.html and the
manifest; never data.enc, never the commit SHA), so the
3-hourly data-only runs keep the same cache name and installed apps do not
reload. Any code change gives a new name, so installed apps pick it up.
Idempotent and deterministic. Standard library only.

Set STAMP_SITE_DIR to point at another copy of the site folder (used for tests).
"""
import hashlib
import os
import re
import sys
from pathlib import Path

SITE = Path(os.environ.get("STAMP_SITE_DIR") or Path(__file__).resolve().parent.parent / "site")
OTHER_CODE_FILES = ["style.css", "index.html", "manifest.webmanifest"]
CACHE_RE = re.compile(r'^const CACHE = "[^"\n]*";[ \t]*$', re.MULTILINE)
PLACEHOLDER = 'const CACHE = "garmin-@@";'


def code_files() -> list[str]:
    """Every .js file under site/ (recursively, sorted, so new modules are covered automatically) plus the other code files."""
    scripts = sorted(p.relative_to(SITE).as_posix() for p in SITE.rglob("*.js"))
    return OTHER_CODE_FILES + scripts


def compute() -> str:
    h = hashlib.sha256()
    for name in code_files():
        path = SITE / name
        if not path.exists():
            continue
        data = path.read_bytes().replace(b"\r\n", b"\n")
        if name == "sw.js":  # the CACHE line itself is not part of the hash
            text = data.decode("utf-8")
            if len(CACHE_RE.findall(text)) != 1:
                sys.exit('stamp_sw: expected exactly one \'const CACHE = "...";\' line in sw.js')
            data = CACHE_RE.sub(PLACEHOLDER, text).encode("utf-8")
        h.update(name.encode() + b"\0" + data + b"\0")
    return "garmin-" + h.hexdigest()[:10]


def main() -> None:
    value = compute()
    if "--check" in sys.argv[1:]:
        print(value)
        return
    sw = SITE / "sw.js"
    text = sw.read_bytes().decode("utf-8")
    new = CACHE_RE.sub(f'const CACHE = "{value}";', text)
    if new != text:
        sw.write_bytes(new.encode("utf-8"))
    print(value)


if __name__ == "__main__":
    main()
