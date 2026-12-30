"""Single-command experiment with independent labels and explicit negative controls."""

import json
import os
import tempfile
import uuid
from contextlib import suppress
from itertools import zip_longest
from pathlib import Path

from .compare import as_text, compare
from .engine import (ReplayError, Tape, branch, canonical, encode, load, parse, record,
                     replay, save, verify_staged)
from .rules import safe_id
from .view import render_html

EXAMPLES = Path(__file__).resolve().parents[1] / "examples"


def named_cases(raw, *, only=None):
    """Resolve one named case or the entire demo without relying on list order."""
    rows = parse(raw)
    if not isinstance(rows, list):
        raise ReplayError(1, "invalid case list")
    cases = {}
    for row in rows:
        key = safe_id(row.get("case_id")) if isinstance(row, dict) else None
        if key is None:
            raise ReplayError(1, "invalid case list")
        if only is not None and key != only:
            continue
        if key in cases:
            raise ReplayError(1, "duplicate case ID")
        cases[key] = row
    if only is not None and only not in cases:
        raise ReplayError(1, "unknown case ID")
    return cases


def verify(condition, label):
    if not condition:
        raise RuntimeError(f"verification failed: {label}")


def verify_events(reference, candidate, label):
    """Compare validated traces in order, ignoring only the generated run ID."""
    verify(reference and candidate, f"{label} mismatch at #1")
    for seq, (left, right) in enumerate(zip_longest(reference, candidate), 1):
        verify(left is not None and right is not None
               and left["run_id"] == reference[0]["run_id"]
               and right["run_id"] == candidate[0]["run_id"]
               and canonical(left) == canonical(dict(right, run_id=left["run_id"])),
               f"{label} mismatch at #{seq}")


def negative_controls(source):
    """Perturb only a copy. None of these attempts enter the normal replay rate."""
    results = {}
    for name, seq, reason in (
        ("missing", 3, "seq mismatch"),
        ("duplicate", 3, "seq mismatch"),
        ("version", 2, "version mismatch"),
        ("cursor", 3, "input mismatch"),
        ("tool", 3, "tool mismatch"),
        ("decision", 5, "result.decision mismatch"),
        ("truncated", 6, "missing event"),
    ):
        rows = [parse(line) for line in source.splitlines()]
        if name == "missing":
            del rows[2]
        elif name == "duplicate":
            rows.insert(2, rows[1])
        elif name == "version":
            rows[1]["version"] = 999
        elif name == "cursor":
            # P9 itself is a valid continuation. Change only the first page's pointer.
            first_page = rows[1]["result"]
            first_page["next_cursor"] = "P2" if first_page["next_cursor"] == "P9" else "P9"
        elif name == "tool":
            rows[2]["tool"] = "read_invoice"
        elif name == "decision":
            rows[4]["result"]["decision"] = "MATCHED"
        else:
            rows.pop()
        try:
            replay(encode(rows))
        except ReplayError as exc:
            verify((exc.seq, exc.reason) == (seq, reason), name)
            results[name] = str(exc)
        else:
            raise RuntimeError(f"accepted damaged trace: {name}")
    return results


def _check_demo_amounts(name, amounts):
    """A matching verdict or an expected replay failure can hide a different starting quantity."""
    verify(isinstance(amounts, dict), f"{name} invoice mismatch at #1")
    for field in ("ordered", "billed"):
        value = amounts.get(field)
        verify(type(value) is int and value == 100, f"{name} {field} mismatch at #1")


def _check_legacy_rules(name, tape):
    """Check the old recorder's saved answers, including the facts it lost."""
    check = dict(complete=False, duplicates=0, issues=["INVALID_RECEIPTS"], observed=None)
    decision = dict(check, case_id=tape.case_id, decision="NEEDS_DATA",
                    evidence_ids=[], received=None, gap=None)
    rules = (
        ("completeness", "validate", {"receipt_events": 2}, check),
        ("decision", "reconcile", {"ordered": 100, "billed": 100}, decision),
        ("draft", "prepare_review", {"decision": "NEEDS_DATA"}, {"action": "VERIFY_RECEIPTS", "sent": False}),
    )
    for seq, (step, tool, request, result) in enumerate(rules, 4):
        expected = dict(version=1, seq=seq, run_id=tape.run_id, kind="rule", step=step,
                        tool=tool, input=request, result=result, status="ok")
        try:
            actual = tape.at(seq)
        except ReplayError as exc:
            raise RuntimeError(f"verification failed: {name} {exc.reason} at #{seq}") from None
        verify(canonical(actual) == canonical(expected), f"{name} {step} mismatch at #{seq}")
    verify(len(tape.lines) == 6, f"{name} trailing event at #7")


