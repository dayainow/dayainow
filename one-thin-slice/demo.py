import argparse

from booking import Memory, Room


def first():
    room = Room(Memory())
    print("Room A | open:", *room.available())
    print("10 |", room.book("10"))
    print("10 |", room.book("10"))
    print("Room A | open:", *room.available())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("stage", choices=["first"], nargs="?", default="first")
    args = parser.parse_args()
    first()
