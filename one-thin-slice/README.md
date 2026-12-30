# One Thin Slice

[한국어 빠른 시작](#한국어-빠른-시작) · [90-second walkthrough](#90-second-walkthrough) · [실험 기록](LAB.ko.md) · [한 장짜리 업무 양식](ONE_DEPTH.md)

**Two people see 10:00 open. What stops them both from booking it?**

The first version covered one complete task — **find a free hour → book it → check the result**. Two competing requests called for SQLite. Closing 11:00 for maintenance changed the booking rules and left storage untouched.

The most revealing [test](LAB.ko.md#이전-테스트-6건이-모두-통과하면-11시-점검도-지켜질까) bypassed the list. In a copy that only hid 11:00, **all six existing tests passed**, yet a direct request still booked the room.

## Run the demo

Use Python 3.9+ with SQLite 3.24+. The demo uses only the standard library. From the root of the `ax/one-thin-slice` branch, run `cd one-thin-slice` once.

```sh
python3 -B demo.py
```

```text
10 | booked=1 duplicate=1 rows=1
Reopened | open: 09 11
Maintenance at 11 | open: 09
11 | direct request: maintenance
10 | retry: already booked
Stored: 10
Maintenance off | open: 09 11
```

**One booking, one duplicate, one row.** Both callers saw 10:00 open. Only one could insert it. Lifting maintenance reopened 11:00 while keeping 10:00 booked.

This example uses one fictional room, one day and three time slots on one computer. Each full run reopens the same temporary database, then deletes it on exit. A separate [restart test](tests/test_storage.py) reads the booking after the process that created it exits.

## 한국어 빠른 시작

빈 시간 확인부터 예약 결과까지 한 번에 실행합니다. 두 사람이 10시를 동시에 신청하면 한 명만 성공하는지, 11시를 점검 시간으로 바꿔도 10시 예약이 남는지 확인할 수 있습니다.

Python 3.9 이상과 SQLite 3.24 이상이 필요합니다. GitHub에서 `ax/one-thin-slice` 브랜치를 선택하고 **Code → Download ZIP**으로 내려받으세요. 압축을 푼 폴더에서 다음 명령을 실행합니다. 이미 `one-thin-slice` 폴더 안이라면 두 번째 줄만 실행하세요.

```sh
cd one-thin-slice
python3 -B demo.py
```

출력 첫 줄에서 **성공 1건, 중복 안내 1건, 저장 1행**을 확인하세요. 네 번째 줄의 `maintenance`는 11시를 직접 신청해도 차단됐다는 뜻입니다. 한 번 실행할 때 같은 DB를 닫았다가 다시 열고, 종료하면 임시 DB를 지웁니다.

[실행 결과 원본](evidence/final.txt) · [변경 전후 비교](LAB.ko.md) · [다른 업무에 적용할 수 있는 양식](ONE_DEPTH.md)

## What changed at each step?

| Scenario | What changed | What the tests proved | Tests then |
| --- | --- | --- | --- |
| [First booking](evidence/first.txt) · `python3 -B demo.py first` | Stored bookings in memory. | The same person could book 10:00 only once per run. | 2 passed |
| [Concurrent requests](evidence/durable.txt) · `python3 -B demo.py durable` | Added [SQLite storage](storage.py). Kept the booking rules. | Both original tests passed. One booking survived the race and a restart. | 6 passed |
| [Maintenance](evidence/final.txt) · `python3 -B demo.py final` | Applied [one rule](booking.py) to listing and booking. Kept the storage code. | All six prior tests passed. Direct requests for 11:00 failed and 10:00 stayed booked. | 9 passed |

The commands replay each scenario with the current code. The counts above come from the [original milestones](LAB.ko.md#처음-세-단계에서-무엇을-바꿨나). Later, a [rollback test](tests/test_storage.py) caught a duplicate request for 10:00 that also confirmed a pending 09:00 booking. The fix left an existing transaction under the caller's control.

## Why check the database as well as the reply?

The [demo](demo.py) pauses both callers after they see 10:00 open. Checking availability a second time could still give both the same answer. SQLite enforces the primary key when each caller tries to insert the hour. Only a conflict on that key produces the duplicate notice. A lock timeout raises an error.

| Controlled comparison | What the caller saw | What the check caught |
| --- | --- | --- |
| [Skip the commit](LAB.ko.md#두-사람-모두-성공했는데-예약이-하나도-없다면) | Both callers saw `booked`. | Reopening the database revealed **zero reservations**. |
| [Hide 11:00 only in the list](tests/test_maintenance.py) | Only 09:00 appeared open, just as expected. | A direct request still booked 11:00. The database held **both 10:00 and 11:00**. |

Both comparisons used temporary copies. To try the approach on your own work, use the [one-page worksheet](ONE_DEPTH.md). Pick one task, run it end to end, then ask **what could still go wrong while the old tests pass?**

## Verify the result

```sh
python3 -B -m unittest discover -s tests -v
```

**50 tests passed** on macOS with Python 3.9 and 3.10. The suite checks [the original booking](tests/test_booking.py), [process restarts and competing writes](tests/test_storage.py), [maintenance](tests/test_maintenance.py) and [the README against live output](tests/test_evidence.py).

<details>
<summary>What if the first caller never receives a reply?</summary>

If the first process exits before committing, the waiting caller books 10:00. If it exits just after committing, the waiting caller gets `already booked`. Both runs leave one row. A retry cannot identify the winner because the table stores only the hour.

```sh
python3 -B -m unittest discover -s tests -k waiter -k lost_reply -v
```

</details>

<details>
<summary>Temporary files, SQLite requirements and transaction boundaries</summary>

- The project folder can be read-only. The full demo and tests need a writable temporary directory that supports hard links. Set `TMPDIR` to choose one. The in-memory `first` demo runs without SQLite or hard links.
- [Initialization](storage.py) builds a complete database before linking it at the requested path. Reopening checks the hour column and stored values. SQLite treats `"9"` and `"09"` as distinct keys, so the lab rejects malformed hours without rewriting the file.
- A standalone claim commits before returning. Inside a transaction opened by the caller, `booked` is provisional. The caller decides whether to commit or roll back.

</details>

## 90-second walkthrough

```sh
python3 -B demo.py first
python3 -B demo.py first
python3 -B demo.py final
```

| Time | What to show |
| --- | --- |
| 0–15 s | Two people see 10:00 open. What prevents a double booking? |
| 15–60 s | Compare the end of the [first run](evidence/first.txt) with the start of the second. The 10:00 slot reappears. In the [final run](evidence/final.txt), point to `Reopened \| open: 09 11` and `11 \| direct request: maintenance`. |
| 60–80 s | Read `booked=1 duplicate=1 rows=1`. Both callers checked before either wrote. The primary key let only one insert succeed. |
| 80–90 s | Every caller must apply the maintenance rule. A caller that omits it can still book 11:00. |

The lab leaves one policy question open. If a reservation already exists when maintenance is announced, who decides whether to move it? Power loss, distributed traffic and real customer outcomes are untested.
