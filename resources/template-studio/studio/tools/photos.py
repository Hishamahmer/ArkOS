"""Real photographs and film clips that anybody may use, for films about real places, people, events and things.
Searched: the pictures of the Wikipedia article with that title, Wikimedia Commons, NASA, and Openverse (Flickr, museums) when those find too little: it allows ten
searches a day. Only public domain, CC0 and CC BY are kept."""
import html
import io
import json
import random
import re
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

import sheets
from common import PROD, Stop, film_dir, nice, probe, read_json, say, size, still, write_json

AGENT = {"User-Agent": "ArkOS-desktop/1.1 (desktop video app)"}
SMALL, PICTURE_MB, CLIP_MB = 800, 90, 320
Image.MAX_IMAGE_PIXELS = 400_000_000


class Busy(Exception):
    pass


def sensible(url, width):
    """Wikimedia asks for its ready-made sizes, not for originals of 40 megapixels."""
    m = re.fullmatch(r"(https://upload\.wikimedia\.org/wikipedia/\w+)/(\w/\w\w)/([^/?]+\.(?:jpe?g|png|webp))", url, re.I)
    return f"{m.group(1)}/thumb/{m.group(2)}/{m.group(3)}/3840px-{m.group(3)}" if m and width > 3840 else url


def fetch(url, most=8, timeout=30, only_head=False, patient=False):
    """The file at an address, up to `most` megabytes. patient: when the place says "too many requests", wait as long as it asks, twice at most."""
    for wait in ((6, 20, 0) if patient else (0,)):
        try:
            return once(url, most, timeout, only_head)
        except Busy as err:
            if not wait or err.args[0] != "too many requests":
                raise
            time.sleep(max(wait, min(45, err.args[1] if len(err.args) > 1 else 0)))


def once(url, most, timeout, only_head):
    parts = urllib.parse.urlsplit(url)
    if parts.scheme == "http":
        parts = parts._replace(scheme="https")
    if parts.scheme != "https" or not parts.hostname:
        raise Busy("not a web address")
    safe = urllib.parse.urlunsplit(parts._replace(path=urllib.parse.quote(parts.path, safe="/%:@!$&'()*+,;=~-._")))
    try:
        with urllib.request.urlopen(urllib.request.Request(safe, headers=AGENT, method="HEAD" if only_head else "GET"), timeout=timeout) as r:
            size = int(r.headers.get("Content-Length") or 0)
            if only_head:
                return size
            if size > most * 1e6:
                raise Busy(f"{size / 1e6:.0f} MB is too large")
            data = r.read(int(most * 1e6) + 1)
            if len(data) > most * 1e6:
                raise Busy("the file is too large")
            return data
    except urllib.error.HTTPError as err:
        if err.code == 429:
            after = str(err.headers.get("Retry-After") or "")
            raise Busy("too many requests", int(after) if after.isdigit() else 0)
        raise Busy(f"{err.code} {str(err.reason)[:80]}")
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as err:
        raise Busy(str(getattr(err, "reason", err))[:120])


def in_turn(host, gap=1.3):
    """Searches that several films start at the same moment reach a library one after another: it turns away whoever asks too fast."""
    mark = Path(tempfile.gettempdir()) / f"arkos-photo-{re.sub(r'[^a-z0-9]+', '-', host.lower())}.turn"
    for _ in range(40):
        try:
            free = float(mark.read_text(encoding="ascii"))
        except (OSError, ValueError):
            free = 0.0
        now = time.time()
        if now >= free or free > now + 60:
            try:
                mark.write_text(f"{now + gap:.2f}", encoding="ascii")
            except OSError:
                pass
            return
        time.sleep(free - now + random.random() * 0.3)


ENOUGH = 45                                                                      # seconds one search may take, however often a library asks to wait
over = [float("inf")]


