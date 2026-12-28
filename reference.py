"""Check solve() with exhaustive stage fills and vertex deletions on small grids."""

from collections import Counter, deque
import json
from pathlib import Path
import random
import subprocess


SEED = 20261228
LAYOUTS = 1024
BATCH = """
import { readFileSync } from 'node:fs';
import { solve } from './core.mjs';
const cases = JSON.parse(readFileSync(0, 'utf8'));
const results = cases.map(input => {
    const { levels, required, path } = solve(input);
    return { levels, required, path };
});
process.stdout.write(JSON.stringify(results));
"""


def layouts():
    # Width, height, elevations, source, target, excluded cell.
    yield 4, 2, [0, 1, 1, 0, 0, 0, None, None], 0, 3, None
    yield 1, 1, [-3], 0, 0, None
    yield 1, 5, [-1, 2, 2, 2, -1], 4, 0, 2
    yield 5, 1, [4, -2, -1, 1, -4], 0, 4, None
    yield 2, 2, [-2, None, None, -2], 0, 3, None
    yield 3, 3, [0, 0, 0, 0, 7, 0, 0, 0, 0], 3, 5, None
    yield 3, 3, [0] * 9, 3, 5, 4
    yield 3, 3, [1, None, 1, 1, None, 1, 1, None, 1], 0, 2, None

    rng = random.Random(SEED)
    for i in range(LAYOUTS):
        width, height = rng.randint(1, 7), rng.randint(1, 7)
        size = width * height
        source = rng.randrange(size)
        target = source if i % 13 == 0 else rng.randrange(size)
        # Vary the number of equal elevations and the degree of fragmentation.
        radius = rng.choice([0, 1, 2, 8, 100])
        mask_rate = rng.choice([0, 0.15, 0.35, 0.6])
        z = [rng.randint(-radius, radius) if j in (source, target)
             or rng.random() >= mask_rate else None for j in range(size)]
        internal = [j for j, value in enumerate(z)
                    if value is not None and j not in (source, target)]
        blocked = rng.choice(internal) if internal and rng.randrange(2) else None
        yield width, height, z, source, target, blocked


def scenarios():
    for width, height, z, source, target, blocked in layouts():
        for neighbors in (4, 8):
            yield dict(width=width, height=height, z=z, source=source,
                       target=target, neighbors=neighbors, blocked=blocked)


def adjacent(a, b, case):
    ay, ax = divmod(a, case["width"])
    by, bx = divmod(b, case["width"])
    dx, dy = abs(ax - bx), abs(ay - by)
    return (dx + dy if case["neighbors"] == 4 else max(dx, dy)) == 1


def reference(case, counts):
    s, t, z = case["source"], case["target"], case["z"]
    active = {j: value for j, value in enumerate(z)
              if value is not None and j != case["blocked"]}
    edges = {a: [b for b in active if adjacent(a, b, case)] for a in active}

    def fill(stage, removed=None):
        if active[s] > stage:
            return {}
        distance = {s: 0}
        queue = deque([s])
        while queue:
            a = queue.popleft()
            for b in edges[a]:
                if b != removed and active[b] <= stage and b not in distance:
                    distance[b] = distance[a] + 1
                    queue.append(b)
        return distance

    # Connectivity changes only at observed elevations. Start each fill afresh.
    levels = [None] * len(z)
    shortest = None
    for stage in sorted(set(active.values())):
        counts["stage_fills"] += 1
        distance = fill(stage)
        for j in distance:
            if levels[j] is None:
                levels[j] = stage
        if shortest is None and t in distance:
            shortest = distance[t]

    required = set()
    if shortest is not None:
        for j in active.keys() - {s, t}:
            counts["deletion_fills"] += 1
            if t not in fill(levels[t], removed=j):
                required.add(j)
    return levels, required, shortest


def check(case, expected, result):
    levels, required, shortest = expected
    actual = result["levels"]
    if actual != levels or any(v is not None and type(v) is not int for v in actual):
        raise ValueError(f"levels should be {levels}")
    ids = result["required"]
    if (not isinstance(ids, list) or any(type(j) is not int for j in ids)
            or sorted(ids) != sorted(required)):
        raise ValueError(f"required should contain {sorted(required)}")
    path = result["path"]
    if shortest is None:
        if path != []:
            raise ValueError("unreachable target has a path")
        return
    s, t = case["source"], case["target"]
    if not isinstance(path, list) or not path or path[0] != s or path[-1] != t:
        raise ValueError("wrong path endpoints")
    for j in path:
        if type(j) is not int or not 0 <= j < len(levels):
            raise ValueError("invalid cell ID")
        value = case["z"][j]
        if j == case["blocked"] or value is None or value > levels[t]:
            raise ValueError("path crosses an unavailable cell")
    if any(not adjacent(a, b, case) for a, b in zip(path, path[1:])):
        raise ValueError("path jumps between cells")
    if len(path) != shortest + 1:
        raise ValueError(f"path should have {shortest} steps")


def mutation_test(case, expected, result):
    # The first four-neighbor fixture also admits a legal two-step detour.
    changes = {
        "wrong_off_path_level": {"levels": result["levels"][:4] + [9] + result["levels"][5:]},
        "missing_required": {"required": []},
        "illegal_jump": {"path": [0, 2, 1, 3]},
        "longer_path": {"path": [0, 4, 5, 1, 2, 3]},
    }
    for name, change in changes.items():
        try:
            check(case, expected, result | change)
        except ValueError:
            continue
        raise AssertionError(f"checker accepted {name}")
    return list(changes)


def main():
    cases = list(scenarios())
    run = subprocess.run(["node", "--input-type=module", "-e", BATCH],
                         cwd=Path(__file__).resolve().parent,
                         input=json.dumps(cases), text=True,
                         stdout=subprocess.PIPE, check=True)
    results = json.loads(run.stdout)
    counts = Counter()
    for i, (case, result) in enumerate(zip(cases, results, strict=True)):
        expected = reference(case, counts)
        try:
            check(case, expected, result)
        except (KeyError, TypeError, ValueError) as exc:
            raise AssertionError(f"case {i}: {case}\nreceived {result}\n{exc}") from exc
        if i == 0:
            rejected = mutation_test(case, expected, result)
        counts[f"neighbors_{case['neighbors']}"] += 1
        counts["cells_checked"] += len(case["z"])
        counts["blocked"] += case["blocked"] is not None
        counts["same_endpoint"] += case["source"] == case["target"]
        counts["unreachable"] += expected[2] is None
        counts["with_required"] += bool(expected[1])
        heights = [v for v in case["z"] if v is not None]
        counts["negative"] += min(heights) < 0
        counts["tied"] += len(set(heights)) < len(heights)
        counts["flat"] += len(set(heights)) == 1
    print(json.dumps(dict(seed=SEED, random_layouts=LAYOUTS, cases=len(cases),
                          mismatches=0, mutations_rejected=rejected, **counts),
                     indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
