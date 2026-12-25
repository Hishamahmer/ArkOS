"""ArkOS studio: the tools of one production. ArkOS runs this file; an agent calls it as  ./studio.cmd <tool> [options]"""
import os
import sys
import traceback

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
for stream in (sys.stdout, sys.stderr):
    stream.reconfigure(encoding="utf-8", errors="replace")

HELP = """The studio's tools (run from the production folder). Add  --job 2  for the second output of a batch.

  studio status                       what is there, what is missing, what the last check said
  studio start                        put the style's working base into film/
  studio format [16:9]                the film's shape: 9:16, 4:5, 1:1 or 16:9. Set it first, when the creator asks for another one
  studio vary --job 2 [--from 1]      output 2 begins as a copy of output 1's film: change only what differs (another opening, another name)
  studio voices                       the free voices          studio voice [--again]     speak film/script.json and time every word
  studio art [name ...] [--again name] [--plan] [--help]       make and cut out the pictures of film/art/art.json (the owner's own too)
  studio image out.png --prompt-file p.txt [--shape 2:3] [--ref a.png]      one picture, anywhere in this production
  studio inputs                       everything the owner supplied, looked at once: sheets, shots, words, colours, texts
  studio photo "words" [--from nasa] [--video]                  real, openly licensed photographs     studio photo take 3 name
  studio photo take 3 map --part 0.60 0.3 0.85 0.8              only that piece (left top right bottom), at the picture's full size
  studio words file.mp4 [--from 3 --to 60]                      what is said in a video or recording, with its seconds
  studio cuts file.mp4                                          every shot of a video, with its seconds and frames
  studio apart [file.mp4]             a reference taken apart: shots, camera, faces, words, events and sound, on your film's frames
  studio edit [--help]                make the film's own clips from footage: film/edit.json (passage, crop, pauses, word times)
  studio beats song.mp3               a song's beats as the film's frames
  studio build                        make the page from film/src and check it
  studio look [seconds ...] [--scene 3]                         stills on one sheet, in seconds instead of minutes
  studio example [film] [scene]       the style's finished films, scene by scene: how a thing looks and the source that makes it
  studio world                        a film set in real 3D (light, lens, materials, solid letters): how to use it, and a small film to start from
  studio sounds [word|moods]          the sound bank           studio sound                 mix voice, score, foley and rooms
  studio draft                        a quick render with sound, its sheets, and every check
  studio final                        the full render, finished and mixed, into exports/, and every check
  studio check                        measure the export again
  studio compare                      the export beside the reference, as one video
  studio version [2]                  the versions ArkOS kept of this film; with a number, that one is back, film and source
  studio sheet file.mp4 [--every 0.5] [--from 3 --to 6]        any video on one sheet     studio frames file.mp4 --at 4.2
  studio frames file.mp4 --at 4.2 --save film/photos/x.png     that one picture in full size (--at end: the last one)
"""


def option(args, name, take=1, default=None):
    if name not in args:
        return default
    i = args.index(name)
    got = args[i + 1:i + 1 + take]
    if len(got) < take:
        raise SystemExit(f"{name} needs a value.")
    del args[i:i + 1 + take]
    return got[0] if take == 1 else got


def flag(args, name):
    if name in args:
        args.remove(name)
        return True
    return False


