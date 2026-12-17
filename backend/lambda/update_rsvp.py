#!/usr/bin/env python3
"""Change one RSVP and re-plan seating with as little movement as needed.

Usage: python update_rsvp.py G001 declined
"""
import argparse
import csv
import sys
from pathlib import Path

import validate_guests
import validate_seating
from generate_seating import (DATA, attending, check_plan, read_csv, solve,
                              write_plan)


def update_rsvp(guests, guest_id, new_status):
    status = new_status.strip().lower()
    if status not in validate_guests.VALID_RSVP:
        raise ValueError(f"Invalid RSVP status: {new_status}")

    for guest in guests:
        if guest["guest_id"] == guest_id:
            guest["rsvp_status"] = status
            return guests

    raise ValueError("Guest not found")


def replan(guests, tables, previous, separate=(), time_limit=60):
    """previous is {guest_id: table_id}. Return (plan, seated guests, summary)."""
    seated, separate = attending(guests, separate)
    if previous:
        for g in seated:
            g["existing_table_id"] = previous.get(g["guest_id"], "")
    plan, summary = solve(seated, tables, separate, time_limit)
    errors = check_plan(plan, seated, tables, separate)
    if errors:
        raise ValueError("Plan failed verification:\n" + "\n".join(errors))
    return plan, seated, summary


def main():
    parser = argparse.ArgumentParser(description="Update an RSVP and re-plan.")
    parser.add_argument("guest_id")
    parser.add_argument("status")
    parser.add_argument("--guests", type=Path, default=DATA / "guest.csv")
    parser.add_argument("--tables", type=Path, default=DATA / "venue_tables.csv")
    parser.add_argument("--plan", type=Path, default=DATA / "seating_plan.csv")
    parser.add_argument("--separate", nargs=2, action="append", default=[],
                        metavar=("ID1", "ID2"))
    parser.add_argument("--time-limit", type=float, default=60)
    args = parser.parse_args()

    try:
        for module, path in ((validate_guests, args.guests),
                             (validate_seating, args.tables)):
            _, errors = module.validate(path)
            if errors:
                raise ValueError(f"{path} is invalid:\n" + "\n".join(errors))
        guests, tables = read_csv(args.guests), read_csv(args.tables)
        previous = {}
        if args.plan.exists():
            previous = {r["guest_id"]: r["table_id"] for r in read_csv(args.plan)}

        old = {g["guest_id"]: g["rsvp_status"].lower() for g in guests}
        update_rsvp(guests, args.guest_id, args.status)
        if previous and old[args.guest_id] == args.status.strip().lower():
            print("RSVP unchanged; seating plan left as it is.")
            return 0

        # Solve before saving, so a failure leaves both files untouched.
        plan, seated, summary = replan(guests, tables, previous,
                                       args.separate, args.time_limit)
        write_plan(args.plan, plan, seated)
        with open(args.guests, "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=list(guests[0]))
            writer.writeheader()
            writer.writerows(guests)
    except (OSError, ValueError, csv.Error) as e:
        print(f"ERROR: {e}", file=sys.stderr)
        return 1

    print(f"{args.guest_id} is now {args.status.lower()}")
    moved = [(i, previous[i], t) for i, t in plan.items()
             if i in previous and previous[i] != t]
    print(f"{len(moved)} guest(s) moved")
    for guest_id, source, target in sorted(moved):
        print(f"  {guest_id}: {source} -> {target}")
    if args.guest_id in plan and args.guest_id not in previous:
        print(f"{args.guest_id} seated at {plan[args.guest_id]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())