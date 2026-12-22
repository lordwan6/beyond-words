"""Shared helpers for the Beyond Words Python tools.

Everything here follows docs/contracts.md:
  * normalize()      -> §2 (must behave exactly like js/core/normalize.js)
  * pattern helpers  -> §2 portable regex subset
  * JSON / CSV I/O   -> UTF-8 everywhere (CSV read with "utf-8-sig" for the BOM)

Only the standard library is used.
"""
from __future__ import annotations

import csv
import json
import re
import sys
import unicodedata
from pathlib import Path

# --------------------------------------------------------------------------
# Paths & constants
# --------------------------------------------------------------------------
TOOLS_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = TOOLS_DIR.parent
DEFAULT_DATA_DIR = PROJECT_ROOT / "public" / "data"
FIXTURES_DIR = TOOLS_DIR / "tests" / "fixtures"

CONTENT_FILES = {
    "expressions": "expressions.json",
    "l1": "l1_transfer.json",
    "test": "test.json",
    "sus": "sus.json",
}
# Lesson content added in v0.4.0. Not needed for scoring, so a data folder without them is still valid.
LESSON_FILES = {
    "extra": "extra.json",
    "course": "course.json",
}

CATEGORY_IDS = ("daily", "idioms", "social", "feelings")
LEVELS = ("A2", "B1", "B2")
SIMILARITY_TYPES = ("direct", "different_image", "no_equivalent")
PHASES = ("pre", "post", "delayed")
EVENT_TYPES = ("session_start", "card_view", "quiz", "sentence",
               "test_a", "test_b", "survey")
EVENT_COLUMNS = ["id", "student", "type", "expression_id", "phase", "item_id",
                 "answer", "correct", "auto_match", "attempt_no", "ms", "ts",
                 "v", "feedback"]

SIMILARITY_TR = {
    "direct": "Birebir karşılık (aynı imge)",
    "different_image": "İmgesi farklı karşılık",
    "no_equivalent": "Türkçe karşılığı yok",
}
PHASE_TR = {"pre": "Ön-test", "post": "Son-test", "delayed": "Gecikmeli test"}

# --------------------------------------------------------------------------
# Console output (Windows consoles / pipes may not be UTF-8)
# --------------------------------------------------------------------------

def setup_console() -> None:
    """Make print() safe for Turkish characters and ✓/✗ symbols."""
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):  # pragma: no cover - exotic streams
            pass


# --------------------------------------------------------------------------
# §2 normalize
# --------------------------------------------------------------------------
_QUOTE_TABLE = str.maketrans({
    "’": "'",  # ’
    "‘": "'",  # ‘
    "ʼ": "'",  # ʼ
    "´": "'",  # ´
    "`": "'",
    "“": '"',  # “
    "”": '"',  # ”
})

# Exactly the characters matched by JavaScript's \s (WhiteSpace + LineTerminator),
# which is also the set String.prototype.trim() removes. Python's own \s differs
# (it also matches U+001C-U+001F and U+0085, but not U+FEFF), so it is spelled out.
_JS_WHITESPACE = ("\t\n\u000b\u000c\r    - "
                  "    　﻿")
_WS_RUN = re.compile("[" + _JS_WHITESPACE + "]+")


def normalize(text) -> str:
    """contracts §2: NFC → unify quotes → lowercase → Turkish i fix → collapse whitespace, trim."""
    if text is None:
        return ""
    s = unicodedata.normalize("NFC", str(text))       # 1
    s = s.translate(_QUOTE_TABLE)                      # 2
    s = s.lower()                                      # 3
    # 4 Turkish keyboard fix: "İ".lower() == "i̇" → "i"; dotless "ı" → "i"
    s = s.replace("i̇", "i").replace("ı", "i")
    s = _WS_RUN.sub(" ", s)                            # 5
    return s.strip(" ")


# --------------------------------------------------------------------------
# §2 patterns (portable regex subset)
# --------------------------------------------------------------------------
# JavaScript compiles patterns with only the `i` flag (no `u`), so \w, \b and \d
# are ASCII-only there. re.ASCII gives Python the same semantics; without it
# e.g. r"\bnine\b" would behave differently next to "ş", "ğ", "ı" ...
PATTERN_FLAGS = re.IGNORECASE | re.ASCII

_INLINE_FLAG_CHARS = set("aiLmsux-")


class PatternError(ValueError):
    """Raised when a pattern is outside the portable subset or does not compile."""


