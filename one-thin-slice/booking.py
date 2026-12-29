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
    def __init__(self, store):
        self.store = store

    def available(self):
        taken = self.store.occupied()
        return [hour for hour in SLOTS if hour not in taken]

    def book(self, hour):
        if hour not in SLOTS:
            return "invalid"
        return "booked" if self.store.claim(hour) else "already booked"
