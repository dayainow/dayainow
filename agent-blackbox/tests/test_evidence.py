"""Verify the checked-in evidence against the current rules and renderer."""

import json
import tempfile
import unittest
from itertools import combinations, product, zip_longest
from pathlib import Path

from blackbox.compare import as_text, compare
from blackbox.demo import EXAMPLES, demo, named_cases, negative_controls, sensitivity, verify_events
from blackbox.engine import branch, canonical, encode, load, parse, record, replay
from blackbox.offline import offline
from blackbox.view import render_html

ROOT = Path(__file__).resolve().parents[1] / "evidence"


def read(filename):
    return (ROOT / filename).read_bytes()


class EvidenceTests(unittest.TestCase):
    def test_identical_substitutions_remain_hypothetical_without_claiming_a_new_change(self):
        source = read("S4.jsonl")
        metrics = json.loads(read("metrics.json"))
        pages = [[], [("G2", 20)], [("G3", 20)], [("G1", 20)],
                 [("G2", 8), ("G3", 12)], [("G3", 12), ("G2", 8)]]
        forks = []
        with offline() as guard:
            for entries in pages:
                page = dict(complete=True, receipts=[dict(id=k, qty=q) for k, q in entries])
                fork = branch(source, page)
                forks.append(fork)
                raw = encode(fork)
                reformatted = b"".join(json.dumps(dict(reversed(row.items()))).encode() + b"\n"
                                       for row in fork)
                for other in (raw, reformatted, encode(replay(raw)), encode(branch(source, page))):
                    with self.subTest(entries=entries):
                        diff = compare(fork, load(other))
                        self.assertIsNone(diff["first_observation"])
                        self.assertIsNone(diff["first_impact"])
                        self.assertEqual(diff["title"], "같은 가정 비교")
                        html = render_html([diff], metrics)
                        self.assertIn("실제 배송 여부는 알 수 없습니다", html)
                        for output in (as_text(diff), html):
                            self.assertIn("동일 가정", output)
                            self.assertNotIn("응답 대체", output)
                            self.assertNotIn("가정 B", output)
                self.assertEqual(encode(fork), raw)
            for left, right in combinations([load(source), *forks], 2):
                diff = compare(left, right)
                self.assertEqual(diff["first_observation"], 3)
                self.assertEqual(diff["rows"][2]["mode"], "응답 대체")
                self.assertNotEqual(diff["title"], "같은 가정 비교")
        self.assertEqual(read("S4.jsonl"), source)
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_identical_recorded_quantities_can_hide_different_invalid_inputs(self):
        metrics = json.loads(read("metrics.json"))
        receipts = [dict(id="G1", qty=80), dict(id="G2", qty=20)]
        case = dict(case_id="T100", ordered=100, billed=100, receipts=receipts)
        parent = encode(record(dict(case, complete=False)))

        def run(token, second_page):
            row = {"id": "G2"}
            if token is not None:
                row["qty"] = parse(token)
            if second_page:
                trace = branch(parent, dict(receipts=[row], complete=True))
            else:
                trace = record(dict(case, receipts=receipts + [row], complete=True))
            return replay(encode(trace))

        with offline() as guard:
            for second_page in (False, True):
                valid = run("20", second_page)
                result = valid[-2]["result"]
                self.assertEqual((result["decision"], result["duplicates"]), ("MATCHED", 1))
                uncertain = []
                for token in ("20.0", "2e1", '"20"', "null", None):
                    trace = run(token, second_page)
                    result = trace[-2]["result"]
                    self.assertEqual((result["decision"], result["duplicates"]), ("NEEDS_DATA", 0))
                    self.assertEqual((result["observed"], result["received"], result["gap"]), (None,) * 3)
                    self.assertEqual(result["invalid_qty_ids"], ["G2"])
                    self.assertIsNone(trace[-4]["result"]["receipts"][-1]["qty"])
                    self.assertNotIn("원래 입력", as_text(compare(valid, trace)))
                    uncertain.append(trace)
                for left, right in combinations(uncertain, 2):
                    diff = compare(left, right)
                    self.assertIsNone(diff["first_observation"])
                    self.assertIsNone(diff["first_impact"])
                    for output in (as_text(diff), render_html([diff], metrics)):
                        self.assertIn("기록만으로는 원래 입력을 구별할 수 없습니다.", output)
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_removing_a_hyphen_can_reverse_the_quantity_decision(self):
        with offline() as guard:
            for qty, distinct, repeated in [
                (50, ("MATCHED", "NO_REVIEW"), ("HOLD", "REVIEW_QUANTITIES")),
                (100, ("HOLD", "REVIEW_QUANTITIES"), ("MATCHED", "NO_REVIEW")),
            ]:
                case = dict(case_id="T100", ordered=100, billed=100, receipts=[dict(id="G1", qty=qty)])
                parent = encode(record(dict(case, complete=False)))
                for key, expected, total, ids in [
                    ("G-1", distinct, 2 * qty, ["G-1", "G1"]),
                    ("G1", repeated, qty, ["G1"]),
                ]:
                    row = dict(id=key, qty=qty)
                    for trace in (record(dict(case, complete=True, receipts=case["receipts"] + [row])),
                                  branch(parent, dict(complete=True, receipts=[row]))):
                        result, draft = (event["result"] for event in replay(encode(trace))[-2:])
                        self.assertEqual((result["decision"], draft["action"]), expected)
                        self.assertEqual((result["received"], result["gap"]), (total, 100 - total))
                        self.assertEqual(result["evidence_ids"], ids)
                        self.assertEqual(result["duplicates"], 2 - len(ids))
                        self.assertFalse(draft["sent"])
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_unusable_receipt_ids_do_not_prove_the_id_was_missing(self):
        metrics = json.loads(read("metrics.json"))
        parent = read("S4.jsonl")

        def run(row):
            trace = branch(parent, dict(complete=True, receipts=[row]))
            return replay(encode(trace))

        with offline() as guard:
            valid = run(dict(id="G2", qty=20))
            self.assertEqual(valid[-2]["result"]["decision"], "MATCHED")
            for fields, label in [(dict(qty=20), "ID"), ({}, "ID·수량")]:
                missing = run(fields)
                for key in ("g2", " G2", "G2 ", "Ｇ２"):
                    trace = run(dict(fields, id=key))
                    self.assertNotIn(key.encode(), encode(trace))
                    self.assertIsNone(trace[2]["result"]["receipts"][0]["id"])
                    result = trace[-2]["result"]
                    self.assertEqual((result["decision"], result["evidence_ids"]), ("NEEDS_DATA", ["G1"]))
                    self.assertEqual((result["observed"], result["received"], result["gap"]), (None,) * 3)
                    self.assertEqual(trace[-1]["result"], dict(action="VERIFY_RECEIPTS", sent=False))
                    diff = compare(missing, trace)
                    self.assertIsNone(diff["first_observation"])
                    self.assertIsNone(diff["first_impact"])
                    for output in (as_text(diff), render_html([diff], metrics)):
                        self.assertIn("ID 미확인", output)
                        self.assertIn(f"전표 {label} 값이 없거나 유효하지 않으면 null로 저장합니다.", output)
                        self.assertIn("기록만으로는 원래 입력을 구별할 수 없습니다.", output)
                    self.assertNotIn("원래 입력", as_text(compare(valid, trace)))
        self.assertEqual(read("S4.jsonl"), parent)
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_unusable_case_ids_do_not_establish_a_relationship(self):
        unknown = [{}, dict(case_id=None), dict(case_id=17), dict(case_id="<SYNTHETIC>")]
        cases = unknown + [dict(case_id="C1"), dict(case_id="C2")]
        metrics = json.loads(read("metrics.json"))

        def make(fields, qty=80, complete=True):
            case = dict(fields, ordered=100, billed=100, receipts=[dict(id="G1", qty=qty)],
                        complete=complete)
            return load(encode(record(case)))

        with offline() as guard:
            for left, right, qty in product(cases, cases, (80, 70)):
                with self.subTest(left=left, right=right, qty=qty):
                    diff = compare(make(left), make(right, qty))
                    self.assertEqual(diff["first_observation"], None if qty == 80 else 2)
                    modes = [row["mode"] for row in diff["rows"][:2]]
                    if left in unknown or right in unknown:
                        self.assertEqual(modes, ["사례 미확인"] * 2)
                        for fields, side in ((left, "left"), (right, "right")):
                            name = "ID 미상" if fields in unknown else fields["case_id"]
                            self.assertTrue(diff[side + "_label"].endswith(" · " + name))
                        for output in (as_text(diff), render_html([diff], metrics)):
                            self.assertIn("같은 사례인지 확인할 수 없습니다", output)
                            self.assertNotIn("대조군", output)
                            self.assertNotIn("SYNTHETIC", output)
                    elif left == right:
                        self.assertEqual(modes, ["동일 관측", "동일 관측" if qty == 80 else "관측 차이"])
                    else:
                        self.assertEqual(modes, ["독립 기록"] * 2)

            for fields in unknown:
                source = make(fields, complete=False)
                a, b = [branch(encode(source), dict(complete=True, receipts=[dict(id=key, qty=20)]))
                        for key in ("G2", "G3")]
                for left, right in ((source, a), (a, b), (b, a)):
                    diff = compare(left, right)
                    self.assertEqual([row["mode"] for row in diff["rows"][:3]],
                                     ["기록 재사용", "기록 재사용", "응답 대체"])
                    self.assertEqual(diff["right_decision"], "NEEDS_DATA")
                    self.assertFalse(diff["unknown_case"])
                    self.assertIn("사례 ID 확인 필요", as_text(diff))
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_completeness_reasons_stay_with_the_affected_run_in_both_views(self):
        base = dict(case_id="T100", ordered=100, billed=100, complete=True,
                    receipts=[dict(id="G1", qty=100)])
        metrics = json.loads(read("metrics.json"))

        def sample(label="", **changes):
            return load(encode(record(dict(base, **changes)))), label

        def check(left, right):
            (a, reason_a), (b, reason_b) = left, right
            with self.subTest(left=reason_a, right=reason_b):
                diff = compare(a, b)
                row = diff["rows"][-3]
                text = as_text(diff)
                html = render_html([diff], metrics)
                self.assertIn(f'완전성 [재계산]  {row["left"]}  →  {row["right"]}', text)
                for side, reason in (("left", reason_a), ("right", reason_b)):
                    expected = "중복 제외 0건" + (" · " + reason if reason else "")
                    self.assertTrue(row[side].endswith(expected), row[side])
                    self.assertIn(f'<span class="{side}">{row[side]}</span>', html)
                codes = [", ".join(run[-2]["result"]["issues"]) or "없음" for run in (a, b)]
                if codes[0] != codes[1]:
                    self.assertIn("미확정 사유 " + " → ".join(codes), text)
                else:
                    self.assertNotIn("미확정 사유 ", text)

        with offline() as guard:
            confirmed = [sample(), sample(billed=99)]
            missing = sample("청구량 확인 필요", billed=None)
            timeout = sample("조회 미완료", complete=False)
            for uncertain in [
                missing, timeout, sample("조회 미완료, 청구량 확인 필요", complete=False, billed=None),
                sample("사례 ID 확인 필요", case_id=None), sample("발주량 확인 필요", ordered=None),
                sample("조회 완료 여부 불명", complete=None), sample("전표 목록 확인 필요", receipts=None),
                sample("전표 ID 확인 필요", receipts=[dict(qty=100)]),
                sample("전표 수량 확인 필요", receipts=[dict(id="G1")]),
                sample("전표 수량 충돌", receipts=base["receipts"] + [dict(id="G1", qty=101)]),
            ]:
                for other in confirmed:
                    check(uncertain, other)
                    check(other, uncertain)
            check(missing, timeout)
            check(timeout, missing)
            check(timeout, timeout)
            for left in confirmed:
                for right in confirmed:
                    check(left, right)
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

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
        cases = named_cases((EXAMPLES / "cases.json").read_bytes())
        expected = parse((EXAMPLES / "expected.json").read_bytes())
        self.assertEqual(cases.keys(), expected.keys())
        identities = set()
        for key, case in cases.items():
            with self.subTest(case=key):
                original = load(read(f"{key}.jsonl"))
                replayed = load(read(f"{key}.replay.jsonl"))
                identities.update([original[0]["run_id"], replayed[0]["run_id"]])
                verify_events(original, record(case), f"{key} fixture")
                verify_events(original, replayed, f"{key} replay")
                self.assertEqual(canonical(original[-2]["result"]), canonical(expected[key]))
        for suffix in ("", "-g3"):
            fork = load(read(f"S4.branch{suffix}.jsonl"))
            identities.add(fork[0]["run_id"])
        self.assertEqual(len(identities), 10)

    def test_equal_decisions_can_hide_stale_fixture_observations(self):
        first, last = dict(id="G1", qty=80), dict(id="G2", qty=20)
        full = dict(case_id="Q100", ordered=100, billed=100, receipts=[first, last], complete=True)
        short = dict(full, receipts=[first])
        timeout = dict(short, complete=False)
        with offline() as guard:
            for case, change, seq in (
                (short, dict(ordered=99), 1),
                (full, dict(receipts=[dict(first, qty=70), dict(last, qty=30)]), 2),
                (full, dict(receipts=[last, first]), 2),
                (timeout, dict(billed=99), 1),
                (timeout, dict(next_cursor="P9"), 2),
            ):
                with self.subTest(change=change):
                    saved = load(encode(record(case)))
                    current = record(dict(case, **change))
                    self.assertEqual(canonical(saved[-2]["result"]), canonical(current[-2]["result"]))
                    with self.assertRaisesRegex(RuntimeError, f"fixture mismatch at #{seq}$"):
                        verify_events(saved, current, "fixture")

            saved = record(full)
            fresh = replay(encode(saved))
            self.assertNotEqual(saved[0]["run_id"], fresh[0]["run_id"])
            verify_events(saved, [dict(reversed(row.items())) for row in fresh], "replay")
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_lab_conflict_changes_the_review_target_without_changing_the_verdict(self):
        source = read("S4.jsonl")
        page = dict(complete=True, receipts=[dict(id="G1", qty=20)])
        with offline() as guard:
            fork = branch(source, EXAMPLES / "conflict.json")
            verify_events(branch(source, page), fork, "conflict.json")
            played = replay(encode(fork))
            diff = compare(load(source), played)
            self.assertEqual((diff["first_observation"], diff["first_impact"]), (3, 4))
            self.assertEqual((diff["left_decision"], diff["right_decision"]), ("NEEDS_DATA", "NEEDS_DATA"))
            self.assertEqual((diff["left_issues"], diff["right_issues"]),
                             (["INCOMPLETE_QUERY"], ["CONFLICTING_RECEIPT"]))
            self.assertEqual(played[-1]["result"],
                             dict(action="REVIEW_CONFLICTS", conflict_ids=["G1"], sent=False))
            self.assertIn("입고 자료 재조회 요청 · 미발송  →  G1 수량 대조 요청 · 미발송", as_text(diff))
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_conflicting_second_quantity_can_change_without_a_new_business_impact(self):
        source = read("S4.jsonl")
        conflicts = {}
        with offline() as guard:
            for key, qty in product(("G1", "G2"), range(101)):
                with self.subTest(key=key, qty=qty):
                    page = dict(complete=True, receipts=[dict(id=key, qty=qty)])
                    played = replay(encode(branch(source, page)))
                    result = played[-2]["result"]
                    if key == "G2" or qty == 80:
                        total = 80 + qty if key == "G2" else 80
                        self.assertEqual(result["decision"], "MATCHED" if total == 100 else "HOLD")
                        self.assertEqual((result["received"], result["gap"]), (total, 100 - total))
                        self.assertEqual(result["duplicates"], int(key == "G1"))
                        continue
                    # Adding both pages would match at 20. Taking the last value would match at 100.
                    self.assertEqual(result["decision"], "NEEDS_DATA")
                    self.assertEqual((result["observed"], result["received"], result["gap"]), (None,) * 3)
                    self.assertEqual(played[-1]["result"],
                                     dict(action="REVIEW_CONFLICTS", conflict_ids=["G1"], sent=False))
                    conflicts[qty] = played

            self.assertEqual(len(conflicts), 100)
            for qty in sorted(conflicts.keys() - {20}):
                for a, b in ((20, qty), (qty, 20)):
                    with self.subTest(left=a, right=b):
                        diff = compare(conflicts[a], conflicts[b])
                        self.assertEqual((diff["first_observation"], diff["first_impact"]), (3, None))
                        self.assertEqual(diff["receipt_note"], "")
                        self.assertIn(f"G1 {a}개 · 조회 완료  →  G1 {b}개 · 조회 완료", as_text(diff))
        self.assertEqual(read("S4.jsonl"), source)
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_sorting_quantities_can_hide_both_a_new_receipt_and_a_changed_quantity(self):
        source = read("S4.jsonl")

        def splits(other):
            for qty, reverse in product(range(21), (False, True)):
                rows = [dict(id="G2", qty=qty), dict(id=other, qty=20 - qty)]
                if reverse:
                    rows.reverse()
                trace = replay(encode(branch(source, dict(complete=True, receipts=rows))))
                self.assertEqual(trace[2]["result"]["receipts"], rows)
                result = trace[-2]["result"]
                self.assertEqual((result["decision"], result["received"], result["gap"]), ("MATCHED", 100, 0))
                yield qty, sorted(row["qty"] for row in rows), trace

        indistinguishable = changed = 0
        with offline() as guard:
            for (a, old, left), (b, new, right) in product(splits("G3"), splits("G4")):
                if old != new:
                    continue
                indistinguishable += 1
                changed += a != b
                diff = compare(left, right)
                self.assertEqual((diff["first_observation"], diff["first_impact"]), (3, 5))
                self.assertEqual((diff["left_only"], diff["right_only"]), (["G3"], ["G4"]))
                note = f"전표별 수량 변화 · G2 {a}→{b}개" if a != b else ""
                self.assertEqual(diff["receipt_note"], note)
        self.assertEqual((indistinguishable, changed), (164, 80))
        self.assertEqual(read("S4.jsonl"), source)
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_lab_redistribution_preserves_the_reversed_order_and_per_id_changes(self):
        case = dict(case_id="R100", ordered=100, billed=100, complete=True,
                    receipts=[dict(id="G2", qty=30), dict(id="G1", qty=70)])
        with offline() as guard:
            current = record(parse((EXAMPLES / "redistributed.json").read_bytes()))
            verify_events(record(case), current, "redistributed.json")
            played = replay(encode(current))
            diff = compare(load(read("S2.jsonl")), played)
            self.assertEqual((diff["first_observation"], diff["first_impact"]), (2, None))
            self.assertEqual((diff["left_decision"], diff["right_decision"]), ("MATCHED", "MATCHED"))
            self.assertEqual(diff["receipt_note"], "전표별 수량 변화 · G1 80→70개 · G2 20→30개")
            self.assertIn("G1 80개, G2 20개 · 조회 완료  →  G2 30개, G1 70개 · 조회 완료", as_text(diff))
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_receipt_changes_remain_visible_when_order_or_invoice_quantities_are_missing(self):
        metrics = json.loads(read("metrics.json"))
        rows = [dict(id="G1", qty=80), dict(id="G2", qty=20)]
        adjusted = [dict(id="G2", qty=30), dict(id="G1", qty=70)]
        with offline() as guard:
            for missing in (["ordered"], ["billed"], ["ordered", "billed"]):
                case = dict(case_id="T100", ordered=100, billed=100, complete=True)
                for field in missing:
                    del case[field]
                for before, after, note in [
                    (rows, adjusted, "전표별 수량 변화 · G1 80→70개 · G2 20→30개"),
                    (rows, rows[::-1], "페이지 내 전표 순서만 변경"),
                    (rows + rows[:1], rows + rows[1:], "전표별 중복 제외 · G1 1→0건 · G2 0→1건"),
                ]:
                    with self.subTest(missing=missing, note=note):
                        a, b = [replay(encode(record(dict(case, receipts=r)))) for r in (before, after)]
                        diff = compare(a, b)
                        self.assertEqual((diff["first_observation"], diff["first_impact"]), (2, None))
                        for trace in (a, b):
                            result = trace[-2]["result"]
                            self.assertEqual((result["decision"], result["observed"]), ("NEEDS_DATA", 100))
                            self.assertEqual((result["received"], result["gap"]), (None, None))
                            self.assertEqual(trace[-1]["result"],
                                             dict(action="VERIFY_FIELDS", targets=missing, sent=False))
                        for output in (as_text(diff), render_html([diff], metrics)):
                            self.assertIn(note, output)
                original = record(dict(case, receipts=rows))
                for changes in (dict(complete=False), dict(complete=None), dict(case_id=None),
                                dict(receipts=None), dict(receipts=adjusted + rows[:1]),
                                dict(receipts=adjusted + [dict(id="G3")])):
                    other = record({**case, "receipts": adjusted, **changes})
                    for left, right in ((other, original), (original, other)):
                        self.assertEqual(compare(left, right)["receipt_note"], "")
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_html_header_only_states_amounts_shared_by_every_record(self):
        metrics = dict(passed=1, attempted=1, external_calls=0, business_writes=0)
        case = dict(case_id="T100", ordered=100, complete=True, receipts=[dict(id="G1", qty=100)])
        with offline() as guard:
            missing = record(case)
            zero = record(dict(case, billed=0))
            a, b = compare(missing, missing), compare(zero, zero)
            for panels, expected in [
                ([a], "발주 100개 · 청구 미확정"),
                ([b], "발주 100개 · 청구 0개"),
                ([a, b], "발주·청구량은 각 비교의 첫 행에서 확인하세요."),
                ([compare(zero, missing)], "발주·청구량은 각 비교의 첫 행에서 확인하세요."),
            ]:
                page = render_html(panels, metrics)
                self.assertIn(f"<span>품목 A · {expected}</span>", page)
                self.assertNotIn("20개 모자랄까", page)
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_saved_report_and_metrics_match_a_fresh_demo(self):
        # These two outputs contain no generated run IDs. Compare every line,
        # including line endings, without printing untrusted file contents.
        with tempfile.TemporaryDirectory(dir=ROOT.parent) as tmp, offline() as guard:
            out = Path(tmp) / "run"
            demo(out, guard)
            report = (out / "report.txt").read_text(encoding="utf-8").splitlines()
            for line in ("최종 NEEDS_DATA → MATCHED", "최종 HOLD → HOLD", "최종 MATCHED → MATCHED",
                         "정상 재생 4/4 · 손상 기록 7건 별도 차단 · 원본 바이트 동일"):
                self.assertIn(line, report)
            for name in ("report.txt", "metrics.json"):
                with self.subTest(artifact=name):
                    saved = read(name).splitlines(keepends=True)
                    fresh = (out / name).read_bytes().splitlines(keepends=True)
                    for line, (actual, expected) in enumerate(zip_longest(saved, fresh), 1):
                        if actual != expected:
                            self.fail(f"{name} differs from fresh demo at line {line}")
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_snapshot_branch_and_rendered_evidence(self):
        source = read("S4.jsonl")
        saved, other = [load(read(f"S4.branch{suffix}.jsonl")) for suffix in ("", "-g3")]
        for suffix, rows in (("", saved), ("-g3", other)):
            response = EXAMPLES / f"page-2{suffix}.json"
            verify_events(rows, branch(source, response), f"S4 branch{suffix}")
        metrics = json.loads(read("metrics.json"))
        self.assertEqual(metrics["negative_controls"], negative_controls(source))
        self.assertEqual(sensitivity(source).encode(), read("sensitivity.md"))
        comparisons = [compare(load(source), saved),
                       compare(load(read("S1.jsonl")), load(read("S3.jsonl"))),
                       compare(saved, other)]
        self.assertEqual(metrics["evidence_comparison"], {
            "first_observation": 3, "first_impact": 5, "left_only": ["G2"], "right_only": ["G3"],
            "left_decision": "MATCHED", "right_decision": "MATCHED"})
        html = render_html(comparisons, metrics, heading="입고가 20개 모자랄까, 조회가 끊겼을까?")
        self.assertEqual(read("compare.html"), html.encode())