def find_forbidden(pattern: str) -> list[str]:
    """Return Turkish descriptions of non-portable constructs found in `pattern`.

    Forbidden by the contract: lookbehind, named groups, \\p{...}, inline flags,
    backreferences. Also rejected because JS and Python disagree on them:
    atomic groups, possessive quantifiers, comments, conditionals, \\A \\Z \\z \\G,
    the `{,n}` quantifier and the empty classes `[]` / `[^]`.
    """
    problems: list[str] = []

    def add(msg: str) -> None:
        if msg not in problems:
            problems.append(msg)

    if not isinstance(pattern, str):
        return ["kalıp metin (string) değil"]
    if pattern == "":
        return ["boş kalıp"]

    p = pattern
    n = len(p)
    i = 0
    in_class = False
    prev_quantifier = False  # previous token was a quantifier (for possessive check)
    while i < n:
        c = p[i]
        nxt = p[i + 1] if i + 1 < n else ""
        if c == "\\":
            if nxt in ("p", "P"):
                add("Unicode özelliği (\\p{...}) yasak")
            elif nxt == "k":
                add("isimli geri başvuru (\\k<...>) yasak")
            elif nxt.isdigit() and nxt != "0" and not in_class:
                add("geri başvuru (\\1 ...) yasak")
            elif nxt in ("A", "Z", "z", "G") and not in_class:
                add(f"\\{nxt} yalnızca Python'da çalışır")
            elif nxt == "":
                add("kalıp ters bölü (\\) ile bitiyor")
            i += 2
            prev_quantifier = False
            continue
        if in_class:
            if c == "]":
                in_class = False
            i += 1
            continue
        if c == "[":
            rest = p[i + 1:i + 3]
            if rest.startswith("]") or rest == "^]":
                add("boş karakter sınıfı ([] veya [^]) JS ve Python'da farklı çalışır")
            in_class = True
            # a ']' right after '[' or '[^' is literal in Python; skip it
            i += 1
            if i < n and p[i] == "^":
                i += 1
            if i < n and p[i] == "]":
                i += 1
            prev_quantifier = False
            continue
        if c == "(" and nxt == "?":
            third = p[i + 2] if i + 2 < n else ""
            fourth = p[i + 3] if i + 3 < n else ""
            if third in (":", "=", "!"):
                i += 3
                prev_quantifier = False
                continue
            if third == "<" and fourth in ("=", "!"):
                add("geriye bakış (lookbehind) yasak")
            elif third == "<" or third == "P":
                add("isimli grup yasak")
            elif third == ">":
                add("atomik grup (?>...) yalnızca Python'da çalışır")
            elif third == "#":
                add("yorum grubu (?#...) yasak")
            elif third == "(":
                add("koşullu grup yasak")
            elif third in _INLINE_FLAG_CHARS:
                add("satır içi bayrak ((?i) gibi) yasak")
            else:
                add("bilinmeyen (?...) yapısı")
            i += 3
            prev_quantifier = False
            continue
        if c == "{":
            m = re.match(r"\{(\d*)(,?)(\d*)\}", p[i:])
            if m:
                lo, comma, hi = m.groups()
                if lo == "" and (comma or hi):
                    add("{,n} niceleyicisi JS ve Python'da farklı çalışır")
                i += m.end()
                prev_quantifier = lo != ""
                if prev_quantifier and i < n and p[i] == "+":
                    add("sahiplenici niceleyici (a{2}+) yalnızca Python'da çalışır")
                continue
            i += 1
            prev_quantifier = False
            continue
        if c in "*+?":
            if prev_quantifier and c == "+":
                add("sahiplenici niceleyici (a*+, a++) yalnızca Python'da çalışır")
            # "+?" / "*?" / "??" are lazy quantifiers (fine); the '?' ends it
            if prev_quantifier and c == "?":
                prev_quantifier = False
            else:
                prev_quantifier = True
            i += 1
            continue
        prev_quantifier = False
        i += 1
    if in_class:
        add("kapanmamış karakter sınıfı")
    return problems


def pattern_warnings(pattern: str) -> list[str]:
    """Portability hints that are not errors (e.g. non-ASCII capitals)."""
    out = []
    if isinstance(pattern, str) and any(ch.isupper() and ord(ch) > 127 for ch in pattern):
        out.append("kalıpta ASCII dışı büyük harf var; metin küçük harfe çevrildiği için eşleşmeyebilir")
    return out