def ask(base, **query):
    host = urllib.parse.urlsplit(base).hostname or ""
    patient = "wikimedia" in host or "wikipedia" in host
    for wait in ((5, 14, 0) if patient else (0,)):
        in_turn(host)
        left = over[0] - time.time()
        if left < 2:
            raise Busy("too slow today")
        try:
            return json.loads(fetch(base + "?" + urllib.parse.urlencode(query), most=12, timeout=min(25, left)))
        except ValueError:
            raise Busy("its answer can't be read")
        except Busy as err:
            pause = max(wait, min(30, err.args[1] if len(err.args) > 1 else 0)) + random.random() * 2
            if not wait or err.args[0] != "too many requests" or pause > over[0] - time.time() - 3:
                raise
            time.sleep(pause)


def plain(text, most=90):
    text = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]*>", " ", str(text or "")))).strip()
    text = re.sub(r"^(.{4,}?) \1", r"\1", text)                                    # "Unknown author Unknown author"
    return text[:most].rstrip()


def maker(text):
    """Who made it, in full: a credit must not be cut short. Some pages have a licence text where the name should be."""
    text = plain(text, 200)
    return "" if re.match(r"(this (image|file|work|photo)|public domain|no machine-readable author|see )", text, re.I) else text


def openverse(q, clip):
    if clip:
        return []
    out = []
    for r in ask("https://api.openverse.org/v1/images/", q=q, license="cc0,pdm,by", page_size=20, mature="false").get("results", []):
        lic = {"cc0": "CC0", "pdm": "Public domain", "by": f"CC BY {r.get('license_version') or ''}".strip()}.get(r.get("license"))
        if lic and str(r.get("url", "")).lower().split("?")[0].endswith((".jpg", ".jpeg", ".png", ".webp")):
            w, h = r.get("width") or 0, r.get("height") or 0
            if "editor_1024" in r["url"] and max(w, h) > 1024:                       # the size it gives is the original's, which that site keeps for members
                w, h = round(w * 1024 / max(w, h)), round(h * 1024 / max(w, h))
            out.append({"title": plain(r.get("title")), "by": maker(r.get("creator")), "licence": lic, "licence_url": r.get("license_url") or "", "page": r.get("foreign_landing_url") or "", "file": r["url"],
                        "thumb": r.get("thumbnail") or r["url"], "w": w, "h": h, "from": "Openverse, " + str(r.get("source") or "")})
    return out


def commons(q, clip):
    """The search of Commons is overloaded for hours on some days. The file search of Wikipedia finds the same pictures and doesn't depend on it."""
    def seek(words):
        for site in ("commons.wikimedia", "en.wikipedia", "commons.wikimedia"):
            d = ask(f"https://{site}.org/w/api.php", action="query", format="json", generator="search", gsrnamespace=6, gsrlimit=30, gsrsearch=words + (" filetype:video" if clip else " filetype:bitmap"), **props(clip))
            if not d.get("error"):
                return files(d, clip, "Wikimedia Commons")
            if "busy" not in str(d["error"].get("code")):
                raise Busy(plain(d["error"].get("info")))
        got = around(words, clip)
        if not got:
            raise Busy("its search is overloaded at the moment")
        return got
    got = seek(q)
    thing = re.split(r"\s(?:on|in|at|with|by|near|under|over|from|into|onto|through|during|beside|behind|next)\s", q, flags=re.I)[0].strip()
    if len(got) < 8 and thing != q:                                              # every word has to be found: "empty cup on a table" asks for much, "empty cup" finds more
        try:
            got += seek(thing)
        except Busy:
            pass
    return got


def around(q, clip):
    """No file search answers: the pictures in the articles that fit the words best, and those in the categories of Commons named like these articles."""
    def look(site, **query):
        return ask(f"https://{site}.org/w/api.php", action="query", format="json", **query).get("query") or {}
    titles = [x["title"] for x in look("en.wikipedia", list="search", srnamespace=0, srlimit=4, srsearch=q).get("search", [])]
    if not titles:
        raise Busy("its search is overloaded at the moment")

    def named(title):
        found = ask("https://commons.wikimedia.org/w/api.php", action="opensearch", format="json", namespace=14, limit=1, search=re.sub(r"\s*\(.*", "", title))
        if not (len(found) > 1 and found[1]):
            return []
        d = ask("https://commons.wikimedia.org/w/api.php", action="query", format="json", generator="categorymembers", gcmtitle=found[1][0], gcmtype="file", gcmlimit=40, **props(clip))
        return sorted(files(d, clip, "Wikimedia Commons"), key=lambda c: -c["w"] * c["h"])[:10]

    def quietly(work):
        try:
            return work()
        except (Busy, IndexError, KeyError, TypeError):
            return []
    with ThreadPoolExecutor(4) as ex:
        jobs = [ex.submit(quietly, lambda t=t: named(t)) for t in titles[:3]] + ([] if clip else [ex.submit(quietly, lambda: pictured("|".join(titles)))])
        lists = [j.result() for j in jobs]
    return [x[i] for i in range(max(map(len, lists))) for x in lists if i < len(x)]


