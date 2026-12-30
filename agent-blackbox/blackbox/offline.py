"""Guard Python socket events across threads and the workflow's outbound ports."""

import sys
from contextlib import contextmanager
from dataclasses import dataclass
from threading import RLock


@dataclass(eq=False)
class Guard:
    external_calls: int = 0
    business_writes: int = 0

    def external(self, *_args, **_kwargs):
        _block_external(self)

    def write(self, *_args, **_kwargs):
        _block_write(self)

    def verify(self):
        """An adapter may have caught a blocked attempt and returned a normal result."""
        with _lock:
            calls, writes = self.external_calls, self.business_writes
        if calls or writes:
            raise RuntimeError("verification failed: offline execution "
                               f"external_calls={calls} business_writes={writes}")


# Each scope observes the whole CLI process, including work in nested scopes and threads.
_active = set()
_lock = RLock()


def _block_external(source=None):
    with _lock:
        observers = _active if source is None else _active | {source}
        if not observers:
            return
        for guard in observers:
            guard.external_calls += 1
    raise RuntimeError("external call blocked")


def _block_write(source=None):
    with _lock:
        observers = _active if source is None else _active | {source}
        for guard in observers:
            guard.business_writes += 1
    raise RuntimeError("business write blocked")


def prepare_review(action, *, send=False):
    """An accidental send is counted and blocked even if no guard is active."""
    if send:
        _block_write()
    return {"action": action, "sent": False}


def _audit(event, args):
    if event.startswith("socket."):
        _block_external()


sys.addaudithook(_audit)


@contextmanager
def offline():
    guard = Guard()
    with _lock:
        _active.add(guard)
    try:
        yield guard
    finally:
        with _lock:
            _active.remove(guard)