def check_legacy(read_example):
    """Replay unchanged outputs of the old recorder separately from today's fixtures."""
    g1, g2 = {"id": "G1", "qty": 80}, {"id": "G2", "qty": 20}

    def source(name, first, last):
        # Missing either page produces the same error at #5. Check the observations first.
        data = read_example(f"legacy/{name}.jsonl")
        tape = Tape(data)
        _check_demo_amounts(name, tape.at(1).get("result"))
        for seq, expected in enumerate((first, last), 2):
            result = tape.at(seq).get("result")
            verify(isinstance(result, dict) and "receipts" in result
                   and canonical(result["receipts"]) == canonical(expected),
                   f"{name} receipts mismatch at #{seq}")
        # A replay stops at #4 or #5 for these cases. Independently check
        # the archived rules through the unsent draft without resuming replay.
        if first is None or last is None:
            _check_legacy_rules(name, tape)
        return data

    valid = replay(source("empty-last", [g1], []))[-2]["result"]
    verify((valid["decision"], valid["received"], valid["gap"], valid["evidence_ids"])
           == ("HOLD", 80, 20, ["G1"]), "legacy empty page")
    rejected = {}
    for name, first, last, seq, field in (
        ("duplicate-before-missing", [g1, g1], None, 4, "duplicates"),
        ("missing-first", None, [g2], 5, "evidence_ids"),
        ("missing-last", [g1], None, 5, "evidence_ids"),
    ):
        data = source(name, first, last)
        try:
            replay(data)
        except ReplayError as exc:
            verify((exc.seq, exc.reason) == (seq, f"result.{field} mismatch"), name)
            rejected[name] = str(exc)
        else:
            raise RuntimeError(f"accepted inconsistent legacy trace: {name}")
    return {"accepted": {"empty-last": valid["decision"]}, "rejected": rejected}


def sensitivity(source):
    """Hold the first page fixed. Change only the ID and quantity supplied on page two."""
    # Rebalanced pages can still total 100 while contradicting the demo's premise.
    original = load(source)
    verify(original[0]["input"]["case_id"] == "S4", "S4 case mismatch at #1")
    _check_demo_amounts("S4", original[0]["result"])
    verify(original[1]["result"]["receipts"] == [{"id": "G1", "qty": 80}], "S4 receipts mismatch at #2")
    lines = [
        "# 두 번째 입고 응답에 따른 판정",
        "",
        "모든 행은 같은 S4 원본에서 출발합니다. G1 80개가 관측된 뒤 조회가 완료됐다고 가정했습니다.",
        "이 다섯 분기는 정상 원본 재생률에서 제외했습니다.",
        "",
        "| 대체 전표 | 수량 | 확정 입고 | 차이 | 중복 제외 | 판정 |",
        "| --- | ---: | ---: | ---: | ---: | --- |",
    ]
    for receipt, qty in [("G2", 19), ("G2", 20), ("G2", 21), ("G1", 80), ("G1", 20)]:
        response = {"receipts": [{"id": receipt, "qty": qty}], "complete": True}
        result = branch(source, response)[-2]["result"]
        values = [receipt, qty, result["received"], result["gap"],
                  result["duplicates"], result["decision"]]
        lines.append("| " + " | ".join("null" if v is None else str(v) for v in values) + " |")
    return "\n".join(lines) + "\n"


def _publish(pending, target):
    # Windows rename refuses existing destinations. POSIX can replace an empty
    # directory, so reserve the name exclusively before the final rename.
    if os.name == "nt":
        pending.rename(target)
        return
    target.mkdir()
    try:
        pending.rename(target)
    except BaseException:
        with suppress(OSError):
            target.rmdir()  # Never recursively remove another writer's files.
        raise


def demo(out, guard):
    inputs = []

    def read_example(name):
        path = EXAMPLES / name
        data = path.read_bytes()
        inputs.append((path, data))
        return data

    target = out or Path("runs") / uuid.uuid4().hex[:12]
    if target.exists() or target.is_symlink():
        raise FileExistsError(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent, prefix=".blackbox-") as folder:
        pending = Path(folder) / "run"
        pending.mkdir()
        report, artifacts = _build_demo(pending, guard, read_example)
        verify_staged(pending, artifacts)
        for path, original in inputs:
            try:
                current = path.read_bytes()
            except OSError:
                raise RuntimeError(f"verification failed: cannot reread {path.name}") from None
            verify(current == original, f"demo input changed: {path.name}")
        guard.verify()
        _publish(pending, target)
    return f"{report}\n{target / 'compare.html'}"


