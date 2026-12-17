#!/usr/bin/env python3
"""Assign guests to tables with OR-Tools CP-SAT.

Requires: pip install ortools
Expects validate_guests.py and validate_seating.py in the same folder.
"""
import argparse
import csv
import random
import sys
import time
from collections import Counter, defaultdict
from itertools import combinations
from pathlib import Path

from ortools.sat.python import cp_model

import validate_guests
import validate_seating

DATA = Path(__file__).resolve().parent.parent / "data"

# Soft rule weights: higher matters more.
FAMILY_SPLIT_COST = 10  # per extra table a family is spread over
MOVE_COST = 5           # per guest moved off existing_table_id


def read_csv(path):
    with open(path, newline="", encoding="utf-8-sig") as f:
        return [{k.strip(): (v or "").strip() for k, v in row.items()}
                for row in csv.DictReader(f)]


def split_list(text):
    return [t.strip() for t in text.replace(",", ";").split(";") if t.strip()]


def is_true(text):
    return text.lower() == "true"


def is_grandparent(guest):
    # There is no grandparent column, so every senior is treated as one.
    tags = {t.lower() for t in split_list(guest["special_requirements"])}
    return "grandparent" in tags or guest["age_group"].lower() == "senior"


def allowed(guest, table):
    if is_true(guest["wheelchair"]) and not is_true(table["wheelchair_accessible"]):
        return False
    if is_grandparent(guest) and is_true(table["draught_zone"]):
        return False
    return True


def separated_pairs(guests, extra):
    """Pairs that must not share a table: avoid_guest_ids plus --separate."""
    ids = {g["guest_id"] for g in guests}
    wanted = [(g["guest_id"], other) for g in guests
              for other in split_list(g.get("avoid_guest_ids", ""))]
    wanted += [tuple(p) for p in extra]
    pairs = set()
    for a, b in wanted:
        if a not in ids or b not in ids:
            raise ValueError(f"Cannot separate {a} and {b}: unknown guest ID")
        if a == b:
            raise ValueError(f"Guest {a} cannot be separated from themselves")
        pairs.add(tuple(sorted((a, b))))
    return sorted(pairs)


def run_solver(model, seconds):
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = seconds
    solver.parameters.num_workers = 8
    status = solver.solve(model)
    solver.status = lambda: status
    return solver


def improve(model, x, families, plan, penalty, bound, table_ids, deadline):
    """Large neighbourhood search: re-seat a few tables, freeze the rest."""
    rng = random.Random(0)
    while penalty > bound and time.monotonic() < deadline - 0.5:
        # Free the tables of a few split families, plus some random ones.
        spreads = [{plan[m] for m in members} for members in families.values()]
        split = [s for s in spreads if len(s) > 1]
        free = set()
        for tables in rng.sample(split, min(3, len(split))):
            free |= tables
        others = [t for t in table_ids if t not in free]
        free |= set(rng.sample(others, min(len(others), max(0, 8 - len(free)))))

        trial = model.clone()
        for (gid, tid), var in x.items():
            copy = trial.get_bool_var_from_proto_index(var.index)
            if plan[gid] not in free:
                trial.add(copy == int(plan[gid] == tid))
        trial.clear_hints()
        for (gid, tid), var in x.items():
            trial.add_hint(trial.get_bool_var_from_proto_index(var.index),
                           plan[gid] == tid)

        solver = run_solver(trial, min(3, deadline - time.monotonic()))
        if (solver.status() in (cp_model.OPTIMAL, cp_model.FEASIBLE)
                and solver.objective_value <= penalty):
            penalty = int(solver.objective_value)
            plan = {gid: tid for (gid, tid), var in x.items() if solver.value(
                trial.get_bool_var_from_proto_index(var.index))}
    return plan, penalty


