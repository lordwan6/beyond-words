"""Beyond Words — content validator (docs/contracts.md §2–§3).

Usage:
    python tools/validate_content.py [--data public/data]

Checks expressions.json, l1_transfer.json, test.json and sus.json, plus the
lesson content in extra.json and course.json when these files exist. Prints a
Turkish summary (✓ / ✗ / ⚠ lines). Exit code 1 if there is any error;
warnings never fail the run.
"""
from __future__ import annotations

import argparse
import re
import sys
from collections import Counter
from pathlib import Path

import common as C

MAX_LINES_PER_CHECK = 25


# --------------------------------------------------------------------------
# Report
# --------------------------------------------------------------------------
class Section:
    def __init__(self, title: str):
        self.title = title
        self.checks: dict[str, list[str]] = {}
        self.warnings: list[str] = []
        self.infos: list[str] = []

    def check(self, label: str) -> str:
        self.checks.setdefault(label, [])
        return label

    def error(self, label: str, msg: str) -> None:
        self.checks.setdefault(label, []).append(msg)

    def warn(self, msg: str) -> None:
        self.warnings.append(msg)

    def info(self, msg: str) -> None:
        self.infos.append(msg)

    @property
    def error_count(self) -> int:
        return sum(len(v) for v in self.checks.values())


class Report:
    def __init__(self):
        self.sections: list[Section] = []

    def section(self, title: str) -> Section:
        for s in self.sections:
            if s.title == title:
                return s
        s = Section(title)
        self.sections.append(s)
        return s

    @property
    def errors(self) -> list[str]:
        return [f"[{s.title}] {m}" for s in self.sections for msgs in s.checks.values() for m in msgs]

    @property
    def warnings(self) -> list[str]:
        return [f"[{s.title}] {w}" for s in self.sections for w in s.warnings]

    def has_error(self, fragment: str) -> bool:
        return any(fragment in e for e in self.errors)

    def has_warning(self, fragment: str) -> bool:
        return any(fragment in w for w in self.warnings)

    def lines(self) -> list[str]:
        out = []
        for s in self.sections:
            out.append("")
            out.append(f"[{s.title}]")
            for label, msgs in s.checks.items():
                if not msgs:
                    out.append(f"  ✓ {label}")
                    continue
                out.append(f"  ✗ {label}  ({len(msgs)} hata)")
                for m in msgs[:MAX_LINES_PER_CHECK]:
                    out.append(f"      - {m}")
                if len(msgs) > MAX_LINES_PER_CHECK:
                    out.append(f"      … ve {len(msgs) - MAX_LINES_PER_CHECK} hata daha")
            for w in s.warnings:
                out.append(f"  ⚠ {w}")
            for i in s.infos:
                out.append(f"  ℹ {i}")
        return out


# --------------------------------------------------------------------------
# small helpers
# --------------------------------------------------------------------------

def _is_str(v, allow_empty=False) -> bool:
    return isinstance(v, str) and (allow_empty or v.strip() != "")


def _is_int(v) -> bool:
    return isinstance(v, int) and not isinstance(v, bool)


def _short(text, n=70) -> str:
    s = str(text)
    return s if len(s) <= n else s[: n - 1] + "…"


def _compile_into(sec: Section, label: str, owner: str, patterns) -> list:
    compiled, errors = C.try_compile(patterns)
    for e in errors:
        sec.error(label, f"{owner}: {e}")
    if isinstance(patterns, list):
        for p in patterns:
            for w in C.pattern_warnings(p):
                sec.warn(f"{owner}: {p!r} → {w}")
    return compiled


def _unique_options(options) -> bool:
    norm = [C.normalize(o) for o in options]
    return len(set(norm)) == len(norm)


# --------------------------------------------------------------------------
# expressions.json
# --------------------------------------------------------------------------

