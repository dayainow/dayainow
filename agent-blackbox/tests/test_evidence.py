"""Verify the checked-in evidence against the current rules and renderer."""

import json
import unittest
from pathlib import Path

from blackbox.compare import as_text, compare
from blackbox.demo import EXAMPLES, negative_controls, sensitivity
from blackbox.engine import branch, encode, load
from blackbox.view import render_html

ROOT = Path(__file__).resolve().parents[1] / "evidence"


def read(filename):
    return (ROOT / filename).read_bytes()


def normalized(rows):
    return encode([dict(row, run_id=None) for row in rows])


class EvidenceTests(unittest.TestCase):
    def test_unequal_page_counts_preserve_both_source_positions(self):
        one, two = load(read("S1.jsonl")), load(read("S4.jsonl"))
        for left, right, positions, label in [
            (one, two, [(None, 3), (3, 4), (4, 5), (5, 6)], "왼쪽 #3 · 오른쪽 #4"),
            (two, one, [(3, None), (4, 3), (5, 4), (6, 5)], "왼쪽 #4 · 오른쪽 #3"),
        ]:
            with self.subTest(left=left[0]["input"]["case_id"]):
                diff = compare(left, right)
                text = as_text(diff)
                self.assertIn("첫 관측 차이 #2\n", text)
                self.assertIn(f"첫 업무 영향 {label}\n", text)
                self.assertIn(f"{label} 완전성", text)
                rows = diff["rows"][2:]
                self.assertEqual([(r["left_seq"], r["right_seq"]) for r in rows], positions)
                for row in rows:
                    for side in ("left", "right"):
                        seq = row[side + "_seq"]
                        raw = row[side + "_raw"]
                        if seq is None:
                            self.assertEqual(raw, "—")
                        else:
                            self.assertEqual(json.loads(raw)["seq"], seq)
                html = render_html([diff], json.loads(read("metrics.json")))
                self.assertIn(f"첫 업무 영향 · {label}", html)

    def test_recorded_snapshot_and_replays(self):
        expected = json.loads((EXAMPLES / "expected.json").read_bytes())
        identities = set()
        for key, result in expected.items():
            with self.subTest(case=key):
                original = load(read(f"{key}.jsonl"))
                replayed = load(read(f"{key}.replay.jsonl"))
                self.assertEqual(original[-2]["result"], result)
                self.assertEqual(normalized(original), normalized(replayed))
                identities.update([original[0]["run_id"], replayed[0]["run_id"]])
        self.assertEqual(len(identities), 8)

    def test_snapshot_branch_and_rendered_evidence(self):
        source = read("S4.jsonl")
        saved, other = [load(read(f"S4.branch{suffix}.jsonl")) for suffix in ("", "-g3")]
        for suffix, rows in (("", saved), ("-g3", other)):
            response = json.loads((EXAMPLES / f"page-2{suffix}.json").read_bytes())
            self.assertEqual(normalized(rows), normalized(branch(source, response)))
        metrics = json.loads(read("metrics.json"))
        self.assertEqual(metrics["negative_controls"], negative_controls(source))
        self.assertEqual(sensitivity(source).encode(), read("sensitivity.md"))
        comparisons = [compare(load(source), saved),
                       compare(load(read("S1.jsonl")), load(read("S3.jsonl"))),
                       compare(saved, other)]
        self.assertEqual(metrics["evidence_comparison"], {
            "first_observation": 3, "first_impact": 5, "left_only": ["G2"], "right_only": ["G3"],
            "left_decision": "MATCHED", "right_decision": "MATCHED"})
        self.assertIn(as_text(comparisons[-1]), read("report.txt").decode())
        self.assertEqual(read("compare.html"), render_html(comparisons, metrics).encode())
