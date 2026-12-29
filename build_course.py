"""Download a course from OpenStreetMap: python build_course.py west-end (or any id below). Re-run after the map gets better.

If the map server is busy, add a saved Overpass file: python build_course.py west-end saved.json"""
import json, math, sys, time, urllib.parse, urllib.request

# Where the course is on OpenStreetMap (its outline, or a south,west,north,east box), the file to write and its scorecard
WHERE, FILE, CARD = {"west-end": (108243572, "course.json", "scorecard.json"),
    "outlane": (27140530, "outlane-course.json", "outlane-scorecard.json"),
    "willow-valley": (168054747, "willow-valley-course.json", "willow-valley-scorecard.json"),
    "baildon": ("53.855,-1.80,53.87,-1.765", "baildon-course.json", "baildon-scorecard.json"), # no outline on the map
    "bradford-moor": (140537827, "bradford-moor-course.json", "bradford-moor-scorecard.json")}[sys.argv[1]]
QUERY = (f"[out:json][timeout:25];way({WHERE});map_to_area->.a;" if isinstance(WHERE, int) else "[out:json][timeout:25];") + \
    f"""way[golf~"^(hole|green|tee)$"]({"area.a" if isinstance(WHERE, int) else WHERE});out tags geom;"""

def download():
    if len(sys.argv) > 2:
        return json.load(open(sys.argv[2], encoding="utf-8"))["elements"]
    for attempt in range(3):
        try:
            req = urllib.request.Request("https://overpass-api.de/api/interpreter",
                urllib.parse.urlencode({"data": QUERY}).encode(), {"User-Agent": "golf-gps-build"})
            return json.load(urllib.request.urlopen(req, timeout=30))["elements"]
        except OSError as e:
            print("Map server busy:", e)
            time.sleep(4)
    raise SystemExit("Could not download the map. Nothing was changed. Try again later.")

def yards(a, b):
    k = 111320 * 1.09361
    return math.hypot((a[0] - b[0]) * k, (a[1] - b[1]) * k * math.cos(math.radians(a[0])))

def middle(p):
    return [sum(q[0] for q in p[:-1]) / (len(p) - 1), sum(q[1] for q in p[:-1]) / (len(p) - 1)]

ways = [(w["tags"].get("golf"), w["tags"], [[p["lat"], p["lon"]] for p in w["geometry"]])
        for w in download() if w["type"] == "way" and "tags" in w]
tee_boxes = [middle(p) for kind, _, p in ways if kind == "tee"]
greens = [p for kind, _, p in ways if kind == "green"]
holes = {}
for kind, tags, line in ways:
    if kind != "hole" or "ref" not in tags:
        continue
    n = int(tags["ref"])
    assert n not in holes, f"Hole {n} is on the map twice"
    # Strict 15 yards: holes 15 and 16 end about 30 yards from another hole's green.
    green = min(greens, key=lambda g: yards(line[-1], middle(g)))
    holes[n] = {"n": n, "line": line, "green": green if yards(line[-1], middle(green)) < 15 else None}
assert set(range(1, {"west-end": 17, "bradford-moor": 10}.get(sys.argv[1], 19))) <= set(holes), f"Some holes are missing: {sorted(holes)}"
def aside(t, line): # how far a tee is to the side of the hole's first stretch, in yards
    k, (a, b) = math.cos(math.radians(t[0])), line[:2]
    ux, uy, vx, vy = (b[1] - a[1]) * k, b[0] - a[0], (t[1] - a[1]) * k, t[0] - a[0]
    return abs(ux * vy - uy * vx) / math.hypot(ux, uy) * 111320 * 1.09361
if sys.argv[1] == "bradford-moor":
    # 9 holes played twice. No tees are drawn on the map, so every colour starts from the map's own spot.
    holes.update({n + 9: {**holes[n], "n": n + 9} for n in range(1, 10)})
elif sys.argv[1] != "west-end":
    # The map's line starts from one tee. Where another tee drawn near it fits the card much better, start that colour there.
    for tee, card in json.load(open(CARD)).items():
        for n, h in holes.items():
            length = lambda start: sum(yards(a, b) for a, b in zip([start, *h["line"][1:]], h["line"][1:]))
            off = lambda start: abs(length(start) - card[n - 1]["yards"])
            best = min((t for t in tee_boxes if yards(t, h["line"][0]) < (80 if sys.argv[1] == "outlane" else 125)
                        and (sys.argv[1] == "outlane" or aside(t, h["line"]) < 30)), key=off, default=h["line"][0])
            if (off(best) < 10 or sys.argv[1] != "outlane") and off(best) < off(h["line"][0]) - 10:
                h.setdefault("tees", {})[tee] = [round(v, 7) for v in best]
                print(f"Hole {n} {tee}: {length(best):.0f} yards, card {card[n - 1]['yards']}")
else:
    # The map starts hole 16 in the wrong place. Gary says the white tee is just off the 9th fairway, which fits the card's 487 yards.
    # Yellow and Red are placed on the strip by the 15th green to match the card.
    holes[16]["line"][0] = [53.730655, -1.904846]
    holes[16]["tees"] = {"Yellow": [53.7302, -1.904884], "Red": [53.73009, -1.904889]}
    # The club's 2026 card: 17 and 18 are holes 2 and 3 played again. The club plans a new 18 hole course for 2027/28.
    holes[17], holes[18] = {**holes[2], "n": 17}, {**holes[3], "n": 18}

with open(FILE, "w") as f:
    json.dump({"holes": [holes[n] for n in range(1, 19)]}, f, separators=(",", ":"))
print("Saved. Holes with no green drawn:", [n for n in range(1, 19) if not holes[n]["green"]])