def validate_expressions(doc, rep: Report) -> dict:
    sec = rep.section("expressions.json")
    ctx = {"by_id": {}, "compiled": {}, "ids": [], "ok": False}

    L_STRUCT = sec.check("Dosya yapısı (version, categories, expressions)")
    if not isinstance(doc, dict):
        sec.error(L_STRUCT, "kök bir JSON nesnesi değil")
        return ctx
    if not _is_int(doc.get("version")):
        sec.error(L_STRUCT, "version bir tam sayı olmalı")
    cats = doc.get("categories")
    cat_ids: list[str] = []
    if not isinstance(cats, list):
        sec.error(L_STRUCT, "categories bir liste olmalı")
    else:
        for c in cats:
            if not isinstance(c, dict) or not _is_str(c.get("id")):
                sec.error(L_STRUCT, f"geçersiz kategori: {_short(c)}")
                continue
            cat_ids.append(c["id"])
            for key in ("en", "tr"):
                if not _is_str(c.get(key)):
                    sec.error(L_STRUCT, f"kategori {c['id']}: '{key}' boş olamaz")
        if sorted(cat_ids) != sorted(C.CATEGORY_IDS):
            sec.error(L_STRUCT, f"kategoriler tam olarak {', '.join(C.CATEGORY_IDS)} olmalı (bulunan: {', '.join(cat_ids)})")
    exprs = doc.get("expressions")
    if not isinstance(exprs, list):
        sec.error(L_STRUCT, "expressions bir liste olmalı")
        return ctx

    L_COUNT = sec.check("En az bir ifade var")
    if not exprs:
        sec.error(L_COUNT, "ifade listesi boş")

    L_IDS = sec.check("Kimlikler (e01, e02 …, tekrar yok)")
    L_FIELDS = sec.check("Zorunlu alanlar ve türleri (§3.1)")
    L_ENUMS = sec.check("Sabit değerler (category, level, similarity, group, verified)")
    L_DLG = sec.check("Diyalog: 2–4 satır, konuşmacı A/B, en az bir satır ifadeyle eşleşiyor")
    L_QUIZ = sec.check("Uygulama quiz'i: 3–4 farklı seçenek, cevap indeksi geçerli")
    L_PRAC = sec.check("Alıştırmalar: tam 2 durum, kimlikler eXXp1 / eXXp2")
    L_PAT = sec.check("Kalıplar derleniyor ve taşınabilir alt kümede (§2)")
    L_POS = sec.check("match.positive (≥3) cümlelerinin hepsi eşleşiyor")
    L_NEG = sec.check("match.negative (≥2) cümlelerinin hiçbiri eşleşmiyor")
    L_LEAK = sec.check("Alıştırma durumlarında cevap sızıntısı yok (tr + en)")
    L_DUP = sec.check("İfade metinleri birbirinden farklı")

    seen_ids: set[str] = set()
    seen_texts: dict[str, str] = {}
    sim_counts: Counter = Counter()
    cat_counts: Counter = Counter()
    level_counts: Counter = Counter()

    for idx, e in enumerate(exprs):
        if not isinstance(e, dict):
            sec.error(L_FIELDS, f"#{idx + 1}: ifade bir nesne değil")
            continue
        eid = e.get("id")
        owner = eid if _is_str(eid) else f"#{idx + 1}"
        if not _is_str(eid) or not re.fullmatch(r"e\d{2}", eid):
            sec.error(L_IDS, f"{owner}: kimlik 'e01' biçiminde olmalı")
        elif eid in seen_ids:
            sec.error(L_IDS, f"{eid}: kimlik tekrar ediyor")
        if _is_str(eid):
            seen_ids.add(eid)
            ctx["by_id"][eid] = e
            ctx["ids"].append(eid)

        # --- simple fields
        for key in ("text", "tr_meaning", "literal_tr", "en_explanation", "usage_note_tr"):
            if not _is_str(e.get(key)):
                sec.error(L_FIELDS, f"{owner}: '{key}' boş olmayan bir metin olmalı")
        tr_eq = e.get("tr_equivalent", "<yok>")
        if tr_eq == "<yok>":
            sec.error(L_FIELDS, f"{owner}: 'tr_equivalent' alanı eksik (yoksa null yazılmalı)")
        elif tr_eq is not None and not _is_str(tr_eq):
            sec.error(L_FIELDS, f"{owner}: 'tr_equivalent' metin ya da null olmalı")
        if _is_str(e.get("text")):
            key = C.normalize(e["text"])
            if key in seen_texts:
                sec.error(L_DUP, f"{owner}: metni {seen_texts[key]} ile aynı")
            else:
                seen_texts[key] = owner

        # --- enums
        cat = e.get("category")
        if cat not in C.CATEGORY_IDS or (cat_ids and cat not in cat_ids):
            sec.error(L_ENUMS, f"{owner}: geçersiz category {cat!r}")
        else:
            cat_counts[cat] += 1
        lvl = e.get("level")
        if lvl not in C.LEVELS:
            sec.error(L_ENUMS, f"{owner}: geçersiz level {lvl!r} (A2/B1/B2)")
        else:
            level_counts[lvl] += 1
        sim = e.get("similarity")
        if sim not in C.SIMILARITY_TYPES:
            sec.error(L_ENUMS, f"{owner}: geçersiz similarity {sim!r}")
        else:
            sim_counts[sim] += 1
            if sim == "no_equivalent" and _is_str(tr_eq):
                sec.warn(f"{owner}: similarity 'no_equivalent' ama tr_equivalent dolu ({_short(tr_eq, 40)})")
            if sim in ("direct", "different_image") and tr_eq is None:
                sec.warn(f"{owner}: similarity '{sim}' ama tr_equivalent null")
        if "group" not in e:
            sec.error(L_ENUMS, f"{owner}: 'group' alanı eksik (null olmalı)")
        elif e.get("group") not in (None, "taught", "hidden"):
            sec.error(L_ENUMS, f"{owner}: geçersiz group {e.get('group')!r}")
        if not isinstance(e.get("verified"), bool):
            sec.error(L_ENUMS, f"{owner}: 'verified' true/false olmalı")

        # --- patterns
        match = e.get("match")
        compiled = []
        if not isinstance(match, dict):
            sec.error(L_PAT, f"{owner}: 'match' nesnesi eksik")
            match = {}
        else:
            compiled = _compile_into(sec, L_PAT, owner, match.get("patterns"))
        if _is_str(eid) and compiled:
            ctx["compiled"][eid] = compiled

        pos = match.get("positive")
        if not isinstance(pos, list) or len(pos) < 3 or not all(_is_str(s) for s in pos):
            sec.error(L_POS, f"{owner}: en az 3 olumlu örnek cümle gerekli")
            pos = [s for s in pos if _is_str(s)] if isinstance(pos, list) else []
        neg = match.get("negative")
        if not isinstance(neg, list) or len(neg) < 2 or not all(_is_str(s) for s in neg):
            sec.error(L_NEG, f"{owner}: en az 2 olumsuz (yakın ama yanlış) cümle gerekli")
            neg = [s for s in neg if _is_str(s)] if isinstance(neg, list) else []
        if compiled:
            for s in pos:
                if not C.matches(s, compiled):
                    sec.error(L_POS, f"{owner}: eşleşmiyor → \"{_short(s)}\"")
            for s in neg:
                if C.matches(s, compiled):
                    sec.error(L_NEG, f"{owner}: eşleşmemesi gerekirken eşleşiyor → \"{_short(s)}\"")
            if _is_str(e.get("text")) and not C.matches(e["text"], compiled):
                sec.warn(f"{owner}: ifadenin kendi metni kalıplarla eşleşmiyor → \"{_short(e['text'])}\"")

        # --- dialogue
        dlg = e.get("dialogue")
        if not isinstance(dlg, list) or not 2 <= len(dlg) <= 4:
            sec.error(L_DLG, f"{owner}: diyalog 2–4 satır olmalı")
            dlg = dlg if isinstance(dlg, list) else []
        any_line = False
        for ln_no, line in enumerate(dlg, 1):
            if not isinstance(line, dict) or line.get("speaker") not in ("A", "B") or not _is_str(line.get("text")):
                sec.error(L_DLG, f"{owner}: diyalog satırı {ln_no} geçersiz (speaker A/B, text dolu olmalı)")
                continue
            if compiled and C.matches(line["text"], compiled):
                any_line = True
        if compiled and dlg and not any_line:
            sec.error(L_DLG, f"{owner}: hiçbir diyalog satırı ifadeyle eşleşmiyor")

        # --- quiz
        quiz = e.get("quiz")
        if not isinstance(quiz, dict):
            sec.error(L_QUIZ, f"{owner}: 'quiz' nesnesi eksik")
        else:
            opts = quiz.get("options")
            if not _is_str(quiz.get("question")):
                sec.error(L_QUIZ, f"{owner}: quiz sorusu boş")
            if not isinstance(opts, list) or not 3 <= len(opts) <= 4 or not all(_is_str(o) for o in opts):
                sec.error(L_QUIZ, f"{owner}: quiz 3–4 dolu seçenek içermeli")
            else:
                if not _unique_options(opts):
                    sec.error(L_QUIZ, f"{owner}: quiz seçenekleri tekrar ediyor")
                ans = quiz.get("answer")
                if not _is_int(ans) or not 0 <= ans < len(opts):
                    sec.error(L_QUIZ, f"{owner}: quiz cevap indeksi {ans!r} geçersiz (0…{len(opts) - 1})")

        # --- practice
        prac = e.get("practice")
        if not isinstance(prac, list) or len(prac) != 2:
            sec.error(L_PRAC, f"{owner}: tam 2 alıştırma durumu olmalı")
            prac = prac if isinstance(prac, list) else []
        for k, p in enumerate(prac, 1):
            if not isinstance(p, dict):
                sec.error(L_PRAC, f"{owner}: alıştırma {k} bir nesne değil")
                continue
            if _is_str(eid) and p.get("id") != f"{eid}p{k}":
                sec.error(L_PRAC, f"{owner}: alıştırma {k} kimliği '{eid}p{k}' olmalı (bulunan {p.get('id')!r})")
            for key in ("situation_tr", "situation_en"):
                if not _is_str(p.get(key)):
                    sec.error(L_PRAC, f"{owner}: alıştırma {k} '{key}' boş")
                elif compiled and C.matches(p[key], compiled):
                    sec.error(L_LEAK, f"{owner}: {p.get('id')} {key} ifadeyi içeriyor → \"{_short(p[key])}\"")

    # --- cross-expression overlap (warnings only)
    by_id, comp = ctx["by_id"], ctx["compiled"]
    for eid, e in by_id.items():
        texts = []
        match = e.get("match") if isinstance(e.get("match"), dict) else {}
        for s in match.get("positive") or []:
            if _is_str(s):
                texts.append(("örnek cümle", s))
        for p in e.get("practice") or []:
            if isinstance(p, dict):
                for key in ("situation_tr", "situation_en"):
                    if _is_str(p.get(key)):
                        texts.append((f"{p.get('id')} {key}", p[key]))
        for other, rxs in comp.items():
            if other == eid:
                continue
            for what, s in texts:
                if C.matches(s, rxs):
                    sec.warn(f"{eid} {what} başka bir ifadenin ({other}) kalıbına da uyuyor → \"{_short(s, 50)}\"")

    # --- balance
    if sim_counts:
        dist = " / ".join(f"{t}: {sim_counts.get(t, 0)}" for t in C.SIMILARITY_TYPES)
        sec.info(f"Benzerlik dağılımı: {dist}")
    if cat_counts:
        dist = " / ".join(f"{c}: {cat_counts.get(c, 0)}" for c in C.CATEGORY_IDS)
        sec.info(f"Kategori dağılımı: {dist}")
    if level_counts:
        sec.info("Seviye dağılımı: " + " / ".join(f"{lv}: {level_counts.get(lv, 0)}" for lv in C.LEVELS))
    unverified = sum(1 for e in by_id.values() if e.get("verified") is False)
    if unverified:
        sec.info(f"{unverified} ifade henüz öğretmen tarafından doğrulanmadı (verified=false)")

    # --- groups
    groups = [e.get("group") for e in exprs if isinstance(e, dict)]
    if any(g is not None for g in groups):
        L_GRP = sec.check("Gruplar: ya hepsi dolu ya hepsi boş")
        if any(g is None for g in groups):
            sec.error(L_GRP, f"{sum(1 for g in groups if g is None)} ifadede group boş; ya hepsi atanmalı ya hiçbiri")

    ctx["ok"] = True
    return ctx


