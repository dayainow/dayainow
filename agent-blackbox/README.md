# Agent Blackbox

An invoice lists 100 units. The receipt tool returns 80 and times out on page two. Can we tell whether 20 units are missing? Replay the failure, replace only the failed response, then trace the first change in the decision.

```sh
python3 -B -m blackbox demo
```

Python 3.9+ with the standard library. Run from this directory. No installation, API key or server is needed. Open the printed `compare.html` locally. Each run gets its own directory under `runs/`.

```text
첫 관측 차이 #3
첫 업무 영향 #4
최종 NEEDS_DATA → MATCHED
```

**Scope** — Four synthetic cases, deterministic rules and a simulated timeout. A successful branch cannot establish whether anything was delivered. There is no model invocation or live system access.

[Saved comparison](evidence/compare.html) · [Terminal output](evidence/report.txt) · [Measurements](evidence/metrics.json) · [한국어 90초 시연과 실습](LAB.ko.md)

## 한국어 빠른 시작

`python3 -B -m blackbox demo`를 실행하고 출력된 HTML 파일을 엽니다. ‘입고 2페이지’ 행을 펼치면 시간 초과와 가정 응답을 비교할 수 있습니다. ‘중복 전표 대조’에서는 같은 HOLD 판정에 이른 두 경로를, ‘근거 전표 비교’에서는 100개가 일치해도 판정에 쓰인 전표가 달라지는 사례를 확인하세요. [5가지 대체 응답 실험](evidence/sensitivity.md)도 함께 생성됩니다.

## Reproduce and inspect

The demo builds 14 files in a temporary directory next to the chosen output. Before moving it into place, the demo checks the filenames, rejects links and compares each file with the bytes it intended to write. [Failure tests](tests/test_integrity.py) cover interrupted writes and later changes, including a replayable branch that contradicts the report. This check cannot detect changes after the final read. A forced process termination or power loss can leave temporary files or an empty reserved directory.

Run all tests, including the [saved evidence checks](tests/test_evidence.py). The tests record each current fixture again and compare every event with the saved original and replay. Event comparisons ignore generated run IDs and JSON key order. A separate check requires distinct IDs for all ten demo traces, including the two branches. A message such as `S2 fixture mismatch at #2` identifies the first event that differs, even when the final totals match.

The tests also run a fresh offline demo and compare the saved `report.txt` and `metrics.json` line by line, including line endings. These files have no generated run IDs. A mismatch identifies the file and the first differing line.

```sh
python3 -B -m unittest discover -s tests -v
```

For the individual commands, use fresh output filenames. `record`, `replay` and `branch` stage JSONL in the output directory. Each command checks that the temporary file is a regular file with a single link and exactly matches the bytes it generated. A hard link then gives the file its requested name without replacing an existing file. The output filesystem must support hard links.

```sh
python3 -B -m blackbox record S4 --out original.jsonl
python3 -B -m blackbox replay original.jsonl --out replay.jsonl
python3 -B -m blackbox diff original.jsonl replay.jsonl
python3 -B -m blackbox branch original.jsonl --response examples/page-2.json --out branch.jsonl
python3 -B -m blackbox diff original.jsonl branch.jsonl
python3 -B -m blackbox diff evidence/S1.jsonl evidence/S3.jsonl
```

The JSON printed by `branch` and by `replay` of a branch includes `"hypothetical":true` and `"changed_seq":3`. These fields come from the verified substitution history. They leave the stored decision unchanged. A result without this marker still describes a synthetic fixture.

If `diff` reports `#3 branch parent mismatch`, match the branch's `change.parent_run_id` in row 3 to the original's `run_id`. A file copy keeps that ID. Replaying the original creates a new ID, while replaying the branch preserves its link to the original. Put the matching original on the left.