def wikipedia(q, clip):
    """The pictures of one article: for a person, a place, a machine or an event with a name this finds more than any search."""
    if clip:
        return []
    return pictured(q[:1].upper() + q[1:])


def pictured(titles):
    d = ask("https://en.wikipedia.org/w/api.php", action="query", format="json", generator="images", titles=titles, redirects=1, gimlimit=50, **props(False))
    return [c for c in files(d, False, "Wikipedia article") if not re.search(r"\b(icon|logo|flag|map|symbol|edit|commons|wiki\w*|ambox|disambig)\b", c["title"], re.I)]


def props(clip):
    return {"prop": "videoinfo", "viprop": "url|size|mime|extmetadata|derivatives", "viurlwidth": 500} if clip else {"prop": "imageinfo", "iiprop": "url|size|mime|extmetadata", "iiurlwidth": 500}


def files(d, clip, place):
    out = []
    for p in sorted((d.get("query") or {}).get("pages", {}).values(), key=lambda x: x.get("index", 0)):
        i = (p.get("videoinfo") or p.get("imageinfo") or [None])[0]
        kind = str((i or {}).get("mime"))
        if not (re.match(r"video/|application/ogg", kind) if clip else kind in ("image/jpeg", "image/png", "image/webp")):
            continue
        m = {k: v.get("value") for k, v in (i.get("extmetadata") or {}).items()}
        code = str(m.get("License") or "").lower()
        if not (code.startswith(("cc0", "pd")) or re.match(r"cc-by-\d", code)):
            continue                                                             # share-alike and non-commercial pictures would bind the whole film
        file, seconds = i["url"], i.get("duration") or 0
        if clip:
            ready = [x for x in i.get("derivatives", []) if 700 <= min(int(x.get("width") or 0), int(x.get("height") or 0)) <= 1100 and "webm" in str(x.get("type"))]
            if ready and (i.get("size") or 0) > 60e6:
                file = max(ready, key=lambda x: int(x.get("width") or 0))["src"]
        out.append({"title": plain(re.sub(r"^File:|\.\w{3,4}$", "", p.get("title", ""))), "by": maker(m.get("Artist")), "licence": "Public domain" if code.startswith("pd") else plain(m.get("LicenseShortName")), "licence_url": m.get("LicenseUrl") or "",
                    "page": i.get("descriptionurl") or "", "file": file, "thumb": i.get("thumburl") or i["url"], "w": i.get("width") or 0, "h": i.get("height") or 0, "seconds": round(float(seconds), 1), "from": place})
    return out


def nasa(q, clip):
    out = []
    for it in ask("https://images-api.nasa.gov/search", q=q, media_type="video" if clip else "image", page_size=20).get("collection", {}).get("items", []):
        d = (it.get("data") or [{}])[0]
        who = d.get("photographer") or d.get("secondary_creator") or ""
        if re.search(r"©|\(c\)|copyright|courtesy", " ".join(str(d.get(k) or "") for k in ("description", "photographer", "secondary_creator", "title")), re.I):
            continue
        thumb = next((x["href"] for x in it.get("links") or [] if x.get("render") == "image" or x.get("rel") == "preview"), "")
        out.append({"title": plain(d.get("title")), "by": maker(who) or f"NASA {d.get('center', '')}".strip(), "licence": "Public domain (NASA)", "licence_url": "https://www.nasa.gov/nasa-brand-center/images-and-media/", "page": f"https://images.nasa.gov/details/{urllib.parse.quote(str(d.get('nasa_id')))}",
                    "file": "", "nasa": str(d.get("nasa_id")), "thumb": thumb, "w": 0, "h": 0, "from": "NASA"})
    return out


