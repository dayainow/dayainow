"""One deterministic workflow. Only observations cross the replay boundary."""

import json
import re
import stat
import uuid
from pathlib import Path

from .offline import prepare_review
from .rules import evaluate, is_quantity, safe_id

VERSION = 1
DOCUMENT = {"po": "PO-17", "invoice": "INV-17", "item": "A"}
RECEIPT_CHECKS = ("conflict_ids", "invalid_qty_ids")


class ReplayError(ValueError):
    def __init__(self, seq, reason):
        self.seq = seq
        self.reason = reason
        super().__init__(f"REPLAY_UNAVAILABLE #{seq} {reason}")


def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, allow_nan=False,
                      separators=(",", ":"))


class _DuplicateKey(ValueError):
    """Distinguish repeated fields without including untrusted keys in diagnostics."""


def _unique(pairs):
    data = dict(pairs)
    if len(data) != len(pairs):
        raise _DuplicateKey
    return data


def parse(raw, seq=1):
    try:
        data = json.loads(raw, object_pairs_hook=_unique)
        canonical(data)  # Also reject non-finite numbers.
        return data
    except _DuplicateKey:
        raise ReplayError(seq, "invalid JSON (duplicate key)") from None
    except (ValueError, RecursionError, TypeError):
        raise ReplayError(seq, "invalid JSON") from None


def quantity(value):
    return value if is_quantity(value) else None


def check_receipt(raw, request, seq):
    # Check both the page and each row before normalization drops optional fields.
    if raw.get("error") is not None or raw.get("status", "ok") != "ok":
        raise ReplayError(seq, "invalid receipt outcome")
    for field, expected in request.items():
        if field in raw and raw[field] != expected:
            raise ReplayError(seq, f"receipt {field} mismatch")


def clean_receipts(entries, request, seq):
    if not isinstance(entries, list):
        return None
    rows = []
    for row in entries:
        if not isinstance(row, dict):
            rows.append(None)
            continue
        check_receipt(row, request, seq)
        rows.append({"id": safe_id(row.get("id")), "qty": quantity(row.get("qty"))})
    return rows


def page(raw, request, seq, *, default_cursor=None):
    check_receipt(raw, request, seq)
    complete = raw.get("complete")
    # An explicit null ends pagination. Only a fixture can supply an omitted cursor.
    cursor = raw.get("next_cursor", default_cursor if complete is False else None)
    if (cursor is not None) != (complete is False):
        raise ReplayError(seq, "inconsistent page boundary")
    if cursor is not None and safe_id(cursor) is None:
        raise ReplayError(seq, "invalid next_cursor")
    return {"receipts": clean_receipts(raw.get("receipts"), request, seq),
            "next_cursor": cursor,
            "complete": complete if type(complete) is bool else None}


def require_complete_replacement(result, seq):
    # A substitution ends pagination, both when created and when replayed.
    if result["complete"] is not True:
        raise ReplayError(seq, "replacement page requires complete=true")


def invoice(raw):
    return {key: quantity(raw.get(key)) for key in ("ordered", "billed")}


class Fixture:
    """The only recording adapter. Incomplete input simulates a page-two timeout."""

    def __init__(self, case):
        # The fixture's own case ID defines the request for both pages.
        self.case = case.copy()
        self.case_id = safe_id(self.case.pop("case_id", None))

    def read(self, step, request, seq):
        if step == "invoice":
            return {"result": invoice(self.case)}
        if request["cursor"] is None:
            return {"result": page(self.case, request, seq, default_cursor="P2")}
        raise TimeoutError


def _matches(seq, actual, required):
    for key, value in required.items():
        if key not in actual or canonical(actual[key]) != canonical(value):
            # Name only fields from the local schema. Stored keys and values
            # may contain untrusted text and must never appear in diagnostics.
            draft_input = key == "input" and required.get("step") == "draft"
            stored = actual.get(key)
            if (key == "result" or draft_input) and isinstance(value, dict) and isinstance(stored, dict):
                for field, expected in value.items():
                    if field not in stored or canonical(stored[field]) != canonical(expected):
                        raise ReplayError(seq, f"{key}.{field} mismatch")
            raise ReplayError(seq, f"{key} mismatch")