When you run `record S4`, [cases.json](examples/cases.json) must contain exactly one entry for S4. The command rejects a missing or repeated ID before saving a trace. The demo checks all four case IDs against the expected results before writing any evidence. It also verifies that each case records 100 units ordered and 100 billed at step 1. For the S4 walkthrough it checks 80 units on G1 and 20 units on G2 or G3 separately. Other splits can produce the same total. Use `record --input` and `branch` to explore them.

For a new synthetic fixture, use `record --input` with one object in the shape of a case entry. Quantities must be nonnegative JSON integers. For example, `20` is valid. The recorder stores `20.0`, `2e1`, `"20"` and missing quantities as `null`. A comparison of identical records cannot recover those distinctions. Synthetic IDs must match `[A-Z][A-Z0-9-]{0,31}`. Never put production identifiers or secrets into these fields. Unknown input fields are dropped.

Repeated keys within a JSON object stop processing with `invalid JSON (duplicate key)`, even when both values agree. Two separate receipts with the same ID reach the business rules. Equal quantities count once, and conflicting quantities require review.

Use a JSON boolean for `complete`. With no cursor, a missing flag, a number or a string such as `"false"` leaves completion unknown. The recorder keeps the observed quantity and withholds the final total. Creating or replaying a replacement page requires `complete: true`.

For `complete: false`, the recorder uses the supplied synthetic `next_cursor` ID and simulates a timeout on the next request. Omitting `next_cursor` defaults to `P2`. An explicit `null` means there is no next page, so it conflicts with `complete: false`. A completed page must omit `next_cursor` or set it to `null`. Replay always checks the recorded cursor against the next request.

The fixture sets the case ID. A receipt page or an individual receipt can repeat any of the request fields (`case_id`, `po`, `invoice`, `item`, `cursor`). Each supplied value must match the request, including the cursor for the **current** page. For instance, adding `"item": "B"` to G2 in [the replacement](examples/page-2.json) stops the branch at #3 before counting its 20 units toward item A. Omitted fields remain valid and provide no independent evidence of origin.

On both pages and individual receipts, an optional `status` must be `"ok"` and an optional `error` must be `null`. A saved JSONL event may contain only one of `result` and `error`. Replay cannot recover fields discarded by an older recorder.

| Case | Observations | Confirmed units | Billed − confirmed | Decision |
| --- | --- | ---: | ---: | --- |
| S1 | G1 × 80, complete | 80 | 20 | HOLD |
| S2 | G1 × 80, G2 × 20, complete | 100 | 0 | MATCHED |
| S3 | G1 × 80 twice, complete | 80 | 20 | HOLD |
| S4 | G1 × 80, page two timed out | null | null | NEEDS_DATA |

A missing field, incomplete query or conflicting quantities for one ID takes precedence. Equal duplicates count once. A match requires ordered, billed and received quantities all to agree. [Expected results](examples/expected.json) live outside the decision function.

The [comparison](evidence/report.txt) shows quantity changes and excluded copies per receipt ID across all pages. If only the order or invoice quantity is missing, you can still compare the receipts while the final total and gap remain unknown. The summary requires an identified case and a complete, conflict-free set of valid receipts on each side.

A zero `gap` means the invoice and confirmed receipts agree. If the invoice differs from the order, the CLI also reports `billed_minus_ordered` on a complete `HOLD`. A positive value means the invoice lists more units than the order. The comparison derives this difference from verified inputs, so existing recordings need no changes.

An empty final list (`"receipts": []`) confirms there were no more receipts. A missing list leaves the total unknown. In either case, [the replay tests](tests/test_branch.py) verify that the other page's receipt IDs and duplicate counts survive.

If the case ID, ordered quantity or billed quantity is missing, the unsent draft [names the affected fields](tests/test_record.py). It includes receipts only when receipt evidence also needs attention. Older traces that requested only receipts in these cases stop at the draft input check.

The [decision and unsent draft](tests/test_branch.py) name receipts with conflicting quantities in `conflict_ids` and those with missing or invalid quantities in `invalid_qty_ids`. An unusable receipt ID triggers a general receipt check. Completing a timed-out query clears the retry request only if no other reason for it remains. Replaying an older trace that lacks required receipt IDs stops at the decision check.