PLACES = {"wikipedia": wikipedia, "commons": commons, "nasa": nasa, "openverse": openverse}


def search(q, where=None, clip=False):
    if where and where not in PLACES:
        raise Stop(f'--from {where}: there are {", ".join(PLACES)}.')
    names = [where] if where else ["commons", "nasa"] if clip else ["wikipedia", "commons", "nasa"]
    got, quiet = [], []
    over[0] = time.time() + ENOUGH

    def one(n):
        try:
            return n, PLACES[n](q, clip)
        except Busy as err:
            quiet.append(f"{n} ({err.args[0]})")
            return n, []
    with ThreadPoolExecutor(3) as ex:
        lists = [x for _, x in ex.map(one, names)]
    if not where and not clip:
        lists[-1] = lists[-1][:4]                                                # NASA answers every question with something
    if not where and not clip and sum(len(x) for x in lists) < 12:
        lists.append(one("openverse")[1])
    seen = set()
    for i in range(max((len(x) for x in lists), default=0)):                     # one from each place in turn, so that no place fills the sheet
        for x in lists:
            if i < len(x) and x[i]["title"].lower() not in seen and (not x[i]["w"] or clip or max(x[i]["w"], x[i]["h"]) >= SMALL):
                seen.add(x[i]["title"].lower())
                got.append(x[i])
    got = got[:24]

    def picture(c):
        try:
            im = ImageOps.exif_transpose(Image.open(io.BytesIO(fetch(c["thumb"], most=12, timeout=20)))).convert("RGB")
            return ImageOps.contain(im, (240, 240))
        except (Busy, OSError, ValueError):
            return None
    over[0] = float("inf")                                                       # fetching the one that is taken has its own patience
    with ThreadPoolExecutor(8) as ex:
        shown = list(ex.map(picture, got))
    got = [dict(c, thumb_ok=True) for c, p in zip(got, shown) if p is not None]
    shown = [p for p in shown if p is not None]
    if not got:
        raise Stop(f'Nothing usable was found for "{q}".' + (f" Not reached: {'; '.join(quiet)}." if quiet else "") + ' Use fewer and plainer words ("lighthouse storm"), another --from, or make the picture with studio art.')
    cells = []
    for i, (c, p) in enumerate(zip(got, shown), 1):
        cell = np.full((240, 240, 3), 40, np.uint8)
        a = np.asarray(p)
        y, x = (240 - a.shape[0]) // 2, (240 - a.shape[1]) // 2
        cell[y:y + a.shape[0], x:x + a.shape[1]] = a
        cells.append((cell, f"{i}  {c['licence'][:20]}"))
    write_json(PROD / "review" / "photos.json", {"query": q, "clip": clip, "found": got})
    sheet = sheets.page(cells, 6, PROD / "review" / "photos.jpg", title=f'{"clips" if clip else "photographs"}: {q[:70]}')
    for i, c in enumerate(got, 1):
        say(f"  {i:2d}  {c['title'][:64]}" + (f"  {c['w']} x {c['h']}" if c["w"] else "") + (f"  {c['seconds']:.0f} s" if c.get("seconds") else "") + f"  {c['licence']}  by {(c['by'] or 'unknown')[:60]}  ({c['from']})")
    say(f"Look at {nice(sheet)}. Then: studio photo take <number> <name>")
    if quiet:
        say("Not reached this time: " + "; ".join(quiet) + ".")


def nasa_file(key, clip):
    items = [x["href"] for x in ask(f"https://images-api.nasa.gov/asset/{urllib.parse.quote(key)}").get("collection", {}).get("items", [])]
    order = (("~orig.mp4", "~large.mp4", "~medium.mp4", "~small.mp4", ".mp4", ".mov") if clip else ("~orig.jpg", "~orig.png", "~large.jpg", "~medium.jpg", ".jpg", ".png"))
    for end in order:
        for u in items:
            if u.lower().endswith(end):
                try:
                    if fetch(u, only_head=True) <= (CLIP_MB if clip else PICTURE_MB) * 1e6:
                        return u
                except Busy:
                    continue
    raise Stop("NASA has no file of a usable size for this one: take another number.")


