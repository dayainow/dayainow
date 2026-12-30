# Agent Blackbox

**An invoice lists 100 units. The first page shows 80. Page two times out. Should the agent flag a shortage?**

No. The agent has seen 80 units, but the final count is unknown. Agent Blackbox is an offline debugger for tool calls. It records a run, replays the failure and lets you replace one response to see which decision changes.

**Python 3.9+ · Standard library only · No API key or server.** Run from the directory containing `blackbox/`. In DayAINow, check out `ax/agent-blackbox` and enter `agent-blackbox/` first.

```sh
python3 -B -m blackbox demo
```

Open the printed `runs/<id>/compare.html` path locally. This excerpt from the [Korean terminal report](evidence/report.txt) shows the first changed response at #3 and its first effect on a rule at #4.

```text
첫 관측 차이 #3
첫 업무 영향 #4
미확정 사유 INCOMPLETE_QUERY → 없음
근거 전표 차이 · 오른쪽에만 G2
최종 NEEDS_DATA → MATCHED
```

**[Verified offline](evidence/metrics.json)** · 4/4 ordinary replays · 7/7 damaged traces rejected · 0 observed external calls or business write attempts

The demo uses synthetic data, a simulated timeout and deterministic rules. It cannot establish whether goods arrived or how a live model would respond.