def main(argv):
    import common
    from common import PROD, Stop, film_dir, inside, nice, output_path, probe, production, read_json, say
    if not argv or argv[0] in ("help", "-h", "--help"):
        return say(HELP)
    verb, args = argv[0], list(argv[1:])
    job = common.JOB = int(option(args, "--job", default=1))
    if verb == "status":
        return status(job)
    if verb == "start":
        import film
        return film.start(job)
    if verb == "format":
        return common.shape(args[0] if args else None)
    if verb == "vary":
        import film
        return film.vary(job, int(option(args, "--from", default=1)))
    if verb == "voices":
        import voice
        return voice.voices()
    if verb == "voice":
        import voice
        return voice.make(job, again=flag(args, "--again"))
    if verb == "inputs":
        import inputs
        return inputs.make()
    if verb == "beats":
        import inputs
        if len(args) != 1 or not inside(args[0]).is_file():
            raise Stop("studio beats <a song of this production>")
        return inputs.song(inside(args[0]), job)
    if verb == "photo":
        import photos
        where, clip = option(args, "--from"), flag(args, "--video")
        if args and args[0] == "take":
            part = None
            if "--part" in args:
                i = args.index("--part")
                try:
                    part = [float(v.strip(",")) for v in args[i + 1:i + 5]]
                except ValueError:
                    part = []
                if len(part) != 4:
                    raise Stop("--part needs left top right bottom in shares of the picture, like --part 0.62 0.30 0.90 0.75")
                del args[i:i + 5]
            if len(args) != 3 or not args[1].isdigit():
                raise Stop("studio photo take <number on the sheet> <name for it> [--part left top right bottom]")
            return photos.take(int(args[1]), args[2], job, part)
        if not args:
            raise Stop('studio photo "what to look for" [--from wikipedia|commons|nasa|openverse] [--video]')
        return photos.search(" ".join(args), where, clip)
    if verb == "art":
        import art
        if "--help" in args or "help" in args:
            return say(art.__doc__)
        plan, again = flag(args, "--plan"), []
        if "--again" in args:
            i = args.index("--again")
            again, args = args[i + 1:], args[:i]
        return art.make(job, names=args, again=again, plan=plan)
    if verb == "image":
        import images
        text = option(args, "--prompt")
        source = option(args, "--prompt-file")
        shape, refs = option(args, "--shape", default="1:1"), []
        while "--ref" in args:
            refs.append(inside(option(args, "--ref")))
        if source:
            text = inside(source).read_text(encoding="utf-8")
        if not text or len(args) != 1 or not args[0].lower().endswith(".png"):
            raise Stop("studio image <file.png> --prompt-file <text file> [--shape 1:1|2:3|3:2|9:16|16:9] [--ref picture.png]")
        out = inside(args[0])
        if out.exists():
            raise Stop(f"{nice(out)} already exists. Choose another name.")
        images.generate(text, out, shape, refs)
        return say(f"Made {nice(out)}, {probe(out)['w']} x {probe(out)['h']}. Look at it before you use it.")
    if verb in ("words", "cuts"):
        import footage
        a, b = option(args, "--from"), option(args, "--to")
        if len(args) != 1 or not inside(args[0]).is_file():
            raise Stop(f"studio {verb} <a video or sound file of this production>")
        return footage.tell_words(inside(args[0]), float(a or 0), float(b) if b else None) if verb == "words" else footage.tell_cuts(inside(args[0]))
    if verb == "apart":
        import apart
        if "--help" in args or "help" in args:
            return say(apart.__doc__)
        return apart.take(inside(args[0]) if args else None)
    if verb == "edit":
        import edit
        return say(edit.__doc__) if "--help" in args or "help" in args else edit.make(job)
    if verb == "build":
        import film
        rows = film.build(job)
        return 1 if any(r["severity"] == "error" for r in rows) else 0
    if verb == "look":
        import film
        scene = option(args, "--scene")
        return film.look(job, at=[float(a.rstrip("s")) for x in args for a in x.split(",") if a], scene=int(scene) if scene else None)
    if verb == "example":
        import examples
        return examples.example(args[0] if args else "", int(args[1]) if len(args) > 1 and args[1].isdigit() else None)
    if verb == "world":
        import film
        return film.world(job)
    if verb == "compare":
        import film
        return film.compare(job)
    if verb == "sounds":
        import sound
        return sound.listing(args[0] if args else "")
    if verb == "sound":
        import sound
        pic = next((p for p in (film_dir(job) / "renders" / "picture-delivery.mp4", film_dir(job) / "renders" / "picture-draft.mp4") if p.exists()), None)
        return sound.make(job, seconds=probe(pic)["seconds"] if pic else None)
    if verb == "draft":
        import film
        return film.draft(job)
    if verb == "final":
        import film
        return film.final(job)
    if verb == "check":
        import gate
        if flag(args, "--sheets"):
            import film
            film.sheets_of(output_path(job), job, "final" if job == 1 else f"final-{job}")
        return gate.run_check(job)
    if verb in ("sheet", "frames"):
        import sheets
        every, a, b, at, save = float(option(args, "--every", default=0.5)), option(args, "--from"), option(args, "--to"), option(args, "--at"), option(args, "--save")
        if len(args) != 1:
            raise Stop(f"studio {verb} <video in this production> ...")
        path = inside(args[0])
        out = PROD / "review" / f"{verb}-{path.stem}.jpg"
        if verb == "frames" and (save or at == "end"):
            return sheets.keep_frame(path, at, inside(save or f"film/photos/{path.stem}-last.png"))
        if verb == "frames":
            return say("Look at " + nice(sheets.burst(path, round(float(at or 0) * (probe(path)["fps"] or 30)), out)))
        a = float(a or 0)
        for p in sheets.overview(path, out, every=every, start=a, seconds=float(b) - a if b else None):
            say("Look at " + nice(p))
        return
    raise Stop(f'"{verb}" is not a studio tool.\n\n' + HELP)


def status(job):
    from common import PROD, film_dir, nice, output_path, production, read_json, say
    import film as f
    d, p = film_dir(job), production()
    say(f"{p.get('template', 'Production')} ({p.get('recipe')}), job {job} of {len(p.get('outputs', []))}, output {nice(output_path(job))}")
    for name, path in (("script", d / "script.json"), ("voice and word times", d / "voice" / "lines.json"), ("picture list", d / "art" / "art.json"), ("page source", d / "src" / "film.html"),
                       ("built page", d / "hf" / "index.html"), ("sound plan", d / "sound" / "sound.json"), ("draft", PROD / "review" / "draft.mp4"), ("final", output_path(job))):
        if path.exists() or name in ("draft", "final"):
            say(f"  {'yes' if path.exists() else 'no ':3} {name}: {nice(path)}")
    c = read_json(PROD / "review" / f"check-{job:03d}.json", {})
    if c:
        import gate
        gate.report(c)


if __name__ == "__main__":
    from common import Stop
    try:
        sys.exit(main(sys.argv[1:]) or 0)
    except Stop as err:
        print(str(err), flush=True)
        sys.exit(1)
    except SystemExit:
        raise
    except Exception:
        traceback.print_exc()
        sys.exit(2)