def take(n, name, job=1, part=None):
    """part: only this piece of the picture (left top right bottom, in shares of it), at the picture's own full size: a map or a satellite picture of 20000 px has
    a whole film's worth of details, and enlarging a small copy of it would be soft."""
    if part and not (len(part) == 4 and 0 <= part[0] < part[2] <= 1 and 0 <= part[1] < part[3] <= 1):
        raise Stop("--part needs left top right bottom in shares of the picture, like --part 0.62 0.30 0.90 0.75")
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", name):
        raise Stop(f'The name "{name}": use lower-case letters, digits and - only.')
    d = read_json(PROD / "review" / "photos.json", {})
    found = d.get("found") or []
    if not 1 <= n <= len(found):
        raise Stop(f"The last search found {len(found)} (1 to {len(found)})." if found else 'Search first: studio photo "lighthouse storm"')
    c, clip = found[n - 1], bool(d.get("clip"))
    folder = film_dir(job) / "photos"
    folder.mkdir(parents=True, exist_ok=True)
    try:
        url = c["file"] or nasa_file(c["nasa"], clip)
        raw = fetch(url if clip or part else sensible(url, c["w"]), most=CLIP_MB if clip else PICTURE_MB * (2 if part else 1), timeout=300, patient=True)
    except Busy as err:
        raise Stop(f"Number {n} can't be fetched ({err.args[0]}): take another one, or try this one again in a minute.")
    if clip:
        out = folder / (name + (".webm" if url.lower().split("?")[0].endswith((".webm", ".ogv", ".ogg")) else ".mp4"))
        out.write_bytes(raw)
        p = probe(out)
        if not p["video"]:
            raise Stop(f"Number {n} is not a video the studio can read: take another one.")
        big = f"{p['w']} x {p['h']}, {p['seconds']:.1f} s"
    else:
        try:
            im = ImageOps.exif_transpose(Image.open(io.BytesIO(raw)))
            if part:
                im = im.crop([round(v * im.size[i % 2]) for i, v in enumerate(part)])
            im = ImageOps.contain(im.convert("RGB"), (3600, 3600)) if max(im.size) > 3600 else im.convert("RGB")
        except (OSError, ValueError):
            raise Stop(f"Number {n} is not a picture the studio can read: take another one.")
        out = folder / (name + ".jpg")
        im.save(out, quality=95)
        big = f"{im.size[0]} x {im.size[1]}"
        w, h = size()
        k = max(w * 1.1 / im.size[0], h * 1.1 / im.size[1])
        soft = f"It is small: filling the frame enlarges it {k:.1f} times and looks soft. Show it inside a frame, at most {round(im.size[0] * 1.3)} px wide, or take a larger one." if k > 1.7 else ""
    credits = read_json(folder / "credits.json", {})
    credits[out.name] = {k: c[k] for k in ("title", "by", "licence", "licence_url", "page", "from")}
    write_json(folder / "credits.json", credits)
    must = [f'{v["title"]}, by {v["by"] or "unknown"}, {v["licence"]}, {v["page"]}' for v in credits.values()]
    (folder / "credits.txt").write_text("Pictures used:\n" + "\n".join("- " + x for x in must) + "\n", encoding="utf-8", newline="\n")
    say(f"Saved {nice(out)} ({big}). {c['licence']}, by {c['by'] or 'unknown'}: {c['page']}")
    say(f"The credit is in {nice(folder / 'credits.txt')}" + (": CC BY needs it where the film is posted, so tell the owner." if "BY" in c["licence"] else "."))
    if not clip and soft:
        say(soft)
    if clip:
        say(f'Use it in film/edit.json: {{"id": "{name}", "src": "{nice(out)}", "from": 0, "to": 3}} under "shots".')
    else:
        say(f'Now add it to film/art/art.json, then run studio art {name}:  {{"name": "{name}", "src": "{nice(out)}", "key": "photo"}}   (or "key": "object" / "person" for a cut-out)')