def solve(guests, tables, extra_pairs=(), time_limit=60):
    """Return (plan {guest_id: table_id}, summary). Raise ValueError if none."""
    tables = [t for t in tables if t["table_status"].lower() == "available"]
    capacity = {t["table_id"]: int(t["capacity"]) for t in tables}
    if len(guests) > sum(capacity.values()):
        raise ValueError(f"{len(guests)} guests but only "
                         f"{sum(capacity.values())} available seats")

    model = cp_model.CpModel()
    x = {}  # x[guest, table] exists only where the hard rules permit it
    for g in guests:
        gid = g["guest_id"]
        options = []
        for t in tables:
            if allowed(g, t):
                x[gid, t["table_id"]] = model.new_bool_var(f"x_{gid}_{t['table_id']}")
                options.append(x[gid, t["table_id"]])
        if not options:
            raise ValueError(f"No suitable table for guest {gid}")
        model.add_exactly_one(options)

    for tid, seats in capacity.items():
        model.add(sum(x[g["guest_id"], tid] for g in guests
                      if (g["guest_id"], tid) in x) <= seats)

    for a, b in separated_pairs(guests, extra_pairs):
        for tid in capacity:
            if (a, tid) in x and (b, tid) in x:
                model.add_at_most_one([x[a, tid], x[b, tid]])

    costs = []
    families = defaultdict(list)
    for g in guests:
        if g.get("family_id"):
            families[g["family_id"]].append(g["guest_id"])

    biggest = max(capacity.values())
    for fid, members in families.items():
        used = []
        for tid in capacity:
            seats = [x[m, tid] for m in members if (m, tid) in x]
            if not seats:
                continue
            y = model.new_bool_var(f"y_{fid}_{tid}")
            for seat in seats:
                model.add_implication(seat, y)
            used.append(y)
        fewest = -(-len(members) // biggest)  # ceiling division
        model.add(sum(used) >= fewest)  # helps the solver prove optimality
        costs.append(FAMILY_SPLIT_COST * (sum(used) - fewest))

    for g in guests:
        gid, old = g["guest_id"], g.get("existing_table_id", "")
        if not old:
            continue
        if (gid, old) in x:
            costs.append(MOVE_COST * (1 - x[gid, old]))
            model.add_hint(x[gid, old], 1)
        # Otherwise the move is forced, so it does not affect the choice.

    model.minimize(sum(costs))

    started = time.monotonic()
    solver = run_solver(model, min(time_limit, max(10, time_limit / 4)))
    status = solver.status()
    if status == cp_model.UNKNOWN:  # no plan yet: use all the remaining time
        solver = run_solver(model, max(1, time_limit - (time.monotonic() - started)))
        status = solver.status()

    if status == cp_model.INFEASIBLE:
        raise ValueError("No seating plan can satisfy all the hard rules")
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        raise ValueError(f"No plan found in {time_limit}s; try --time-limit")

    plan = {gid: tid for (gid, tid), var in x.items() if solver.value(var)}
    penalty = int(solver.objective_value)
    bound = int(solver.best_objective_bound)
    plan, penalty = improve(model, x, families, plan, penalty, bound,
                            list(capacity), started + time_limit)
    spread = defaultdict(set)
    for fid, members in families.items():
        spread[fid] = {plan[m] for m in members}
    summary = {
        "status": "OPTIMAL" if penalty <= bound else "FEASIBLE",
        "seconds": round(time.monotonic() - started, 1),
        "penalty": penalty,
        "best_bound": bound,
        "split_families": sum(
            len(spread[f]) > -(-len(m) // biggest) for f, m in families.items()),
        "moved_guests": sum(
            bool(g.get("existing_table_id"))
            and g["existing_table_id"] != plan[g["guest_id"]] for g in guests),
    }
    return plan, summary


def check_plan(plan, guests, tables, extra_pairs=()):
    """Re-check every hard rule without using the solver's model."""
    by_id = {t["table_id"]: t for t in tables}
    errors = [f"{g['guest_id']} is not seated" for g in guests
              if g["guest_id"] not in plan]
    for tid, n in Counter(plan.values()).items():
        if n > int(by_id[tid]["capacity"]):
            errors.append(f"{tid} is over capacity")
        if by_id[tid]["table_status"].lower() != "available":
            errors.append(f"{tid} is not available")
    errors += [f"{g['guest_id']} is at an unsuitable table" for g in guests
               if g["guest_id"] in plan and not allowed(g, by_id[plan[g["guest_id"]]])]
    errors += [f"{a} and {b} share a table"
               for a, b in separated_pairs(guests, extra_pairs)
               if plan.get(a) == plan.get(b)]
    return errors


def attending(guests, separate=()):
    """Drop declined guests, along with any separations involving them."""
    declined = {g["guest_id"] for g in guests
                if g["rsvp_status"].lower() == "declined"}
    seated = [dict(g) for g in guests if g["guest_id"] not in declined]
    for g in seated:
        g["avoid_guest_ids"] = ";".join(
            i for i in split_list(g.get("avoid_guest_ids", ""))
            if i not in declined)
    return seated, [p for p in separate if not declined & set(p)]


def write_plan(path, plan, guests):
    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["guest_id", "name", "family_id", "table_id"])
        for g in sorted(guests, key=lambda g: (plan[g["guest_id"]], g["guest_id"])):
            writer.writerow([g["guest_id"], g["name"], g.get("family_id", ""),
                             plan[g["guest_id"]]])


def main():
    parser = argparse.ArgumentParser(description="Generate a seating plan.")
    parser.add_argument("--guests", type=Path, default=DATA / "guest.csv")
    parser.add_argument("--tables", type=Path, default=DATA / "venue_tables.csv")
    parser.add_argument("--output", type=Path, default=DATA / "seating_plan.csv")
    parser.add_argument("--separate", nargs=2, action="append", default=[],
                        metavar=("ID1", "ID2"), help="e.g. the two uncles")
    parser.add_argument("--time-limit", type=float, default=60)
    args = parser.parse_args()

    try:
        for module, path in ((validate_guests, args.guests),
                             (validate_seating, args.tables)):
            _, errors = module.validate(path)
            if errors:
                raise ValueError(f"{path} is invalid:\n" + "\n".join(errors))
        guests, tables = read_csv(args.guests), read_csv(args.tables)
        guests, args.separate = attending(guests, args.separate)
        plan, summary = solve(guests, tables, args.separate, args.time_limit)
        errors = check_plan(plan, guests, tables, args.separate)
        if errors:
            raise ValueError("Plan failed verification:\n" + "\n".join(errors))
        write_plan(args.output, plan, guests)
    except (OSError, ValueError, csv.Error) as e:
        print(f"ERROR: {e}", file=sys.stderr)
        return 1

    print(", ".join(f"{k}={v}" for k, v in summary.items()))
    print(f"All hard rules verified. Plan written to {args.output}")
    return 0


if __name__ == "__main__":
    sys.exit(main())