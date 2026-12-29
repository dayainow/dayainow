"""Local commands. No credentials, HTTP client or business connector."""

import argparse
import os
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

from .compare import as_text, compare, run_report
from .demo import EXAMPLES, demo, named_cases
from .engine import (ReplayError, branch, canonical, encode, load, parse, record,
                     replay, save, verify_staged)
from .offline import offline


def args_for(argv):
    parser = argparse.ArgumentParser(prog="python3 -m blackbox")
    sub = parser.add_subparsers(dest="cmd", required=True)
    show = sub.add_parser("demo", help="run all checks and save the comparison")
    show.add_argument("--out", type=Path, help="a new directory, defaults to runs/<id>")
    create = sub.add_parser("record", help="record a synthetic case")
    group = create.add_mutually_exclusive_group(required=True)
    group.add_argument("case", nargs="?")
    group.add_argument("--input", type=Path)
    create.add_argument("--out", type=Path, required=True)
    play = sub.add_parser("replay", help="verify and recompute a recording")
    play.add_argument("source", type=Path)
    play.add_argument("--out", type=Path)
    fork = sub.add_parser("branch", help="replace only the page-two timeout")
    fork.add_argument("source", type=Path)
    fork.add_argument("--response", type=Path, default=EXAMPLES / "page-2.json")
    fork.add_argument("--out", type=Path, required=True)
    diff = sub.add_parser("diff", help="compare two verified traces")
    diff.add_argument("source", type=Path)
    diff.add_argument("other", type=Path)
    return parser.parse_args(argv)


@contextmanager
def staged_output(target, events, guard):
    """Expose a complete trace only after all checks pass, without overwriting a competing file."""
    if target is None:
        yield
        return
    with tempfile.TemporaryDirectory(dir=target.parent, prefix=".blackbox-") as folder:
        pending = Path(folder) / "trace.jsonl"
        data = encode(events)
        save(pending, data)
        yield
        verify_staged(pending.parent, {pending: data})
        guard.verify()
        # Same filesystem as target. link() fails if the destination already exists.
        os.link(pending, target)


def verify_inputs(inputs):
    """Check each read separately, even when both arguments name the same path."""
    for path, original, seq, label in inputs:
        try:
            current = path.read_bytes()
        except OSError:
            raise ReplayError(seq, f"cannot reread {label}") from None
        if current != original:
            raise ReplayError(seq, f"{label} bytes changed")


def execute(args, guard):
    inputs = []

    def read_input(path, seq, label):
        data = path.read_bytes()
        inputs.append((path, data, seq, label))
        return data

    if args.cmd == "diff":
        left = load(read_input(args.source, 1, "left trace"))
        right = load(read_input(args.other, 1, "right trace"))
        report = as_text(compare(left, right))
        verify_inputs(inputs)
        return report

    if args.cmd == "record":
        if args.input:
            case = parse(read_input(args.input, 1, "case"))
        else:
            cases = named_cases(read_input(EXAMPLES / "cases.json", 1, "case"), only=args.case)
            case = cases[args.case]
        events = record(case)
    else:
        before = read_input(args.source, 1, "source")
        if args.cmd == "branch":
            # Delay the first read until branch has verified the entire source.
            events = branch(before, args.response,
                            read_file=lambda path: read_input(path, 3, "replacement"))
        else:
            events = replay(before)
    report = canonical(run_report(events))
    with staged_output(args.out, events, guard):
        verify_inputs(inputs)
    return report


def main(argv=None):
    args = args_for(argv)
    try:
        with offline() as guard:
            output = demo(args.out, guard) if args.cmd == "demo" else execute(args, guard)
        guard.verify()
    except (ReplayError, RuntimeError) as exc:
        print(exc, file=sys.stderr)
        return 2
    except FileExistsError:
        print("Output exists. Choose a new path.", file=sys.stderr)
        return 2
    except OSError:
        print("Cannot read or write the requested local path.", file=sys.stderr)
        return 2
    print(output)
    print(f"external_calls={guard.external_calls} business_writes={guard.business_writes}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