## Where trust ends

- Store one JSON object per line. LF and CRLF both work, and the final newline is optional. A bare CR between events leaves two objects on one line. Replay, branching and comparison reject that line.
- Each JSONL row binds a schema version, run, sequence, step, tool, normalized request and outcome. Replay verifies requests in order, reuses recorded observations and recomputes validation, reconciliation and the unsent draft. A mismatch exits with code 2 at the first failing sequence. Diagnostics can identify expected result fields and draft input fields, such as `input.conflict_ids`, without printing unknown keys or stored values. Run IDs change on replay.
- A branch verifies the entire source before opening the replacement file. A missing or malformed replacement cannot mask a faulty original. The third row records the parent run, reason and substitute response. The v1 fixture always times out on page two, so a successful second page must carry its `change` history. Removing that field stops replay and comparison at #3. A comparison also checks the parent and unchanged prefix.
- Before returning results, each command rereads the files it used. `diff` checks both reads even when the paths are identical. After staging all 14 outputs, `demo` checks the cases, expected results, two replacement pages and four historical traces. [Failure tests](tests/test_integrity.py) show that even a whitespace change stops output. Byte comparisons cannot detect changes after a file’s final read or changes reversed between reads.
- The saved demo verified 4/4 ordinary recordings. Seven deliberately damaged inputs were rejected separately. The two saved branches and five sensitivity runs are outside that denominator. See [the measured outcomes](evidence/metrics.json). These counts describe the fixtures only.
- [Four historical traces](examples/legacy) came from an earlier recorder (`104fd48`) that lost evidence when a page lacked a receipt list. Replay accepts the empty page and stops at the first inconsistency in each of the other three traces. The demo separately checks the original 100 units ordered and billed, both pages and the saved rule outputs through the unsent draft. This catches a changed order even if the verdict stays the same, and an altered draft even if replay stops earlier. The demo needs no Git history.
- A Python audit hook blocks socket events and the review adapter blocks attempted sends. Each active `offline()` scope counts every attempt in the process once, including attempts in worker threads and nested scopes. Overlapping scopes share observations, so their counts cannot be added together. The CLI checks both counters before publishing files and again before printing results. A [blocked attempt](tests/test_integrity.py) still fails the command if an adapter catches the exception. Native code, other processes and unrecorded system state are outside the experiment.
- Two traces with the same run ID must describe the same execution. `diff` checks their normalized events in order and stops at the first conflict. A new replay or branch cannot reuse the source ID or the recorded branch parent ID. The demo checks uniqueness within its own output directory. It cannot establish uniqueness across independent runs or authenticate a consistently rewritten history.
- A future model integration would need separate modes for replaying saved output and sampling a new output. Only the former can reuse the observed response.

## 90-second walkthrough

| Time | Show | Explain |
| --- | --- | --- |
| 0–15s | [S4](evidence/S4.jsonl) | Why seeing 80 units leaves the final gap unknown. |
| 15–60s | Run the demo and expand rows 3–5. Switch to the evidence comparison. | Replacing the timeout changes completeness at #4 and the verdict at #5. Replacing G2 with G3 instead keeps both branches at MATCHED but changes which receipt supports that verdict. |
| 60–80s | Expand the historical checks below the comparison. | Four ordinary replays succeeded. Three older traces still said NEEDS_DATA but lost duplicate counts at #4 or evidence IDs at #5. |
| 80–90s | [Sensitivity](evidence/sensitivity.md) | A substitute page tests a rule. Actual delivery remains unknown. |

**Interview choice** — Why save the requests as well as the responses? A queue keyed only by call position would happily return the result for an old cursor. Matching the tool, position and normalized input lets the investigator stop at the first unsupported assumption. The trade-off is deliberate refusal when there is no recorded response for the new request.
