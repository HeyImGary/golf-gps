"""Download Halifax West End from OpenStreetMap into course.json. Re-run after greens are added to the map.

If the map server is busy, pass a saved Overpass file: python build_course.py saved.json"""
import json, math, sys, time, urllib.parse, urllib.request

COURSE = 108243572  # OpenStreetMap way for "West End Golf Club"
QUERY = f"""[out:json][timeout:25];way({COURSE});map_to_area->.a;
way[golf~"^(hole|green)$"](area.a);out tags geom;"""

def download():
    if len(sys.argv) > 1:
        return json.load(open(sys.argv[1], encoding="utf-8"))["elements"]
    for attempt in range(3):
        try:
            req = urllib.request.Request("https://overpass-api.de/api/interpreter",
                urllib.parse.urlencode({"data": QUERY}).encode(), {"User-Agent": "golf-gps-build"})
            return json.load(urllib.request.urlopen(req, timeout=30))["elements"]
        except OSError as e:
            print("Map server busy:", e)
            time.sleep(4)
    raise SystemExit("Could not download the map. course.json was not changed. Try again later.")

def yards(a, b):
    k = 111320 * 1.09361
    return math.hypot((a[0] - b[0]) * k, (a[1] - b[1]) * k * math.cos(math.radians(a[0])))

def middle(p):
    return [sum(q[0] for q in p[:-1]) / (len(p) - 1), sum(q[1] for q in p[:-1]) / (len(p) - 1)]

ways = [(w["tags"].get("golf"), w["tags"], [[p["lat"], p["lon"]] for p in w["geometry"]])
        for w in download() if w["type"] == "way" and "tags" in w]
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
assert set(range(1, 17)) <= set(holes), f"Expected holes 1 to 16, got {sorted(holes)}"
# The map starts hole 16 in the wrong place. Gary says the white tee is just off the 9th fairway, which fits the card's 487 yards.
# Yellow and Red are placed on the strip by the 15th green to match the card.
holes[16]["line"][0] = [53.730655, -1.904846]
holes[16]["tees"] = {"Yellow": [53.7302, -1.904884], "Red": [53.73009, -1.904889]}
# The club's 2026 card: 17 and 18 are holes 2 and 3 played again. The club plans a new 18 hole course for 2027/28.
holes[17], holes[18] = {**holes[2], "n": 17}, {**holes[3], "n": 18}

with open("course.json", "w") as f:
    json.dump({"holes": [holes[n] for n in range(1, 19)]}, f, separators=(",", ":"))
print("Saved. Holes with no green drawn:", [n for n in range(1, 19) if not holes[n]["green"]])
