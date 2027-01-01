"""Rebuild with python3 -B scripts/bank/build.py. The app reads the committed output.

The original hand-authored catalog remains editable in place. Generated question
IDs and positions are persistent learner data. Keep them stable when editing a
family and append future questions after the current ranges.
"""

import json
import math
import re
from itertools import chain
from pathlib import Path

import markets
import math_drills
import streams
import systems


ROOT = Path(__file__).resolve().parents[2]
CONTENT = ROOT / "frontend/content"
GRADING = ROOT / "backend/src/main/resources/grading"
SLUG = re.compile("[a-z0-9]+(-[a-z0-9]+)*")


def check_exercise(exercise, identifier):
    assert 0 < len(identifier) <= 128 and SLUG.fullmatch(identifier), identifier
    assert exercise["difficulty"] in {"Easy", "Medium", "Hard"}
    for field in ("title", "topic", "hint", "explanation"):
        assert exercise[field].strip(), (identifier, field)


def coding_bank():
    files = {}
    positions, names, titles = set(), set(), set()
    for problem, private in chain(streams.problems(), systems.problems()):
        slug = problem["slug"]
        check_exercise(problem, slug)
        assert slug.startswith(("stream-", "systems-"))
        assert problem["position"] not in positions
        positions.add(problem["position"])
        name = problem["functionName"]
        assert private["functionName"] == name and name not in names
        names.add(name)
        assert name in problem["reference"] and name in problem["starter"]
        assert problem["title"] not in titles, problem["title"]
        titles.add(problem["title"])
        assert len(problem["cases"]) == 7 and len(private["cases"]) == 5
        cases = problem["cases"] + private["cases"]
        assert len({row["input"].replace(" ", "") for row in cases}) == 12, slug
        assert len({row["expected"] for row in cases}) > 1, slug
        for row in cases:
            assert re.fullmatch(r"[-0-9, \[\]]+", row["input"]), row
            assert re.fullmatch("-?[0-9]+", row["expected"]), row
        path = CONTENT / "problems" / (slug + ".json")
        assert path not in files, slug
        files[path] = problem
        files[GRADING / path.name] = private

    assert positions == set(range(29, 701))
    return files


def trading_bank():
    keys = CONTENT / "trading-answers.json"
    answers = {key: value for key, value in json.loads(keys.read_text(encoding="utf-8")).items()
               if not key.startswith(("math-", "desk-"))}
    free = set(json.loads((CONTENT / "free-questions.json").read_text(encoding="utf-8"))["trading"])
    summaries, solutions = [], {}
    titles, prompts = set(), set()
    pairs = zip(math_drills.drills(), markets.drills(), strict=True)
    for position, (drill, answer) in enumerate(chain.from_iterable(pairs), 31):
        key = drill["id"]
        check_exercise(drill, key)
        assert key.startswith(("math-", "desk-")) and key not in answers, key
        assert math.isfinite(answer) and drill["unit"]
        assert drill["title"] not in titles, drill["title"]
        assert drill["question"] not in prompts, drill["question"]
        titles.add(drill["title"])
        prompts.add(drill["question"])
        solutions[key] = {field: drill[field] for field in ("question", "hint", "explanation")}
        summaries.append({**{field: value for field, value in drill.items()
                             if field not in solutions[key]}, "position": position,
                          "summary": drill["question"] if key in free else ""})
        answers[key] = {"answer": answer, "unit": drill["unit"]}
    assert len(summaries) == 1970
    return {
        keys: answers,
        CONTENT / "trading-catalog.json": summaries,
        CONTENT / "trading-solutions.json": solutions,
    }


if __name__ == "__main__":
    files = {**coding_bank(), **trading_bank()}
    for path, data in files.items():
        if path.name == "trading-answers.json":
            lines = []
            for key, value in data.items():
                fields = json.dumps(value, ensure_ascii=False, allow_nan=False)[1:-1]
                lines.append(f'  "{key}": {{ {fields} }}')
            text = "{\n" + ",\n".join(lines) + "\n}\n"
        else:
            text = json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
        if not path.exists() or path.read_text(encoding="utf-8") != text:
            path.write_text(text, encoding="utf-8")
