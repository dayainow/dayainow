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
        self.external_calls += 1
        raise RuntimeError("external call blocked")

    def write(self, *_args, **_kwargs):
        self.business_writes += 1
        raise RuntimeError("business write blocked")

    def verify(self):
        """An adapter may have caught a blocked attempt and returned a normal result."""
        if self.external_calls or self.business_writes:
            raise RuntimeError("verification failed: offline execution "
                               f"external_calls={self.external_calls} business_writes={self.business_writes}")


# A context variable would miss worker threads. This CLI owns its Python process.
_active = []
_lock = RLock()


def prepare_review(action, *, send=False):
    """An accidental send is counted and blocked even if no guard is active."""
    if send:
        with _lock:
            (_active[-1] if _active else Guard()).write(action)
    return {"action": action, "sent": False}


def _audit(event, args):
    if event.startswith("socket."):
        with _lock:
            if _active:
                _active[-1].external()


sys.addaudithook(_audit)


@contextmanager
def offline():
    guard = Guard()
    with _lock:
        _active.append(guard)
    try:
        yield guard
    finally:
        with _lock:
            _active.remove(guard)