# --------------------------------------------------------------------------
# l1_transfer.json
# --------------------------------------------------------------------------

def validate_l1(doc, rep: Report, ectx: dict) -> None:
    sec = rep.section("l1_transfer.json")
    L_STRUCT = sec.check("Dosya yapısı (version, rules)")
    if not isinstance(doc, dict):
        sec.error(L_STRUCT, "kök bir JSON nesnesi değil")
        return
    if not _is_int(doc.get("version")):
        sec.error(L_STRUCT, "version bir tam sayı olmalı")
    rules = doc.get("rules")
    if not isinstance(rules, list) or not rules:
        sec.error(L_STRUCT, "rules boş olmayan bir liste olmalı")
        return

    L_IDS = sec.check("Kural kimlikleri (t01…, tekrar yok)")
    L_FIELDS = sec.check("Zorunlu alanlar (severity, wrong, tr_source, correct, explanation_tr)")
    L_REF = sec.check("expression_id null ya da var olan bir ifade")
    L_PAT = sec.check("Kalıplar derleniyor ve taşınabilir alt kümede (§2)")
    L_POS = sec.check("positive (≥2) cümlelerinin hepsi eşleşiyor")
    L_NEG = sec.check("negative (≥2) cümlelerinin hiçbiri eşleşmiyor")
    L_FALSE = sec.check("Yanlış alarm yok: kurallar ifade metni / diyalog / örnek cümlelerde ve kendi 'correct' cümlesinde tetiklenmiyor")

    # texts that must never trigger an L1 warning
    clean_texts: list[tuple[str, str]] = []
    for eid, e in ectx.get("by_id", {}).items():
        if _is_str(e.get("text")):
            clean_texts.append((f"{eid} metni", e["text"]))
        for k, line in enumerate(e.get("dialogue") or [], 1):
            if isinstance(line, dict) and _is_str(line.get("text")):
                clean_texts.append((f"{eid} diyalog {k}", line["text"]))
        match = e.get("match") if isinstance(e.get("match"), dict) else {}
        for k, s in enumerate(match.get("positive") or [], 1):
            if _is_str(s):
                clean_texts.append((f"{eid} örnek {k}", s))

    seen: set[str] = set()
    for idx, r in enumerate(rules):
        if not isinstance(r, dict):
            sec.error(L_FIELDS, f"#{idx + 1}: kural bir nesne değil")
            continue
        rid = r.get("id")
        owner = rid if _is_str(rid) else f"#{idx + 1}"
        if not _is_str(rid) or not re.fullmatch(r"t\d{2,3}", rid):
            sec.error(L_IDS, f"{owner}: kimlik 't01' biçiminde olmalı")
        elif rid in seen:
            sec.error(L_IDS, f"{rid}: kimlik tekrar ediyor")
        if _is_str(rid):
            seen.add(rid)
        if r.get("severity") not in ("error", "warning"):
            sec.error(L_FIELDS, f"{owner}: severity 'error' ya da 'warning' olmalı")
        for key in ("wrong", "tr_source", "correct", "explanation_tr"):
            if not _is_str(r.get(key)):
                sec.error(L_FIELDS, f"{owner}: '{key}' boş olmayan bir metin olmalı")
        if "expression_id" not in r:
            sec.error(L_REF, f"{owner}: 'expression_id' alanı eksik (yoksa null)")
        else:
            xid = r.get("expression_id")
            if xid is not None and (not _is_str(xid) or (ectx.get("ok") and xid not in ectx["by_id"])):
                sec.error(L_REF, f"{owner}: expression_id {xid!r} bulunamadı")

        compiled = _compile_into(sec, L_PAT, owner, r.get("patterns"))
        pos = r.get("positive")
        if not isinstance(pos, list) or len(pos) < 2 or not all(_is_str(s) for s in pos):
            sec.error(L_POS, f"{owner}: en az 2 olumlu örnek gerekli")
            pos = [s for s in pos if _is_str(s)] if isinstance(pos, list) else []
        neg = r.get("negative")
        if not isinstance(neg, list) or len(neg) < 2 or not all(_is_str(s) for s in neg):
            sec.error(L_NEG, f"{owner}: en az 2 olumsuz örnek gerekli")
            neg = [s for s in neg if _is_str(s)] if isinstance(neg, list) else []
        if not compiled:
            continue
        for s in pos:
            if not C.matches(s, compiled):
                sec.error(L_POS, f"{owner}: eşleşmiyor → \"{_short(s)}\"")
        for s in neg:
            if C.matches(s, compiled):
                sec.error(L_NEG, f"{owner}: eşleşmemesi gerekirken eşleşiyor → \"{_short(s)}\"")
        if _is_str(r.get("wrong")) and not C.matches(r["wrong"], compiled):
            sec.warn(f"{owner}: kendi 'wrong' örneği kalıplarla eşleşmiyor → \"{_short(r['wrong'])}\"")
        if _is_str(r.get("correct")) and C.matches(r["correct"], compiled):
            sec.error(L_FALSE, f"{owner}: kendi 'correct' cümlesinde tetikleniyor → \"{_short(r['correct'])}\"")
        for where, s in clean_texts:
            if C.matches(s, compiled):
                sec.error(L_FALSE, f"{owner}: {where} içinde yanlış alarm → \"{_short(s)}\"")
    sec.info(f"{len(rules)} kural kontrol edildi")


