"""Compare observations and derived outcomes without comparing run identifiers."""

import json
from collections import Counter
from itertools import zip_longest

from .engine import RECEIPT_CHECKS, ReplayError, canonical

LABELS = {"invoice": "발주·청구", "receipts": "입고", "completeness": "완전성",
          "decision": "판정", "draft": "검토 초안"}
ACTIONS = {"VERIFY_RECEIPTS": "입고 자료 재조회 요청", "REVIEW_QUANTITIES": "수량 검토 요청",
           "NO_REVIEW": "검토 불필요"}
SOURCES = {"case_id": "사례 ID", "ordered": "발주량", "billed": "청구량", "receipts": "입고 자료"}
ISSUE_LABELS = {
    "INVALID_CASE_ID": "사례 ID 확인 필요",
    "INVALID_ORDERED": "발주량 확인 필요",
    "INVALID_BILLED": "청구량 확인 필요",
    "INVALID_RECEIPTS": "전표 목록 확인 필요",
    "INVALID_RECEIPT_ID": "전표 ID 확인 필요",
    "INVALID_RECEIPT_QTY": "전표 수량 확인 필요",
    "CONFLICTING_RECEIPT": "전표 수량 충돌",
    "INCOMPLETE_QUERY": "조회 미완료",
    "INVALID_COMPLETE": "조회 완료 여부 불명",
}


def value(number):
    return "미확정" if number is None else str(number) + "개"


def decision_report(row):
    """Explain a hold from validated inputs without adding fields to v1 recordings."""
    result, amounts = row["result"], row["input"]
    if result["decision"] == "HOLD" and amounts["billed"] != amounts["ordered"]:
        return dict(result, billed_minus_ordered=amounts["billed"] - amounts["ordered"])
    return result


def _substitution(events):
    return next((row["change"] for row in events if "change" in row), None)


def run_report(events):
    """Keep the verified substitution visible even when a run is shown alone."""
    result = decision_report(events[-2])
    change = _substitution(events)
    if change is not None:
        return dict(result, hypothetical=True, changed_seq=change["changed_seq"])
    return result


def summary(row, *, show_evidence=False):
    if row is None:
        return "호출 없음"
    if row.get("error"):
        return "시간 초과"
    step, result = row["step"], row["result"]
    if step == "invoice":
        return f'발주 {value(result["ordered"])} · 청구 {value(result["billed"])}'
    if step == "receipts":
        entries = result["receipts"] or []
        items = [f'{r["id"] or "ID 미확인"} {value(r["qty"])}' if r else "전표 오류"
                 for r in entries]
        status = f'다음 페이지 {result["next_cursor"]}' if result["next_cursor"] else (
            "조회 완료" if result["complete"] else "완료 여부 미상")
        return (", ".join(items) or ("전표 없음" if result["receipts"] == [] else "자료 누락")) + " · " + status
    if step == "completeness":
        state = "참" if result["complete"] else "거짓"
        line = f'{state} · 관측 {value(result["observed"])} · 중복 제외 {result["duplicates"]}건'
        reasons = ", ".join(ISSUE_LABELS[code] for code in result["issues"])
        return f"{line} · {reasons}" if reasons else line
    if step == "decision":
        line = f'{result["decision"]} · 입고 {value(result["received"])}'
        if delta := decision_report(row).get("billed_minus_ordered"):
            direction = "많음" if delta > 0 else "적음"
            line += f' · 청구−입고 {value(result["gap"])} · 청구가 발주보다 {abs(delta)}개 {direction}'
        else:
            line += f' · 차이 {value(result["gap"])}'
        if show_evidence:
            line += " · 근거 " + (", ".join(result["evidence_ids"]) or "없음")
        if result.get("conflict_ids"):
            line += " · 수량 충돌 " + ", ".join(result["conflict_ids"])
        if result.get("invalid_qty_ids"):
            line += " · 수량 확인 " + ", ".join(result["invalid_qty_ids"])
        return line
    requests = []
    if result.get("targets") == ["receipts"]:
        requests.append(ACTIONS["VERIFY_RECEIPTS"])
    elif result.get("targets"):
        requests.append("·".join(SOURCES[key] for key in result["targets"]) + " 확인 요청")
    if result.get("conflict_ids"):
        requests.append(", ".join(result["conflict_ids"]) + " 수량 대조 요청")
    if result.get("invalid_qty_ids"):
        requests.append(", ".join(result["invalid_qty_ids"]) + " 수량 확인 요청")
    return (" · ".join(requests) or ACTIONS[result["action"]]) + " · 미발송"


