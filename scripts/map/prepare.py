"""Fetch Chennai's streets, water, parks and area names from Overture Maps.

    pip install pyarrow shapely
    python scripts/map/prepare.py <work folder>

Writes map.json for draw.cjs, and prints the area names for lib/delivery-map.ts.
The bounds must stay the same as MAP in lib/delivery-map.ts.
"""
import json
import math
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
import shapely

RELEASE = "2026-12-16.0"
WEST, SOUTH, EAST, NORTH = 79.84, 12.72, 80.50, 13.30
WIDTH = 100_000
AREAS = """Adyar|Mylapore|Egmore|Nungambakkam|Kodambakkam|Ashok Nagar|Vadapalani|Koyambedu|Kilpauk|Perambur|Ambattur|Avadi
Valasaravakkam|Poonamallee|Saidapet|Besant Nagar|Thiruvanmiyur|Perungudi|Thoraipakkam|Sholinganallur|Medavakkam
Pallikaranai|Madipakkam|Nanganallur|Pallavaram|Chromepet|Perungalathur|Kundrathur|Triplicane|George Town|Royapuram
Tondiarpet|Neelankarai|Mangadu|Madhavaram|Kelambakkam|Vandalur|Maduravoyal|Red Hills""".replace("\n", "|").split("|")

mercator = lambda lat: math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
K = WIDTH / math.radians(EAST - WEST)
place = lambda lon, lat: [round(math.radians(lon - WEST) * K), round((mercator(NORTH) - mercator(lat)) * K)]
flat = lambda coords: [v for lon, lat in coords for v in place(lon, lat)]
AROUND = shapely.box(WEST - 0.03, SOUTH - 0.03, EAST + 0.03, NORTH + 0.03)


def source():
    options = dict(anonymous=True, region="us-west-2")
    if proxy := os.environ.get("HTTPS_PROXY"):
        p = urlparse(proxy)
        options["proxy_options"] = dict(scheme=p.scheme, host=p.hostname, port=p.port, **({"username": p.username, "password": p.password} if p.username else {}))
    return fs.S3FileSystem(**options)


def fetch(theme):
    data = ds.dataset(f"overturemaps-us-west-2/release/{RELEASE}/theme={theme}/", filesystem=source(), format="parquet")
    f = lambda k: pc.field("bbox", k)
    inside = (f("xmin") < EAST) & (f("xmax") > WEST) & (f("ymin") < NORTH) & (f("ymax") > SOUTH)
    columns = [c for c in ("geometry", "names", "subtype", "class") if c in data.schema.names]
    rows = data.to_table(columns=columns, filter=inside).to_pylist()
    return [(shapely.from_wkb(r["geometry"]), r) for r in rows]


def parts(shape, kind):
    shape = shapely.intersection(shape if kind == "LineString" else shapely.make_valid(shape), AROUND)
    return [p for p in getattr(shape, "geoms", [shape]) if p.geom_type == kind and not p.is_empty]


lines = lambda shape: [flat(p.coords) for p in parts(shape, "LineString")]
areas = lambda shape: [[flat(ring.coords) for ring in [p.exterior, *p.interiors]] for p in parts(shape, "Polygon")]


def main(folder):
    themes = ["transportation/type=segment", "base/type=water", "base/type=land_use", "base/type=land", "divisions/type=division"]
    with ThreadPoolExecutor(5) as pool:
        streets, water, use, land, places = pool.map(fetch, themes)

    out = dict(width=WIDTH, height=place(WEST, SOUTH)[1], roads={}, rail=[], sea=[], lake=[], river=[], stream=[], park=[])
    level = dict(motorway="a", trunk="a", primary="b", secondary="c", tertiary="d", residential="e", unclassified="e", living_street="e")
    for shape, r in streets:
        if r["subtype"] == "rail":
            out["rail"] += lines(shape)
        elif r["subtype"] == "road" and r["class"] in level:
            out["roads"].setdefault(level[r["class"]], []).extend(lines(shape))
    # The sea comes in several pieces. As one shape it has no line where they meet.
    out["sea"] = areas(shapely.union_all([shapely.make_valid(s) for s, r in water if r["subtype"] == "ocean"]))
    for shape, r in water:
        if "Polygon" in shape.geom_type:
            if r["subtype"] not in ("ocean", "physical"):
                out["lake"] += areas(shape)
        elif "Line" in shape.geom_type:
            out["river" if r["class"] in ("river", "canal") else "stream"] += lines(shape)
    for shape, r in use:
        if r["subtype"] in ("park", "protected", "golf", "recreation"):
            out["park"] += areas(shape)
    for shape, r in land:
        if r["subtype"] in ("forest", "wetland", "shrub"):
            out["park"] += areas(shape)
    with open(os.path.join(folder, "map.json"), "w") as f:
        json.dump(out, f, separators=(",", ":"))

    found = {}
    rank = dict(locality=0, macrohood=1, neighborhood=2)
    for shape, r in places:
        name = dict(r["names"].get("common") or []).get("en", r["names"]["primary"])
        if name in AREAS and r["subtype"] in rank and rank[r["subtype"]] < found.get(name, (9,))[0]:
            found[name] = (rank[r["subtype"]], *place(shape.x, shape.y))
    print("missing:", [a for a in AREAS if a not in found])
    print("\n".join(f'  {{ name: "{a}", x: {found[a][1]}, y: {found[a][2]} }},' for a in AREAS if a in found))


if __name__ == "__main__":
    main(sys.argv[1])