# --------------------------------------------------------------------------
# test.json
# --------------------------------------------------------------------------

def validate_test(doc, rep: Report, ectx: dict) -> None:
    sec = rep.section("test.json")
    L_STRUCT = sec.check("Dosya yapısı (version, instructions_tr, part_a, part_b)")
    if not isinstance(doc, dict):
        sec.error(L_STRUCT, "kök bir JSON nesnesi değil")
        return
    if not _is_int(doc.get("version")):
        sec.error(L_STRUCT, "version bir tam sayı olmalı")
    ins = doc.get("instructions_tr")
    if not isinstance(ins, dict) or not _is_str(ins.get("part_a")) or not _is_str(ins.get("part_b")):
        sec.error(L_STRUCT, "instructions_tr.part_a ve .part_b dolu olmalı")
    part_a = doc.get("part_a")
    part_b = doc.get("part_b")
    if not isinstance(part_a, list) or not isinstance(part_b, list):
        sec.error(L_STRUCT, "part_a ve part_b liste olmalı")
        return

    by_id = ectx.get("by_id", {})
    known = set(by_id) if ectx.get("ok") else None
    # A short sample file ("sample": true) does not have to cover every expression.
    sample = doc.get("sample") is True
    per_item = "en çok 1" if sample else "tam 1"

    def bad_count(n: int) -> bool:
        return n > 1 if sample else n != 1

    # ---- Part A
    L_AIDS = sec.check("Bölüm A kimlikleri (ta01…, tekrar yok)")
    L_AREF = sec.check(f"Bölüm A: her ifade için {per_item} soru")
    L_AQ = sec.check("Bölüm A: soru dolu, 4 farklı seçenek, cevap indeksi geçerli")
    seen: set[str] = set()
    per_expr: Counter = Counter()
    for idx, q in enumerate(part_a):
        if not isinstance(q, dict):
            sec.error(L_AQ, f"A#{idx + 1}: soru bir nesne değil")
            continue
        qid = q.get("id")
        owner = qid if _is_str(qid) else f"A#{idx + 1}"
        if not _is_str(qid) or not re.fullmatch(r"ta\d{2}", qid):
            sec.error(L_AIDS, f"{owner}: kimlik 'ta01' biçiminde olmalı")
        elif qid in seen:
            sec.error(L_AIDS, f"{qid}: kimlik tekrar ediyor")
        if _is_str(qid):
            seen.add(qid)
        xid = q.get("expression_id")
        if known is not None and xid not in known:
            sec.error(L_AREF, f"{owner}: expression_id {xid!r} bulunamadı")
        else:
            per_expr[xid] += 1
        if not _is_str(q.get("question")):
            sec.error(L_AQ, f"{owner}: soru metni boş")
        opts = q.get("options")
        if not isinstance(opts, list) or len(opts) != 4 or not all(_is_str(o) for o in opts):
            sec.error(L_AQ, f"{owner}: tam 4 dolu seçenek olmalı")
        else:
            if not _unique_options(opts):
                sec.error(L_AQ, f"{owner}: seçenekler tekrar ediyor")
            ans = q.get("answer")
            if not _is_int(ans) or not 0 <= ans < 4:
                sec.error(L_AQ, f"{owner}: cevap indeksi {ans!r} geçersiz (0…3)")
            e = by_id.get(xid)
            if isinstance(e, dict) and isinstance(e.get("quiz"), dict):
                quiz = e["quiz"]
                if _is_str(quiz.get("question")) and C.normalize(quiz["question"]) == C.normalize(q.get("question")):
                    sec.warn(f"{owner}: soru metni uygulamadaki quiz ile aynı ({xid})")
                qopts = quiz.get("options")
                if isinstance(qopts, list) and {C.normalize(o) for o in qopts} == {C.normalize(o) for o in opts}:
                    sec.warn(f"{owner}: seçenekler uygulamadaki quiz ile aynı ({xid})")
    if known is not None:
        for eid in sorted(known):
            if bad_count(per_expr.get(eid, 0)):
                sec.error(L_AREF, f"{eid}: Bölüm A'da {per_expr.get(eid, 0)} soru var ({per_item} olmalı)")

    # ---- Part B
    L_BIDS = sec.check("Bölüm B kimlikleri (tb01…, tekrar yok)")
    L_BREF = sec.check(f"Bölüm B: her ifade için {per_item} durum")
    L_BFLD = sec.check("Bölüm B alanları (situation_tr, situation_en, rater_note, in_test)")
    L_BLEAK = sec.check("Bölüm B durumlarında cevap sızıntısı yok (tr + en)")
    L_BNEW = sec.check("Bölüm B durumları uygulamadaki alıştırmalardan farklı")
    practice_texts = {}
    for eid, e in by_id.items():
        for p in e.get("practice") or []:
            if isinstance(p, dict):
                for key in ("situation_tr", "situation_en"):
                    if _is_str(p.get(key)):
                        practice_texts[C.normalize(p[key])] = p.get("id")
    compiled = ectx.get("compiled", {})
    seen = set()
    per_expr = Counter()
    in_test = 0
    for idx, s in enumerate(part_b):
        if not isinstance(s, dict):
            sec.error(L_BFLD, f"B#{idx + 1}: durum bir nesne değil")
            continue
        sid = s.get("id")
        owner = sid if _is_str(sid) else f"B#{idx + 1}"
        if not _is_str(sid) or not re.fullmatch(r"tb\d{2}", sid):
            sec.error(L_BIDS, f"{owner}: kimlik 'tb01' biçiminde olmalı")
        elif sid in seen:
            sec.error(L_BIDS, f"{sid}: kimlik tekrar ediyor")
        if _is_str(sid):
            seen.add(sid)
        xid = s.get("expression_id")
        if known is not None and xid not in known:
            sec.error(L_BREF, f"{owner}: expression_id {xid!r} bulunamadı")
        else:
            per_expr[xid] += 1
        for key in ("situation_tr", "situation_en"):
            if not _is_str(s.get(key)):
                sec.error(L_BFLD, f"{owner}: '{key}' boş")
                continue
            own = compiled.get(xid)
            if own and C.matches(s[key], own):
                sec.error(L_BLEAK, f"{owner}: {key} hedef ifadeyi içeriyor → \"{_short(s[key])}\"")
            for other, rxs in compiled.items():
                if other != xid and C.matches(s[key], rxs):
                    sec.warn(f"{owner}: {key} başka bir ifadeyi ({other}) içeriyor → \"{_short(s[key], 50)}\"")
            if C.normalize(s[key]) in practice_texts:
                sec.error(L_BNEW, f"{owner}: {key} uygulamadaki {practice_texts[C.normalize(s[key])]} alıştırmasıyla aynı")
        if not isinstance(s.get("rater_note"), str):
            sec.error(L_BFLD, f"{owner}: 'rater_note' metin olmalı")
        if not isinstance(s.get("in_test"), bool):
            sec.error(L_BFLD, f"{owner}: 'in_test' true/false olmalı")
        elif s["in_test"]:
            in_test += 1
    if known is not None:
        for eid in sorted(known):
            if bad_count(per_expr.get(eid, 0)):
                sec.error(L_BREF, f"{eid}: Bölüm B'de {per_expr.get(eid, 0)} durum var ({per_item} olmalı)")

    sec.info(f"Bölüm B'de sorulan (in_test) durum sayısı: {in_test}")
    if sample:
        sec.info("Bu bir örnek test (sample: true); her ifade için soru aranmadı")


