import unittest

from booking import Memory, Room


def check_first_booking(case, room):
    case.assertEqual(room.available(), ["09", "10", "11"])
    case.assertEqual(room.book("10"), "booked")
    case.assertEqual(room.available(), ["09", "11"])
    case.assertEqual(room.book("10"), "already booked")
    case.assertEqual(room.available(), ["09", "11"])


class FirstBooking(unittest.TestCase):
    def test_memory(self):
        check_first_booking(self, Room(Memory()))

    def test_unknown_hour(self):
        room = Room(Memory())
        self.assertEqual(room.book("12"), "invalid")
        self.assertEqual(room.available(), ["09", "10", "11"])
