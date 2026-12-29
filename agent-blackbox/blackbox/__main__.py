"""Local commands. No credentials, HTTP client or business connector."""

import argparse
import os
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

from .compare import as_text, compare, run_report
from .demo import EXAMPLES, demo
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
def staged_output(target, events):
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
        # Same filesystem as target. link() fails if the destination already exists.
        os.link(pending, target)


def execute(args):
    if args.cmd == "record":
        if args.input:
            case = parse(args.input.read_bytes())
        else:
            cases = parse((EXAMPLES / "cases.json").read_bytes())
            case = next((c for c in cases if c["case_id"] == args.case), None)
        events = record(case)
    else:
        before = args.source.read_bytes()
        if args.cmd == "diff":
            return as_text(compare(load(before), load(args.other.read_bytes())))
        if args.cmd == "branch":
            events = branch(before, args.response)
        else:
            events = replay(before)
    report = canonical(run_report(events))
    with staged_output(args.out, events):
        if args.cmd != "record" and args.source.read_bytes() != before:
            raise ReplayError(1, "source bytes changed")
    return report


def main(argv=None):
    args = args_for(argv)
    try:
        with offline() as guard:
            output = demo(args.out, guard) if args.cmd == "demo" else execute(args)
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