# --------------------------------------------------------------------------
# sus.json
# --------------------------------------------------------------------------

def validate_sus(doc, rep: Report) -> None:
    sec = rep.section("sus.json")
    L_STRUCT = sec.check("Dosya yapısı (version, scale 1–5, 5 etiket)")
    if not isinstance(doc, dict):
        sec.error(L_STRUCT, "kök bir JSON nesnesi değil")
        return
    if not _is_int(doc.get("version")):
        sec.error(L_STRUCT, "version bir tam sayı olmalı")
    scale = doc.get("scale")
    if not isinstance(scale, dict) or scale.get("min") != 1 or scale.get("max") != 5:
        sec.error(L_STRUCT, "scale.min = 1 ve scale.max = 5 olmalı")
    elif not isinstance(scale.get("labels_tr"), list) or len(scale["labels_tr"]) != 5 \
            or not all(_is_str(x) for x in scale["labels_tr"]):
        sec.error(L_STRUCT, "scale.labels_tr tam 5 dolu etiket olmalı")
    items = doc.get("items")
    if not isinstance(items, list):
        sec.error(L_STRUCT, "items bir liste olmalı")
        return
    L_CNT = sec.check("Tam 10 SUS maddesi")
    L_IDS = sec.check("Kimlikler sırayla sus01…sus10")
    L_TXT = sec.check("Her maddede en ve tr metni var")
    L_POL = sec.check("Tek numaralı maddeler olumlu, çift numaralı maddeler olumsuz")
    if len(items) != 10:
        sec.error(L_CNT, f"{len(items)} madde var, 10 olmalı")
    for k, it in enumerate(items, 1):
        if not isinstance(it, dict):
            sec.error(L_TXT, f"madde {k} bir nesne değil")
            continue
        if it.get("id") != f"sus{k:02d}":
            sec.error(L_IDS, f"madde {k}: kimlik 'sus{k:02d}' olmalı (bulunan {it.get('id')!r})")
        for key in ("en", "tr"):
            if not _is_str(it.get(key)):
                sec.error(L_TXT, f"madde {k}: '{key}' boş")
        expected = (k % 2 == 1)
        if it.get("positive") is not expected:
            sec.error(L_POL, f"madde {k}: positive {str(expected).lower()} olmalı")