def compile_pattern(pattern: str) -> re.Pattern:
    """Compile one portable pattern. Raises PatternError with a Turkish message."""
    problems = find_forbidden(pattern)
    if problems:
        raise PatternError(f"{pattern!r}: " + "; ".join(problems))
    try:
        rx = re.compile(pattern, PATTERN_FLAGS)
    except re.error as exc:
        raise PatternError(f"{pattern!r}: derlenemedi ({exc})") from exc
    if rx.search("") is not None:
        raise PatternError(f"{pattern!r}: boş metinle bile eşleşiyor (her metni yakalar)")
    return rx


def compile_patterns(patterns) -> list[re.Pattern]:
    """Compile a list of patterns (raises PatternError on the first bad one)."""
    if not isinstance(patterns, list) or not patterns:
        raise PatternError("patterns boş olmayan bir liste olmalı")
    return [compile_pattern(p) for p in patterns]


def matches(text, compiled) -> bool:
    """contracts §2: True if ANY compiled pattern is found in normalize(text)."""
    norm = normalize(text)
    return any(rx.search(norm) for rx in compiled)


def try_compile(patterns) -> tuple[list[re.Pattern], list[str]]:
    """Compile what can be compiled; return (compiled, error messages)."""
    compiled, errors = [], []
    if not isinstance(patterns, list) or not patterns:
        return [], ["patterns boş olmayan bir liste olmalı"]
    for p in patterns:
        try:
            compiled.append(compile_pattern(p))
        except PatternError as exc:
            errors.append(str(exc))
    return compiled, errors


# --------------------------------------------------------------------------
# JSON / CSV
# --------------------------------------------------------------------------

def load_json(path):
    """Read a UTF-8 JSON file (a BOM is tolerated)."""
    return json.loads(Path(path).read_text(encoding="utf-8-sig"))


def dump_json(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, indent=2) + "\n"


def save_json(path, obj) -> None:
    """Write JSON as UTF-8, ensure_ascii=False, indent=2, trailing newline, LF."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(dump_json(obj), encoding="utf-8", newline="\n")


def read_csv(path) -> list[dict]:
    """Read a CSV (UTF-8, optional BOM) into a list of dicts with trimmed headers."""
    with open(path, encoding="utf-8-sig", newline="") as fh:
        reader = csv.reader(fh)
        rows = list(reader)
    if not rows:
        return []
    header = [h.strip() for h in rows[0]]
    out = []
    for raw in rows[1:]:
        if not raw or all(cell.strip() == "" for cell in raw):
            continue
        row = {}
        for idx, name in enumerate(header):
            row[name] = raw[idx] if idx < len(raw) else ""
        out.append(row)
    return out


def write_csv(path, header, rows, bom: bool = True) -> None:
    """Write a CSV like the JS exporter does: UTF-8 (+BOM), CRLF, RFC 4180 quoting."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8-sig" if bom else "utf-8", newline="") as fh:
        writer = csv.writer(fh, lineterminator="\r\n")
        writer.writerow(header)
        for row in rows:
            if isinstance(row, dict):
                writer.writerow([_csv_cell(row.get(h)) for h in header])
            else:
                writer.writerow([_csv_cell(v) for v in row])


def _csv_cell(value) -> str:
    if value is None:
        return ""
    if value is True:
        return "true"
    if value is False:
        return "false"
    return str(value)


def parse_bool(cell):
    """CSV boolean: 'true'/'false' → bool, empty → None."""
    if cell is None:
        return None
    s = str(cell).strip().lower()
    if s == "true":
        return True
    if s == "false":
        return False
    return None


def parse_int(cell):
    try:
        return int(str(cell).strip())
    except (TypeError, ValueError):
        return None


def parse_float(cell):
    if cell is None:
        return None
    s = str(cell).strip().replace(",", ".")
    if s == "":
        return None
    try:
        return float(s)
    except ValueError:
        return None


# --------------------------------------------------------------------------
# Content loading
# --------------------------------------------------------------------------

def content_paths(data_dir) -> dict:
    data_dir = Path(data_dir)
    return {key: data_dir / name for key, name in CONTENT_FILES.items()}


def load_content(data_dir) -> dict:
    """Load the four content files into {'expressions','l1','test','sus'}."""
    return {key: load_json(path) for key, path in content_paths(data_dir).items()}


def load_lessons(data_dir) -> dict:
    """extra.json and course.json (None when a file is missing)."""
    paths = {key: Path(data_dir) / name for key, name in LESSON_FILES.items()}
    return {key: load_json(p) if p.is_file() else None for key, p in paths.items()}


def has_content(data_dir) -> bool:
    return all(p.is_file() for p in content_paths(data_dir).values())


def resolve_path(arg, default) -> Path:
    """CLI path argument (relative to the current directory) or a default."""
    return Path(arg).expanduser().resolve() if arg else Path(default)
