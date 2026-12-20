"""Seating optimizer (OR-Tools CP-SAT) and independent plan checking."""
import csv
import random
import time
from collections import Counter, defaultdict

from ortools.sat.python import cp_model

from app.services.validator import DATA_DIR, check_files

# Soft rule weights: higher matters more.
FAMILY_SPLIT_COST = 10  # per extra table a family is spread over
MOVE_COST = 5           # per guest moved off existing_table_id
# Relaxed mode: a need that cannot be met becomes a penalty instead of an
# error. These are far larger than the costs above, so needs are met whenever
# a plan exists that meets them.
WHEELCHAIR_COST = 1000  # wheelchair guest at a non-accessible table
DRAUGHT_COST = 200      # senior/grandparent guest in a draught zone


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


def needs_met(guest, table):
    """True if the table meets the guest's access and comfort needs."""
    if is_true(guest["wheelchair"]) and not is_true(table["wheelchair_accessible"]):
        return False
    if is_grandparent(guest) and is_true(table["draught_zone"]):
        return False
    return True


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


def solve(guests, tables, extra_pairs=(), time_limit=60, strict=False):
    """Return (plan {guest_id: table_id}, summary). Raise ValueError if none.

    strict=True treats wheelchair and draught needs as hard rules.
    strict=False (default) treats them as very heavy penalties, so a plan is
    still produced when no table can meet a need, and the unmet needs are
    listed in summary["unmet_needs"].
    """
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
            if strict and not allowed(g, t):
                continue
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
    if not strict:
        for g in guests:
            wheelchair, grandparent = is_true(g["wheelchair"]), is_grandparent(g)
            for t in tables:
                var = x[g["guest_id"], t["table_id"]]
                if wheelchair and not is_true(t["wheelchair_accessible"]):
                    costs.append(WHEELCHAIR_COST * var)
                if grandparent and is_true(t["draught_zone"]):
                    costs.append(DRAUGHT_COST * var)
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
    by_table = {t["table_id"]: t for t in tables}
    unmet = [
        {"guest_id": g["guest_id"], "table_id": plan[g["guest_id"]],
         "needs": [n for n, bad in (
             ("wheelchair-accessible table",
              is_true(g["wheelchair"]) and not is_true(by_table[plan[g["guest_id"]]]["wheelchair_accessible"])),
             ("table outside the draught zone",
              is_grandparent(g) and is_true(by_table[plan[g["guest_id"]]]["draught_zone"]))) if bad]}
        for g in guests
        if not needs_met(g, by_table[plan[g["guest_id"]]])
    ]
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
        "unmet_needs": unmet,
        "moved_guests": sum(
            bool(g.get("existing_table_id"))
            and g["existing_table_id"] != plan[g["guest_id"]] for g in guests),
    }
    return plan, summary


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


def verify_plan(plan, guests, tables, extra_pairs=()):
    """Re-check every hard rule without the solver. Return (flags, problems)."""
    by_id = {t["table_id"]: t for t in tables}
    problems = {"capacity": [], "accessibility": [], "draught": [],
                "separation": []}
    for g in guests:
        if g["guest_id"] not in plan:
            problems["capacity"].append(f"{g['guest_id']} is not seated")
    for tid, n in Counter(plan.values()).items():
        if n > int(by_id[tid]["capacity"]) or by_id[tid]["table_status"].lower() != "available":
            problems["capacity"].append(f"{tid} is over capacity or unavailable")
    for g in guests:
        table = by_id.get(plan.get(g["guest_id"]))
        if table is None:
            continue
        if is_true(g["wheelchair"]) and not is_true(table["wheelchair_accessible"]):
            problems["accessibility"].append(g["guest_id"])
        if is_grandparent(g) and is_true(table["draught_zone"]):
            problems["draught"].append(g["guest_id"])
    for a, b in separated_pairs(guests, extra_pairs):
        if plan.get(a) == plan.get(b):
            problems["separation"].append(f"{a} and {b} share a table")
    return ({k: not v for k, v in problems.items()},
            [m for v in problems.values() for m in v])


def create_plan(guests, tables, previous=None, separate=(), time_limit=60, strict=False):
    """Seat attending guests. previous is {guest_id: table_id} from the last plan.

    Return (plan, seated guests, validation flags, summary).
    """
    seated, separate = attending(guests, separate)
    if previous:
        for g in seated:
            g["existing_table_id"] = previous.get(g["guest_id"], "")
    plan, summary = solve(seated, tables, separate, time_limit, strict)
    flags, problems = verify_plan(plan, seated, tables, separate)
    if not (flags["capacity"] and flags["separation"]):
        raise ValueError("Plan failed verification: " + "; ".join(problems))
    if strict and problems:
        raise ValueError("Plan failed verification: " + "; ".join(problems))
    # Relaxed mode: unmet access/comfort needs are warnings, not failures.
    summary["warnings"] = [
        f"Guest {u['guest_id']} could not be given a "
        f"{' and a '.join(u['needs'])}; seated at {u['table_id']}. "
        "Mark an accessible table or free up a reserved one."
        for u in summary["unmet_needs"]]
    return plan, seated, flags, summary


