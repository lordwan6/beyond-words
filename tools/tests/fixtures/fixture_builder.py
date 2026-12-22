"""Programmatic, contract-conformant test content (docs/contracts.md §3).

The real content lives in public/data/. These fixtures are SYNTHETIC: every
"expression" is a made-up "<colour> <animal>" phrase so that patterns,
positive/negative examples and situations can be generated without hand-writing
30 idioms. They are deliberately small but pass tools/validate_content.py.

    python tools/tests/fixtures/fixture_builder.py      # (re)writes the *.json next to this file
"""
from __future__ import annotations

import json
from pathlib import Path

HERE = Path(__file__).resolve().parent

COLOURS = ["red", "blue", "green", "yellow", "purple",
           "orange", "pink", "brown", "silver", "golden"]
ANIMALS = ["fox", "cat", "owl"]
CATEGORIES = ["daily", "idioms", "social", "feelings"]
SIMILARITY = ["direct", "different_image", "no_equivalent"]
LEVELS = ["A2", "B1", "B2"]


def _phrase(i: int) -> tuple[str, str]:
    """i in 0..29 → (colour, animal); all 30 pairs are distinct."""
    return COLOURS[i % 10], ANIMALS[i // 10]


def build_expression(i: int) -> dict:
    nn = f"{i + 1:02d}"
    eid = f"e{nn}"
    colour, animal = _phrase(i)
    phrase = f"{colour} {animal}"
    similarity = SIMILARITY[i % 3]
    return {
        "id": eid,
        "text": f"Look at the {phrase}!",
        "category": CATEGORIES[i % 4],
        "level": LEVELS[i % 3],
        "similarity": similarity,
        "tr_meaning": f"Test anlamı {nn}",
        "tr_equivalent": None if similarity == "no_equivalent" else f"test deyimi {nn}",
        "literal_tr": f"{colour} {animal} kelimesi kelimesine {nn}",
        "en_explanation": f"Test explanation number {nn}.",
        "usage_note_tr": "Arkadaşlar arasında kullanılır.",
        "dialogue": [
            {"speaker": "A", "text": "What did you see in the garden?"},
            {"speaker": "B", "text": f"I saw a {phrase} near the tree!"},
        ],
        "quiz": {
            "question": f"What does the expression number {nn} mean?",
            "options": [f"quiz meaning {nn}-{k}" for k in range(3)],
            "answer": i % 3,
        },
        "practice": [
            {"id": f"{eid}p1",
             "situation_tr": f"Arkadaşına bahçede gördüğün hayvanı anlat (alıştırma {nn}-1).",
             "situation_en": f"Tell your friend about the animal you saw in the garden (practice {nn}-1)."},
            {"id": f"{eid}p2",
             "situation_tr": f"Kardeşin hayvanların rengini soruyor (alıştırma {nn}-2).",
             "situation_en": f"Your brother asks about the colours of the animals (practice {nn}-2)."},
        ],
        "match": {
            "patterns": [rf"\b{colour} {animal}(?:es|s)?\b"],
            "positive": [
                f"I saw a {phrase} today.",
                f"They have two {phrase}{'es' if animal == 'fox' else 's'} at home.",
                f"My {colour.upper()}  {animal.capitalize()} is sleeping.",
            ],
            "negative": [
                f"The {animal} is {colour}.",
                f"A {colour} car stopped near the {animal}.",
            ],
        },
        "group": None,
        "verified": False,
    }


def build_expressions() -> dict:
    return {
        "version": 1,
        "categories": [
            {"id": "daily", "en": "Daily Expressions", "tr": "Günlük ifadeler"},
            {"id": "idioms", "en": "Idioms", "tr": "Deyimler"},
            {"id": "social", "en": "Social Expressions", "tr": "Sosyal ifadeler"},
            {"id": "feelings", "en": "Feelings and Reactions", "tr": "Duygular ve tepkiler"},
        ],
        "expressions": [build_expression(i) for i in range(30)],
    }


def build_l1() -> dict:
    return {
        "version": 1,
        "rules": [
            {
                "id": "t01",
                "severity": "error",
                "patterns": [r"\bma(?:ke|kes|de|king) (?:a |the |some )?photos?\b"],
                "wrong": "I made a photo of the sea.",
                "tr_source": "Denizin fotoğrafını yaptım.",
                "correct": "I took a photo of the sea.",
                "explanation_tr": "İngilizcede fotoğraf 'yapılmaz', 'take a photo' denir.",
                "expression_id": None,
                "positive": ["Can you make a photo of us?", "She is making photos at the party."],
                "negative": ["Can you take a photo of us?", "We made a cake."],
            },
            {
                "id": "t02",
                "severity": "error",
                "patterns": [r"\b(?:i|we|they|you)(?: am| are|'m|'re) agree\b",
                             r"\b(?:he|she)(?: is|'s) agree\b"],
                "wrong": "I am agree with you.",
                "tr_source": "Sana katılıyorum.",
                "correct": "I agree with you.",
                "explanation_tr": "'agree' bir fiildir; önüne 'am/is/are' gelmez.",
                "expression_id": None,
                "positive": ["I am agree with you.", "She’s agree with me."],
                "negative": ["I agree with you.", "We are in agreement."],
            },
            {
                "id": "t03",
                "severity": "warning",
                "patterns": [r"\bi(?: am|'m) boring\b"],
                "wrong": "I am boring in this lesson.",
                "tr_source": "Bu derste sıkılıyorum.",
                "correct": "I am bored in this lesson.",
                "explanation_tr": "'boring' sıkıcı demektir; sıkıldığını söylemek için 'bored' kullan.",
                "expression_id": "e01",
                "positive": ["I am boring in this lesson.", "I'm boring today."],
                "negative": ["I am bored.", "This film is boring."],
            },
        ],
    }


def build_test() -> dict:
    part_a, part_b = [], []
    for i in range(30):
        nn = f"{i + 1:02d}"
        colour, animal = _phrase(i)
        part_a.append({
            "id": f"ta{nn}",
            "expression_id": f"e{nn}",
            "question": f"Which meaning fits '{colour} {animal}' best? (test {nn})",
            "options": [f"test meaning {nn}-{k}" for k in range(4)],
            "answer": i % 4,
        })
        part_b.append({
            "id": f"tb{nn}",
            "expression_id": f"e{nn}",
            "situation_tr": f"Bir arkadaşın parkta ne gördüğünü soruyor (test durumu {nn}).",
            "situation_en": f"A friend asks what you saw in the park (test situation {nn}).",
            "rater_note": f"Hedef ifade: '{colour} {animal}' doğru bağlamda kullanılmalı.",
            "in_test": False,
        })
    return {
        "version": 1,
        "instructions_tr": {
            "part_a": "Her ifade için doğru anlamı seç.",
            "part_b": "Her durumda ne söyleyeceğini İngilizce yaz.",
        },
        "part_a": part_a,
        "part_b": part_b,
    }


SUS_ITEMS = [
    ("I think that I would like to use this system frequently.", "Bu uygulamayı sık sık kullanmak isterim."),
    ("I found the system unnecessarily complex.", "Uygulamayı gereksiz yere karmaşık buldum."),
    ("I thought the system was easy to use.", "Uygulamanın kullanımı kolaydı."),
    ("I think that I would need the support of a technical person to be able to use this system.",
     "Bu uygulamayı kullanabilmek için teknik birinin yardımına ihtiyaç duyarım."),
    ("I found the various functions in this system were well integrated.",
     "Uygulamanın bölümleri birbiriyle uyumluydu."),
    ("I thought there was too much inconsistency in this system.", "Uygulamada çok fazla tutarsızlık vardı."),
    ("I would imagine that most people would learn to use this system very quickly.",
     "Çoğu kişinin bu uygulamayı çok çabuk öğreneceğini düşünüyorum."),
    ("I found the system very cumbersome to use.", "Uygulamayı kullanmak çok zahmetliydi."),
    ("I felt very confident using the system.", "Uygulamayı kullanırken kendimden emindim."),
    ("I needed to learn a lot of things before I could get going with this system.",
     "Uygulamayı kullanmaya başlamadan önce çok şey öğrenmem gerekti."),
]


def build_sus() -> dict:
    return {
        "version": 1,
        "scale": {"min": 1, "max": 5,
                  "labels_tr": ["Kesinlikle katılmıyorum", "Katılmıyorum", "Kararsızım",
                                "Katılıyorum", "Kesinlikle katılıyorum"]},
        "items": [
            {"id": f"sus{k + 1:02d}", "en": en, "tr": tr, "positive": k % 2 == 0}
            for k, (en, tr) in enumerate(SUS_ITEMS)
        ],
    }


def build_content() -> dict:
    """Fresh copies of all four content documents (groups unassigned)."""
    return {"expressions": build_expressions(), "l1": build_l1(),
            "test": build_test(), "sus": build_sus()}


FILE_NAMES = {"expressions": "expressions.json", "l1": "l1_transfer.json",
              "test": "test.json", "sus": "sus.json"}


def write_content(directory, content: dict | None = None) -> Path:
    """Write content (default: build_content()) as the four JSON files."""
    directory = Path(directory)
    directory.mkdir(parents=True, exist_ok=True)
    content = content or build_content()
    for key, name in FILE_NAMES.items():
        text = json.dumps(content[key], ensure_ascii=False, indent=2) + "\n"
        (directory / name).write_text(text, encoding="utf-8", newline="\n")
    return directory


if __name__ == "__main__":
    write_content(HERE)
    print("Fixture content written: tools/tests/fixtures/*.json")