class Tape:
    """Consume events in order, verifying each request before returning any bytes."""

    def __init__(self, raw):
        # A bare CR is JSON whitespace. Only LF separates events, including in CRLF.
        self.lines = raw.split("\n" if isinstance(raw, str) else b"\n")
        if not self.lines[-1]:
            self.lines.pop()  # Permit one final newline without hiding blank rows.
        first = self.at(1)
        self.run_id = first.get("run_id")
        self.case_id = safe_id(first.get("input", {}).get("case_id"))
        if not valid_run(self.run_id):
            raise ReplayError(1, "invalid run_id")

    def at(self, seq):
        if seq > len(self.lines):
            raise ReplayError(seq, "missing event")
        event = parse(self.lines[seq - 1], seq)
        if not isinstance(event, dict) or not isinstance(event.get("input"), dict):
            raise ReplayError(seq, "invalid event")
        return event

    def check(self, header):
        seq = header["seq"]
        original = self.at(seq)
        _matches(seq, original, {**header, "run_id": self.run_id})
        if "result" in original and "error" in original:
            raise ReplayError(seq, "both result and error")
        return original

    def read(self, step, request, seq):
        event = self.at(seq)
        if step == "receipts" and request["cursor"] and event.get("error") == "TIMEOUT":
            return {"error": "TIMEOUT"}
        data = event.get("result")
        if not isinstance(data, dict):
            raise ReplayError(seq, "invalid tool response")
        if step == "invoice":
            return {"result": invoice(data)}
        # In v1 the fixture always times out on continuation. A successful
        # response to that request can only have come from a substitution.
        if request["cursor"] is not None and "change" not in event:
            raise ReplayError(seq, "missing branch metadata")
        return {"result": page(data, request, seq)}


def valid_run(value):
    return isinstance(value, str) and re.fullmatch("[0-9a-f]{32}", value)


def review_request(result):
    request = {"decision": result["decision"]}
    if result["decision"] == "NEEDS_DATA":
        sources = {
            "case_id": {"INVALID_CASE_ID"},
            "ordered": {"INVALID_ORDERED"},
            "billed": {"INVALID_BILLED"},
            "receipts": {"INVALID_RECEIPTS", "INVALID_RECEIPT_ID", "INCOMPLETE_QUERY", "INVALID_COMPLETE"},
        }
        issues = set(result["issues"])
        targets = [name for name, codes in sources.items() if codes & issues]
        # A bad quantity either has a known receipt to check or an invalid ID
        # that still requires looking up the receipts. Both can occur together.
        checks = {key: list(result[key]) for key in RECEIPT_CHECKS if result.get(key)}
        request.update(checks)
        if targets and (targets != ["receipts"] or checks):
            request["targets"] = targets
    return request


def draft(request):
    details = {key: list(request[key]) for key in ("targets", *RECEIPT_CHECKS) if key in request}
    if details:
        action = "REVIEW_CONFLICTS" if "conflict_ids" in details else "VERIFY_FIELDS"
        return dict(prepare_review(action), **details)
    actions = {"NEEDS_DATA": "VERIFY_RECEIPTS", "HOLD": "REVIEW_QUANTITIES",
               "MATCHED": "NO_REVIEW"}
    return prepare_review(actions[request["decision"]])


def provenance(parent_id):
    return {"parent_run_id": parent_id, "changed_seq": 3,
            "reason": "TEST_COMPLETED_SECOND_PAGE"}


def run(source, replacement=None):
    """Assign an identity distinct from the input recording and its branch parent."""
    run_id = uuid.uuid4().hex
    events = _build_events(source, run_id, replacement)
    if isinstance(source, Tape):
        previous_ids = {source.run_id}
        previous_ids.update(row["change"]["parent_run_id"] for row in events if "change" in row)
        if run_id in previous_ids:
            raise ReplayError(1, "reused run_id")
    return events