# --------------------------------------------------------------------------
# entry points
# --------------------------------------------------------------------------

# --------------------------------------------------------------------------
# extra.json + course.json (stories, cards, exercises)
# --------------------------------------------------------------------------
REGEX_KEYS = ("patterns", "forms", "synonyms", "checks")
ORIGIN_STATUS = ("known", "likely", "unknown", "plain")


def _texts(node):
    """Every text a student can see (regular expressions are skipped)."""
    if isinstance(node, str):
        yield node
    elif isinstance(node, dict):
        for k, v in node.items():
            if k not in REGEX_KEYS:
                yield from _texts(v)
    elif isinstance(node, (list, tuple)):
        for v in node:
            yield from _texts(v)


def _whole(word: str) -> re.Pattern:
    return re.compile(r"(?<![\w'])" + re.escape(word) + r"(?![\w'])")


def validate_lessons(extra, course, test, expressions, rep: Report) -> None:
    base = expressions.get("expressions", [])
    extras = extra.get("expressions", [])
    by_id = {e["id"]: e for e in base + extras}
    compiled = {i: C.try_compile(e.get("match", {}).get("patterns", []))[0] for i, e in by_id.items()}
    taught = {e["id"] for e in base if e.get("group") == "taught"}
    lesson_ids = taught | {e["id"] for e in extras}

    def hit(eid, text):
        return C.matches(text, compiled.get(eid, []))

    # ---- extra.json
    sec = rep.section("extra.json")
    L_ID = sec.check("Kimlikler x01, x02 … ve group = extra")
    L_GUIDE = sec.check("Her ek ifadenin cümle rehberi var")
    L_MATCH = sec.check("Kalıplar kendi örneklerini tanıyor, yanlış örnekleri tanımıyor")
    L_QUIZ = sec.check("Anlam sorusu: 4 farklı seçenek, geçerli cevap")
    L_TALK = sec.check("Her diyalogda ifade geçiyor")
    guide = extra.get("guide", {})
    for n, e in enumerate(extras, 1):
        eid = e.get("id")
        if eid != f"x{n:02d}" or e.get("group") != "extra":
            sec.error(L_ID, f"{eid}: sıra {n}, group = {e.get('group')!r}")
        if not guide.get(eid, {}).get("frame"):
            sec.error(L_GUIDE, f"{eid}")
        match = e.get("match", {})
        _compile_into(sec, L_MATCH, eid, match.get("patterns"))
        for s in match.get("positive", []):
            if not hit(eid, s):
                sec.error(L_MATCH, f"{eid} tanınmadı: {_short(s)}")
        for s in match.get("negative", []):
            if hit(eid, s):
                sec.error(L_MATCH, f"{eid} yanlışlıkla tanındı: {_short(s)}")
        q = e.get("quiz", {})
        if len(q.get("options", [])) != 4 or not _unique_options(q["options"]) or q.get("answer") not in range(4):
            sec.error(L_QUIZ, f"{eid}")
        for d in [e.get("dialogue", []), *guide.get(eid, {}).get("dialogues", [])]:
            if not any(hit(eid, line["text"]) for line in d):
                sec.error(L_TALK, f"{eid}: {_short(d[0]['text'] if d else '')}")

    # ---- course.json: units
    sec = rep.section("course.json")
    L_COVER = sec.check("Öğretilen ve ek ifadelerin her biri tam bir bölümde")
    L_STORY = sec.check("Hikâyelerde 5 ifade geçiyor, konuşanlar tanımlı")
    L_DIARY = sec.check("Günlükte 5 boşluk var, cevaplar o bölümün ifadeleri")
    L_CARD = sec.check("Her ifadenin kartı tam")
    L_EX = sec.check("Örnek cümlelerde ve boşluklarda ifade doğru geçiyor")
    L_FIX = sec.check("“Yanlışı bul” cümlesinde yanlış kelime bir kez geçiyor, düzeltince ifade oluşuyor")
    used = Counter(i for u in course.get("units", []) for i in u.get("expressions", []))
    for i in sorted(lesson_ids | set(used)):
        if used[i] != 1 or i not in lesson_ids:
            sec.error(L_COVER, f"{i}: {used[i]} bölümde" + ("" if i in lesson_ids else " (öğretilen ifade değil)"))
    for u in course.get("units", []):
        uid, ids = u.get("id"), u.get("expressions", [])
        told = [line["x"] for line in u.get("story", []) if line.get("x")]
        if len(ids) != 5 or sorted(told) != sorted(ids):
            sec.error(L_STORY, f"{uid}: hikâyede {told}, bölümde {ids}")
        for line in u.get("story", []):
            if line.get("who") != "n" and line.get("who") not in course.get("cast", {}):
                sec.error(L_STORY, f"{uid}: tanımsız kişi {line.get('who')!r}")
            if line.get("x") and not hit(line["x"], line["text"]):
                sec.error(L_STORY, f"{uid}: {line['x']} şu satırda yok: {_short(line['text'])}")
        diary = u.get("diary", [])
        if sorted(d["x"] for d in diary) != sorted(ids) or any(d["text"].count("___") != 1 for d in diary):
            sec.error(L_DIARY, f"{uid}")
        if len({d["gap"] for d in diary}) != len(diary):
            sec.error(L_DIARY, f"{uid}: aynı cevap iki boşlukta")

    # ---- course.json: cards
    cards = course.get("cards", {})
    for i in sorted(lesson_ids ^ set(cards)):
        sec.error(L_CARD, f"{i}: kart {'fazla' if i in cards else 'yok'}")
    for i in sorted(lesson_ids & set(cards)):
        c = cards[i]
        fits = [f["yes"] for f in c["fits"]]
        ok = (len(set(c["guess"])) == 3 and c["origin"]["status"] in ORIGIN_STATUS and c["register"] in (1, 2, 3) and c["use"] and c["avoid"]
              and len(c["related"]) == 2 and len(c["examples"]) == 3 and len(set(c["gap"]["options"])) == 3 and len(set(c["reply"]["options"])) == 3
              and len(fits) == 3 and any(fits) and not all(fits))
        if not ok:
            sec.error(L_CARD, f"{i}: eksik ya da hatalı alan")
        for x in c["examples"]:
            if not hit(i, x["en"]):
                sec.error(L_EX, f"{i}: {_short(x['en'])}")
        if c["gap"]["text"].count("___") != 1 or not hit(i, c["gap"]["text"].replace("___", c["gap"]["options"][0])):
            sec.error(L_EX, f"{i} boşluk: {_short(c['gap']['text'])}")
        f = c["fix"]
        if len(_whole(f["wrong"]).findall(f["text"])) != 1 or not hit(i, _whole(f["wrong"]).sub(lambda _: f["right"], f["text"])):
            sec.error(L_FIX, f"{i}: {_short(f['text'])}")

    # ---- leaks: test questions must not be reused in the lessons
    sec = rep.section("Ölçüm güvenliği (ek içerik)")
    L_HIDDEN = sec.check("Gizli (hidden) ifadeler hiçbir metinde geçmiyor")
    L_TEST = sec.check("Test soruları ve seçenekleri kullanılmamış")
    hidden = [e["id"] for e in base if e.get("group") == "hidden"]
    in_test = {C.normalize(t) for t in _texts(test or {}) if len(t) > 12}
    for t in [*_texts(extra), *_texts(course)]:
        for i in hidden:
            if hit(i, t):
                sec.error(L_HIDDEN, f"{i}: {_short(t)}")
        if C.normalize(t) in in_test:
            sec.error(L_TEST, _short(t))
    sec.info(f"{len(course.get('units', []))} bölüm, {len(lesson_ids)} ifade ({len(taught)} öğretilen + {len(extras)} ek)")


