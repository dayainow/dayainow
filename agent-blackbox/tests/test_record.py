import json
import socket
import unittest
from itertools import combinations, permutations, product
from pathlib import Path
from unittest.mock import patch

from blackbox.compare import as_text, compare
from blackbox.engine import Fixture, ReplayError, branch, canonical, encode, parse, record, replay
from blackbox.offline import offline, prepare_review

BASE = Path(__file__).resolve().parents[1] / "examples"


class RecordTests(unittest.TestCase):
    @staticmethod
    def quantity_trace(ordered, billed, qty, second_page):
        rows = [dict(id="G1", qty=qty)]
        source = record(dict(case_id="T1", ordered=ordered, billed=billed,
                             receipts=[] if second_page else rows, complete=not second_page))
        if second_page:
            return branch(encode(source), dict(complete=True, receipts=rows))
        return source

    def test_boolean_quantities_never_count_as_zero_or_one(self):
        reasons = ("INVALID_ORDERED", "INVALID_BILLED", "INVALID_RECEIPT_QTY")
        with offline() as guard:
            for n, second_page in product((0, 1), (False, True)):
                for flags in product((False, True), repeat=3):
                    with self.subTest(n=n, second_page=second_page, flags=flags):
                        values = [bool(n) if flag else n for flag in flags]
                        trace = self.quantity_trace(*values, second_page=second_page)
                        played = replay(encode(trace))
                        result = played[-2]["result"]
                        issues = sorted(code for code, flag in zip(reasons, flags) if flag)
                        self.assertEqual(result["issues"], issues)
                        if not issues:
                            self.assertEqual(result["decision"], "MATCHED")
                            self.assertIs(type(result["received"]), int)
                            self.assertEqual(result["received"], n)
                            continue
                        self.assertEqual((result["decision"], result["received"], result["gap"]),
                                         ("NEEDS_DATA", None, None))
                        review = played[-1]["result"]
                        fields = [key for key, flag in zip(("ordered", "billed"), flags[:2]) if flag]
                        self.assertEqual(review.get("targets", []), fields)
                        self.assertEqual(review.get("invalid_qty_ids", []), ["G1"] if flags[2] else [])
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_boolean_substituted_in_a_saved_quantity_stops_at_that_row(self):
        with offline() as guard:
            for n, second_page in product((0, 1), (False, True)):
                trace = self.quantity_trace(n, n, n, second_page)
                receipt_seq = 3 if second_page else 2
                for seq, key in ((1, "ordered"), (1, "billed"), (receipt_seq, "receipts"),
                                 (receipt_seq + 1, "observed"), (receipt_seq + 2, "received"),
                                 (receipt_seq + 2, "gap")):
                    with self.subTest(n=n, second_page=second_page, seq=seq, key=key):
                        changed = json.loads(canonical(trace))
                        result = changed[seq - 1]["result"]
                        if key == "receipts":
                            result[key][0]["qty"] = bool(n)
                        else:
                            result[key] = bool(result[key])
                        # Python treats False == 0 and True == 1, including in nested objects.
                        self.assertEqual(changed, trace)
                        self.assertNotEqual(canonical(changed), canonical(trace))
                        with self.assertRaises(ReplayError) as caught:
                            replay(encode(changed))
                        self.assertEqual((caught.exception.seq, caught.exception.reason),
                                         (seq, f"result.{key} mismatch"))
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_zero_receipt_gap_can_hide_opposite_order_discrepancies(self):
        expected = {0: "청구가 발주보다 100개 많음", 99: "청구가 발주보다 1개 많음",
                    101: "청구가 발주보다 1개 적음"}
        case = dict(case_id="Q1", billed=100, receipts=[dict(id="G1", qty=100)], complete=True)
        with offline() as guard:
            runs = {n: replay(encode(record(dict(case, ordered=n)))) for n in expected}
            before = {n: encode(run) for n, run in runs.items()}
            for a, b in permutations(expected, 2):
                with self.subTest(left=a, right=b):
                    diff = compare(runs[a], runs[b])
                    self.assertEqual((diff["first_observation"], diff["first_impact"]), (1, 4))
                    for side, n in (("left", a), ("right", b)):
                        row = diff["rows"][3][side]
                        self.assertIn("HOLD · 입고 100개 · 청구−입고 0개", row)
                        self.assertIn(expected[n], row)
            self.assertEqual(before, {n: encode(run) for n, run in runs.items()})
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_draft_requests_only_missing_sources(self):
        case = dict(case_id="Z0", ordered=0, billed=0, receipts=[], complete=True)
        with offline() as guard:
            self.assertEqual(record(case)[-1]["result"], {"action": "NO_REVIEW", "sent": False})
            for size in range(1, len(case) + 1):
                for missing in combinations(case, size):
                    with self.subTest(missing=missing):
                        sample = {k: v for k, v in case.items() if k not in missing}
                        trace = replay(encode(record(sample)))
                        self.assertEqual(trace[-2]["result"]["decision"], "NEEDS_DATA")
                        targets = [k for k in missing if k != "complete"]
                        if "complete" in missing and "receipts" not in targets:
                            targets.append("receipts")
                        expected = ({"action": "VERIFY_RECEIPTS"} if targets == ["receipts"]
                                    else {"action": "VERIFY_FIELDS", "targets": targets})
                        self.assertEqual(trace[-1]["result"], dict(expected, sent=False))
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_resolving_timeout_keeps_missing_invoice_in_draft(self):
        case = dict(case_id="Z7", ordered=7, receipts=[], complete=False)
        with offline() as guard:
            source = record(case)
            raw = encode(source)
            fork = branch(raw, {"receipts": [{"id": "A7", "qty": 7}], "complete": True})
            played = replay(encode(fork))
            self.assertEqual(played[-2]["result"]["issues"], ["INVALID_BILLED"])
            self.assertEqual(played[-1]["result"], {"action": "VERIFY_FIELDS",
                                                    "targets": ["billed"], "sent": False})
            diff = compare(source, played)
            self.assertEqual(diff["rows"][-1]["left"], "청구량·입고 자료 확인 요청 · 미발송")
            self.assertEqual(diff["rows"][-1]["right"], "청구량 확인 요청 · 미발송")
            self.assertEqual(encode(source), raw)
            fork[-1]["result"]["targets"] = ["ordered"]
            with self.assertRaisesRegex(ReplayError, r"#6 result\.targets mismatch"):
                replay(encode(fork))
            source[-1]["input"] = {"decision": "NEEDS_DATA"}
            source[-1]["result"] = {"action": "VERIFY_RECEIPTS", "sent": False}
            with self.assertRaisesRegex(ReplayError, r"#6 input\.targets mismatch"):
                replay(encode(source))
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_same_total_distinguishes_reordering_from_changed_receipt_quantities(self):
        def trace(rows, complete=True):
            receipts = [dict(id=key, qty=qty) for key, qty in rows]
            return replay(encode(record(dict(case_id="T100", ordered=100, billed=100,
                                              receipts=receipts, complete=complete))))

        original = trace([("G1", 80), ("G2", 20)])
        reordered = trace([("G2", 20), ("G1", 80)])
        adjusted = trace([("G2", 30), ("G1", 70)])
        for a, b, note in [
            (original, reordered, "페이지 내 전표 순서만 변경"),
            (original, adjusted, "전표별 수량 변화 · G1 80→70개 · G2 20→30개"),
            (adjusted, original, "전표별 수량 변화 · G1 70→80개 · G2 30→20개"),
        ]:
            with self.subTest(note=note):
                diff = compare(a, b)
                self.assertEqual((diff["first_observation"], diff["first_impact"]), (2, None))
                self.assertEqual(a[-2]["result"], b[-2]["result"])
                self.assertIn(note, as_text(diff))
                self.assertIn("최종 MATCHED → MATCHED", as_text(diff))
        for other in (original, trace([("G1", 80), ("G1", 80), ("G2", 20)]),
                      trace([("G1", 80), ("G1", 70), ("G2", 20)]),
                      trace([("G1", 70), ("G2", 30)], complete=False)):
            text = as_text(compare(original, other))
            self.assertNotIn("전표별 수량 변화", text)
            self.assertNotIn("순서만 변경", text)

    def test_equal_duplicate_totals_distinguish_repeated_ids_from_reordering(self):
        quantities = {"G1": 80, "G2": 20}
        runs = {}
        with offline() as guard:
            for extra in range(3):
                ids = ["G1"] * (1 + extra) + ["G2"] * (3 - extra)
                for order in sorted(set(permutations(ids))):
                    rows = [dict(id=key, qty=quantities[key]) for key in order]
                    case = dict(case_id="Q100", ordered=100, billed=100, receipts=rows, complete=True)
                    runs[order] = (extra, replay(encode(record(case))))
            self.assertEqual(len(runs), 14)
            for left, (a, first) in runs.items():
                for right, (b, second) in runs.items():
                    with self.subTest(left=left, right=right):
                        diff = compare(first, second)
                        self.assertEqual(diff["first_observation"], None if left == right else 2)
                        self.assertIsNone(diff["first_impact"])
                        self.assertEqual(first[-2]["result"], second[-2]["result"])
                        self.assertEqual(first[-2]["result"]["duplicates"], 2)
                        if a != b:
                            note = f"전표별 중복 제외 · G1 {a}→{b}건 · G2 {2 - a}→{2 - b}건"
                        else:
                            note = "페이지 내 전표 순서만 변경" if left != right else ""
                        self.assertEqual(diff["receipt_note"], note)
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_order_and_duplicate_counts_survive_replay(self):
        quantities = {"A7": 7, "B2": 11, "C4": 13}
        scenarios = [(31, True, "MATCHED", 31, 0), (32, True, "HOLD", 31, 1),
                     (31, False, "NEEDS_DATA", None, None)]
        with offline() as guard:
            for billed, complete, decision, received, gap in scenarios:
                baseline = None
                for extra in range(3):
                    orders = sorted(set(permutations(list(quantities) + ["A7"] * extra)))
                    self.assertEqual(len(orders), (6, 12, 20)[extra])
                    for order in orders:
                        with self.subTest(decision=decision, order=order):
                            receipts = [{"id": key, "qty": quantities[key]} for key in order]
                            original = record(dict(case_id="P31", ordered=billed, billed=billed,
                                                   receipts=receipts, complete=complete))
                            played = replay(encode(original))
                            self.assertEqual(played[1]["result"]["receipts"], receipts)
                            result = played[-2]["result"]
                            self.assertEqual(result["evidence_ids"], sorted(quantities))
                            self.assertEqual((result["observed"], result["duplicates"]), (31, extra))
                            self.assertEqual((result["decision"], result["received"], result["gap"]),
                                             (decision, received, gap))
                            if baseline is None:
                                baseline = played
                            diff = compare(baseline, played)
                            same_order = order == tuple(quantities)
                            self.assertEqual(diff["first_observation"], None if same_order else 2)
                            validation_step = 3 if complete else 4
                            self.assertEqual(diff["first_impact"], validation_step if extra else None)
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_s4_offline(self):
        with offline() as guard:
            cases = parse((BASE / "cases.json").read_bytes())
            events = record(next(c for c in cases if c["case_id"] == "S4"))
            self.assertEqual(events[1]["result"]["next_cursor"], "P2")
            self.assertEqual(events[2]["error"], "TIMEOUT")
            self.assertEqual(events[3]["result"]["observed"], 80)
            self.assertEqual(events[4]["result"]["decision"], "NEEDS_DATA")
            self.assertIsNone(events[4]["result"]["received"])
            self.assertIsNone(events[4]["result"]["gap"])
            self.assertEqual(events[5]["result"], {"action": "VERIFY_RECEIPTS", "sent": False})
            with patch.object(Fixture, "read", side_effect=guard.external):
                again = replay(encode(events))
            self.assertNotEqual(events[0]["run_id"], again[0]["run_id"])
            self.assertEqual([dict(row, run_id=None) for row in events],
                             [dict(row, run_id=None) for row in again])
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_guard_positive_controls(self):
        with offline() as guard:
            for action in (lambda: socket.getaddrinfo("localhost", 1),
                           socket.socket, guard.external, lambda: prepare_review("TEST", send=True)):
                with self.assertRaises(RuntimeError):
                    action()
        self.assertEqual((guard.external_calls, guard.business_writes), (3, 1))