def generate_seating(guest_file, venue_file, separate=(), time_limit=60, strict=False):
    """Validate the files, build a fresh plan and save it as seating_plan.csv."""
    guest_path, venue_path = check_files(guest_file, venue_file)
    guests, tables = read_csv(guest_path), read_csv(venue_path)
    plan, seated, flags, summary = create_plan(
        guests, tables, None, separate, time_limit, strict)
    write_plan(DATA_DIR / "seating_plan.csv", plan, seated)
    return plan, flags, summary

# ---------------------------------------------------------------------------
# In-memory entry points (used by the Seating Plan page, no CSV files needed).
# The browser sends JSON; the solver above expects text values, so convert.
# ---------------------------------------------------------------------------
def _text(value):
    return "" if value is None else str(value).strip()


def _bool_text(value):
    if isinstance(value, bool):
        return "true" if value else "false"
    return "true" if _text(value).lower() in {"true", "1", "yes", "y"} else "false"


def normalise_guest(raw):
    avoid = raw.get("avoid_guest_ids") or []
    if isinstance(avoid, str):
        avoid = split_list(avoid)
    return {
        "guest_id": _text(raw.get("guest_id")),
        "name": _text(raw.get("name")),
        "family_id": _text(raw.get("family_id")),
        "age_group": _text(raw.get("age_group")).lower() or "adult",
        "wheelchair": _bool_text(raw.get("wheelchair")),
        "rsvp_status": _text(raw.get("rsvp_status")).lower() or "pending",
        "special_requirements": _text(raw.get("special_requirements")),
        "avoid_guest_ids": ";".join(_text(a) for a in avoid if _text(a)),
        "existing_table_id": _text(raw.get("existing_table_id")),
    }


def normalise_table(raw):
    table_id = _text(raw.get("table_id"))
    try:
        capacity = int(float(raw.get("capacity")))
    except (TypeError, ValueError):
        raise ValueError(f"Table {table_id or '?'} has an invalid capacity")
    if not table_id or capacity < 1:
        raise ValueError(f"Table {table_id or '?'} needs an ID and a capacity of at least 1")
    return {
        "table_id": table_id,
        "capacity": capacity,
        "wheelchair_accessible": _bool_text(raw.get("wheelchair_accessible")),
        "draught_zone": _bool_text(raw.get("draught_zone")),
        "table_status": _text(raw.get("table_status")).lower() or "available",
    }


def _prepare(guests, tables):
    guests = [normalise_guest(g) for g in guests]
    tables = [normalise_table(t) for t in tables]
    ids = [g["guest_id"] for g in guests]
    if any(not i for i in ids) or len(set(i.upper() for i in ids)) != len(ids):
        raise ValueError("Every guest needs a unique guest_id. Run Validate guests first.")
    if len({t["table_id"] for t in tables}) != len(tables):
        raise ValueError("Table IDs must be unique")
    known = {t["table_id"] for t in tables}
    for g in guests:
        if g["existing_table_id"] not in known:
            g["existing_table_id"] = ""
    return guests, tables


def plan_from_records(guests, tables, previous=None, time_limit=60, strict=False):
    """Seat guests (list of dicts) at tables (list of dicts).

    previous is {guest_id: table_id} from an earlier plan, to keep people put.
    Return (plan, seated guests, validation flags, summary).
    """
    if not guests:
        raise ValueError("There are no guests to seat. Add guests first.")
    if not tables:
        raise ValueError("There are no tables to seat guests at.")
    guests, tables = _prepare(guests, tables)
    return create_plan(guests, tables, previous, (), time_limit, strict)


def check_records(guests, tables, assignments):
    """Re-check a plan against every hard rule. Return (flags, problems)."""
    guests, tables = _prepare(guests, tables)
    known = {t["table_id"] for t in tables}
    plan = {_text(a.get("guest_id")): _text(a.get("table_id")) for a in assignments}
    unknown = sorted({t for t in plan.values() if t not in known})
    if unknown:
        raise ValueError("Plan uses tables that no longer exist: " + ", ".join(unknown[:5]))
    seated, _ = attending(guests)
    return verify_plan(plan, seated, tables)