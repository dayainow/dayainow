"""One room on a single day."""

SLOTS = ("09", "10", "11")


class Memory:
    def __init__(self):
        self.reserved = set()

    def occupied(self):
        return set(self.reserved)

    def claim(self, hour):
        if hour in self.reserved:
            return False
        self.reserved.add(hour)
        return True


class Room:
    def __init__(self, store, maintenance=()):
        self.store = store
        self.maintenance = frozenset(maintenance)
        if not self.maintenance.issubset(SLOTS):
            raise ValueError("unknown maintenance hour")

    def restriction(self, hour):
        if hour not in SLOTS:
            return "invalid"
        if hour in self.maintenance:
            return "maintenance"
        return None

    def available(self):
        taken = self.store.occupied()
        return [hour for hour in SLOTS if hour not in taken and not self.restriction(hour)]

    def book(self, hour):
        reason = self.restriction(hour)
        if reason:
            return reason
        return "booked" if self.store.claim(hour) else "already booked"
