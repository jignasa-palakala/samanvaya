"""Change an RSVP, then re-seat with as little movement as possible."""
import csv
import threading

from app.services.seating_optimizer import (attending, create_plan, read_csv,
                                            verify_plan, write_plan)
from app.services.validator import DATA_DIR, check_files, VALID_RSVP

_lock = threading.Lock()  # one RSVP update at a time, so files can't clash


def _save_guests(path, guests):
    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(guests[0]))
        writer.writeheader()
        writer.writerows(guests)


class GuestNotFound(ValueError):
    pass


def update_rsvp(guests, guest_id, new_status):
    status = new_status.strip().lower()
    if status not in VALID_RSVP:
        raise ValueError(f"Invalid RSVP status: {new_status}")

    for guest in guests:
        if guest["guest_id"] == guest_id:
            guest["rsvp_status"] = status
            return guests

    raise GuestNotFound("Guest not found")


def update_and_reseat(guest_file, venue_file, guest_id, status,
                      separate=(), time_limit=60):
    """Return (plan, flags, summary, moved) and save guests and plan."""
    with _lock:
        guest_path, venue_path = check_files(guest_file, venue_file)
        guests, tables = read_csv(guest_path), read_csv(venue_path)
        plan_path = DATA_DIR / "seating_plan.csv"
        previous = {}
        if plan_path.exists():
            previous = {r["guest_id"]: r["table_id"] for r in read_csv(plan_path)}

        update_rsvp(guests, guest_id, status)

        seated, pairs = attending(guests, separate)
        if previous and {g["guest_id"] for g in seated} == set(previous):
            # Same people attending (e.g. pending -> confirmed): nobody moves.
            flags, problems = verify_plan(previous, seated, tables, pairs)
            if not problems:
                plan = previous
                summary = {"status": "UNCHANGED", "moved_guests": 0}
                _save_guests(guest_path, guests)
                return plan, flags, summary, []

        # Solve before saving, so a failure leaves both files untouched.
        plan, seated, flags, summary = create_plan(
            guests, tables, previous, separate, time_limit)

        write_plan(plan_path, plan, seated)
        _save_guests(guest_path, guests)

    moved = [{"guest_id": g, "from_table": previous[g], "to_table": t}
             for g, t in sorted(plan.items())
             if g in previous and previous[g] != t]
    return plan, flags, summary, moved