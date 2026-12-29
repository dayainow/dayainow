import json
import unittest
from itertools import permutations
from pathlib import Path

from blackbox.engine import canonical
from blackbox.rules import evaluate, safe_id


EXAMPLES = Path(__file__).resolve().parents[1] / "examples"


def sample(**changes):
    case = {
        "case_id": "X-15",
        "ordered": 15,
        "billed": 15,
        "receipts": [{"id": "Z7", "qty": 9}, {"id": "A3", "qty": 6}],
        "complete": True,
    }
    return {**case, **changes}


class RuleTests(unittest.TestCase):
    def assert_unknown(self, result):
        self.assertEqual(result["decision"], "NEEDS_DATA")
        self.assertIs(result["complete"], False)
        self.assertIsNone(result["received"])
        self.assertIsNone(result["gap"])
        self.assertTrue(result["issues"])

    def test_synthetic_cases_against_independent_expectations(self):
        cases = json.loads((EXAMPLES / "cases.json").read_text(encoding="utf-8"))
        expected = json.loads((EXAMPLES / "expected.json").read_text(encoding="utf-8"))
        self.assertCountEqual([case["case_id"] for case in cases], ["S1", "S2", "S3", "S4"])
        for case in cases:
            with self.subTest(case=case["case_id"]):
                self.assertEqual(canonical(evaluate(case)), canonical(expected[case["case_id"]]))

    def test_reordering_and_repetition_leave_the_total_unchanged(self):
        rows = sample()["receipts"]
        for order in permutations([*rows, rows[0]]):
            result = evaluate(sample(receipts=list(order)))
            self.assertEqual(result["evidence_ids"], ["A3", "Z7"])
            self.assertEqual(result["duplicates"], 1)
            self.assertEqual(result["decision"], "MATCHED")
            self.assertEqual(result["received"], 15)

    def test_signed_gap_and_three_way_match(self):
        self.assertEqual(evaluate(sample(billed=11))["gap"], -4)
        result = evaluate(sample(ordered=14))
        self.assertEqual(result["gap"], 0)
        self.assertEqual(result["decision"], "HOLD")

    def test_completed_empty_page_means_zero(self):
        result = evaluate(sample(ordered=0, billed=0, receipts=[]))
        self.assertEqual(result["decision"], "MATCHED")
        self.assertEqual(result["received"], 0)

    def test_matching_subtotal_cannot_override_incomplete_query(self):
        result = evaluate(sample(complete=False))
        self.assert_unknown(result)
        self.assertEqual(result["observed"], 15)

    def test_conflicts_are_order_independent_and_do_not_expose_a_total(self):
        rows = [*sample()["receipts"], {"id": "Z7", "qty": 8}]
        for order in permutations(rows):
            result = evaluate(sample(receipts=list(order)))
            self.assert_unknown(result)
            self.assertEqual(result["issues"], ["CONFLICTING_RECEIPT"])
            self.assertEqual(result["evidence_ids"], ["A3", "Z7"])
            self.assertIsNone(result["observed"])

    def test_missing_required_fields(self):
        for field in sample():
            with self.subTest(field=field):
                case = sample()
                del case[field]
                self.assert_unknown(evaluate(case))
        for row in ({"id": "G1"}, {"qty": 7}, None):
            with self.subTest(row=row):
                self.assert_unknown(evaluate(sample(receipts=[row])))

    def test_no_implicit_conversion_of_invalid_values(self):
        for value in (True, False, -1, 15.0, "15", None, {}):
            with self.subTest(value=value):
                self.assert_unknown(evaluate(sample(ordered=value)))
                self.assert_unknown(evaluate(sample(billed=value)))
                self.assert_unknown(evaluate(sample(receipts=[{"id": "A", "qty": value}])))
        for value in (1, "true", None):
            self.assert_unknown(evaluate(sample(complete=value)))

    def test_unsafe_identifiers_never_reach_the_result(self):
        self.assertEqual(safe_id("A" * 32), "A" * 32)
        for value in ("G1\n", "1A", "a", "A" * 33, "<tag>", [], None):
            with self.subTest(value=value):
                result = evaluate(sample(case_id=value, receipts=[{"id": value, "qty": 1}]))
                self.assert_unknown(result)
                self.assertIsNone(result["case_id"])
                self.assertEqual(result["evidence_ids"], [])
                self.assertEqual(result["issues"], ["INVALID_CASE_ID", "INVALID_RECEIPT_ID"])