def _build_events(source, run_id, replacement=None):
    """Rebuild all derived steps even when a saved decision is present."""
    events = []
    tape = source if isinstance(source, Tape) else None

    def emit(step, tool, request, computed=None):
        seq = len(events) + 1
        header = {"version": VERSION, "seq": seq, "step": step, "tool": tool,
                  "input": request, "kind": "rule" if computed is not None else "fixture"}
        # Derived steps after a substitution are new computations. Any subsequent
        # tool request still needs a matching registered response.
        derive_new = replacement is not None and seq > 3 and computed is not None
        saved = tape.check(header) if tape and not derive_new else None
        if computed is None:
            try:
                body = source.read(step, request, seq)
            except TimeoutError:
                body = {"error": "TIMEOUT"}
        else:
            body = {"result": computed}
        if saved and "change" in saved:
            meta = saved["change"]
            parent = meta.get("parent_run_id") if isinstance(meta, dict) else None
            if (seq != 3 or step != "receipts" or not valid_run(parent)
                    or parent == tape.run_id or "result" not in body):
                raise ReplayError(seq, "invalid branch metadata")
            require_complete_replacement(body["result"], seq)
            body["change"] = provenance(parent)
        event = {**header, **body, "status": "error" if "error" in body else "ok"}
        if saved is not None:
            _matches(seq, saved, event)
            if set(saved) != set(event) | {"run_id"}:
                raise ReplayError(seq, "unexpected event fields")
        if replacement is not None and seq == 3:
            if step != "receipts" or body.get("error") != "TIMEOUT":
                raise ReplayError(seq, "expected page-two timeout")
            body = {"result": replacement, "change": provenance(tape.run_id)}
            event = {**header, **body, "status": "ok"}
        events.append(dict(event, run_id=run_id))
        return body.get("result")

    base = {"case_id": source.case_id, **DOCUMENT}
    amounts = emit("invoice", "read_invoice", base)
    entries = []
    cursor = None
    while True:
        response = emit("receipts", "list_receipts", {**base, "cursor": cursor})
        if response is None:
            complete = False
            break
        if response["receipts"] is None:
            # Keep the invalid-page marker for validation alongside all valid
            # observations. An explicitly empty list contributes no marker.
            entries.append(None)
        else:
            entries.extend(response["receipts"])
        complete = response["complete"]
        cursor = response["next_cursor"]
        if cursor is None:
            break

    case = dict(amounts, case_id=source.case_id, receipts=entries, complete=complete)
    result = evaluate(case)
    check = {key: result[key] for key in ("complete", "observed", "duplicates", "issues")}
    emit("completeness", "validate", {"receipt_events": len(events) - 1}, check)
    emit("decision", "reconcile", amounts, result)
    request = review_request(result)
    emit("draft", "prepare_review", request, draft(request))
    if tape and len(tape.lines) > len(events):
        raise ReplayError(len(events) + 1, "trailing event")
    return events


def record(case):
    if not isinstance(case, dict):
        raise ReplayError(1, "invalid case")
    return run(Fixture(case))


def replay(raw):
    return run(Tape(raw))


def load(raw):
    """Validate all rows before using the original run identity in a comparison."""
    tape = Tape(raw)
    return _build_events(tape, tape.run_id)


def branch(raw, response, *, read_file=None):
    """Validate the whole recording before opening an optional replacement file."""
    original = load(raw)
    if original[2].get("error") != "TIMEOUT" or original[2]["step"] != "receipts":
        raise ReplayError(3, "expected page-two timeout")
    if isinstance(response, Path):
        try:
            data = response.read_bytes() if read_file is None else read_file(response)
            response = parse(data, 3)
        except OSError:
            raise ReplayError(3, "cannot read replacement") from None
    if not isinstance(response, dict):
        raise ReplayError(3, "invalid replacement")
    change = page(response, original[2]["input"], 3)
    require_complete_replacement(change, 3)
    return run(Tape(raw), replacement=change)


def encode(events):
    return "".join(canonical(row) + "\n" for row in events).encode("utf-8")


def save(path, data):
    """Never open an existing trace for writing, including hard links and symlinks."""
    with Path(path).open("xb") as stream:
        stream.write(data)


def verify_staged(folder, artifacts):
    """Check the complete set of independent files against the bytes we intended to save."""
    if folder.is_symlink() or set(folder.iterdir()) != set(artifacts):
        raise RuntimeError("verification failed: staged file list")
    for path, data in artifacts.items():
        info = path.lstat()
        if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1
                or info.st_size != len(data) or path.read_bytes() != data):
            raise RuntimeError(f"verification failed: staged file {path.name}")