def validate_content(content: dict, rep: Report | None = None) -> Report:
    """Validate already-loaded documents: {'expressions','l1','test','sus'} (None = missing).

    'extra' and 'course' are optional; they are checked only when both are given."""
    rep = rep or Report()
    ectx = {"by_id": {}, "compiled": {}, "ok": False}
    if content.get("expressions") is not None:
        ectx = validate_expressions(content["expressions"], rep)
    if content.get("l1") is not None:
        validate_l1(content["l1"], rep, ectx)
    if content.get("test") is not None:
        validate_test(content["test"], rep, ectx)
    if content.get("sus") is not None:
        validate_sus(content["sus"], rep)
    if content.get("extra") and content.get("course") and content.get("expressions"):
        validate_lessons(content["extra"], content["course"], content.get("test"), content["expressions"], rep)
    return rep


def validate_dir(data_dir) -> Report:
    rep = Report()
    content = {}
    for key, path in C.content_paths(data_dir).items():
        sec_title = path.name
        if not path.is_file():
            sec = rep.section(sec_title)
            sec.error(sec.check("Dosya mevcut"), f"bulunamadı: {path}")
            content[key] = None
            continue
        try:
            content[key] = C.load_json(path)
        except (ValueError, OSError) as exc:
            sec = rep.section(sec_title)
            sec.error(sec.check("Geçerli JSON"), f"okunamadı: {exc}")
            content[key] = None
    try:
        content.update(C.load_lessons(data_dir))
    except (ValueError, OSError) as exc:
        sec = rep.section("extra.json / course.json")
        sec.error(sec.check("Geçerli JSON"), f"okunamadı: {exc}")
    return validate_content(content, rep)


def main(argv=None) -> int:
    C.setup_console()
    ap = argparse.ArgumentParser(description="Beyond Words içerik doğrulayıcı (contracts §2–§3)")
    ap.add_argument("--data", help="içerik klasörü (varsayılan: public/data)")
    args = ap.parse_args(argv)
    data_dir = C.resolve_path(args.data, C.DEFAULT_DATA_DIR)

    print(f"Beyond Words — içerik doğrulama: {data_dir}")
    rep = validate_dir(data_dir)
    for line in rep.lines():
        print(line)
    n_err, n_warn = len(rep.errors), len(rep.warnings)
    print("")
    if n_err:
        print(f"SONUÇ: ✗ {n_err} hata, {n_warn} uyarı — içerik henüz hazır değil.")
        return 1
    print(f"SONUÇ: ✓ hata yok ({n_warn} uyarı) — içerik sözleşmeye uygun.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
