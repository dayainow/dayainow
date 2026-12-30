"""Pure, per-case reconciliation rules for synthetic purchase records."""

import re
from typing import Optional


def safe_id(value: object) -> Optional[str]:
    """Accept only the synthetic identifier format, never an arbitrary label."""
    if isinstance(value, str) and re.fullmatch(r"[A-Z][A-Z0-9-]{0,31}", value):
        return value
    return None


def is_quantity(value: object) -> bool:
    # JSON booleans must not silently become 0 or 1.
    return type(value) is int and value >= 0


def evaluate(case: dict) -> dict:
    """Count equal receipts once and withhold final totals if any evidence is missing."""
    issues = set()
    evidence = set()
    conflicts = set()
    invalid_qty_ids = set()
    seen = set()
    quantities = {}
    duplicates = 0
    receipts = case.get("receipts")
    if not isinstance(receipts, list):
        issues.add("INVALID_RECEIPTS")
        receipts = []

    for entry in receipts:
        if not isinstance(entry, dict):
            issues.add("INVALID_RECEIPTS")
            continue
        receipt_id = safe_id(entry.get("id"))
        qty = entry.get("qty")
        if receipt_id is None:
            issues.add("INVALID_RECEIPT_ID")
        else:
            evidence.add(receipt_id)
        if not is_quantity(qty):
            issues.add("INVALID_RECEIPT_QTY")
            if receipt_id is not None:
                invalid_qty_ids.add(receipt_id)
            continue
        if receipt_id is None:
            continue
        if (receipt_id, qty) in seen:
            duplicates += 1
        seen.add((receipt_id, qty))
        if quantities.setdefault(receipt_id, qty) != qty:
            conflicts.add(receipt_id)
            issues.add("CONFLICTING_RECEIPT")

    # A timeout leaves a useful subtotal. A corrupt receipt makes even that ambiguous.
    observed = None if issues else sum(quantities.values())
    case_id = safe_id(case.get("case_id"))
    if case_id is None:
        issues.add("INVALID_CASE_ID")
    for field in ("ordered", "billed"):
        if not is_quantity(case.get(field)):
            issues.add("INVALID_" + field.upper())
    if case.get("complete") is False:
        issues.add("INCOMPLETE_QUERY")
    elif case.get("complete") is not True:
        issues.add("INVALID_COMPLETE")

    if issues:
        decision = "NEEDS_DATA"
        received = gap = None
    else:
        received = observed
        gap = case["billed"] - received
        decision = "MATCHED" if case["ordered"] == case["billed"] == received else "HOLD"
    return {
        "case_id": case_id,
        "decision": decision,
        "received": received,
        "gap": gap,
        "evidence_ids": sorted(evidence),
        **({"conflict_ids": sorted(conflicts)} if conflicts else {}),
        **({"invalid_qty_ids": sorted(invalid_qty_ids)} if invalid_qty_ids else {}),
        "observed": observed,
        "duplicates": duplicates,
        "complete": not issues,
        "issues": sorted(issues),
    }
