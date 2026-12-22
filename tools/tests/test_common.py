"""tools/common.py: normalize parity (contracts §2), pattern subset, JSON/CSV I/O."""
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
for _p in (HERE.parent, HERE / "fixtures"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

import common as C  # noqa: E402


class NormalizeTests(unittest.TestCase):
    def test_curly_and_other_apostrophes(self):
        self.assertEqual(C.normalize("I’m in ‘seventh’ heaven"), "i'm in 'seventh' heaven")
        for ch in ("’", "‘", "ʼ", "´", "`"):
            self.assertEqual(C.normalize(f"I{ch}M"), "i'm", repr(ch))

    def test_double_quotes(self):
        self.assertEqual(C.normalize("“Break The Ice”"), '"break the ice"')

    def test_whitespace_collapse_and_trim(self):
        self.assertEqual(C.normalize("  a\t\tb\n c  d 　 e  "), "a b c d e")
        self.assertEqual(C.normalize("﻿hello\r\n"), "hello")

    def test_only_js_whitespace_is_collapsed(self):
        # U+0085 and U+001C are whitespace for Python's \s but NOT for JavaScript's \s
        self.assertEqual(C.normalize("a\u0085b"), "a\u0085b")
        self.assertEqual(C.normalize("a\u001cb"), "a\u001cb")

    def test_nfc(self):
        self.assertEqual(C.normalize("café"), "café")
        self.assertEqual(C.normalize("ğüzel"), "ğüzel")

    def test_turkish_letters_kept(self):
        self.assertEqual(C.normalize("ÇĞÖŞÜ çğöşü"), "çğöşü çğöşü")

    def test_turkish_dotted_and_dotless_i(self):
        # contracts §2 step 4: "İ".lower() == "i̇" → "i"; "ı" → "i"
        self.assertEqual(C.normalize("İ'M IN SEVENTH HEAVEN"), "i'm in seventh heaven")
        self.assertEqual(C.normalize("İSTANBUL"), "istanbul")   # decomposed İ
        self.assertIn("hit the road", C.normalize("I'm hıt the road"))
        self.assertEqual(C.normalize("İyi bır gün"), "iyi bir gün")
        self.assertNotIn("̇", C.normalize("İİİ"))

    def test_none_and_idempotent(self):
        self.assertEqual(C.normalize(None), "")
        for s in ["  İ’M  “OK”\t", "Bir   ŞEY", "x y", "ıI İi"]:
            once = C.normalize(s)
            self.assertEqual(C.normalize(once), once)


class PatternTests(unittest.TestCase):
    FORBIDDEN = [
        (r"(?<=a)b", "lookbehind"), (r"(?<!a)b", "lookbehind"),
        (r"(?P<x>a)", "isimli"), (r"(?<name>a)", "isimli"), (r"(?P=x)", "isimli"),
        (r"\p{L}+", "Unicode"), (r"\P{L}", "Unicode"),
        (r"(?i)abc", "bayrak"), (r"(?i:abc)", "bayrak"), (r"(?x)a b", "bayrak"),
        (r"(a)\1", "geri başvuru"), (r"\k<x>", "geri başvuru"),
        (r"(?>ab)", "atomik"), (r"a++", "sahiplenici"), (r"a*+", "sahiplenici"),
        (r"a{2}+", "sahiplenici"), (r"a{,3}", "{,n}"), (r"abc\Z", "Python"),
        (r"[]a]", "boş karakter"), (r"(?#comment)a", "yorum"),
    ]
    ALLOWED = [
        r"\bseventh heaven\b", r"\b(?:i'm|i am|you're) in (?:seventh|7th) heaven\b",
        r"\bbreak(?:s|ing)? the ice\b", r"a{1,3}b", r"a{2,}b", r"[^a-z]+x", r"x(?=y)", r"x(?!y)",
        r"a+?b", r"(?:ab)?c", r"\\1", r"[(?<=]x", r"\s\w+\b", r"(a|b)c",
    ]

    def test_forbidden_constructs_detected(self):
        for pat, fragment in self.FORBIDDEN:
            problems = C.find_forbidden(pat)
            self.assertTrue(problems, pat)
            self.assertTrue(any(fragment in p for p in problems), f"{pat}: {problems}")
            with self.assertRaises(C.PatternError):
                C.compile_pattern(pat)

    def test_allowed_constructs_pass(self):
        for pat in self.ALLOWED:
            self.assertEqual(C.find_forbidden(pat), [], pat)
            C.compile_pattern(pat)

    def test_invalid_and_empty_matching_patterns(self):
        for pat in ["(abc", "", "a*", "(?:x)?"]:
            with self.assertRaises(C.PatternError, msg=pat):
                C.compile_pattern(pat)
        with self.assertRaises(C.PatternError):
            C.compile_patterns([])

    def test_case_insensitive_search_on_normalized_text(self):
        rx = C.compile_patterns([r"\bin (?:seventh|7th) heaven\b"])
        self.assertTrue(C.matches("She’s IN   Seventh Heaven today!", rx))
        self.assertTrue(C.matches("İ'M IN 7TH HEAVEN", rx))
        self.assertFalse(C.matches("the heavens are seven", rx))

    def test_word_boundary_is_ascii_like_javascript(self):
        # JS (no u flag): \w is ASCII, so \b holds between "e" and "ş"
        rx = C.compile_patterns([r"\bheaven\b"])
        self.assertTrue(C.matches("seventh heavenş", rx))
        self.assertTrue(C.matches("çheaven", rx))

    def test_try_compile_collects_errors(self):
        compiled, errors = C.try_compile([r"\bok\b", r"(?<=x)y", r"(bad"])
        self.assertEqual(len(compiled), 1)
        self.assertEqual(len(errors), 2)

    def test_pattern_warning_for_non_ascii_capitals(self):
        self.assertTrue(C.pattern_warnings("ÇOK"))
        self.assertEqual(C.pattern_warnings(r"\bok\b"), [])


class IoTests(unittest.TestCase):
    def test_save_json_format(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "sub" / "x.json"
            C.save_json(path, {"tr": "çğış", "n": [1, 2]})
            raw = path.read_bytes()
            self.assertTrue(raw.endswith(b"}\n"))
            self.assertNotIn(b"\r\n", raw)
            self.assertIn("çğış".encode("utf-8"), raw)
            self.assertIn(b'\n  "n": [\n    1,', raw)
            self.assertEqual(C.load_json(path), {"tr": "çğış", "n": [1, 2]})

    def test_load_json_with_bom(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "bom.json"
            path.write_bytes(b"\xef\xbb\xbf" + '{"a": "ş"}'.encode("utf-8"))
            self.assertEqual(C.load_json(path), {"a": "ş"})

    def test_csv_roundtrip_bom_crlf_quoting(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "e.csv"
            rows = [{"id": "a1", "answer": 'He said "hi", then\nleft', "correct": True, "x": None},
                    {"id": "a2", "answer": "çok güzel", "correct": False, "x": 3}]
            C.write_csv(path, ["id", "answer", "correct", "x"], rows)
            raw = path.read_bytes()
            self.assertTrue(raw.startswith(b"\xef\xbb\xbf"))
            self.assertIn(b"\r\n", raw)
            back = C.read_csv(path)
            self.assertEqual(back[0]["answer"], 'He said "hi", then\nleft')
            self.assertEqual(back[0]["correct"], "true")
            self.assertEqual(back[0]["x"], "")
            self.assertEqual(back[1]["answer"], "çok güzel")
            self.assertIs(C.parse_bool(back[0]["correct"]), True)
            self.assertIs(C.parse_bool(back[1]["correct"]), False)
            self.assertIsNone(C.parse_bool(back[0]["x"]))
            self.assertEqual(C.parse_float("0,5"), 0.5)
            self.assertIsNone(C.parse_float(""))


if __name__ == "__main__":
    unittest.main()