[90-second walkthrough](#90-second-walkthrough) · [한국어 시연과 실습](LAB.ko.md) · [Run the tests](#verification) · [Saved HTML for local viewing](evidence/compare.html)

## 한국어 빠른 시작

청구량 100개 중 80개만 보이면 **조회가 끝났는지** 먼저 확인합니다. 80개로 조회가 끝난 S1은 20개 부족으로 수량 검토를 요청합니다. 다음 페이지에서 시간 초과가 난 S4는 입고량과 차이를 미확정으로 두고 재조회를 요청합니다.

위 명령을 실행한 뒤 출력된 HTML 파일에서 **2페이지 응답 교체**를 선택하세요. 3번부터 6번까지 열면 응답 하나가 완전성 검사, 판정, 검토 초안에 차례로 미치는 영향을 볼 수 있습니다. 실행 환경이 없다면 [비교 결과](evidence/report.txt)와 [한국어 90초 면접 시연](LAB.ko.md)을 함께 보세요.

## One changed response, six events

The [original S4 run](evidence/S4.jsonl) and its [replay](evidence/S4.replay.jsonl) agree on all six steps. The [branch](evidence/S4.branch.jsonl) asks what would happen if the same page request returned one more receipt, G2, for 20 units.

| Event | Original observation or result | Hypothetical branch | How it runs |
| --- | --- | --- | --- |
| 1 · Order and invoice | 100 ordered, 100 billed | Same | Reuse |
| 2 · First page | G1 × 80, next page P2 | Same | Reuse |
| **3 · Second page** | **Timeout on P2** | **G2 × 20, query complete** | Replace |
| **4 · Completeness** | **Incomplete, 80 observed** | **Complete, 100 observed** | Recompute |
| 5 · Decision | `NEEDS_DATA`, gap unknown | `MATCHED`, gap 0 | Recompute |
| 6 · Unsent draft | Request another lookup | No review needed | Recompute |

**Why two change markers?** Event 3 is the first different tool response. Event 4 is the first rule whose result changes. The verdict follows at event 5. The original file stays byte-for-byte identical.

### Why the receipt ID matters as much as the quantity

The first page always contains G1 × 80. Only the second page varies in this [five-way comparison](evidence/sensitivity.md).

| Second page | Confirmed units | Billed − confirmed | Decision | Reason |
| --- | ---: | ---: | --- | --- |
| G2 × 19 | 99 | +1 | `HOLD` | One unit short |
| G2 × 20 | 100 | 0 | `MATCHED` | Both receipts count |
| G2 × 21 | 101 | −1 | `HOLD` | One unit over |
| G1 × 80 | 80 | +20 | `HOLD` | The same receipt appeared twice |
| G1 × 20 | `null` | `null` | `NEEDS_DATA` | G1 has two conflicting quantities |

In the last row, adding 80 and 20 would make the invoice balance. The draft asks someone to check G1 instead. [See the conflict input](examples/conflict.json) and [the rule that handles it](blackbox/rules.py).

## 90-second walkthrough

| Time | Show | What to explain |
| --- | --- | --- |
| 0–15s | [Original S4](evidence/S4.jsonl) | “We saw 80 units. A timeout prevents us from confirming a shortage.” |
| 15–60s | Open **2페이지 응답 교체**, rows 3–6, then **중복 전표 대조** | “One replacement lets the workflow confirm 100. Reading G1 twice still gives 80. Both paths show why receipt identity matters.” |
| 60–80s | [Replay results](evidence/metrics.json) and the cursor check | “All four original cases replayed. Seven damaged copies stopped where expected. We checked the request as well as the call order.” |
| 80–90s | [Two possible second pages](evidence/report.txt) under `S4 가정 A` and `S4 가정 B` | “Both give a match. They cite different receipts. Neither proves delivery.” |

**Design choice — when is a recorded response safe to reuse?** Matching calls by position alone would let a request for page P9 consume the response recorded for P2. The [replay engine](blackbox/engine.py) checks the sequence, tool and normalized request together. Changing only the first page’s next cursor makes replay stop with `REPLAY_UNAVAILABLE #3 input mismatch`. A new request needs new evidence. The engine never falls back to a live call.

## Verification

```sh
python3 -B -m unittest discover -s tests -v
```

The documented run passed **128 tests** on Python 3.9.6 and 3.10.21. The [demo measurements](evidence/metrics.json) count a smaller, separate set of scenarios.

| Check | Observed result | Evidence |
| --- | --- | --- |
| Ordinary replays | **4/4** reproduced their recorded outcomes | [Case inputs](examples/cases.json) · [Expected results](examples/expected.json) |
| Deliberately damaged records | **7/7** stopped at the expected event | [Missing or repeated event, version, cursor, tool, decision and truncation](evidence/metrics.json) |
| Earlier recorder | **1** replayed and **3** stopped at a lost duplicate count or receipt ID | [Historical traces](examples/legacy) |
| Original S4 | **Unchanged** after branching | [Branch tests](tests/test_branch.py) |
| Demo side effects | **0** observed external calls and **0** business write attempts | [Offline guard](blackbox/offline.py) · [Failure tests](tests/test_integrity.py) |

The two saved branches and five hypothetical second pages are outside the four ordinary replays. These are checks of fixed examples. They do not estimate a production success rate.

### Reproduce the comparison step by step

Use new output filenames. The commands preserve existing files and require a filesystem that supports hard links.

**1. Record and replay the timeout.** The first comparison should show no observation or rule changes. The new run has a different `run_id`.

```sh
python3 -B -m blackbox record S4 --out original.jsonl
python3 -B -m blackbox replay original.jsonl --out replay.jsonl
python3 -B -m blackbox diff original.jsonl replay.jsonl
```

**2. Replace only page two.** Expect the first observation change at #3 and the first rule change at #4. The branch output includes `"hypothetical":true` and `"changed_seq":3`.

```sh
python3 -B -m blackbox branch original.jsonl --response examples/page-2.json --out branch.jsonl
python3 -B -m blackbox diff original.jsonl branch.jsonl
```

**3. Compare two runs that both end in HOLD.** Look for `G1 0→1건`. Only the second run excluded a duplicate.

```sh
python3 -B -m blackbox diff evidence/S1.jsonl evidence/S3.jsonl
```

| Case | Receipt history | Confirmed | Gap | Verdict |
| --- | --- | ---: | ---: | --- |
| [S1](evidence/S1.jsonl) | G1 × 80, complete | 80 | 20 | `HOLD` |
| [S2](evidence/S2.jsonl) | G1 × 80 and G2 × 20, complete | 100 | 0 | `MATCHED` |
| [S3](evidence/S3.jsonl) | G1 × 80 twice, complete | 80 | 20 | `HOLD` |
| [S4](evidence/S4.jsonl) | G1 × 80, then timeout | `null` | `null` | `NEEDS_DATA` |

## Implementation notes

<details>
<summary><strong>Try your own synthetic case</strong></summary>

Pass a single JSON object to `record --input` with a fresh `--out` path. [This example](examples/redistributed.json) redistributes the same 100 units between G1 and G2. The [Korean lab](LAB.ko.md) includes the commands and expected differences.

```json
{
  "case_id": "R100",
  "ordered": 100,
  "billed": 100,
  "receipts": [{"id": "G2", "qty": 30}, {"id": "G1", "qty": 70}],
  "complete": true
}
```

- Use synthetic data only. IDs must match `[A-Z][A-Z0-9-]{0,31}`. G1 and G-1 are distinct. Never put secrets or production identifiers in these fields.
- Quantities must be nonnegative JSON integers. The recorder stores missing or invalid values such as `20.0`, `2e1` and `"20"` as `null`. Replay cannot distinguish inputs that normalize to the same record.
- Repeated keys in one JSON object stop parsing with `invalid JSON (duplicate key)`. Separate receipts with equal IDs and quantities count once, even across pages. A conflict on one ID blocks confirmation.
- Set `complete` to a JSON boolean. With `false`, the recorder follows `next_cursor` and simulates a timeout. Omitting that cursor defaults to P2. An explicit `null` conflicts with `false`. A complete page needs an absent or null next cursor. Replacement pages require `complete: true`.
- A missing or malformed completion flag without a cursor leaves completion unknown. A final empty receipt list confirms no further receipts. A missing list leaves the total unknown.
- If a page or receipt supplies `case_id`, `po`, `invoice`, `item` or `cursor`, it must match the current request. Adding `"item": "B"` to G2 in the [replacement](examples/page-2.json) stops the branch at #3. Optional `status` must be `"ok"` and `error` must be `null`. The recorder drops unknown fields.

</details>

<details>
<summary><strong>Read the decision and the unsent draft</strong></summary>

The [rules](blackbox/rules.py) keep `observed` separate from `received`. A timeout can preserve a useful subtotal. Missing required fields, incomplete queries and conflicting receipts take priority and leave `received` and `gap` unknown.

A complete run matches only when ordered, billed and received quantities agree. The signed `gap` is billed minus received. Even with a zero gap, a different order quantity produces `HOLD`. The CLI then reports `billed_minus_ordered` to show the discrepancy.

The [draft](blackbox/engine.py) names missing fields, conflicting receipts in `conflict_ids` and receipts with unusable quantities in `invalid_qty_ids`. An unusable ID calls for a new receipt lookup. The [comparison](blackbox/compare.py) can still show changes in quantity, order and excluded duplicates when the receipts are complete and only the order or invoice quantity is missing.

</details>

<details>
<summary><strong>Inspect a recording or diagnose a failed replay</strong></summary>

Each JSONL line records the schema version, run ID, sequence, step, tool, normalized request and either a result or an error. LF and CRLF work. A bare CR between events leaves two objects on one line. The CLI exits with code 2 at the first inconsistency.

| Message | What to check |
| --- | --- |
| `#3 input mismatch` | Compare the next cursor in event 2 with the requested cursor in event 3. |
| `#3 branch parent mismatch` | Put the original on the left. Its `run_id` must match `change.parent_run_id` in the branch. Replaying the original assigns a new ID. |
| `S2 fixture mismatch at #2` | Compare the current first receipt page with the saved S2 recording, even if the totals agree. |
| `#5 result.evidence_ids mismatch` | Check which receipt IDs survived. Older recordings could lose the first page’s evidence when the last list was missing. |

A branch verifies the full original before opening a replacement. It stores the parent run, changed sequence and reason at event 3. A successful second page in this version requires that history. Removing it stops replay and comparison. Comparing a branch also checks the unchanged prefix.

</details>

<details>
<summary><strong>Check the saved evidence and failure boundaries</strong></summary>

The demo writes 14 files in a temporary directory, verifies the staged bytes and rereads the inputs before publishing the directory locally. Individual output commands use hard links to avoid overwriting existing files. A forced stop can leave temporary files or an empty reserved directory.

The [evidence tests](tests/test_evidence.py) compare each current case with its saved recording and replay, ignoring generated run IDs and JSON key order. The ten demo traces must have distinct IDs. Tests also compare fresh reports and measurements with the saved files, including line endings.

The walkthrough checks 100 units ordered and billed, G1 × 80 on page one and G2 or G3 × 20 on page two. A 79/21 split also adds up to 100. [Regression tests](tests/test_integrity.py) show why the demo checks each page independently of the expected verdict. For the historical examples, the demo checks the starting quantities, both receipt pages and saved rule outputs through the draft, even if replay stops earlier.

</details>

## Where trust ends

- **Evidence integrity.** The checks catch inconsistent events and input changes visible at the final read. They cannot authenticate a coherently rewritten history or detect changes made and reversed between reads.
- **Offline execution.** The Python audit hook observes socket events across threads. The review adapter blocks attempted sends. Native code, separate processes and external system state remain outside those checks.
- **Model behavior.** This workflow uses rules. Replaying a stored model response and generating a fresh response would be separate experiments.
