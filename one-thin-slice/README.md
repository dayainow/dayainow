# One Thin Slice

Two people see 10:00 open. Both book it. Who gets the room?

Run one small workflow from the first in-memory booking to two competing SQLite connections and a maintenance window. Each step answers a new question while keeping the first booking test.

Download the `ax/one-thin-slice` branch. From the repository root, run `cd one-thin-slice` once before using the commands below.

```sh
python3 -B demo.py
```

Use Python 3.9+. The project folder can be read-only. The full demo and test suite need SQLite 3.24+ and a writable temporary directory that supports hard links. Set `TMPDIR` to choose that directory. You can run `python3 -B demo.py first` without SQLite or hard links.

```text
10 | booked=1 duplicate=1 rows=1
Reopened | open: 09 11
Maintenance at 11 | open: 09
11 | direct request: maintenance
10 | retry: already booked
Stored: 10
Maintenance off | open: 09 11
```

**Scope** — One synthetic room, one day, three fixed hours. Both connections run locally. Maintenance is a rule supplied to the booking application. An existing reservation that overlaps maintenance is out of scope.

[한국어 실습](LAB.ko.md) · [한 장짜리 업무 양식](ONE_DEPTH.md) · [Saved output](evidence/final.txt) · [90-second walkthrough](#90-second-walkthrough)

## 한국어 빠른 시작

`ax/one-thin-slice` 브랜치를 내려받고 저장소 최상위 폴더에서 `cd one-thin-slice`로 이동한 뒤 `python3 -B demo.py`를 실행하세요. 두 신청자가 10시를 빈 시간으로 확인한 뒤 한 명만 성공합니다. 11시 점검을 켜면 직접 신청도 막힙니다. 마지막 두 줄에서 10시 예약이 유지되고 점검 해제 후 11시가 다시 열리는지 확인하세요.

실습 폴더가 읽기 전용이어도 됩니다. 시연과 테스트는 임시 폴더에 예약 DB를 만듭니다. 필요하면 쓰기 권한이 있고 하드 링크를 지원하는 로컬 폴더를 `TMPDIR`로 지정하세요.

## Reproduce the changes

| Question | Command | What to inspect |
| --- | --- | --- |
| Can one person book 10 twice? | `python3 -B demo.py first` | [First run](evidence/first.txt) · Run it again. The in-memory reservation disappears. |
| What if both people saw the same opening? | `python3 -B demo.py durable` | [Two connections](evidence/durable.txt) · Both read before either writes. One row survives reopening. |
| Can someone bypass the list? | `python3 -B demo.py final` | [Direct request](evidence/final.txt) · A request for 11 fails even when sent directly. |

The commands above run the three scenarios with the current code. The [original stage results](LAB.ko.md) record the changes and passing tests at each milestone. Each CLI invocation starts fresh. The durable and final demos reopen the same database within one run.

Run the full suite, including the separate-process restart, lock contention and saved CLI output checks.

```sh
python3 -B -m unittest discover -s tests -v
```

## Where the guarantee lives

[The demo](demo.py) waits at a barrier after both readers see 10 open. A second availability lookup could still return the same answer to both. [SQLite](storage.py) enforces a primary key on the hour at insertion. Only a conflict on that key produces the duplicate result. A locked database raises an error.

[The room](booking.py) checks maintenance when listing and booking. The rule can change without rewriting reservations. Every caller must use the same policy. A [second caller](tests/test_maintenance.py) that omits the rule can still see and book 11 in the same database.

The [restart tests](tests/test_storage.py) cover a normal exit and abrupt child process exits just before and after commit. Power loss is untested. The demo deletes its temporary database on exit.

For a new file, call `initialize(path)` once before opening connections. It builds the table in a temporary database, closes it, then creates a hard link at the requested path. If two callers race to create the same file, one gets `FileExistsError` and both can open the finished database.

[Reopening](storage.py) with `connect(path)` rejects missing and zero-byte files. Before listing hours, the app checks that SQLite can enforce uniqueness on `hour` and that the column has TEXT affinity. An integer key would turn `"09"` into `9`, so the list would show a booked slot as open. These checks write no rows and cannot guarantee write access.

A standalone booking commits before returning. In a [controlled experiment](LAB.ko.md), we removed the commit from the first SQLite version. Both callers saw `booked`, yet reopening the file showed zero reservations. The demo now counts the rows for 10:00 alone, so existing bookings at 09:00 or 11:00 cannot inflate that count.

Inside a caller’s open transaction, `booked` is provisional until the caller commits. A duplicate at 10 must leave a pending 09 reservation [available for rollback](tests/test_storage.py).

### Which request actually succeeded?

A single row at 10 looks identical after two different outcomes. If the first writer commits, the waiting caller gets `already booked` and writes zero rows. If the first writer rolls back, the same caller gets `booked` and writes one row. [Two tests](tests/test_storage.py) check the caller’s result, its write count and the reopened database.

If the first process exits without replying, a retry after both attempts returns `already booked` in either case. The table stores only the hour, so the retry cannot tell you who booked it.

```sh
python3 -B -m unittest discover -s tests -k waiter -k lost_reply -v
```

## 90-second walkthrough

Run these commands in order during the demo. The first command repeats to show what happens after a restart.

```sh
python3 -B demo.py first
python3 -B demo.py first
python3 -B demo.py final
```

| Time | What to show |
| --- | --- |
| 0–15 s | Two people see 10:00 open. If one books it, what stops the other? |
| 15–60 s | Compare the last line of the [first run](evidence/first.txt) with the first line of the second. The 10:00 slot reappears. In the [final run](evidence/final.txt), point to `Reopened \| open: 09 11` and `11 \| direct request: maintenance`. |
| 60–80 s | Read `booked=1 duplicate=1 rows=1`. Both callers checked before either wrote. The [primary key](storage.py) lets only one insert succeed. |
| 80–90 s | This is one local room. Distributed load, customer outcomes and productivity gains remain untested. |