def raw(row):
    return json.dumps(row, ensure_ascii=False, indent=2, sort_keys=True) if row else "—"


def signature(row):
    if not row:
        return None
    result = row.get("result")
    if row["step"] == "decision":
        report = decision_report(row)
        fields = ("decision", "gap", "received", "evidence_ids", *RECEIPT_CHECKS, "billed_minus_ordered")
        result = {k: report.get(k) for k in fields}
    return canonical([row["status"], row.get("error"), result])


def receipt_note(left, right):
    """Missing order or invoice amounts block reconciliation but leave valid receipts comparable."""
    if any(set(run[-2]["result"]["issues"]) - {"INVALID_ORDERED", "INVALID_BILLED"}
           for run in (left, right)):
        return ""

    def pages(run):
        return [[(r["id"], r["qty"]) for r in event["result"]["receipts"]]
                for event in run if event["step"] == "receipts"]

    a, b = pages(left), pages(right)
    if a == b:
        return ""
    if [sorted(page) for page in a] == [sorted(page) for page in b]:
        return "페이지 내 전표 순서만 변경"

    def inventory(pages):
        quantities = {}
        excluded = Counter()
        for page in pages:
            for key, qty in page:
                if key in quantities:
                    excluded[key] += 1
                quantities[key] = qty
        return quantities, excluded

    before, old_excluded = inventory(a)
    after, new_excluded = inventory(b)
    changes = [f"{key} {before[key]}→{after[key]}개" for key in sorted(before.keys() & after.keys())
               if before[key] != after[key]]
    repeats = [f"{key} {old_excluded[key]}→{new_excluded[key]}건"
               for key in sorted(old_excluded.keys() | new_excluded.keys())
               if old_excluded[key] != new_excluded[key]]
    notes = []
    if changes:
        notes.append("전표별 수량 변화 · " + " · ".join(changes))
    if repeats:
        notes.append("전표별 중복 제외 · " + " · ".join(repeats))
    return " | ".join(notes)


def _check_branch(left, right, left_change, change):
    """A shared parent requires the same observations up to the replacement."""
    seq = change["changed_seq"]
    parent_id = left_change["parent_run_id"] if left_change else left[0]["run_id"]
    if change["parent_run_id"] != parent_id:
        raise ReplayError(seq, "branch parent mismatch")
    for i in range(seq - 1):
        if left[i] != dict(right[i], run_id=left[i]["run_id"]):
            raise ReplayError(i + 1, "branch prefix mismatch")
    left_event = left[seq - 1]
    if left_event["input"] != right[seq - 1]["input"]:
        raise ReplayError(seq, "branch request mismatch")
    if not left_change and left_event.get("error") != "TIMEOUT":
        raise ReplayError(seq, "expected page-two timeout")


