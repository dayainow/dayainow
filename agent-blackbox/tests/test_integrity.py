"""Failure controls for recorded evidence, independent of demo statistics."""

import io
import json
import os
import shutil
import socket
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import redirect_stderr, redirect_stdout, suppress
from functools import partial
from itertools import permutations, product
from pathlib import Path
from unittest.mock import patch

from blackbox.__main__ import main
from blackbox.compare import as_text, compare
from blackbox.demo import sensitivity
from blackbox.engine import Fixture, ReplayError, branch, canonical, encode, record, replay, save, verify_staged
from blackbox.offline import offline, prepare_review

ROOT = Path(__file__).resolve().parents[1]
CASE = {"case_id": "Q-41", "ordered": 41, "billed": 41,
        "receipts": [{"id": "X1", "qty": 35}], "complete": False}
PAGE = {"receipts": [{"id": "X2", "qty": 6}], "complete": True}
CANARY = "synthetic-canary@example.invalid\x1b[31m"


def cli(*args):
    out, err = io.StringIO(), io.StringIO()
    with redirect_stdout(out), redirect_stderr(err):
        code = main([str(arg) for arg in args])
    return code, out.getvalue(), err.getvalue()


class IntegrityTests(unittest.TestCase):
    def setUp(self):
        self.events = record(CASE)

    def assert_rejected(self, raw, seq, reason):
        # Substitution must never circumvent validation of the source recording.
        for operation, args in [(replay, (raw,)), (branch, (raw, PAGE))]:
            with self.subTest(operation=operation.__name__):
                with self.assertRaises(ReplayError) as caught:
                    operation(*args)
                self.assertEqual(caught.exception.seq, seq)
                self.assertIn(reason, caught.exception.reason)

    def test_sequence_gaps_repetition_and_truncation(self):
        rows = self.events
        self.assert_rejected(encode(rows[:2] + rows[3:]), 3, "seq")
        self.assert_rejected(encode(rows[:2] + rows[1:]), 3, "seq")
        self.assert_rejected(encode(rows[:-1]), 6, "missing event")
        self.assert_rejected(encode(rows + rows[-1:]), 7, "trailing event")
        self.assert_rejected(encode(rows).replace(b"\n", b"\n\n", 1), 2, "invalid JSON")
        self.assert_rejected(encode(rows)[:-2], 6, "invalid JSON")
        self.assert_rejected(encode(rows) + b"\n", 7, "trailing event")

    def test_invalid_header_and_mixed_runs(self):
        for field, value in [("version", 99), ("version", True), ("seq", 2.0),
                             ("run_id", "a" * 32), ("tool", "read_invoice"),
                             ("step", "invoice"), ("kind", "rule"), ("status", "error")]:
            with self.subTest(field=field):
                rows = record(CASE)
                rows[1][field] = value
                self.assert_rejected(encode(rows), 2, field)

    def test_first_bad_row_wins_even_when_later_rows_are_malformed(self):
        self.events[1]["input"]["invoice"] = "INV-99"
        self.assert_rejected(encode(self.events[:2]) + b"broken\n", 2, "input")

    def test_json_ambiguities(self):
        for bad in [b'{"seq":2,"seq":3}', b'{"qty":NaN}', b'{"qty":1e999}', b'\xff']:
            self.assert_rejected(encode(self.events[:1]) + bad + b"\n", 2, "invalid JSON")

    def test_result_and_error_cannot_share_a_recorded_event(self):
        for rows in (self.events, branch(encode(self.events), PAGE)):
            rows[2].update(result=PAGE, error="TIMEOUT")
            self.assert_rejected(encode(rows), 3, "both result and error")

    def test_success_markers_do_not_change_normalized_receipts(self):
        with offline() as guard:
            marked = dict(PAGE["receipts"][0], status="ok", error=None)
            for valid in (PAGE, dict(PAGE, status="ok", error=None), dict(PAGE, receipts=[marked])):
                full = dict(CASE, **valid, ordered=6, billed=6)
                for rows in (record(full), branch(encode(self.events), valid)):
                    receipt = rows[-4]["result"]
                    self.assertNotIn("error", receipt)
                    self.assertNotIn("status", receipt)
                    self.assertEqual(receipt["receipts"], PAGE["receipts"])
                    self.assertEqual(replay(encode(rows))[-2]["result"]["decision"], "MATCHED")
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_optional_receipt_fields_match_the_actual_request(self):
        with offline() as guard:
            first = self.events[1]["input"]
            initial = dict(CASE, **first, next_cursor="P9",
                           receipts=[dict(CASE["receipts"][0], **first)])
            source = record(initial)
            self.assertEqual(initial["case_id"], "Q-41")
            second = dict(first, cursor="P9")
            for data in (PAGE, dict(PAGE, **second),
                         dict(PAGE, receipts=[dict(PAGE["receipts"][0], **second)])):
                rows = replay(encode(branch(encode(source), data)))
                self.assertEqual(rows[1]["result"]["receipts"], CASE["receipts"])
                self.assertEqual(rows[2]["result"], dict(PAGE, next_cursor=None))
                self.assertEqual(rows[-2]["result"]["decision"], "MATCHED")
            with self.assertRaisesRegex(ReplayError, "#3 receipt cursor mismatch"):
                branch(encode(source), dict(PAGE, cursor="P2"))
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_discarding_repeats_before_validation_can_hide_a_bad_receipt(self):
        base = [dict(id="G1", qty=80), dict(id="G2", qty=20)]
        variants = [(dict(item="B"), "receipt item mismatch"),
                    (dict(status="error"), "invalid receipt outcome"),
                    (dict(status="ok", error="TIMEOUT"), "invalid receipt outcome"),
                    (dict(item="A", status="ok", error=None), None)]

        def play(rows, cut, scope):
            # Simulate discarding repeats upstream, keeping the original page boundaries.
            pages = [[], []]
            seen = set()
            for index, row in enumerate(rows):
                if scope == "page" and index == cut:
                    seen.clear()
                pair = (row["id"], row["qty"])
                if scope != "keep" and pair in seen:
                    continue
                seen.add(pair)
                pages[0 if index < cut else 1].append(row)
            events = record(dict(case_id="R100", ordered=100, billed=100,
                                 receipts=pages[0], complete=cut == len(rows)))
            if cut < len(rows):
                events = branch(encode(events), dict(complete=True, receipts=pages[1]))
            return replay(encode(events))[-2]["result"]

        with offline() as guard:
            for scope, missed, preserved in (("keep", 0, 36), ("page", 30, 16), ("run", 54, 0)):
                false_matches = valid = retained = 0
                for repeated, (fields, reason) in product(base, variants):
                    marked = dict(repeated, **fields)
                    for rows, cut in product(permutations([*base, marked]), (1, 2, 3)):
                        with self.subTest(scope=scope, rows=rows, cut=cut):
                            try:
                                result = play(rows, cut, scope)
                            except ReplayError as exc:
                                seq = 2 if rows.index(marked) < cut else 3
                                self.assertEqual((exc.seq, exc.reason), (seq, reason))
                                continue
                            self.assertEqual((result["decision"], result["received"]), ("MATCHED", 100))
                            if reason:
                                false_matches += 1
                            else:
                                valid += 1
                                retained += result["duplicates"] == 1
                self.assertEqual((false_matches, valid, retained), (missed, 36, preserved))
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_changed_upstream_cursor_stops_before_response_reuse(self):
        self.events[1]["result"]["next_cursor"] = "P9"
        with offline() as guard, patch.object(Fixture, "read", side_effect=guard.external):
            self.assert_rejected(encode(self.events), 3, "input")
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_only_an_omitted_fixture_cursor_defaults_to_p2(self):
        with offline() as guard:
            for extra, expected in [({}, "P2"), ({"next_cursor": "P9"}, "P9")]:
                source = record(dict(CASE, **extra))
                raw = encode(source)
                played = replay(raw)
                fork = replay(encode(branch(raw, PAGE)))
                for rows in (source, played, fork):
                    self.assertEqual(rows[1]["result"]["next_cursor"], expected)
                    self.assertEqual(rows[2]["input"]["cursor"], expected)
                self.assertEqual(played[-2]["result"]["decision"], "NEEDS_DATA")
                self.assertEqual(fork[-2]["result"]["decision"], "MATCHED")
                self.assertEqual(encode(source), raw)
                diff = compare(self.events, played)
                self.assertEqual(diff["first_observation"], 2 if extra else None)
                self.assertIsNone(diff["first_impact"])
                self.assertIn("다음 페이지 P2", diff["rows"][1]["left"])
                self.assertIn(f"다음 페이지 {expected}", diff["rows"][1]["right"])
            for cursor in (None, "", False, CANARY):
                with self.assertRaisesRegex(ReplayError, "#2 "):
                    record(dict(CASE, next_cursor=cursor))
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_unknown_completion_neither_confirms_a_full_quantity_nor_invents_a_timeout(self):
        case = dict(case_id="T100", ordered=100, billed=100, receipts=[dict(id="G1", qty=100)])
        with offline() as guard:
            for flag in (0, 1, 0.0, 1.0, "0", "1", "true", "false", "", None):
                with self.subTest(flag=flag):
                    trace = replay(encode(record(dict(case, complete=flag))))
                    self.assertIsNone(trace[1]["result"]["complete"])
                    self.assertEqual(trace[2]["step"], "completeness")
                    result = trace[-2]["result"]
                    self.assertEqual(result["issues"], ["INVALID_COMPLETE"])
                    self.assertEqual((result["decision"], result["observed"], result["received"], result["gap"]),
                                     ("NEEDS_DATA", 100, None, None))
                    self.assertEqual(trace[-1]["result"], dict(action="VERIFY_RECEIPTS", sent=False))
            timeout = replay(encode(record(dict(case, complete=False))))
            self.assertEqual(timeout[2]["error"], "TIMEOUT")
            self.assertEqual(timeout[-2]["result"]["issues"], ["INCOMPLETE_QUERY"])
            complete = replay(encode(record(dict(case, complete=True))))
            self.assertEqual(complete[-2]["result"]["decision"], "MATCHED")
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_unconfirmed_replacement_is_not_a_broken_parent_link(self):
        raw = encode(self.events)
        with offline() as guard:
            fork = branch(raw, PAGE)
            self.assertEqual(replay(encode(fork))[-2]["result"]["decision"], "MATCHED")
            for fields in ({}, dict(complete=False, next_cursor="P3"), dict(complete=None),
                           dict(complete=1), dict(complete="true"), dict(complete="false")):
                with self.subTest(fields=fields):
                    page = dict(receipts=PAGE["receipts"], **fields)
                    changed = json.loads(canonical(fork))
                    changed[2]["result"] = {"next_cursor": None, **page}
                    reason = "replacement page requires complete=true"
                    self.assert_rejected(encode(changed), 3, reason)
                    with self.assertRaisesRegex(ReplayError, f"#3 {reason}"):
                        branch(raw, page)
            fork[2]["change"]["parent_run_id"] = fork[0]["run_id"]
            self.assert_rejected(encode(fork), 3, "invalid branch metadata")
            self.assertEqual(encode(self.events), raw)
        self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))

    def test_normalization_ignores_object_order_only(self):
        row = self.events[2]
        row["input"] = dict(reversed(list(row["input"].items())))
        replay("".join(json.dumps(e) + "\n" for e in self.events).encode())
        row["input"]["cursor"] = None
        self.assert_rejected(encode(self.events), 3, "input")

    def test_recompute_detects_tampered_derived_results(self):
        for seq, change in [(4, {"complete": True}), (5, {"decision": "MATCHED"}),
                            (5, {"gap": 6}), (6, {"sent": True})]:
            with self.subTest(seq=seq, field=next(iter(change))):
                rows = record(CASE)
                rows[seq - 1]["result"].update(change)
                self.assert_rejected(encode(rows), seq, "result")

    def test_sensitive_extras_and_unsafe_identifiers_are_not_recorded(self):
        case = dict(CASE, headers={"Authorization": CANARY}, note=CANARY,
                    receipts=[dict(CASE["receipts"][0], token=CANARY)])
        raw = encode(record(case))
        self.assertEqual(replay(raw)[-2]["result"]["observed"], 35)
        response = dict(PAGE, secret=CANARY, receipts=[{"id": CANARY, "qty": 6}])
        changed = branch(raw, response)
        self.assertEqual(changed[-2]["result"]["decision"], "NEEDS_DATA")
        self.assertEqual(changed[-2]["result"]["evidence_ids"], ["X1"])
        for data in [raw, encode(changed), encode(record(dict(case, case_id=CANARY)))]:
            for marker in [b"synthetic-canary", b"Authorization", b"token", b"secret"]:
                self.assertNotIn(marker, data)

    def test_replay_does_not_reopen_a_fixture_or_write_to_a_service(self):
        raw = encode(self.events)
        with offline() as guard, patch.object(Fixture, "read", side_effect=guard.external):
            replay(raw)
            branch(raw, PAGE)
            self.assertEqual((guard.external_calls, guard.business_writes), (0, 0))
            # Force an outbound action from inside the workflow to test the counter.
            with patch("blackbox.engine.prepare_review", partial(prepare_review, send=True)):
                with self.assertRaisesRegex(RuntimeError, "business write blocked"):
                    replay(raw)
            self.assertEqual((guard.external_calls, guard.business_writes), (0, 1))


class OutputTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory(dir=ROOT)
        self.addCleanup(directory.cleanup)
        self.source = Path(directory.name) / "source.jsonl"
        self.target = self.source.with_name("new.jsonl")
        self.before = encode(record(CASE))
        self.source.write_bytes(self.before)

    def test_caught_review_attempt_still_fails_the_command(self):
        def adapter(action):
            with suppress(RuntimeError):
                prepare_review(action, send=True)
            return prepare_review(action)

        with patch("blackbox.engine.prepare_review", adapter):
            for args, save_output in [(("record", "S4"), True), (("replay", self.source), False),
                                      (("replay", self.source), True), (("branch", self.source), True),
                                      (("diff", self.source, self.source), False), (("demo",), True)]:
                with self.subTest(command=args[0], save=save_output), tempfile.TemporaryDirectory(dir=ROOT) as tmp:
                    if save_output:
                        args += ("--out", Path(tmp) / "output")
                    code, out, err = cli(*args)
                    self.assertEqual(code, 2)
                    self.assertEqual(out, "")
                    self.assertRegex(err, r"external_calls=0 business_writes=[1-9][0-9]*$")
                    self.assertEqual(list(Path(tmp).iterdir()), [])
        self.assertEqual(self.source.read_bytes(), self.before)
        self.assertEqual(cli("replay", self.source, "--out", self.target)[0], 0)

    def test_nested_offline_scopes_cannot_hide_attempts_from_replay(self):
        def adapter(action):
            with offline() as inner:
                with suppress(RuntimeError):
                    sys.audit("socket.synthetic_probe")
                with suppress(RuntimeError):
                    prepare_review(action, send=True)
            self.assertEqual((inner.external_calls, inner.business_writes), (1, 1))
            return prepare_review(action)

        with patch("blackbox.engine.prepare_review", adapter):
            code, out, err = cli("replay", self.source, "--out", self.target)
        self.assertEqual(code, 2)
        self.assertEqual(out, "")
        self.assertIn("external_calls=1 business_writes=1", err)
        self.assertFalse(self.target.exists())
        self.assertEqual(self.source.read_bytes(), self.before)
        code, out, err = cli("replay", self.source)
        self.assertEqual((code, err), (0, ""))
        self.assertIn("external_calls=0 business_writes=0", out)

    def test_worker_attempts_count_once_in_each_active_scope(self):
        with ThreadPoolExecutor(max_workers=1) as pool, offline() as outer:
            with self.assertRaisesRegex(RuntimeError, "external call blocked"):
                pool.submit(sys.audit, "socket.synthetic_probe").result()
            with offline() as inner:
                with self.assertRaisesRegex(RuntimeError, "external call blocked"):
                    pool.submit(sys.audit, "socket.synthetic_probe").result()
                with self.assertRaisesRegex(RuntimeError, "business write blocked"):
                    pool.submit(prepare_review, "TEST", send=True).result()
            with self.assertRaisesRegex(RuntimeError, "business write blocked"):
                pool.submit(prepare_review, "TEST", send=True).result()
        self.assertEqual((inner.external_calls, inner.business_writes), (1, 1))
        self.assertEqual((outer.external_calls, outer.business_writes), (2, 2))

    def test_caught_socket_event_after_staging_prevents_publication(self):
        def checked(folder, artifacts):
            verify_staged(folder, artifacts)
            with suppress(RuntimeError):
                sys.audit("socket.synthetic_probe")

        for args in (("record", "S4"), ("replay", self.source), ("branch", self.source), ("demo",)):
            module = "blackbox.demo" if args[0] == "demo" else "blackbox.__main__"
            with self.subTest(command=args[0]), tempfile.TemporaryDirectory(dir=ROOT) as tmp:
                with patch(module + ".verify_staged", checked):
                    code, out, err = cli(*args, "--out", Path(tmp) / "output")
                self.assertEqual(code, 2)
                self.assertEqual(out, "")
                self.assertIn("external_calls=1 business_writes=0", err)
                self.assertEqual(list(Path(tmp).iterdir()), [])
                self.assertEqual(self.source.read_bytes(), self.before)

    def test_named_record_never_chooses_between_duplicate_cases_by_order(self):
        catalog = self.source.with_name("cases.json")
        full = dict(CASE, complete=True, receipts=[dict(id="X1", qty=41)])
        short = dict(full, receipts=[dict(id="X1", qty=40)])
        other = dict(short, case_id="Q-42")
        with patch("blackbox.__main__.EXAMPLES", catalog.parent):
            for order in permutations((full, short, other)):
                with self.subTest(order=order):
                    before = json.dumps(order).encode()
                    catalog.write_bytes(before)
                    code, out, err = cli("record", "Q-41", "--out", self.target)
                    self.assertEqual((code, out), (2, ""))
                    self.assertEqual(err.strip(), "REPLAY_UNAVAILABLE #1 duplicate case ID")
                    self.assertEqual(set(catalog.parent.iterdir()), {catalog, self.source})
                    # An unrelated, unique case still identifies one input.
                    code, out, err = cli("record", "Q-42", "--out", self.target)
                    self.assertEqual((code, err), (0, ""))
                    result = replay(self.target.read_bytes())[-2]["result"]
                    self.assertEqual((result["case_id"], result["decision"], result["received"]),
                                     ("Q-42", "HOLD", 40))
                    self.assertEqual(catalog.read_bytes(), before)
                    self.target.unlink()

    def test_named_record_rejects_unknown_and_malformed_entries_without_echoing_them(self):
        catalog = self.source.with_name("cases.json")
        with patch("blackbox.__main__.EXAMPLES", catalog.parent):
            for key, rows, reason in (
                ("Q-99", [CASE], "unknown case ID"),
                (CANARY, [CASE], "unknown case ID"),
                ("Q-41", [CASE, CASE], "duplicate case ID"),
                ("Q-41", None, "invalid case list"),
                ("Q-41", {}, "invalid case list"),
                ("Q-41", [None, CASE], "invalid case list"),
                ("Q-41", [{}, CASE], "invalid case list"),
                ("Q-41", [dict(CASE, case_id=CANARY)], "invalid case list"),
            ):
                with self.subTest(reason=reason, rows=rows):
                    catalog.write_text(json.dumps(rows))
                    code, out, err = cli("record", key, "--out", self.target)
                    self.assertEqual((code, out), (2, ""))
                    self.assertEqual(err.strip(), f"REPLAY_UNAVAILABLE #1 {reason}")
                    self.assertEqual(set(catalog.parent.iterdir()), {catalog, self.source})

    def test_demo_checks_case_ids_before_writing_any_evidence(self):
        catalog = self.source.with_name("cases.json")
        expected = self.source.with_name("expected.json")
        expected.write_bytes((ROOT / "examples" / "expected.json").read_bytes())
        cases = json.loads((ROOT / "examples" / "cases.json").read_bytes())
        with patch("blackbox.demo.EXAMPLES", catalog.parent), patch("blackbox.demo.save") as write:
            for index, case in enumerate(cases):
                with self.subTest(index=index):
                    duplicate = cases.copy()
                    duplicate[(index + 1) % len(cases)] = case
                    catalog.write_text(json.dumps(duplicate))
                    code, out, err = cli("demo", "--out", self.target)
                    self.assertEqual((code, out), (2, ""))
                    self.assertEqual(err.strip(), "REPLAY_UNAVAILABLE #1 duplicate case ID")
                    self.assertEqual(set(catalog.parent.iterdir()), {catalog, expected, self.source})
            cases[-1]["case_id"] = "S5"
            catalog.write_text(json.dumps(cases))
            code, out, err = cli("demo", "--out", self.target)
            self.assertEqual((code, out, err.strip()), (2, "", "verification failed: fixture IDs"))
            self.assertEqual(set(catalog.parent.iterdir()), {catalog, expected, self.source})
            write.assert_not_called()

    def test_demo_checks_order_and_invoice_even_if_both_controls_still_agree(self):
        fixtures = self.source.with_name("fixtures")
        shutil.copytree(ROOT / "examples", fixtures)
        catalog = fixtures / "cases.json"
        original = catalog.read_bytes()
        with patch("blackbox.demo.EXAMPLES", fixtures):
            groups = [("S1", "S3"), ("S1",), ("S2",), ("S3",), ("S4",)]
            for ids, field, qty in product(groups, ("ordered", "billed"), (99, 101)):
                with self.subTest(ids=ids, field=field, qty=qty):
                    target = self.target.with_name(f"{'-'.join(ids)}-{field}-{qty}")
                    cases = json.loads(original)
                    first = next(case["case_id"] for case in cases if case["case_id"] in ids)
                    for case in cases:
                        if case["case_id"] in ids:
                            case[field] = qty
                    data = json.dumps(cases).encode()
                    catalog.write_bytes(data)
                    code, out, err = cli("demo", "--out", target)
                    self.assertEqual((code, out), (2, ""))
                    self.assertEqual(err.strip(), f"verification failed: {first} {field} mismatch at #1")
                    self.assertEqual(catalog.read_bytes(), data)
                    self.assertFalse(target.exists())

            catalog.write_bytes(original)
            code, out, err = cli("demo", "--out", self.target)
            self.assertEqual((code, err), (0, ""))
            self.assertIn("정상 재생 4/4", out)
            self.assertIn("<span>품목 A · 발주 100개 · 청구 100개</span>", (self.target / "compare.html").read_text())

    def test_rebalanced_s4_cannot_support_the_fixed_80_plus_20_story(self):
        fixtures = self.source.with_name("fixtures")
        shutil.copytree(ROOT / "examples", fixtures)
        catalog, oracle = fixtures / "cases.json", fixtures / "expected.json"
        cases = json.loads(catalog.read_bytes())
        expected = json.loads(oracle.read_bytes())
        sample = next(row for row in cases if row["case_id"] == "S4")
        with patch("blackbox.demo.EXAMPLES", fixtures):
            for qty in (0, 79, 81, 100):
                with self.subTest(first=qty):
                    sample["receipts"][0]["qty"] = expected["S4"]["observed"] = qty
                    catalog.write_text(canonical(cases))
                    oracle.write_text(canonical(expected))
                    source = encode(record(sample))
                    self.assertEqual(replay(source)[-2]["result"], expected["S4"])
                    for file, key in (("page-2.json", "G2"), ("page-2-g3.json", "G3")):
                        page = dict(complete=True, receipts=[dict(id=key, qty=100 - qty)])
                        (fixtures / file).write_text(canonical(page))
                        self.assertEqual(branch(source, page)[-2]["result"]["decision"], "MATCHED")
                    target = self.source.with_name(f"demo-{qty}")
                    code, out, err = cli("demo", "--out", target)
                    self.assertEqual((code, out), (2, ""))
                    self.assertEqual(err.strip(), "verification failed: S4 receipts mismatch at #2")
                    self.assertFalse(target.exists())
                    with self.assertRaisesRegex(RuntimeError, "S4 receipts mismatch at #2"):
                        sensitivity(source)

    def test_demo_checks_the_named_receipt_on_each_replacement_page(self):
        fixtures = self.source.with_name("fixtures")
        shutil.copytree(ROOT / "examples", fixtures)
        with patch("blackbox.demo.EXAMPLES", fixtures):
            for suffix in ("", "-g3"):
                path = fixtures / f"page-2{suffix}.json"
                original = path.read_bytes()
                for field, value in (("id", "G9"), ("qty", 21)):
                    with self.subTest(suffix=suffix, field=field):
                        changed = json.loads(original)
                        changed["receipts"][0][field] = value
                        path.write_text(canonical(changed))
                        code, out, err = cli("demo", "--out", self.target)
                        self.assertEqual((code, out), (2, ""))
                        self.assertEqual(err.strip(), f"verification failed: S4.branch{suffix} receipts mismatch at #3")
                        self.assertFalse(self.target.exists())
                path.write_bytes(original)

    def test_demo_cursor_control_changes_the_page_even_if_it_already_points_to_p9(self):
        fixtures = self.source.with_name("fixtures")
        shutil.copytree(ROOT / "examples", fixtures)
        catalog = fixtures / "cases.json"
        cases = json.loads(catalog.read_bytes())
        case = next(row for row in cases if row["case_id"] == "S4")
        for cursor in ("P2", "P9", "P-9"):
            with self.subTest(cursor=cursor), patch("blackbox.demo.EXAMPLES", fixtures):
                case["next_cursor"] = cursor
                data = canonical(cases).encode()
                catalog.write_bytes(data)
                target = self.source.with_name(cursor)
                code, out, err = cli("demo", "--out", target)
                self.assertEqual((code, err), (0, ""))
                self.assertIn("정상 재생 4/4", out)
                metrics = json.loads((target / "metrics.json").read_bytes())
                self.assertEqual(len(metrics["negative_controls"]), 7)
                self.assertEqual(metrics["negative_controls"]["cursor"], "REPLAY_UNAVAILABLE #3 input mismatch")
                for suffix in ("", ".replay", ".branch", ".branch-g3"):
                    rows = replay((target / f"S4{suffix}.jsonl").read_bytes())
                    self.assertEqual(rows[1]["result"]["next_cursor"], cursor)
                    self.assertEqual(rows[2]["input"]["cursor"], cursor)
                self.assertEqual(catalog.read_bytes(), data)

    def test_demo_rejects_a_branch_reusing_an_unrelated_replay_id(self):
        replay_ids = []

        def collect(raw):
            rows = replay(raw)
            replay_ids.append(rows[0]["run_id"])
            return rows

        def reuse(raw, page):
            rows = branch(raw, page)
            if page["receipts"] == [dict(id="G2", qty=20)]:
                return [dict(row, run_id=replay_ids[0]) for row in rows]
            return rows

        with patch("blackbox.demo.replay", collect), patch("blackbox.demo.branch", reuse):
            code, out, err = cli("demo", "--out", self.target)
        self.assertEqual(code, 2)
        self.assertEqual(out, "")
        self.assertEqual(err.strip(), "verification failed: duplicate run_id at S4.branch.jsonl")
        self.assertEqual(set(self.source.parent.iterdir()), {self.source})

    def test_demo_rechecks_inputs_after_writing_the_report(self):
        fixtures = self.source.with_name("fixtures")
        shutil.copytree(ROOT / "examples", fixtures)
        used = [fixtures / name for name in ("cases.json", "expected.json", "page-2.json", "page-2-g3.json")]
        used.extend(sorted((fixtures / "legacy").glob("*.jsonl")))
        for source in used:
            original = source.read_bytes()
            changed = original + b" "
            if source.name == "cases.json":
                cases = json.loads(original)
                second = next(case for case in cases if case["case_id"] == "S2")
                second["receipts"] = [dict(id="G1", qty=70), dict(id="G2", qty=30)]
                changed = json.dumps(cases).encode()
            for change in ("update", "delete"):
                with self.subTest(name=source.name, change=change):
                    def change_input(path, data):
                        save(path, data)
                        if path.name != "compare.html":
                            return
                        if change == "delete":
                            source.unlink()
                        else:
                            source.write_bytes(changed)

                    with patch("blackbox.demo.EXAMPLES", fixtures), patch("blackbox.demo.save", change_input):
                        code, out, err = cli("demo", "--out", self.target)
                    self.assertEqual(code, 2)
                    self.assertEqual(out, "")
                    reason = "cannot reread " if change == "delete" else "demo input changed: "
                    self.assertEqual(err.strip(), f"verification failed: {reason}{source.name}")
                    self.assertEqual(set(fixtures.parent.iterdir()), {self.source, fixtures})
                    if change == "delete":
                        self.assertFalse(source.exists())
                    else:
                        self.assertEqual(source.read_bytes(), changed)
                    source.write_bytes(original)

    def test_demo_accepts_identical_replacement_and_ignores_unused_examples(self):
        fixtures = self.source.with_name("fixtures")
        shutil.copytree(ROOT / "examples", fixtures)

        def replace_inputs(path, data):
            save(path, data)
            if path.name == "compare.html":
                (fixtures / "conflict.json").unlink()
                source = fixtures / "cases.json"
                copy = fixtures / "copy.json"
                copy.write_bytes(source.read_bytes())
                copy.replace(source)

        with patch("blackbox.demo.EXAMPLES", fixtures), patch("blackbox.demo.save", replace_inputs):
            code, out, err = cli("demo", "--out", self.target)
        self.assertEqual((code, err), (0, ""))
        self.assertIn("정상 재생 4/4", out)
        self.assertEqual(len(list(self.target.iterdir())), 14)

    def test_demo_interrupted_writes_never_publish_partial_evidence(self):
        dest = self.source.with_name("demo")
        code, out, err = cli("demo", "--out", dest)
        self.assertEqual((code, err), (0, ""))
        self.assertIn(str(dest / "compare.html"), out.splitlines())
        original = {path: path.read_bytes() for path in dest.iterdir()}
        self.assertEqual(len(original), 14)
        for artifact in original:
            with self.subTest(name=artifact.name):
                def interrupt(path, data):
                    if path.name == artifact.name:
                        save(path, data[:15])
                        raise OSError("simulated partial write")
                    save(path, data)

                with patch("blackbox.demo.save", side_effect=interrupt):
                    code, out, err = cli("demo", "--out", dest.with_name("retry"))
                self.assertEqual((code, out), (2, ""))
                self.assertIn("Cannot read or write", err)
                self.assertEqual(set(dest.parent.iterdir()), {self.source, dest})
        self.assertEqual({path: path.read_bytes() for path in dest.iterdir()}, original)

    def assert_demo_rejects_staged_change(self, alter):
        dest = self.source.with_name("demo")
        before = set(dest.parent.iterdir())

        def write_then_change(path, data):
            save(path, data)
            if path.name == "compare.html":
                alter(path.parent)

        with patch("blackbox.demo.save", side_effect=write_then_change):
            code, out, err = cli("demo", "--out", dest)
        self.assertEqual((code, out), (2, ""))
        self.assertIn("verification failed: staged", err)
        self.assertNotIn("synthetic-canary", err)
        self.assertEqual(set(dest.parent.iterdir()), before)

    def test_demo_rechecks_every_file_after_the_last_successful_write(self):
        files = [p.name for p in (ROOT / "evidence").iterdir() if not p.name.startswith(".")]
        self.assertEqual(len(files), 14)
        for name in files:
            for fault in ("changed", "truncated", "missing"):
                with self.subTest(name=name, fault=fault):
                    def alter(folder):
                        artifact = folder / name
                        data = artifact.read_bytes()
                        if fault == "missing":
                            artifact.unlink()
                        elif fault == "truncated":
                            artifact.write_bytes(data[:15])
                        else:
                            artifact.write_bytes(bytes([data[0] ^ 1]) + data[1:])

                    self.assert_demo_rejects_staged_change(alter)

    def test_demo_rejects_a_different_but_replayable_branch(self):
        def swap_branch(folder):
            path = folder / "S4.branch.jsonl"
            changed = path.read_bytes().replace(b'"G2"', b'"G9"')
            result = replay(changed)[-2]["result"]
            self.assertEqual((result["decision"], result["evidence_ids"]), ("MATCHED", ["G1", "G9"]))
            path.write_bytes(changed)

        self.assert_demo_rejects_staged_change(swap_branch)

    def test_demo_excludes_unexpected_files_and_linked_copies(self):
        self.assert_demo_rejects_staged_change(lambda folder: save(folder / "synthetic-canary", b"extra"))
        other = self.source.with_name("other.txt")
        other.touch()
        for link in ("symbolic", "hard"):
            with self.subTest(link=link):
                expected = None

                def link_report(folder):
                    nonlocal expected
                    report = folder / "report.txt"
                    expected = report.read_bytes()
                    report.replace(other)
                    if link == "symbolic":
                        report.symlink_to(other)
                    else:
                        os.link(other, report)

                self.assert_demo_rejects_staged_change(link_report)
                self.assertEqual(other.read_bytes(), expected)

    def test_demo_preserves_another_writers_directory_even_if_empty(self):
        for empty in (True, False):
            dest = self.source.with_name("empty" if empty else "occupied")
            marker = dest / "report.txt"

            def claim_during_write(path, data):
                save(path, data)
                if path.name == "compare.html":
                    dest.mkdir()
                    if not empty:
                        save(marker, b"other writer")

            with patch("blackbox.demo.save", side_effect=claim_during_write):
                code, out, err = cli("demo", "--out", dest)
            self.assertEqual((code, out), (2, ""))
            self.assertIn("exists", err)
            self.assertEqual(list(dest.iterdir()), [] if empty else [marker])
            if not empty:
                self.assertEqual(marker.read_bytes(), b"other writer")

    def test_demo_publish_failure_allows_retry_at_the_same_destination(self):
        dest = self.source.with_name("run")
        with patch.object(Path, "rename", side_effect=OSError("simulated rename failure")):
            code, out, err = cli("demo", "--out", dest)
        self.assertEqual((code, out), (2, ""))
        self.assertIn("Cannot read or write", err)
        self.assertEqual(set(dest.parent.iterdir()), {self.source})
        self.assertEqual(cli("demo", "--out", dest)[0], 0)
        self.assertTrue((dest / "compare.html").is_file())

    def test_diff_rechecks_the_first_read_even_for_two_names_of_one_file(self):
        before = encode(record(dict(CASE, complete=True, receipts=[dict(id="X1", qty=40)])))
        updated = encode(record(dict(CASE, complete=True, receipts=[dict(id="X1", qty=41)])))
        replacement = self.source.with_name("replacement.jsonl")
        read = Path.read_bytes
        for kind in ("same", "copy", "symlink", "hardlink"):
            with self.subTest(kind=kind):
                self.source.write_bytes(before)
                right = self.source if kind == "same" else self.source.with_name(f"{kind}.jsonl")
                if kind == "copy":
                    right.write_bytes(before)
                elif kind == "symlink":
                    right.symlink_to(self.source)
                elif kind == "hardlink":
                    os.link(self.source, right)
                code, out, err = cli("diff", self.source, right)
                self.assertEqual((code, err), (0, ""))
                self.assertIn("첫 관측 차이 없음", out)

                def swap_after_read(path):
                    data = read(path)
                    if path == self.source and replacement.exists():
                        replacement.replace(self.source)
                    return data

                replacement.write_bytes(updated)
                with patch.object(Path, "read_bytes", swap_after_read):
                    code, out, err = cli("diff", self.source, right)
                self.assertEqual((code, out), (2, ""))
                self.assertIn("left trace bytes changed", err)
                self.assertEqual(self.source.read_bytes(), updated)
                self.assertEqual(right.read_bytes(), updated if kind in ("same", "symlink") else before)

    def test_diff_withholds_the_rendered_comparison_if_either_input_changes(self):
        for side, path in (("left", self.source), ("right", self.target)):
            for change, after in (("whitespace", self.before + b" "), ("removed", None),
                                  ("same", self.before)):
                with self.subTest(side=side, change=change):
                    self.source.write_bytes(self.before)
                    self.target.write_bytes(self.before)

                    def change_after_render(comparison):
                        text = as_text(comparison)
                        if after is None:
                            path.unlink()
                        else:
                            path.write_bytes(after)
                        return text

                    with patch("blackbox.__main__.as_text", side_effect=change_after_render):
                        code, out, err = cli("diff", self.source, self.target)
                    if change == "same":
                        self.assertEqual((code, err), (0, ""))
                        self.assertIn("첫 관측 차이 없음", out)
                    else:
                        self.assertEqual((code, out), (2, ""))
                        reason = (f"cannot reread {side} trace" if change == "removed"
                                  else f"{side} trace bytes changed")
                        self.assertIn(reason, err)
                    self.assertEqual(path.read_bytes() if path.exists() else None, after)
                    other = self.target if path == self.source else self.source
                    self.assertEqual(other.read_bytes(), self.before)

    def test_diff_rejects_one_run_id_claiming_two_valid_histories(self):
        original = record(CASE)
        other_page = dict(PAGE, receipts=[dict(id="X3", qty=6)])
        for field, seq, left, other in [
            ("case_id", 1, original, record(dict(CASE, case_id="Q-42"))),
            ("ordered", 1, original, record(dict(CASE, ordered=42))),
            ("qty", 2, original, record(dict(CASE, receipts=[dict(id="X1", qty=34)]))),
            ("complete", 2, original, record(dict(CASE, complete=True))),
            ("receipt_id", 3, branch(self.before, PAGE), branch(self.before, other_page)),
        ]:
            first = encode(left)
            second = encode([dict(row, run_id=left[0]["run_id"]) for row in other])
            replay(first)
            replay(second)
            for a, b in ((first, second), (second, first)):
                with self.subTest(field=field, reversed=a == second):
                    self.source.write_bytes(a)
                    self.target.write_bytes(b)
                    code, out, err = cli("diff", self.source, self.target)
                    self.assertEqual((code, out), (2, ""))
                    self.assertEqual(err.strip(),
                                     f"REPLAY_UNAVAILABLE #{seq} conflicting records for same run_id")
                    self.assertEqual((self.source.read_bytes(), self.target.read_bytes()), (a, b))

    def test_removing_zero_receipt_checks_consistency_then_run_identity(self):
        def histories(rows):
            first = record(dict(CASE, receipts=rows))
            empty = record(dict(CASE, receipts=[]))
            return [
                ("single", record(dict(CASE, receipts=rows, complete=True)), 2),
                ("timeout", first, 2),
                ("branch-first", branch(encode(first), dict(PAGE, receipts=[])), 2),
                ("branch-last", branch(encode(empty), dict(PAGE, receipts=rows)), 3),
            ]

        for qty in (40, 41, 42):
            zero = dict(id="Z0", qty=0)
            for rows in permutations([zero, dict(id="X1", qty=qty)]):
                for kind, events, seq in histories(list(rows)):
                    with self.subTest(kind=kind, rows=rows):
                        original = encode(events)
                        self.source.write_bytes(original)
                        events[seq - 1]["result"]["receipts"].remove(zero)
                        decision = events[-2]
                        with self.assertRaises(ReplayError) as caught:
                            replay(encode(events))
                        self.assertEqual(caught.exception.seq, decision["seq"])
                        self.assertEqual(caught.exception.reason, "result.evidence_ids mismatch")

                        # Removing the matching ID too leaves a self-consistent trace.
                        decision["result"]["evidence_ids"].remove("Z0")
                        edited = encode(events)
                        self.assertEqual(replay(edited)[-2]["result"], decision["result"])
                        self.target.write_bytes(edited)
                        for a, b in ((self.source, self.target), (self.target, self.source)):
                            code, out, err = cli("diff", a, b)
                            self.assertEqual((code, out), (2, ""))
                            self.assertEqual(err.strip(),
                                             f"REPLAY_UNAVAILABLE #{seq} conflicting records for same run_id")
                        self.assertEqual(self.source.read_bytes(), original)
                        self.assertEqual(self.target.read_bytes(), edited)

    def test_new_run_must_differ_from_source_and_branch_parent(self):
        fork = branch(self.before, PAGE)
        page = self.source.with_name("page.json")
        page.write_text(json.dumps(PAGE))
        parent_id = fork[2]["change"]["parent_run_id"]
        cases = [
            (self.before, ("replay", self.source), parent_id),
            (self.before, ("branch", self.source, "--response", page), parent_id),
            (encode(fork), ("replay", self.source), fork[0]["run_id"]),
            (encode(fork), ("replay", self.source), parent_id),
        ]
        for index, (raw, command, duplicate) in enumerate(cases):
            with self.subTest(command=command[0], duplicate_parent=duplicate == parent_id):
                output = self.target.with_name(f"new-{index}.jsonl")
                self.source.write_bytes(raw)
                with patch("blackbox.engine.uuid") as generator:
                    generator.uuid4.return_value.hex = duplicate
                    self.assertEqual(cli("diff", self.source, self.source)[0], 0)
                    generator.uuid4.assert_not_called()
                    code, out, err = cli(*command, "--out", output)
                self.assertEqual(code, 2)
                self.assertEqual((out, err.strip()), ("", "REPLAY_UNAVAILABLE #1 reused run_id"))
                self.assertFalse(output.exists())
                self.assertEqual(self.source.read_bytes(), raw)

    def test_jsonl_requires_lf_between_events_but_not_after_the_last(self):
        rows = self.before.splitlines()
        crlf = b"\r\n".join(rows)
        self.target.write_bytes(self.before)
        for raw in (crlf + b"\r\n", crlf, self.before[:-1]):
            self.source.write_bytes(raw)
            code, out, err = cli("diff", self.source, self.target)
            self.assertEqual((code, err), (0, ""))
            self.assertIn("첫 관측 차이 없음\n첫 업무 영향 없음", out)
            self.assertEqual(replay(raw)[-2]["result"]["decision"], "NEEDS_DATA")
            self.assertEqual(branch(raw, PAGE)[-2]["result"]["decision"], "MATCHED")
            self.assertEqual(self.source.read_bytes(), raw)

        for seq in range(1, len(rows)):
            # Dropping just the LF leaves two JSON objects on one line.
            raw = b"\r\n".join(rows[:seq]) + b"\r" + b"\r\n".join(rows[seq:])
            self.source.write_bytes(raw)
            for command in ("replay", "branch", "diff"):
                with self.subTest(seq=seq, command=command):
                    output = self.target.with_name(f"{command}-{seq}.jsonl")
                    args = (self.target, self.source) if command == "diff" else (self.source, "--out", output)
                    code, out, err = cli(command, *args)
                    self.assertEqual((code, out), (2, ""))
                    self.assertEqual(err.strip(), f"REPLAY_UNAVAILABLE #{seq} invalid JSON")
                    self.assertFalse(output.exists())
                    self.assertEqual(self.source.read_bytes(), raw)

    def test_diff_accepts_copies_reformatted_json_and_fresh_replays(self):
        for raw in (self.before, encode(branch(self.before, PAGE))):
            self.source.write_bytes(raw)
            reformatted = b"".join(json.dumps(dict(reversed(json.loads(line).items()))).encode() + b"\n"
                                    for line in raw.splitlines())
            for other in (raw, reformatted, encode(replay(raw))):
                self.target.write_bytes(other)
                code, out, err = cli("diff", self.source, self.target)
                self.assertEqual((code, err), (0, ""))
                self.assertIn("첫 관측 차이 없음\n첫 업무 영향 없음", out)

    def test_diff_locates_the_first_changed_event_before_a_substitution(self):
        parent_id = json.loads(self.before.splitlines()[0])["run_id"]
        sibling = encode(branch(self.before, dict(PAGE, receipts=[dict(id="Y2", qty=6)])))
        for seq, changes in [
            (1, dict(case_id="Q-42")), (1, dict(ordered=40)), (1, dict(billed=42)),
            (1, dict(ordered=43, receipts=[dict(id="X1", qty=37)])),
            (2, dict(receipts=[dict(id="X1", qty=36)])),
            (2, dict(receipts=[dict(id="X3", qty=35)])),
            (2, dict(next_cursor="P9")), (2, dict(receipts=CASE["receipts"] * 2)),
        ]:
            # Both histories replay independently. Only a comparison exposes the false parent claim.
            candidate = branch(encode(record(dict(CASE, **changes))), PAGE)
            candidate[2]["change"]["parent_run_id"] = parent_id
            other = encode(candidate)
            replay(other)
            for left, right in [(self.before, other), (other, self.before), (sibling, other), (other, sibling)]:
                with self.subTest(changes=changes, original=self.before in (left, right), reverse=left == other):
                    self.source.write_bytes(left)
                    self.target.write_bytes(right)
                    code, out, err = cli("diff", self.source, self.target)
                    self.assertEqual((code, out), (2, ""))
                    self.assertEqual(err.strip(), f"REPLAY_UNAVAILABLE #{seq} branch prefix mismatch")
                    self.assertEqual((self.source.read_bytes(), self.target.read_bytes()), (left, right))

    def test_only_the_actual_parent_or_its_copy_can_be_swapped_with_a_branch(self):
        copy = self.source.with_name("copy.jsonl")
        shutil.copyfile(self.source, copy)
        played = self.source.with_name("replay.jsonl")
        self.assertEqual(cli("replay", self.source, "--out", played)[0], 0)
        parents = (self.source, copy, played)
        ids = {path: json.loads(path.read_bytes().splitlines()[0])["run_id"] for path in parents}
        self.assertEqual(ids[self.source], ids[copy])
        self.assertNotEqual(ids[self.source], ids[played])
        for index, parent in enumerate(parents):
            fork = self.source.with_name(f"fork-{index}.jsonl")
            again = self.source.with_name(f"again-{index}.jsonl")
            fork.write_bytes(encode(branch(parent.read_bytes(), PAGE)))
            self.assertEqual(cli("replay", fork, "--out", again)[0], 0)
            for candidate, child in product(parents, (fork, again)):
                with self.subTest(parent=parent.name, candidate=candidate.name, child=child.name):
                    change = json.loads(child.read_bytes().splitlines()[2])["change"]
                    self.assertEqual(change["parent_run_id"], ids[parent])
                    forward = cli("diff", candidate, child)
                    code, out, err = cli("diff", child, candidate)
                    self.assertEqual((code, out), (2, ""))
                    if ids[candidate] == ids[parent]:
                        self.assertEqual(forward[0], 0)
                        self.assertIn("첫 관측 차이 #3", forward[1])
                        self.assertIn("#3 compare the original on the left", err)
                    else:
                        self.assertEqual(err.strip(), "REPLAY_UNAVAILABLE #3 branch parent mismatch")
                        self.assertEqual(forward, (code, out, err))

    def test_diff_distinguishes_unrelated_branches_from_reversed_arguments(self):
        sibling = encode(branch(self.before, dict(PAGE, receipts=[dict(id="Y2", qty=6)])))
        for original in (self.before, encode(record(CASE))):
            other = encode(branch(original, PAGE))
            for left, right in [(self.before, other), (sibling, other), (other, sibling)]:
                self.source.write_bytes(left)
                self.target.write_bytes(right)
                code, out, err = cli("diff", self.source, self.target)
                if original == self.before:
                    self.assertEqual((code, err), (0, ""))
                    self.assertIn("첫 관측 차이 #3", out)
                else:
                    self.assertEqual((code, out), (2, ""))
                    self.assertEqual(err.strip(), "REPLAY_UNAVAILABLE #3 branch parent mismatch")
        self.source.write_bytes(sibling)
        self.target.write_bytes(self.before)
        code, out, err = cli("diff", self.source, self.target)
        self.assertEqual((code, out), (2, ""))
        self.assertIn("#3 compare the original on the left", err)

    def test_cli_rechecks_staged_trace_even_when_the_write_succeeds(self):
        case = self.source.with_name("case.json")
        page = self.source.with_name("page.json")
        case.write_text(json.dumps(CASE))
        page.write_text(json.dumps(PAGE))
        inputs = {p: p.read_bytes() for p in (case, page, self.source)}
        other = self.source.with_name("other.jsonl")
        for args in (("record", "--input", case), ("replay", self.source),
                     ("branch", self.source, "--response", page)):
            for fault in ("substitute", "truncate", "missing", "symlink", "hardlink"):
                with self.subTest(command=args[0], fault=fault):
                    def alter(path, data):
                        save(path, data)
                        if fault == "substitute":
                            receipt = b'"X2"' if args[0] == "branch" else b'"X1"'
                            changed = data.replace(receipt, b'"X9"')
                            original = replay(data)[-2]["result"]
                            swapped = replay(changed)[-2]["result"]
                            self.assertEqual(original["decision"], swapped["decision"])
                            self.assertNotEqual(original["evidence_ids"], swapped["evidence_ids"])
                            path.write_bytes(changed)
                        elif fault == "truncate":
                            path.write_bytes(data[:25])
                        elif fault == "missing":
                            path.unlink()
                        else:
                            path.rename(other)
                            if fault == "symlink":
                                path.symlink_to(other)
                            else:
                                os.link(other, path)

                    with patch("blackbox.__main__.save", side_effect=alter) as writer:
                        code, out, err = cli(*args, "--out", self.target)
                    self.assertEqual((code, out), (2, ""))
                    self.assertIn("verification failed: staged", err)
                    if fault in ("symlink", "hardlink"):
                        self.assertEqual(other.read_bytes(), writer.call_args.args[1])
                        other.unlink()
                    self.assertEqual(set(self.target.parent.iterdir()), set(inputs))
                    self.assertEqual({p: p.read_bytes() for p in inputs}, inputs)

    def test_record_and_branch_recheck_the_inputs_used_for_the_decision(self):
        folder = self.source.parent
        case = folder / "cases.json"
        page = folder / "page-2.json"
        full = dict(CASE, complete=True, receipts=CASE["receipts"] + PAGE["receipts"])
        for args, path, payload, seq, label in (
            (("record", "--input", case), case, full, 1, "case"),
            (("record", CASE["case_id"]), case, [full], 1, "case"),
            (("branch", self.source, "--response", page), page, PAGE, 3, "replacement"),
            (("branch", self.source), page, PAGE, 3, "replacement"),
        ):
            original = json.dumps(payload).encode()
            changed = original.replace(b'"qty": 6', b'"qty": 5')
            self.assertNotEqual(changed, original)
            for fault, after in (("quantity", changed), ("space", original + b" "),
                                 ("missing", None), ("same", original)):
                with self.subTest(command=args[0], explicit=len(args) > 2, fault=fault):
                    path.write_bytes(original)

                    def update_input(pending, data):
                        save(pending, data)
                        if after is None:
                            path.unlink()
                        else:
                            path.write_bytes(after)

                    with patch("blackbox.__main__.EXAMPLES", folder), \
                            patch("blackbox.__main__.save", side_effect=update_input):
                        code, out, err = cli(*args, "--out", self.target)
                    if fault == "same":
                        self.assertEqual((code, err), (0, ""))
                        self.assertEqual(json.loads(out.splitlines()[0])["decision"], "MATCHED")
                        self.assertEqual(replay(self.target.read_bytes())[-2]["result"]["received"], 41)
                        self.target.unlink()
                    else:
                        reason = f"cannot reread {label}" if after is None else f"{label} bytes changed"
                        self.assertEqual((code, out), (2, ""))
                        self.assertEqual(err.strip(), f"REPLAY_UNAVAILABLE #{seq} {reason}")
                    if fault == "quantity":
                        self.assertFalse(self.target.exists())
                        with patch("blackbox.__main__.EXAMPLES", folder):
                            code, out, err = cli(*args, "--out", self.target)
                        self.assertEqual((code, err), (0, ""))
                        result = json.loads(out.splitlines()[0])
                        self.assertEqual((result["decision"], result["received"]), ("HOLD", 40))
                        self.target.unlink()
                    self.assertEqual(self.source.read_bytes(), self.before)
                    if after is not None:
                        self.assertEqual(path.read_bytes(), after)
                        path.unlink()
                    self.assertEqual(set(folder.iterdir()), {self.source})

    def test_failed_output_does_not_leave_a_replayable_or_partial_trace(self):
        for command in ("replay", "branch"):
            for fault in ("changed", "removed", "interrupted"):
                with self.subTest(command=command, fault=fault):
                    self.source.write_bytes(self.before)

                    def inject_fault(path, data):
                        if fault == "interrupted":
                            save(path, data[:40])
                            raise OSError("simulated interruption")
                        save(path, data)
                        if fault == "changed":
                            self.source.write_bytes(self.before + b" ")
                        else:
                            self.source.unlink()

                    with patch("blackbox.__main__.save", side_effect=inject_fault):
                        code, out, err = cli(command, self.source, "--out", self.target)
                    self.assertEqual((code, out), (2, ""))
                    if fault == "changed":
                        self.assertIn("source bytes changed", err)
                    if fault != "removed":
                        suffix = b" " if fault == "changed" else b""
                        self.assertEqual(self.source.read_bytes(), self.before + suffix)
                    expected = set() if fault == "removed" else {self.source}
                    self.assertEqual(set(self.source.parent.iterdir()), expected)

    def test_competing_output_created_during_save_is_preserved(self):
        def competing_writer(path, data):
            save(path, data)
            save(self.target, b"another writer")

        with patch("blackbox.__main__.save", side_effect=competing_writer):
            code, out, err = cli("branch", self.source, "--out", self.target)
        self.assertEqual((code, out), (2, ""))
        self.assertIn("exists", err)
        self.assertEqual(self.target.read_bytes(), b"another writer")
        self.assertEqual(self.source.read_bytes(), self.before)
        self.assertEqual(set(self.source.parent.iterdir()), {self.source, self.target})

    def test_completed_page_with_a_cursor_fails_before_quantities_are_confirmed(self):
        full = dict(CASE, complete=True, receipts=CASE["receipts"] + PAGE["receipts"])
        payload = self.source.with_name("input.json")
        for cursor in ("P9", "", 0, False, {}, CANARY):
            rows = record(full)
            rows[1]["result"]["next_cursor"] = cursor
            for seq, args, raw in [
                (2, ("record", "--input"), json.dumps(dict(full, next_cursor=cursor)).encode()),
                (2, ("replay",), encode(rows)),
                (3, ("branch", self.source, "--response"), json.dumps(dict(PAGE, next_cursor=cursor)).encode()),
            ]:
                with self.subTest(command=args[0], cursor_type=type(cursor).__name__):
                    payload.write_bytes(raw)
                    code, out, err = cli(*args, payload, "--out", self.target)
                    self.assertEqual((code, out), (2, ""))
                    self.assertEqual(err.strip(), f"REPLAY_UNAVAILABLE #{seq} inconsistent page boundary")
                    self.assertFalse(self.target.exists())
                    self.assertEqual(payload.read_bytes(), raw)
                    self.assertEqual(self.source.read_bytes(), self.before)

    def test_replay_explains_order_mismatch_without_changing_saved_decision(self):
        for ordered, complete, decision, delta in [(34, True, "HOLD", 1), (36, True, "HOLD", -1),
                                                    (35, True, "MATCHED", None),
                                                    (34, False, "NEEDS_DATA", None)]:
            with self.subTest(ordered=ordered, complete=complete):
                raw = encode(record(dict(CASE, billed=35, ordered=ordered, complete=complete)))
                self.source.write_bytes(raw)
                code, out, err = cli("replay", self.source)
                self.assertEqual((code, err), (0, ""))
                result = json.loads(out.splitlines()[0])
                self.assertEqual(result["decision"], decision)
                self.assertEqual(result["gap"], 0 if complete else None)
                self.assertEqual(result.get("billed_minus_ordered"), delta)
                self.assertNotIn(b"billed_minus_ordered", raw)
                self.assertEqual(self.source.read_bytes(), raw)

    def test_cli_distinguishes_substitutions_from_identical_observed_decisions(self):
        def report(*args):
            code, out, err = cli(*args)
            self.assertEqual((code, err), (0, ""))
            data, counters = out.splitlines()
            self.assertEqual(counters, "external_calls=0 business_writes=0")
            return json.loads(data)

        for ordered, extra, decision in [
            (41, PAGE["receipts"], "MATCHED"), (41, [dict(id="X2", qty=5)], "HOLD"),
            (41, [], "HOLD"), (41, [dict(id="X1", qty=6)], "NEEDS_DATA"),
            (42, PAGE["receipts"], "HOLD"),
        ]:
            with self.subTest(ordered=ordered, extra=extra), tempfile.TemporaryDirectory(dir=ROOT) as tmp:
                case = dict(CASE, ordered=ordered)
                source = encode(record(case))
                self.source.write_bytes(source)
                folder = Path(tmp)
                full, page = folder / "case.json", folder / "page.json"
                normal, fork = folder / "ordinary.branch.jsonl", folder / "unmarked.jsonl"
                copy, played = folder / "copy.jsonl", folder / "played.jsonl"
                # Neither a filename nor untrusted input can set or suppress the marker.
                full.write_text(json.dumps(dict(case, receipts=case["receipts"] + extra, complete=True,
                                                hypothetical=True, changed_seq=37)))
                page.write_text(json.dumps(dict(PAGE, receipts=extra, hypothetical=False, changed_seq=37)))
                original = report("record", "--input", full, "--out", normal)
                self.assertEqual(original["decision"], decision)
                self.assertNotIn("hypothetical", original)
                self.assertNotIn("changed_seq", original)
                self.assertEqual(report("replay", normal), original)
                expected = dict(original, hypothetical=True, changed_seq=3)
                self.assertEqual(report("branch", self.source, "--response", page, "--out", fork), expected)
                before = fork.read_bytes()
                copy.write_bytes(before)
                self.assertEqual(report("replay", fork, "--out", played), expected)
                for path in (copy, played):
                    self.assertEqual(report("replay", path), expected)
                    self.assertNotIn(b"hypothetical", path.read_bytes())
                self.assertEqual(fork.read_bytes(), before)
                self.assertEqual(self.source.read_bytes(), source)

    def test_duplicate_quantity_keys_stop_before_a_value_can_be_selected(self):
        payload = self.source.with_name("input.json")
        full = dict(CASE, complete=True, receipts=CASE["receipts"] + PAGE["receipts"])
        for args, seq, template in (
            (("record", "--input"), 1, canonical(full).encode()),
            (("branch", self.source, "--response"), 3, canonical(PAGE).encode()),
            (("replay",), 2, encode(record(full))),
            (("replay",), 3, encode(branch(self.before, PAGE))),
        ):
            for fields in (b'"qty":5,"qty":6', br'"qty":6,"\u0071ty":5', br'"\u0071ty":6,"qty":6'):
                with self.subTest(command=args[0], seq=seq, fields=fields):
                    raw = template.replace(b'"qty":6', fields)
                    payload.write_bytes(raw)
                    code, out, err = cli(*args, payload, "--out", self.target)
                    self.assertEqual((code, out), (2, ""))
                    self.assertEqual(err.strip(), f"REPLAY_UNAVAILABLE #{seq} invalid JSON (duplicate key)")
                    self.assertFalse(self.target.exists())
                    self.assertEqual(payload.read_bytes(), raw)
        payload.write_bytes(br'{"complete":true,"receipts":[{"id":"X2","\u0071ty":6}]}')
        self.assertEqual(branch(self.before, payload)[-2]["result"]["decision"], "MATCHED")
        separate = dict(PAGE, receipts=[dict(id="X2", qty=5), dict(id="X2", qty=6)])
        result = branch(self.before, separate)[-2]["result"]
        self.assertEqual((result["decision"], result["conflict_ids"]), ("NEEDS_DATA", ["X2"]))
        self.assertEqual(self.source.read_bytes(), self.before)

    def assert_bad_receipt(self, seq, data, reason):
        payload = self.source.with_name("input.json")
        args = ("record", "--input") if seq == 2 else ("branch", self.source, "--response")
        raw = json.dumps(data).encode()
        payload.write_bytes(raw)
        code, out, err = cli(*args, payload, "--out", self.target)
        self.assertEqual((code, out), (2, ""))
        self.assertEqual(err.strip(), f"REPLAY_UNAVAILABLE #{seq} {reason}")
        self.assertFalse(self.target.exists())
        self.assertEqual(payload.read_bytes(), raw)
        self.assertEqual(self.source.read_bytes(), self.before)

    def test_mismatched_receipt_targets_stop_before_totals_are_confirmed(self):
        request = json.loads(self.before.splitlines()[2])["input"]
        case = dict(CASE, complete=True, receipts=CASE["receipts"] + PAGE["receipts"])
        for field, value in (("case_id", "Q-42"), ("po", "PO-18"), ("invoice", "INV-18"),
                             ("item", "B"), ("cursor", "P9"), ("item", CANARY), ("item", None)):
            with self.subTest(field=field, value_type=type(value).__name__):
                wrong = {field: value}
                reason = f"receipt {field} mismatch"
                last = dict(PAGE["receipts"][0], **wrong)
                self.assert_bad_receipt(3, dict(PAGE, **wrong), reason)
                self.assert_bad_receipt(3, dict(PAGE, **request, receipts=[last]), reason)
                self.assert_bad_receipt(2, dict(case, receipts=CASE["receipts"] + [last]), reason)
                if field != "case_id":  # The fixture itself defines the case ID.
                    self.assert_bad_receipt(2, dict(case, **wrong), reason)

    def test_error_markers_cannot_be_normalized_into_a_successful_receipt(self):
        case = dict(CASE, complete=True, receipts=CASE["receipts"] + PAGE["receipts"])
        for fields in ({"error": "TIMEOUT"}, {"status": "error"},
                       {"error": "TIMEOUT", "status": "error"}, {"status": "ok", "error": CANARY}):
            for seq, data in [(2, case), (3, PAGE)]:
                with self.subTest(seq=seq, keys=tuple(fields)):
                    self.assert_bad_receipt(seq, dict(data, **fields), "invalid receipt outcome")
                    rows = data["receipts"]
                    mixed = dict(data, status="ok", receipts=rows[:-1] + [dict(rows[-1], **fields)])
                    self.assert_bad_receipt(seq, mixed, "invalid receipt outcome")

    def test_branch_validates_source_before_reading_replacement(self):
        broken = self.source.with_name("broken.json")
        broken.write_bytes(b"{" + CANARY.encode())
        missing = self.source.with_name("missing.json")
        for seq in (1, 2, 6, None):
            rows = record(CASE)
            if seq in (1, 2):
                rows[seq - 1]["input"]["invoice"] = "INV-44"
            elif seq == 6:
                rows[-1]["result"]["sent"] = True
            raw = encode(rows)
            self.source.write_bytes(raw)
            for path, reason in ((broken, "invalid JSON"), (missing, "cannot read replacement")):
                with self.subTest(seq=seq, path=path.name):
                    code, out, err = cli("branch", self.source, "--response", path, "--out", self.target)
                    expected = {1: "#1 input mismatch", 2: "#2 input mismatch",
                                6: "#6 result.sent mismatch", None: f"#3 {reason}"}[seq]
                    self.assertEqual((code, out, err.strip()), (2, "", "REPLAY_UNAVAILABLE " + expected))
                    self.assertEqual(self.source.read_bytes(), raw)
                    self.assertFalse(self.target.exists())
        self.assertEqual(broken.read_bytes(), b"{" + CANARY.encode())
        self.assertFalse(missing.exists())

    def test_refuse_original_and_aliases(self):
        symlink = self.source.with_name("symbolic")
        hardlink = self.source.with_name("hard")
        symlink.symlink_to(self.source)
        os.link(self.source, hardlink)
        for command in ("branch", "replay"):
            for output in [self.source, symlink, hardlink]:
                with self.subTest(command=command, name=output.name):
                    code, _, err = cli(command, self.source, "--out", output)
                    self.assertEqual(code, 2)
                    self.assertIn("exists", err)
                    self.assertEqual(self.source.read_bytes(), self.before)
                    self.assertTrue(output.samefile(self.source))

    def test_legacy_invoice_changes_cannot_hide_behind_a_hold_or_an_expected_replay_error(self):
        fixtures = self.source.with_name("fixtures")
        shutil.copytree(ROOT / "examples", fixtures)
        with patch("blackbox.demo.EXAMPLES", fixtures):
            for name in ("empty-last", "duplicate-before-missing", "missing-first", "missing-last"):
                path = fixtures / "legacy" / f"{name}.jsonl"
                raw = path.read_bytes()
                for field, value, align in [
                    ("ordered", 99, True), ("billed", 101, False),
                    ("ordered", 100.0, False), ("billed", CANARY, True),
                ]:
                    with self.subTest(name=name, field=field, align=align):
                        rows = [json.loads(line) for line in raw.splitlines()]
                        rows[0]["result"][field] = value
                        if align:
                            rows[4]["input"][field] = value
                        data = encode(rows)
                        path.write_bytes(data)
                        if name == "empty-last" and value == 99:
                            self.assertEqual(replay(data)[-2]["result"]["decision"], "HOLD")
                        dest = self.source.with_name(f"{name}-{field}-{align}")
                        code, out, err = cli("demo", "--out", dest)
                        self.assertEqual((code, out), (2, ""))
                        self.assertEqual(err.strip(), f"verification failed: {name} {field} mismatch at #1")
                        self.assertFalse(dest.exists())
                        self.assertEqual(path.read_bytes(), data)
                path.write_bytes(raw)

    def test_demo_checks_which_page_was_missing_even_when_replay_errors_match(self):
        fixtures = self.source.with_name("fixtures")
        shutil.copytree(ROOT / "examples", fixtures)
        folder = fixtures / "legacy"
        names = ("empty-last", "duplicate-before-missing", "missing-first", "missing-last")
        originals = {name: (folder / f"{name}.jsonl").read_bytes() for name in names}

        def changes():
            first, last = "missing-first", "missing-last"
            yield first, 2, {first: originals[last], last: originals[first]}
            for a, b in ((first, last), (last, first)):
                yield a, 2, {a: originals[b]}
            for name, data in originals.items():
                rows = [json.loads(line) for line in data.splitlines()]
                a, b = rows[1]["result"], rows[2]["result"]
                a["receipts"], b["receipts"] = b["receipts"], a["receipts"]
                yield name, 2, {name: encode(rows)}
                if name != "empty-last":
                    seq = 3 if name == first else 2
                    for field, value in (("id", "G9"), ("qty", 19)):
                        rows = [json.loads(line) for line in data.splitlines()]
                        for receipt in rows[seq - 1]["result"]["receipts"]:
                            receipt[field] = value
                        yield name, seq, {name: encode(rows)}

        with patch("blackbox.demo.EXAMPLES", fixtures):
            for index, (name, seq, edits) in enumerate(changes()):
                with self.subTest(name=name, index=index):
                    for key, data in originals.items():
                        (folder / f"{key}.jsonl").write_bytes(edits.get(key, data))
                    dest = self.target.with_name(f"demo-{index}")
                    code, out, err = cli("demo", "--out", dest)
                    self.assertEqual((code, out), (2, ""))
                    self.assertEqual(err.strip(), f"verification failed: {name} receipts mismatch at #{seq}")
                    self.assertFalse(dest.exists())

    def test_expected_legacy_error_cannot_hide_other_changes_to_saved_rules(self):
        fixtures = self.source.with_name("fixtures")
        shutil.copytree(ROOT / "examples", fixtures)
        with patch("blackbox.demo.EXAMPLES", fixtures):
            for name in ("duplicate-before-missing", "missing-first", "missing-last"):
                path = fixtures / "legacy" / f"{name}.jsonl"
                raw = path.read_bytes()
                first_error = cli("replay", path)
                self.assertEqual(first_error[:2], (2, ""))
                rows = [json.loads(line) for line in raw.splitlines()]
                changes = [(encode(rows[:-1]), 6), (raw[:-5], 6), (encode(rows + rows[-1:]), 7)]
                # A different wrong value can produce the very same replay error.
                edits = [(5, "evidence_ids", [CANARY]), (6, "sent", True), (6, "sent", 0), (6, "sent", None)]
                if name == "duplicate-before-missing":
                    edits.append((4, "duplicates", 2))
                for seq, field, value in edits:
                    rows = [json.loads(line) for line in raw.splitlines()]
                    rows[seq - 1]["result"][field] = value
                    changes.append((encode(rows), seq))
                for index, (changed, seq) in enumerate(changes):
                    with self.subTest(name=name, index=index):
                        path.write_bytes(changed)
                        self.assertEqual(cli("replay", path), first_error)
                        dest = self.target.with_name(f"{name}-{index}")
                        code, out, err = cli("demo", "--out", dest)
                        self.assertEqual((code, out), (2, ""))
                        self.assertIn(name, err)
                        self.assertIn(f"#{seq}", err)
                        self.assertNotIn("synthetic-canary", err)
                        self.assertFalse(dest.exists())
                        self.assertEqual(path.read_bytes(), changed)
                path.write_bytes(raw)

    def test_old_recorder_stops_at_first_lost_fact_even_with_unchanged_verdict(self):
        folder = ROOT / "examples" / "legacy"
        for name, seq, field in (("duplicate-before-missing", 4, "duplicates"),
                                 ("missing-first", 5, "evidence_ids"),
                                 ("missing-last", 5, "evidence_ids")):
            path = folder / f"{name}.jsonl"
            raw = path.read_bytes()
            verdict = json.loads(raw.splitlines()[4])["result"]
            self.assertEqual(verdict["decision"], "NEEDS_DATA")
            self.assertEqual(verdict["evidence_ids"], [])
            for args in (("replay", path, "--out", self.target),
                         ("branch", path, "--out", self.target),
                         ("diff", self.source, path)):
                with self.subTest(name=name, command=args[0]):
                    code, output, err = cli(*args)
                    self.assertEqual(code, 2)
                    self.assertEqual(output, "")
                    self.assertEqual(err.strip(), f"REPLAY_UNAVAILABLE #{seq} result.{field} mismatch")
                    self.assertFalse(self.target.exists())
                    self.assertEqual(path.read_bytes(), raw)
        code, output, err = cli("replay", folder / "empty-last.jsonl")
        self.assertEqual((code, err), (0, ""))
        valid = json.loads(output.splitlines()[0])
        self.assertEqual((valid["decision"], valid["received"], valid["gap"]), ("HOLD", 80, 20))

    def test_diagnostic_never_echoes_unknown_key_or_stored_value(self):
        for change, reason in (({CANARY: 1}, "result mismatch"),
                               ({"evidence_ids": [CANARY]}, "result.evidence_ids mismatch")):
            events = record(CASE)
            events[4]["result"].update(change)
            self.source.write_bytes(encode(events))
            code, out, err = cli("replay", self.source)
            self.assertEqual((code, out, err.strip()), (2, "", f"REPLAY_UNAVAILABLE #5 {reason}"))

    def test_draft_diagnostic_names_only_the_first_changed_review_field(self):
        page = dict(complete=True, receipts=[dict(id="X1", qty=34), dict(id="X2"), dict(qty=3)])
        raw = encode(branch(self.before, page))
        fields = ("targets", "conflict_ids", "invalid_qty_ids")
        changes = list(product(fields, ("delete", "replace"))) + [(CANARY, "extra")]
        for parts in [("input",), ("result",), ("input", "result")]:
            for field, mode in changes:
                label = parts[0] if mode == "extra" else f"{parts[0]}.{field}"
                with self.subTest(parts=parts, label=label, mode=mode):
                    rows = [json.loads(line) for line in raw.splitlines()]
                    for part in parts:
                        if mode == "delete":
                            del rows[-1][part][field]
                        else:
                            rows[-1][part][field] = [CANARY]
                    damaged = encode(rows)
                    self.source.write_bytes(damaged)
                    code, out, err = cli("replay", self.source, "--out", self.target)
                    self.assertEqual((code, out), (2, ""))
                    self.assertEqual(err.strip(), f"REPLAY_UNAVAILABLE #6 {label} mismatch")
                    self.assertEqual(self.source.read_bytes(), damaged)
                    self.assertFalse(self.target.exists())

    def test_malformed_recording_does_not_echo_private_data_or_create_output(self):
        rows = record(CASE)
        rows[2]["error"] = CANARY
        self.source.write_bytes(encode(rows))
        code, out, err = cli("replay", self.source, "--out", self.target)
        self.assertEqual(code, 2)
        self.assertIn("REPLAY_UNAVAILABLE #3", err)
        self.assertNotIn("synthetic-canary", out + err)
        self.assertNotIn("\x1b", out + err)
        self.assertFalse(self.target.exists())

    def test_substitute_without_change_history_cannot_pass_as_an_observation(self):
        fork = branch(self.before, PAGE)
        del fork[2]["change"]
        damaged = self.source.with_name("missing-change.jsonl")
        damaged.write_bytes(encode(fork))
        for args in (("replay", damaged, "--out", self.target),
                     ("diff", self.source, damaged),
                     ("branch", damaged, "--out", self.target)):
            with self.subTest(command=args[0]):
                code, output, err = cli(*args)
                self.assertEqual(code, 2)
                self.assertEqual(err.strip(), "REPLAY_UNAVAILABLE #3 missing branch metadata")
                self.assertEqual(output, "")
                self.assertFalse(self.target.exists())
                self.assertEqual(self.source.read_bytes(), self.before)
                self.assertEqual(damaged.read_bytes(), encode(fork))

    def test_cli_blocks_socket_creation_before_any_output_file_is_written(self):
        with patch("blackbox.engine.draft", side_effect=lambda _: socket.socket()):
            code, _, err = cli("branch", self.source, "--out", self.target)
        self.assertEqual(code, 2)
        self.assertIn("external call blocked", err)
        self.assertFalse(self.target.exists())
        self.assertEqual(self.source.read_bytes(), self.before)
