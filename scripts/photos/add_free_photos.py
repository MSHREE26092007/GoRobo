"""Makes public/images/free and lib/free-photos.json from the photos chosen in chosen.json.

    pip install pillow
    python3 scripts/photos/add_free_photos.py

Every photo comes from Wikimedia Commons. The licence and the photographer are read from Commons, and a photo
whose licence does not allow use in a shop is refused. See docs/product-pictures.md.
"""
import html, io, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request

from PIL import Image, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "public/images/free")
ALLOWED = re.compile(r"^(CC0|Public domain|CC BY(-SA)? \d\.\d( [a-z]{2})?)$")
SIZE = 640
AGENT = {"User-Agent": "parts-photo-search/1.0"}


def fetch(url):
    """Commons limits how often you may ask. It says how long to wait, so this waits that long."""
    for _ in range(12):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=60).read()
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            wait = int(e.headers.get("retry-after") or 10) + 1
            print(f"Commons asks to wait {wait} seconds", flush=True)
            time.sleep(wait)
    sys.exit(f"Commons is too busy: {url}")


def small_copy(info):
    """The address of a ready-made small copy. Commons asks programs to use these sizes, not the original."""
    folder, name = info["url"].split("?")[0].split("/commons/")[1].rsplit("/", 1)
    size = max([s for s in (960, 500, 330) if s < info["width"]], default=250)
    return f"https://thumb.wikimedia.org/wikipedia/commons/thumb/{folder}/{name}/{size}px-{name}"


def text(value):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", value or ""))).strip()


def facts(files):
    found = {}
    for i in range(0, len(files), 40):
        ask = dict(action="query", format="json", formatversion=2, titles="|".join("File:" + f for f in files[i:i + 40]),
                   prop="imageinfo", iiprop="url|size|extmetadata", iiextmetadatafilter="LicenseShortName|LicenseUrl|Artist|Attribution")
        answer = json.loads(fetch("https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(ask)))
        if "error" in answer:
            sys.exit(answer["error"]["info"])
        for page in answer["query"]["pages"]:
            if "imageinfo" in page:
                found[page["title"][5:]] = page["imageinfo"][0]
    return found


def main():
    chosen = json.load(open(os.path.join(HERE, "chosen.json")))
    known = facts([c["file"] for c in chosen])
    os.makedirs(OUT, exist_ok=True)
    listed = []
    for c in chosen:
        info = known.get(c["file"]) or sys.exit(f"Not on Commons: {c['file']}")
        about = {k: text(v["value"]) for k, v in info["extmetadata"].items()}
        license = {"cc0": "CC0"}.get(about["LicenseShortName"].lower(), about["LicenseShortName"])
        if not ALLOWED.match(license):
            sys.exit(f"{c['file']}: the licence {license} is not allowed")
        path = os.path.join(OUT, c["key"] + ".webp")
        if not os.path.exists(path):
            photo = ImageOps.exif_transpose(Image.open(io.BytesIO(fetch(small_copy(info))))).convert("RGBA")
            photo = Image.alpha_composite(Image.new("RGBA", photo.size, "white"), photo).convert("RGB")
            if "crop" in c:  # left, top, right, bottom, as parts of the whole
                photo = photo.crop([round(v * s) for v, s in zip(c["crop"], photo.size * 2)])
            photo.thumbnail((SIZE, SIZE), Image.LANCZOS)
            photo.save(path, quality=80, method=6)
            print(c["key"], flush=True)
            time.sleep(1)
        listed.append(dict(
            key=c["key"], title=c["title"], by=c.get("by") or about.get("Attribution") or about["Artist"], license=license,
            licenseUrl=(about.get("LicenseUrl") or "").replace("http://", "https://"),
            source="https://commons.wikimedia.org/wiki/File:" + urllib.parse.quote(c["file"].replace(" ", "_"), safe="()'!,"),
            products=c["products"]))
    with open(os.path.join(ROOT, "lib/free-photos.json"), "w") as f:
        json.dump(listed, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(len(listed), "photos,", sum(len(c["products"]) for c in listed), "products")


if __name__ == "__main__":
    main()