def compare(left, right):
    """Compare validated traces. Markers index aligned rows, not source events."""
    # Fresh replays get new IDs. Copies claiming one execution must agree before alignment.
    if left[0]["run_id"] == right[0]["run_id"]:
        for seq, (a, b) in enumerate(zip_longest(left, right), 1):
            if a != b:
                raise ReplayError(seq, "conflicting records for same run_id")

    left_result, right_result = left[-2]["result"], right[-2]["result"]
    l_id, r_id = left_result["case_id"], right_result["case_id"]
    change = _substitution(right)
    left_change = _substitution(left)
    if change:
        _check_branch(left, right, left_change, change)
    elif left_change:
        # Only suggest swapping files if doing so would give a valid comparison.
        _check_branch(right, left, None, left_change)
        raise ReplayError(left_change["changed_seq"],
                          "compare the original on the left and its branch on the right")
    # A verified branch binds executions even when the business case ID is missing.
    unknown_case = not change and (l_id is None or r_id is None)
    left_ids, right_ids = set(left_result["evidence_ids"]), set(right_result["evidence_ids"])
    different_ids = left_ids != right_ids
    # Align semantic stages when one run stopped paginating earlier.
    pairs = list(zip_longest(left[:-3], right[:-3])) + list(zip(left[-3:], right[-3:]))
    rows, observation, impact = [], None, None
    same_assumption = False
    for seq, (a, b) in enumerate(pairs, 1):
        event = a or b
        changed = signature(a) != signature(b)
        label = LABELS[event["step"]]
        if event["step"] == "receipts":
            label += f" {seq - 1}페이지"
        if event["kind"] == "rule":
            mode = "재계산"
            if changed and impact is None:
                impact = seq
        else:
            if change and "change" in b:
                # Equivalent responses can come from a copy, replay or separate branch.
                same_assumption = left_change is not None and not changed
                mode = "동일 가정" if same_assumption else "응답 대체"
            elif change:
                mode = "기록 재사용"
            elif unknown_case:
                mode = "사례 미확인"
            elif l_id == r_id:
                mode = "관측 차이" if changed else "동일 관측"
            else:
                mode = "독립 기록"
            if changed and observation is None:
                observation = seq
        rows.append(dict(seq=seq, left_seq=a and a["seq"], right_seq=b and b["seq"],
                         step=label, changed=changed, mode=mode,
                         left=summary(a, show_evidence=different_ids),
                         right=summary(b, show_evidence=different_ids),
                         left_raw=raw(a), right_raw=raw(b)))
    left_name, right_name = l_id or "ID 미상", r_id or "ID 미상"
    if unknown_case or same_assumption:
        left_label, right_label = f"왼쪽 기록 · {left_name}", f"오른쪽 기록 · {right_name}"
    elif left_change:
        left_label, right_label = f"{left_name} 가정 A", f"{right_name} 가정 B"
    else:
        left_label = f"{left_name} 원본 관측"
        role = "대체 가정" if change else ("비교 기록" if l_id == r_id else "대조군")
        right_label = f"{right_name} {role}"
    if same_assumption:
        title = "같은 가정 비교"
    elif different_ids and all(left_result[k] == right_result[k] for k in ("decision", "received", "gap")):
        title = "근거 전표 비교"
    elif change:
        title = "2페이지 응답 교체"
    elif len(left) != len(right):
        title = "조회 범위 대조"
    else:
        title = "중복 전표 대조" if left_result["duplicates"] != right_result["duplicates"] else "기록 비교"
    return dict(title=title, left_label=left_label, right_label=right_label, unknown_case=unknown_case,
                has_substitution=change is not None, receipt_note=receipt_note(left, right),
                left_only=sorted(left_ids - right_ids), right_only=sorted(right_ids - left_ids),
                left_issues=left_result["issues"], right_issues=right_result["issues"],
                left_decision=left_result["decision"], right_decision=right_result["decision"],
                first_observation=observation, first_impact=impact, rows=rows)


def evidence_note(comparison):
    case = "사례 ID가 불분명해 같은 사례인지 확인할 수 없습니다." if comparison["unknown_case"] else ""
    parts = []
    for label, key in (("왼쪽에만", "left_only"), ("오른쪽에만", "right_only")):
        if comparison[key]:
            parts.append(f"{label} {', '.join(comparison[key])}")
    ids = "근거 전표 차이 · " + " · ".join(parts) if parts else ""
    note = ""
    if comparison["first_observation"] is None:
        shared = set(comparison["left_issues"]) & set(comparison["right_issues"])
        fields = [name for code, name in (("INVALID_RECEIPT_ID", "ID"), ("INVALID_RECEIPT_QTY", "수량"))
                  if code in shared]
        if fields:
            note = (f"전표 {'·'.join(fields)} 값이 없거나 유효하지 않으면 null로 저장합니다. "
                    "기록만으로는 원래 입력을 구별할 수 없습니다.")
    return " | ".join(filter(None, (case, ids, comparison["receipt_note"], note)))


def source_position(row):
    left, right = row["left_seq"], row["right_seq"]
    if left == right:
        return f"#{left}"
    a = f"#{left}" if left is not None else "—"
    b = f"#{right}" if right is not None else "—"
    return f"왼쪽 {a} · 오른쪽 {b}"


def as_text(comparison):
    lines = [f'{comparison["left_label"]}  →  {comparison["right_label"]}']
    for row in comparison["rows"]:
        marker = "*" if row["changed"] else " "
        lines.append(f'{marker} {source_position(row)} {row["step"]} [{row["mode"]}]  '
                     f'{row["left"]}  →  {row["right"]}')
    for name, key in (("첫 관측 차이", "first_observation"), ("첫 업무 영향", "first_impact")):
        seq = comparison[key]
        position = source_position(comparison["rows"][seq - 1]) if seq else "없음"
        lines.append(f"{name} {position}")
    a, b = comparison["left_issues"], comparison["right_issues"]
    if a != b:
        lines.append(f'미확정 사유 {", ".join(a) or "없음"} → {", ".join(b) or "없음"}')
    if note := evidence_note(comparison):
        lines.append(note)
    lines.append(f'최종 {comparison["left_decision"]} → {comparison["right_decision"]}')
    return "\n".join(lines)
