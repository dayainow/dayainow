import json
import socket
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from itertools import permutations, product
from pathlib import Path
from statistics import mode

from blackbox.compare import as_text, compare
from blackbox.demo import demo
from blackbox.engine import ReplayError, branch, encode, load, record, replay
from blackbox.offline import offline
from blackbox.view import render_html

ROOT = Path(__file__).resolve().parents[1]


def replacement(qty=20, receipt="Z2"):
    return {"complete": True, "receipts": [{"id": receipt, "qty": qty}]}


class BranchTests(unittest.TestCase):
    def setUp(self):
        self.original = record({"case_id": "X8", "ordered": 101, "billed": 101,
                                "receipts": [{"id": "Z1", "qty": 81}], "complete": False})
        self.raw = encode(self.original)
        self.fork = branch(self.raw, replacement())

    def test_branch_parent_and_replay(self):
        parent = self.original[0]["run_id"]
        self.assertNotEqual(self.fork[0]["run_id"], parent)
        self.assertEqual([dict(e, run_id=parent) for e in self.fork[:2]], self.original[:2])
        self.assertEqual(self.fork[2]["change"], {
            "changed_seq": 3, "parent_run_id": parent, "reason": "TEST_COMPLETED_SECOND_PAGE"})
        self.assertEqual(self.fork[2]["result"]["receipts"], replacement()["receipts"])
        self.assertEqual(self.fork[3]["result"]["observed"], 101)
        self.assertEqual(self.fork[4]["result"]["decision"], "MATCHED")
        self.assertEqual(self.fork[5]["result"], {"action": "NO_REVIEW", "sent": False})
        self.assertEqual(load(encode(self.fork)), self.fork)
        diff = compare(self.original, replay(encode(self.fork)))
        self.assertEqual((diff["first_observation"], diff["first_impact"]), (3, 4))
        self.assertEqual([r["mode"] for r in diff["rows"]],
                         ["기록 재사용", "기록 재사용", "응답 대체", "재계산", "재계산", "재계산"])

    def test_only_matching_parent_can_claim_a_substitution(self):
        self.fork[2]["change"]["parent_run_id"] = "0" * 32
        with self.assertRaisesRegex(ReplayError, "#3 branch parent mismatch"):
            compare(self.original, load(encode(self.fork)))
        self.fork[2]["change"]["reason"] = "CHANGED"
        with self.assertRaisesRegex(ReplayError, "#3 change mismatch"):
            replay(encode(self.fork))

    def test_same_totals_with_different_evidence_are_visible_without_opening_json(self):
        other = replay(encode(branch(self.raw, replacement(receipt="Z3"))))
        for left, right, old, new in [(self.fork, other, "Z2", "Z3"),
                                       (other, self.fork, "Z3", "Z2")]:
            with self.subTest(first=old):
                comparison = compare(left, right)
                self.assertEqual(comparison["first_observation"], 3)
                self.assertEqual(comparison["first_impact"], 5)
                self.assertFalse(comparison["rows"][3]["changed"])
                self.assertNotEqual(comparison["left_label"], comparison["right_label"])
                self.assertEqual(comparison["left_only"], [old])
                self.assertEqual(comparison["right_only"], [new])
                row = comparison["rows"][4]
                self.assertIn(f"근거 Z1, {old}", row["left"])
                self.assertIn(f"근거 Z1, {new}", row["right"])
                note = f"왼쪽에만 {old} · 오른쪽에만 {new}"
                text = as_text(comparison)
                self.assertIn(note, text)
                self.assertIn("최종 MATCHED → MATCHED", text)
                page = render_html([comparison], dict(passed=1, attempted=1,
                                                       external_calls=0, business_writes=0))
                self.assertIn(note, page)
                self.assertIn(f"근거 Z1, {new}", page.split("<summary")[5].split("</summary>")[0])

    def test_evidence_delta_does_not_count_order_or_identical_duplicates(self):
        def run(ids):
            rows = [{"id": key, "qty": 5} for key in ids]
            return replay(encode(record(dict(case_id="A5", ordered=10, billed=10,
                                              complete=True, receipts=rows))))

        start = run(["B", "A"])
        for ids in (["A", "B"], ["B", "B", "A"]):
            diff = compare(start, run(ids))
            self.assertEqual((diff["left_only"], diff["right_only"]), ([], []))
            self.assertFalse(diff["rows"][-2]["changed"])
            self.assertNotIn("왼쪽에만", as_text(diff))
        diff = compare(start, run(["F", "C"]))
        self.assertEqual(diff["title"], "근거 전표 비교")
        self.assertIn("왼쪽에만 A, B · 오른쪽에만 C, F", as_text(diff))

    def test_repeated_id_can_move_across_pages_without_changing_the_verdict(self):
        def fork(key, qty):
            page = dict(complete=True, receipts=[dict(id="Z2", qty=20), dict(id=key, qty=qty)])
            return replay(encode(branch(self.raw, page)))

        left, right = fork("Z1", 81), fork("Z2", 20)
        diff = compare(left, right)
        self.assertEqual((diff["first_observation"], diff["first_impact"]), (3, None))
        self.assertEqual((diff["left_decision"], diff["right_decision"]), ("MATCHED", "MATCHED"))
        note = "전표별 중복 제외 · Z1 1→0건 · Z2 0→1건"
        self.assertIn(note, as_text(diff))
        html = render_html([diff], dict(passed=1, attempted=1, external_calls=0, business_writes=0))
        self.assertIn(note, html)
        for incomplete in (self.original, fork("Z1", 20)):
            self.assertEqual(compare(incomplete, right)["receipt_note"], "")
        self.assertEqual(encode(self.original), self.raw)

    def test_counterfactual_sensitivity(self):
        for qty, receipt, decision, gap, duplicates in [
            (19, "Z2", "HOLD", 1, 0), (20, "Z2", "MATCHED", 0, 0),
            (21, "Z2", "HOLD", -1, 0), (81, "Z1", "HOLD", 20, 1),
            (20, "Z1", "NEEDS_DATA", None, 0)
        ]:
            with self.subTest(qty=qty, receipt=receipt):
                result = branch(self.raw, replacement(qty, receipt))[-2]["result"]
                self.assertEqual((result["decision"], result["gap"], result["duplicates"]),
                                 (decision, gap, duplicates))

    def test_stopping_at_the_billed_quantity_can_change_the_review(self):
        # Simulate stopping early by marking the first page complete in a separate run.
        changes = {"decision": 0, "gap": 0, "draft": 0}
        with offline() as guard:
            hold = dict(action="REVIEW_QUANTITIES", sent=False)
            conflict = dict(action="REVIEW_CONFLICTS", conflict_ids=["G1"], sent=False)
            for subtotal, verdict, review in [(100, "MATCHED", dict(action="NO_REVIEW", sent=False)),
                                              (101, "HOLD", hold)]:
                first = [dict(id="G1", qty=subtotal)]
                case = dict(case_id="T100", ordered=100, billed=100, receipts=first)
                early = record(dict(case, complete=True))
                source = record(dict(case, complete=False))
                raw = encode(source)
                result = replay(raw)[-2]["result"]
                self.assertEqual((result["decision"], result["observed"], result["received"], result["gap"]),
                                 ("NEEDS_DATA", subtotal, None, None))
                self.assertEqual(source[-1]["result"], dict(action="VERIFY_RECEIPTS", sent=False))
                for last, expected, expected_draft in [
                    ([], (verdict, subtotal, 100 - subtotal, 0), review),
                    (first, (verdict, subtotal, 100 - subtotal, 1), review),
                    ([dict(id="G2", qty=1)], ("HOLD", subtotal + 1, 100 - (subtotal + 1), 0), hold),
                    ([dict(id="G1", qty=99)], ("NEEDS_DATA", None, None, 0), conflict),
                ]:
                    with self.subTest(subtotal=subtotal, last=last):
                        fork = branch(raw, dict(complete=True, receipts=last))
                        played = replay(encode(fork))
                        result, draft = played[-2]["result"], played[-1]["result"]
                        self.assertEqual((result["decision"], result["received"], result["gap"],
                                          result["duplicates"]), expected)
                        self.assertEqual(draft, expected_draft)
                        for key in ("decision", "gap"):
                            changes[key] += result[key] != early[-2]["result"][key]
                        changes["draft"] += draft != early[-1]["result"]
                self.assertEqual(encode(source), raw)
        self.assertEqual(changes, {"decision": 3, "gap": 4, "draft": 3})
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_zero_quantity_is_evidence_even_when_it_adds_nothing_to_the_total(self):
        zero, other = dict(id="G1", qty=0), dict(id="H2", qty=99)
        case = dict(case_id="Z100", ordered=100, billed=100, complete=False)

        def finish(raw, receipts):
            return replay(encode(branch(raw, dict(complete=True, receipts=receipts))))

        with offline() as guard:
            source = record(dict(case, receipts=[zero, other]))
            raw = encode(source)
            empty = finish(raw, [])
            hold = dict(action="REVIEW_QUANTITIES", sent=False)
            missing = dict(action="VERIFY_FIELDS", invalid_qty_ids=["G1"], sent=False)
            conflict = dict(action="REVIEW_CONFLICTS", conflict_ids=["G1"], sent=False)
            one = dict(id="G1", qty=1)
            original_ids = ["G1", "H2"]
            for last, ids, duplicates, draft, impact in [
                ([], original_ids, 0, hold, None),
                ([zero], original_ids, 1, hold, 4),
                ([dict(id="A7", qty=0)], ["A7", "G1", "H2"], 0, hold, 5),
                ([dict(id="G1")], original_ids, 0, missing, 4),
                ([one], original_ids, 0, conflict, 4),
            ]:
                with self.subTest(last=last):
                    played = finish(raw, last)
                    result = played[-2]["result"]
                    self.assertEqual(result["evidence_ids"], ids)
                    self.assertEqual(result["duplicates"], duplicates)
                    expected = ("HOLD", 99, 1) if draft == hold else ("NEEDS_DATA", None, None)
                    self.assertEqual((result["decision"], result["received"], result["gap"]), expected)
                    self.assertEqual(played[-1]["result"], draft)
                    diff = compare(empty, played)
                    self.assertEqual((diff["first_observation"], diff["first_impact"]),
                                     (3 if last else None, impact))

            # Simulate a source that discarded G1 before recording page one.
            filtered = record(dict(case, receipts=[other]))
            played = finish(encode(filtered), [one])
            self.assertEqual(played[-2]["result"]["decision"], "MATCHED")
            self.assertEqual(played[-1]["result"], dict(action="NO_REVIEW", sent=False))
            self.assertEqual(encode(source), raw)
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_timeout_resolution_keeps_only_the_conflicting_receipt_for_review(self):
        pairs = [("G1", 80), ("G1", 20), ("H2", 50)]
        with offline() as guard:
            for order in permutations(pairs):
                with self.subTest(order=order):
                    rows = [dict(id=key, qty=qty) for key, qty in order]
                    source = record(dict(case_id="T", ordered=150, billed=150,
                                         receipts=rows, complete=False))
                    raw = encode(source)
                    fork = branch(raw, dict(complete=True, receipts=[]))
                    played = replay(encode(fork))
                    self.assertEqual(source[-2]["result"]["issues"],
                                     ["CONFLICTING_RECEIPT", "INCOMPLETE_QUERY"])
                    self.assertEqual(played[-2]["result"]["issues"], ["CONFLICTING_RECEIPT"])
                    review = dict(action="REVIEW_CONFLICTS", conflict_ids=["G1"], sent=False)
                    self.assertEqual(source[-1]["result"], dict(review, targets=["receipts"]))
                    self.assertEqual(played[-1]["result"], review)
                    for run in (source, played):
                        result = run[-2]["result"]
                        self.assertEqual(result["evidence_ids"], ["G1", "H2"])
                        self.assertEqual(result["conflict_ids"], ["G1"])
                        self.assertEqual((result["decision"], result["received"], result["gap"]),
                                         ("NEEDS_DATA", None, None))
                    row = compare(source, played)["rows"][-1]
                    self.assertIn("입고 자료 재조회", row["left"])
                    self.assertEqual(row["right"], "G1 수량 대조 요청 · 미발송")
                    self.assertEqual(encode(source), raw)
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_same_evidence_and_verdict_can_require_different_receipts_for_review(self):
        rows = [dict(id="G1", qty=80), dict(id="G2", qty=20)]
        raw = encode(record(dict(case_id="T", ordered=100, billed=100, receipts=rows, complete=False)))
        left, right = [replay(encode(branch(raw, replacement(10, key)))) for key in ("G1", "G2")]
        diff = compare(left, right)
        self.assertEqual((diff["left_only"], diff["right_only"]), ([], []))
        self.assertEqual((diff["first_observation"], diff["first_impact"]), (3, 5))
        self.assertIn("수량 충돌 G1", diff["rows"][4]["left"])
        self.assertIn("수량 충돌 G2", diff["rows"][4]["right"])
        self.assertIn("G1 수량 대조 요청 · 미발송  →  G2 수량 대조 요청 · 미발송", as_text(diff))
        del left[-2]["result"]["conflict_ids"]
        with self.assertRaisesRegex(ReplayError, r"#5 result\.conflict_ids mismatch"):
            replay(encode(left))
        left[-2]["result"]["conflict_ids"] = ["G2"]
        with self.assertRaisesRegex(ReplayError, r"#5 result\.conflict_ids mismatch"):
            replay(encode(left))

    def test_multiple_conflicts_do_not_hide_a_missing_invoice(self):
        pairs = [("G1", 80), ("G1", 20), ("H2", 50), ("G1", 20), ("A7", 7)]
        rows = [dict(id=key, qty=qty) for key, qty in pairs]
        raw = encode(record(dict(case_id="T", ordered=150, receipts=rows, complete=False)))
        page = dict(complete=True, receipts=[dict(id="A7", qty=8), dict(id="G1", qty=0)])
        fork = replay(encode(branch(raw, page)))
        self.assertEqual(fork[-2]["result"]["duplicates"], 1)
        self.assertEqual(fork[-1]["result"], dict(action="REVIEW_CONFLICTS", targets=["billed"],
                                                  conflict_ids=["A7", "G1"], sent=False))
        fork[-1]["result"]["conflict_ids"].remove("G1")
        with self.assertRaisesRegex(ReplayError, r"#6 result\.conflict_ids mismatch"):
            replay(encode(fork))

    def test_missing_quantity_targets_only_a_known_receipt_across_pages(self):
        good = [dict(id="G1", qty=80), dict(id="H2", qty=5)]
        with offline() as guard:
            for row, expected in [
                (dict(id="G2"), dict(action="VERIFY_FIELDS", invalid_qty_ids=["G2"])),
                ({}, dict(action="VERIFY_RECEIPTS")),
                (dict(id="<G2>"), dict(action="VERIFY_RECEIPTS")),
                (dict(id="G2", qty=15), dict(action="NO_REVIEW")),
            ]:
                for order, cut in product(permutations(good + [row]), (1, 2, 3)):
                    with self.subTest(row=row, cut=cut):
                        source = record(dict(case_id="T100", ordered=100, billed=100,
                                             receipts=list(order[:cut]), complete=cut == 3))
                        raw = encode(source)
                        page = dict(complete=True, receipts=list(order[cut:]))
                        events = source if cut == 3 else branch(raw, page)
                        played = replay(encode(events))
                        self.assertEqual(played[-1]["result"], dict(expected, sent=False))
                        self.assertNotIn(b"<G2>", encode(events))
                        self.assertEqual(encode(source), raw)
                        result = played[-2]["result"]
                        self.assertEqual(result.get("invalid_qty_ids"), expected.get("invalid_qty_ids"))
                        self.assertEqual((result["decision"], result["received"], result["gap"]),
                                         ("MATCHED", 100, 0) if "qty" in row else ("NEEDS_DATA", None, None))
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_same_evidence_can_move_a_quantity_check_to_another_receipt(self):
        def fork(missing):
            rows = [dict(id=k) if k == missing else dict(id=k, qty=20) for k in ("G1", "G2")]
            return replay(encode(branch(self.raw, dict(complete=True, receipts=rows))))

        left, right = fork("G1"), fork("G2")
        diff = compare(left, right)
        self.assertEqual((diff["left_only"], diff["right_only"]), ([], []))
        self.assertEqual((diff["first_observation"], diff["first_impact"]), (3, 5))
        self.assertIn("수량 확인 G1", diff["rows"][4]["left"])
        self.assertIn("수량 확인 G2", diff["rows"][4]["right"])
        self.assertIn("G1 수량 확인 요청 · 미발송  →  G2 수량 확인 요청 · 미발송", as_text(diff))
        del left[-2]["result"]["invalid_qty_ids"]
        with self.assertRaisesRegex(ReplayError, r"#5 result\.invalid_qty_ids mismatch"):
            replay(encode(left))
        right[-1]["result"]["invalid_qty_ids"] = ["G1"]
        with self.assertRaisesRegex(ReplayError, r"#6 result\.invalid_qty_ids mismatch"):
            replay(encode(right))

    def test_invalid_quantities_keep_other_review_reasons(self):
        rows = [dict(id="G1", qty=80), dict(id="G1", qty=20), dict(id="Z7", qty=False)]
        source = record(dict(case_id="T", ordered=100, receipts=rows, complete=False))
        expected = dict(action="REVIEW_CONFLICTS", sent=False, conflict_ids=["G1"],
                        invalid_qty_ids=["Z7"], targets=["billed", "receipts"])
        self.assertEqual(source[-1]["result"], expected)
        for extra, targets in [([], ["billed"]), ([{}], ["billed", "receipts"])]:
            page = dict(complete=True, receipts=[dict(id="Z7"), dict(id="A3", qty=-1)] + extra)
            played = replay(encode(branch(encode(source), page)))
            self.assertEqual(played[-1]["result"], dict(expected, targets=targets,
                                                        invalid_qty_ids=["A3", "Z7"]))

    def test_quantity_conflict_and_missing_value_can_target_the_same_receipt(self):
        with offline() as guard:
            for missing in ("G1", "H2"):
                rows = [dict(id="G1", qty=79), dict(id="G1", qty=80),
                        dict(id="H2", qty=20), dict(id=missing)]
                checks = dict(conflict_ids=["G1"], invalid_qty_ids=[missing])
                for order, cut in product(permutations(rows), range(1, 5)):
                    with self.subTest(order=order, cut=cut):
                        events = record(dict(case_id="Q100", ordered=100, billed=100,
                                             receipts=list(order[:cut]), complete=cut == 4))
                        if cut < 4:
                            page = dict(receipts=list(order[cut:]), complete=True)
                            events = branch(encode(events), page)
                        played = replay(encode(events))
                        result = played[-2]["result"]
                        self.assertEqual(result["issues"],
                                         ["CONFLICTING_RECEIPT", "INVALID_RECEIPT_QTY"])
                        self.assertEqual(result["evidence_ids"], ["G1", "H2"])
                        self.assertEqual((result["decision"], result["received"], result["gap"],
                                          result["observed"]), ("NEEDS_DATA", None, None, None))
                        for key, ids in checks.items():
                            self.assertEqual(result[key], ids)
                        self.assertEqual(played[-1]["input"], dict(checks, decision="NEEDS_DATA"))
                        self.assertEqual(played[-1]["result"],
                                         dict(checks, action="REVIEW_CONFLICTS", sent=False))
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_correcting_one_quantity_problem_leaves_the_other_for_review(self):
        source = record(dict(case_id="Q100", ordered=100, billed=100,
                             receipts=[dict(id="H2", qty=20)], complete=False))
        before = encode(source)

        def substitute(*quantities):
            rows = [dict(id="G1") if q is None else dict(id="G1", qty=q) for q in quantities]
            return replay(encode(branch(before, dict(complete=True, receipts=rows))))

        with offline() as guard:
            for played, review in (
                (substitute(79, 80, 80), dict(action="REVIEW_CONFLICTS", conflict_ids=["G1"])),
                (substitute(80, 80, None), dict(action="VERIFY_FIELDS", invalid_qty_ids=["G1"])),
            ):
                result = played[-2]["result"]
                self.assertEqual((result["decision"], result["received"], result["gap"]),
                                 ("NEEDS_DATA", None, None))
                self.assertEqual(played[-1]["result"], dict(review, sent=False))

            low, high = substitute(79, 79, 79), substitute(80, 80, 80)
            for played, expected in ((low, ("HOLD", 99, 1)), (high, ("MATCHED", 100, 0))):
                result = played[-2]["result"]
                self.assertEqual(result["duplicates"], 2)
                self.assertEqual((result["decision"], result["received"], result["gap"]), expected)
            diff = compare(low, high)
            self.assertEqual((diff["first_observation"], diff["first_impact"]), (3, 4))
            self.assertEqual(diff["receipt_note"], "전표별 수량 변화 · G1 79→80개")
            self.assertEqual(encode(source), before)
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_same_review_action_can_hide_different_outstanding_checks(self):
        source = record(dict(case_id="M100", ordered=100, billed=100, complete=False,
                             receipts=[dict(id="G1", qty=70)]))
        raw = encode(source)
        lookup, reconcile, check = "입고 자료 재조회 요청", "G1 수량 대조 요청", "H2 수량 확인 요청"
        with offline() as guard:
            for key, h2, g1, action, requests in [
                (None, None, 69, "REVIEW_CONFLICTS", [lookup, reconcile, check]),
                (None,   20, 69, "REVIEW_CONFLICTS", [lookup, reconcile]),
                ("J3", None, 69, "REVIEW_CONFLICTS", [reconcile, check]),
                ("J3",   20, 69, "REVIEW_CONFLICTS", [reconcile]),
                (None, None, 70, "VERIFY_FIELDS", [lookup, check]),
                ("J3", None, 70, "VERIFY_FIELDS", [check]),
                (None,   20, 70, "VERIFY_RECEIPTS", [lookup]),
                ("J3",   20, 70, "NO_REVIEW", ["검토 불필요"]),
            ]:
                with self.subTest(id=key, h2=h2, g1=g1):
                    rows = [dict(id="G1", qty=g1),
                            dict(id="H2") if h2 is None else dict(id="H2", qty=h2),
                            dict(qty=10) if key is None else dict(id=key, qty=10)]
                    fork = branch(raw, dict(complete=True, receipts=rows))
                    played = replay(encode(fork))
                    result, draft = played[-2]["result"], played[-1]["result"]
                    ids = ["G1", "H2"] if key is None else ["G1", "H2", "J3"]
                    self.assertEqual(result["evidence_ids"], ids)
                    for step in (result, draft):
                        self.assertEqual(step.get("conflict_ids", []), ["G1"] if g1 == 69 else [])
                        self.assertEqual(step.get("invalid_qty_ids", []), ["H2"] if h2 is None else [])
                    expected = ("MATCHED", 100, 0) if action == "NO_REVIEW" else ("NEEDS_DATA", None, None)
                    self.assertEqual((result["decision"], result["received"], result["gap"]), expected)
                    self.assertEqual((draft["action"], draft["sent"]), (action, False))
                    diff = compare(source, played)
                    self.assertEqual(diff["rows"][-1]["right"], " · ".join(requests + ["미발송"]))
            self.assertEqual(encode(source), raw)
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_duplicate_and_conflicting_receipts_across_page_boundaries(self):
        # Only the ID on the 8-unit pair changes between control and conflict.
        orders = sorted(set(permutations((7, 7, 8, 8, 11))))
        self.assertEqual(len(orders), 30)
        with offline() as guard:
            for order, split, eight_id in product(orders, range(1, 5), ("C8", "A7")):
                with self.subTest(order=order, split=split, eight_id=eight_id):
                    ids = {7: "A7", 8: eight_id, 11: "B2"}
                    rows = [{"id": ids[q], "qty": q} for q in order]
                    source = record(dict(case_id="P26", ordered=26, billed=26,
                                         receipts=rows[:split], complete=False))
                    fork = branch(encode(source), dict(receipts=rows[split:], complete=True))
                    played = replay(encode(fork))
                    self.assertEqual(played[1]["result"]["receipts"], rows[:split])
                    self.assertEqual(played[2]["result"]["receipts"], rows[split:])
                    result = played[-2]["result"]
                    self.assertEqual(result["duplicates"], 2)
                    self.assertEqual(result["evidence_ids"], sorted(set(ids.values())))
                    actual = (result["decision"], result["received"], result["gap"],
                              result["observed"], result["issues"])
                    if eight_id == "A7":
                        self.assertEqual(actual, ("NEEDS_DATA", None, None, None,
                                                  ["CONFLICTING_RECEIPT"]))
                        self.assertEqual(result["conflict_ids"], ["A7"])
                        self.assertEqual(played[-1]["result"]["conflict_ids"], ["A7"])
                    else:
                        self.assertEqual(actual, ("MATCHED", 26, 0, 26, []))
                        self.assertNotIn("conflict_ids", result)
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_repeating_one_side_of_a_conflict_cannot_settle_the_quantity(self):
        case = dict(case_id="R100", ordered=100, billed=100)
        voted = {"MATCHED": 0, "HOLD": 0}
        with offline() as guard:
            for repeated, extra in product((79, 80), (1, 2, 3)):
                values = (79, 80, 20) + (repeated,) * extra
                orders = sorted(set(permutations(values)))
                for order, cut in product(orders, range(1, len(values) + 1)):
                    with self.subTest(order=order, cut=cut):
                        rows = [dict(id="G2" if q == 20 else "G1", qty=q) for q in order]
                        source = record(dict(case, receipts=rows[:cut], complete=cut == len(rows)))
                        events = source
                        if cut < len(rows):
                            events = branch(encode(source), dict(complete=True, receipts=rows[cut:]))
                        played = replay(encode(events))
                        result = played[-2]["result"]
                        self.assertEqual(result["duplicates"], extra)
                        self.assertEqual(result["issues"], ["CONFLICTING_RECEIPT"])
                        self.assertEqual((result["decision"], result["observed"], result["received"],
                                          result["gap"]), ("NEEDS_DATA", None, None, None))
                        self.assertEqual(played[-1]["result"],
                                         dict(action="REVIEW_CONFLICTS", conflict_ids=["G1"], sent=False))

                        # Counterfactual: treat copies of G1 as independent votes.
                        winner = mode(row["qty"] for row in rows if row["id"] == "G1")
                        reduced = [dict(id="G1", qty=winner), dict(id="G2", qty=20)]
                        naive = record(dict(case, receipts=reduced, complete=True))
                        action = "NO_REVIEW" if repeated == 80 else "REVIEW_QUANTITIES"
                        self.assertEqual(naive[-1]["result"]["action"], action)
                        voted[naive[-2]["result"]["decision"]] += 1
        self.assertEqual(voted, {"MATCHED": 328, "HOLD": 328})
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_unregistered_page_and_second_substitution_refused(self):
        for response in [dict(replacement(), complete=False, next_cursor="P3"),
                         dict(replacement(), next_cursor="P3"), None]:
            with self.assertRaisesRegex(ReplayError, "#3"):
                branch(self.raw, response)
        with self.assertRaisesRegex(ReplayError, "#3 expected page-two timeout"):
            branch(encode(self.fork), replacement(21))

    def test_empty_and_missing_pages_preserve_prior_receipts_and_lead_to_different_drafts(self):
        rows = [{"id": "Z1", "qty": 81}, {"id": "A2", "qty": 5}, {"id": "Z1", "qty": 81}]
        raw = encode(record(dict(case_id="X8", ordered=101, billed=101, receipts=rows, complete=False)))
        empty = replay(encode(branch(raw, {"complete": True, "receipts": []})))
        result = empty[-2]["result"]
        self.assertEqual((result["decision"], result["received"], result["gap"]), ("HOLD", 86, 15))
        self.assertEqual(empty[-1]["result"], {"action": "REVIEW_QUANTITIES", "sent": False})
        for page in ({}, {"receipts": None}, {"receipts": {}}, {"receipts": [None]}):
            with self.subTest(page=page):
                missing = replay(encode(branch(raw, dict(page, complete=True))))
                result = missing[-2]["result"]
                self.assertEqual(result["evidence_ids"], ["A2", "Z1"])
                self.assertEqual(result["duplicates"], 1)
                self.assertEqual(result["issues"], ["INVALID_RECEIPTS"])
                self.assertEqual((result["decision"], result["received"], result["gap"]),
                                 ("NEEDS_DATA", None, None))
                self.assertEqual(missing[-1]["result"], {"action": "VERIFY_RECEIPTS", "sent": False})
                comparison = compare(empty, missing)
                self.assertEqual((comparison["left_only"], comparison["right_only"]), ([], []))
                self.assertEqual((comparison["first_observation"], comparison["first_impact"]), (3, 4))

    def test_missing_first_page_does_not_erase_later_observations(self):
        raw = encode(record(dict(case_id="X8", ordered=20, billed=20, complete=False)))
        played = replay(encode(branch(raw, replacement())))
        result = played[-2]["result"]
        self.assertEqual(result["evidence_ids"], ["Z2"])
        self.assertEqual(result["issues"], ["INVALID_RECEIPTS"])
        self.assertEqual((result["decision"], result["received"], result["gap"]),
                         ("NEEDS_DATA", None, None))

    def test_html_escapes_untrusted_text(self):
        diff = compare(self.original, self.fork)
        diff["rows"][2]["left_raw"] = "<script>test()</script>\x1b[0m\u202e"
        page = render_html([diff], dict(passed=1, attempted=1, external_calls=0, business_writes=0))
        for text in ("<script", "\x1b", "\u202e", "https://", "http://"):
            self.assertNotIn(text, page)
        self.assertIn("&lt;script&gt;", page)

    def test_worker_socket_attempt_detected(self):
        with offline() as guard, ThreadPoolExecutor(max_workers=1) as pool:
            with self.assertRaisesRegex(RuntimeError, "external call blocked"):
                pool.submit(socket.socket).result()
        self.assertEqual(guard.external_calls, 1)

    def test_demo_keeps_denominators_separate(self):
        with tempfile.TemporaryDirectory(dir=ROOT) as tmp, offline() as guard:
            out = Path(tmp) / "demo"
            demo(out, guard)
            metrics = json.loads((out / "metrics.json").read_text())
            self.assertEqual((metrics["passed"], metrics["attempted"]), (4, 4))
            self.assertEqual(len(metrics["negative_controls"]), 7)
            self.assertTrue(metrics["original_unchanged"])
            self.assertEqual(metrics["detected_positions"], [3, 4])
            self.assertEqual((metrics["external_calls"], metrics["business_writes"]), (0, 0))
            page = (out / "compare.html").read_text(encoding="utf-8")
            self.assertEqual(page.count('<summary class="grid">'), 17)
            self.assertEqual(metrics["legacy_replay"]["accepted"], {"empty-last": "HOLD"})
            self.assertEqual(len(metrics["legacy_replay"]["rejected"]), 3)
            self.assertIn("정상 1건 재생 · 근거 누락 3건 차단", page)
            self.assertIn("#4 result.duplicates mismatch", page)
            self.assertEqual(page.count("#5 result.evidence_ids mismatch"), 2)
            self.assertIn("왼쪽에만 G2 · 오른쪽에만 G3", page)
            self.assertEqual(metrics["evidence_comparison"]["first_impact"], 5)
            self.assertIn("HOLD", page)
            self.assertIn("NEEDS_DATA", page)
            study = (out / "sensitivity.md").read_text(encoding="utf-8")
            self.assertIn("| G2 | 21 | 101 | -1 | 0 | HOLD |", study)
            self.assertIn("| G1 | 20 | null | null | 0 | NEEDS_DATA |", study)
            before = (out / "S4.jsonl").read_bytes()
            with self.assertRaises(FileExistsError):
                demo(out, guard)
            self.assertEqual((out / "S4.jsonl").read_bytes(), before)