def _build_demo(target, guard, read_example):
    artifacts = {}
    run_ids = set()

    def write(name, data):
        path = target / name
        save(path, data)
        artifacts[path] = data
        return path

    def write_trace(name, rows):
        run_id = rows[0]["run_id"]
        verify(run_id not in run_ids, f"duplicate run_id at {name}")
        run_ids.add(run_id)
        return write(name, encode(rows))

    cases = named_cases(read_example("cases.json"))
    expected = parse(read_example("expected.json"))
    verify(isinstance(expected, dict) and cases.keys() == expected.keys() == {"S1", "S2", "S3", "S4"},
           "fixture IDs")
    originals, checked = {}, []
    for key, case in cases.items():
        rows = record(case)
        _check_demo_amounts(key, rows[0]["result"])
        result = rows[-2]["result"]
        verify(canonical(result) == canonical(expected[key]), "case oracle")
        path = write_trace(f"{key}.jsonl", rows)
        played = replay(path.read_bytes())
        verify_events(rows, played, f"{key} replay")
        write_trace(f"{key}.replay.jsonl", played)
        originals[key] = rows
        checked.append(key)

    path = target / "S4.jsonl"
    before = path.read_bytes()
    study = sensitivity(before)

    def checked_branch(suffix, receipt_id):
        response = parse(read_example(f"page-2{suffix}.json"))
        branch_path = write_trace(f"S4.branch{suffix}.jsonl", branch(before, response))
        verified = load(branch_path.read_bytes())
        verify(verified[2]["result"]["receipts"] == [{"id": receipt_id, "qty": 20}],
               f"S4.branch{suffix} receipts mismatch at #3")
        oracle = dict(expected["S2"], case_id="S4", evidence_ids=["G1", receipt_id])
        verify(canonical(verified[-2]["result"]) == canonical(oracle), "branch oracle")
        return verified

    first = checked_branch("", "G2")
    second = checked_branch("-g3", "G3")
    primary = compare(originals["S4"], first)
    control = compare(originals["S1"], originals["S3"])
    evidence = compare(first, second)
    comparisons = [primary, control, evidence]
    positions = [primary["first_observation"], primary["first_impact"]]
    verify(positions == [3, 4], "first observation and first business impact")
    verify(control["left_decision"] == control["right_decision"] == "HOLD"
           and control["first_observation"] == 2 and control["first_impact"] == 3,
           "equal-outcome control")
    verify(evidence["first_observation"] == 3 and evidence["first_impact"] == 5
           and evidence["left_only"] == ["G2"] and evidence["right_only"] == ["G3"],
           "different evidence with equal totals")
    rejected = negative_controls(before)
    legacy = check_legacy(read_example)
    unchanged = path.read_bytes() == before
    verify(unchanged, "original bytes")
    guard.verify()
    metrics = dict(passed=len(checked), attempted=len(cases), cases=checked,
                   external_calls=guard.external_calls, business_writes=guard.business_writes,
                   original_unchanged=unchanged, expected_positions=[3, 4],
                   detected_positions=positions, negative_controls=rejected, legacy_replay=legacy,
                   evidence_comparison={key: evidence[key] for key in
                                        ("first_observation", "first_impact", "left_only",
                                         "right_only", "left_decision", "right_decision")})
    report = "\n\n".join([*map(as_text, comparisons),
                          f"정상 재생 {len(checked)}/{len(cases)} · 손상 기록 {len(rejected)}건 별도 차단 · 원본 바이트 동일",
                          f"이전 버전 별도 검사 · 정상 {len(legacy['accepted'])}건 재생 · 근거 누락 {len(legacy['rejected'])}건 차단\n"
                          + "\n".join(f"{name}  {error}" for name, error in legacy["rejected"].items()),
                          f"외부 호출 {guard.external_calls}건 · 업무 시스템 쓰기 {guard.business_writes}건",
                          "합성 사례의 규칙 실행입니다. 실제 배송, 기록 밖 상태, 모델 재호출은 검증하지 않습니다."])
    write("metrics.json", (json.dumps(metrics, indent=2) + "\n").encode())
    write("report.txt", (report + "\n").encode())
    write("sensitivity.md", study.encode())
    html = render_html(comparisons, metrics, heading="입고가 20개 모자랄까, 조회가 끊겼을까?")
    write("compare.html", html.encode())
    return report, artifacts
