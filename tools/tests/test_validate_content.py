"""tools/validate_content.py catches every error class on otherwise valid fixtures."""
import contextlib
import io
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
for _p in (HERE.parent, HERE / "fixtures"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

import common as C  # noqa: E402
import fixture_builder as FB  # noqa: E402
import validate_content as V  # noqa: E402


def grouped_content():
    c = FB.build_content()
    for e in c["expressions"]["expressions"]:
        e["group"] = "taught"
    return c


class FixtureTests(unittest.TestCase):
    def test_fixtures_are_valid(self):
        rep = V.validate_content(FB.build_content())
        self.assertEqual(rep.errors, [])
        self.assertEqual(rep.warnings, [])

    def test_fixture_json_files_in_sync_with_builder(self):
        built = FB.build_content()
        on_disk = C.load_content(C.FIXTURES_DIR)
        self.assertEqual(on_disk, built, "run: python tools/tests/fixtures/fixture_builder.py")

    def test_grouped_fixtures_are_valid(self):
        rep = V.validate_content(grouped_content())
        self.assertEqual(rep.errors, [])


class ErrorClassTests(unittest.TestCase):
    def setUp(self):
        self.c = FB.build_content()
        self.ex = self.c["expressions"]["expressions"]

    def errors_for(self, content=None):
        return V.validate_content(content or self.c)

    def assertError(self, *fragments, content=None):
        rep = self.errors_for(content)
        self.assertTrue(any(all(f in e for f in fragments) for e in rep.errors),
                        f"no error containing {fragments}; got: {rep.errors}")
        return rep

    # ---- counts / ids / enums
    def test_empty_expression_list(self):
        self.ex.clear()
        self.assertError("ifade listesi boş")

    def test_duplicate_expression_id(self):
        self.ex[1]["id"] = "e01"
        self.assertError("e01", "tekrar")

    def test_bad_enums(self):
        self.ex[0]["level"] = "C1"
        self.ex[1]["similarity"] = "same"
        self.ex[2]["category"] = "sports"
        rep = self.assertError("level")
        self.assertTrue(any("similarity" in e for e in rep.errors))
        self.assertTrue(any("category" in e for e in rep.errors))

    def test_missing_field(self):
        del self.ex[0]["tr_meaning"]
        self.assertError("e01", "tr_meaning")

    def test_bad_practice_ids(self):
        self.ex[0]["practice"][1]["id"] = "e01p3"
        self.assertError("e01p2")

    # ---- patterns
    def test_forbidden_pattern(self):
        self.ex[0]["match"]["patterns"] = [r"(?<=look at the )red fox"]
        self.assertError("e01", "lookbehind")

    def test_failing_positive(self):
        self.ex[3]["match"]["positive"].append("Nothing about animals here.")
        self.assertError("e04", "eşleşmiyor", "Nothing about")

    def test_matching_negative(self):
        self.ex[0]["match"]["negative"].append("I love the red fox.")
        self.assertError("e01", "eşleşmemesi gerekirken")

    def test_too_few_examples(self):
        self.ex[0]["match"]["positive"] = self.ex[0]["match"]["positive"][:2]
        self.ex[1]["match"]["negative"] = self.ex[1]["match"]["negative"][:1]
        rep = self.assertError("e01", "en az 3")
        self.assertTrue(any("e02" in e and "en az 2" in e for e in rep.errors))

    def test_dialogue_without_expression(self):
        self.ex[0]["dialogue"][1]["text"] = "I saw nothing special."
        self.assertError("e01", "diyalog")

    # ---- leakage
    def test_practice_leakage_en_and_tr(self):
        self.ex[0]["practice"][0]["situation_en"] = "Tell your friend you saw the red fox."
        self.ex[1]["practice"][1]["situation_tr"] = "Blue fox gördüğünü anlat."
        rep = self.assertError("e01p1", "situation_en", "ifadeyi içeriyor")
        self.assertTrue(any("e02p2" in e and "situation_tr" in e for e in rep.errors))

    def test_part_b_leakage(self):
        self.c["test"]["part_b"][0]["situation_en"] = "Your friend asks about the RED  FOX."
        self.assertError("tb01", "hedef ifadeyi içeriyor")

    def test_part_b_identical_to_practice(self):
        self.c["test"]["part_b"][4]["situation_tr"] = self.ex[4]["practice"][0]["situation_tr"]
        self.assertError("tb05", "e05p1")

    # ---- quiz / test items
    def test_quiz_answer_out_of_range(self):
        self.ex[0]["quiz"]["answer"] = 3          # only 3 options → 0..2
        self.assertError("e01", "cevap indeksi")

    def test_quiz_duplicate_options(self):
        self.ex[0]["quiz"]["options"][1] = self.ex[0]["quiz"]["options"][0].upper()
        self.assertError("e01", "tekrar")

    def test_part_a_problems(self):
        pa = self.c["test"]["part_a"]
        pa[0]["answer"] = 4
        pa[1]["options"] = pa[1]["options"][:3]
        pa[2]["options"][3] = pa[2]["options"][0]
        pa[3]["expression_id"] = "e05"           # e04 has none, e05 has two
        rep = self.assertError("ta01", "cevap indeksi")
        errs = "\n".join(rep.errors)
        self.assertIn("ta02: tam 4", errs)
        self.assertIn("ta03: seçenekler tekrar", errs)
        self.assertIn("e04: Bölüm A'da 0", errs)
        self.assertIn("e05: Bölüm A'da 2", errs)

    def test_part_b_count(self):
        self.c["test"]["part_b"].pop()
        self.assertError("e30: Bölüm B'de 0")

    def test_quiz_text_reused_in_test_is_warning(self):
        self.c["test"]["part_a"][0]["question"] = self.ex[0]["quiz"]["question"]
        rep = self.errors_for()
        self.assertEqual(rep.errors, [])
        self.assertTrue(rep.has_warning("quiz ile aynı"))

    # ---- L1 rules
    def test_l1_false_alarm_on_dialogue(self):
        self.c["l1"]["rules"].append({
            "id": "t04", "severity": "warning", "patterns": [r"\bsaw a\b"],
            "wrong": "I saw a film yesterday.", "tr_source": "x", "correct": "I watched a film yesterday.",
            "explanation_tr": "x", "expression_id": None,
            "positive": ["I saw a film.", "We saw a movie."], "negative": ["I watched a film.", "We saw films."]})
        self.assertError("t04", "yanlış alarm", "diyalog")

    def test_l1_positive_negative_and_correct(self):
        r = self.c["l1"]["rules"][0]
        r["positive"].append("I took a nice photo.")
        r["negative"].append("Can you make a photo?")
        r["correct"] = "Please make a photo."
        rep = self.assertError("t01", "eşleşmiyor")
        errs = "\n".join(rep.errors)
        self.assertIn("eşleşmemesi gerekirken", errs)
        self.assertIn("'correct' cümlesinde", errs)

    def test_l1_bad_reference_and_severity(self):
        self.c["l1"]["rules"][2]["expression_id"] = "e99"
        self.c["l1"]["rules"][1]["severity"] = "fatal"
        rep = self.assertError("t03", "e99")
        self.assertTrue(any("t02" in e and "severity" in e for e in rep.errors))

    # ---- SUS
    def test_sus_polarity_and_count(self):
        self.c["sus"]["items"][1]["positive"] = True
        rep = self.assertError("madde 2", "positive false")
        self.c["sus"]["items"].pop()
        rep = self.assertError("9 madde")

    # ---- groups
    def test_partial_groups(self):
        c = grouped_content()
        c["expressions"]["expressions"][0]["group"] = None
        self.assertError("group boş", content=c)

    def test_unknown_group(self):
        self.ex[0]["group"] = "other"
        self.assertError("e01", "geçersiz group")

    # ---- sample test ("sample": true, like public/data/test.json)
    def test_sample_test_may_skip_expressions(self):
        t = self.c["test"]
        t["part_a"], t["part_b"] = t["part_a"][:3], t["part_b"][:2]
        self.assertError("e30: Bölüm A'da 0")
        t["sample"] = True
        self.assertEqual(self.errors_for().errors, [])
        t["part_a"][1]["expression_id"] = "e01"
        self.assertError("e01: Bölüm A'da 2")


class CliTests(unittest.TestCase):
    def run_main(self, *args):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code = V.main(list(args))
        return code, buf.getvalue()

    def test_exit_codes(self):
        with tempfile.TemporaryDirectory() as d:
            FB.write_content(d)
            code, out = self.run_main("--data", d)
            self.assertEqual(code, 0, out)
            self.assertIn("✓", out)
            self.assertIn("SONUÇ", out)
            c = FB.build_content()
            c["expressions"]["expressions"][0]["practice"][0]["situation_en"] = "the red fox"
            FB.write_content(d, c)
            code, out = self.run_main("--data", d)
            self.assertEqual(code, 1)
            self.assertIn("✗", out)
            (Path(d) / "sus.json").unlink()
            code, out = self.run_main("--data", d)
            self.assertEqual(code, 1)
            self.assertIn("bulunamadı", out)

    def test_invalid_json(self):
        with tempfile.TemporaryDirectory() as d:
            FB.write_content(d)
            (Path(d) / "test.json").write_text("{ not json", encoding="utf-8")
            code, out = self.run_main("--data", d)
            self.assertEqual(code, 1)
            self.assertIn("okunamadı", out)


class LessonTests(unittest.TestCase):
    """The real extra.json / course.json: valid as they are, and every kind of mistake is caught."""

    def setUp(self):
        self.c = {**C.load_content(C.DEFAULT_DATA_DIR), **C.load_lessons(C.DEFAULT_DATA_DIR)}
        self.course = self.c["course"]
        # An expression that is in the file but must stay out of the lessons.
        self.hidden = {**FB.build_content()["expressions"]["expressions"][0], "group": "hidden"}
        self.assertNotIn(self.hidden["id"], [e["id"] for e in self.c["expressions"]["expressions"]])

    def assertError(self, *fragments):
        errors = V.validate_content(self.c).errors
        self.assertTrue(any(all(f in e for f in fragments) for e in errors), f"no error containing {fragments}; got: {errors}")

    def test_real_lessons_are_valid(self):
        self.assertEqual(V.validate_content(self.c).errors, [])

    def test_hidden_expression_in_a_story(self):
        self.c["expressions"]["expressions"].append(self.hidden)
        self.assertEqual([e for e in V.validate_content(self.c).errors if "Ölçüm güvenliği" in e], [])
        self.course["units"][0]["story"][1]["text"] = self.hidden["text"]
        self.assertError("Ölçüm güvenliği", self.hidden["id"])

    def test_test_question_reused(self):
        self.course["cards"]["x01"]["examples"][0]["tr"] = self.c["test"]["part_b"][0]["situation_tr"]
        self.assertError("Ölçüm güvenliği")

    def test_missing_card_and_unit_mismatch(self):
        del self.course["cards"]["x05"]
        self.course["units"][0]["expressions"][0] = self.hidden["id"]
        self.assertError("x05: kart yok")
        self.assertError("öğretilen ifade değil")

    def test_example_and_fix_without_the_expression(self):
        card = self.course["cards"]["x02"]
        card["examples"][0]["en"] = "I like cake."
        card["fix"]["wrong"] = "banana"
        self.assertError("course.json", "x02: I like cake.")
        self.assertError("x02: " + card["fix"]["text"][:20])


if __name__ == "__main__":
    unittest.main()
