# Style Guide — Swiss Editorial Cobalt + Grey + Black Poster Reel (`DgqLTxXxvNU`)

**Local Copy:** `reference/original.mp4` (`1080×1920 @ 30.000 fps`, `392` frames, `13.067 s`, `390/392` unique frames)  
**Studied:** 2026-12-10 — EVERY SINGLE ONE of the 392 frames inspected at 30 fps (`study/sheets_30fps/sec_01..14.jpg`), inner 9:16 poster perspective-rectified to `540×960` (`study/poster_rectified/ALL_10_SCENES_HERO.jpg`, `scene_01..10.png`, `transitions_T1_to_T9.jpg`), measured via `tools/measure_poster_dna.py`, transcribed via Parakeet (`reference/transcript.json`), and audited via `earshot timeline` & `describe`.

---

## 1. Format, Framing & Motion Spec
- **Resolution & Rate:** `1080×1920` (9:16 vertical), true **30.000 fps** smooth motion (`eff_fps = 29.85`, hold ratio `0.005`). Zero choppy low-fps stutter; every scene glides or breathes continuously until the final closing settle.
- **Outer Wrapper Note:** The IG post wraps the `1080×1920` poster reel inside a tilted dark monitor running a Claude UI mockup (`"Turn my voiceover into a poster reel. Cobalt + grey, clean motion"`). Our master film delivers the **full-bleed `1080×1920` Swiss Editorial Poster Reel itself** at full clarity.
- **Pacing:** Dense editorial cadence (~`160–170 WPM`, `1.0–2.0 s` per poster scene, punctuated by punchy `0.65–1.0 s` rhythm hits). Every phrase lands visually on its exact spoken word onset.

---

## 2. Measured Color System (Strict 4-Value Discipline)
Measured directly from rectified 1:1 poster frames (`study/poster_rectified/visual_dna.json`):

| Role | Measured Hex | Luma / Falloff | Usage |
|---|---|---|---|
| **Warm Editorial Matte Grey Paper** | Center `#c6c3cb`–`#c4c2c3`, Corners `#857d7b` / `#716766` | Mean luma `141–150`, strong tabletop studio radial spotlight + subtle vignette | Light poster grounds (`S01`, `S02`, `S04`) |
| **Moody Slate Grey Paper** | Center `#6f6f6f`–`#747474`, Corners `#21201d` / `#4a4745` | Mean luma `75–101` | Mid-tone cinema/collage posters (`S05`, `S06`) |
| **Pure Matte Black Void** | `#030303` | Mean luma `15–38` | Dramatic dark tonal inversions (`S03`, `S07`, `S08`, `S09`, `S10`) |
| **ONE Electric Cobalt Accent** | **`#2132ee`** (light grounds) / **`#10167f`–`#1828cc`** (slate grounds) | Strictly `7–10%` of frame area when present | Pure flat geometric graphic shapes ONLY (giant cobalt sun disc, cobalt rectangle + `1px` outline frame, small floating satellite orbs, wireframe `+` cross). **NEVER colored body captions!** |
| **Hero Subjects** | Pure monochrome B&W / desaturated silver-grey | High-contrast studio rim-lit photography / 3D sculpture cutouts | Surreal editorial metaphors (man crushed under boulder at PC, sculpted brain, Earth crescent, silhouette on monolith, noir portraits, desaturated 3D characters, rim-lit CCTV lenses, chrome-visor futuristic profile) |
| **Tactile Print Grain** | `grain_sd = 2.6–3.4` (luma std on flat patches) | Fine organic paper/film grain over every grey, slate, and dark midtone | Eliminates sterile flat vector/HTML look |

---

## 3. Typography & Swiss Poster Micro-Furniture
- **Primary Family:** Ultra-tight Swiss Neo-Grotesque (Helvetica Neue / TeX Gyre Heros / Inter tight-tracked at `-0.055em` to `-0.075em`, line-height `0.86–0.92`).
- **Two-Scale Asymmetric Lockups:** Small regular lead-in line (`46–58 px` at `1080w`) directly above bold larger hero line (`84–112 px` at `1080w`), lowercase/sentence case — NEVER generic all-caps TikTok subtitles!
  - Asymmetric offset examples observed: `either` offset-left above `in cinema`; `and` left-aligned + `it` right-aligned directly above `transforming`; `in your own` small above bold `style`.
  - Ink strictly adapts to ground: pure white `#f6f6f4` over dark/black/cobalt/boulder; crisp near-black `#111111` over bright gallery grey & light slate.
- **Z-Depth Type-Subject Layering:** Foreground cutouts physically overlap typography when compositionally motivated (e.g., `S08` CCTV lens hood cleanly overlapping the bottom of `makers`; `S09–S10` giant dark charcoal `#353535` scrolling background marquee running strictly BEHIND the helmeted subject!).
- **Swiss Micro-Furniture (1–3 refined micro-elements per poster, never clutter):**
  - Top-corner editorial slugs (`NEW / EDIT`, circled numbers `②`, `EDIT / VHS 026`, `•••`).
  - Thin `1px` architectural margin hairlines, compass arcs, L-corner brackets (`└`, `┐`), dotted concentric orbit rings.
  - Boxed micro-badges (`[● ■ STUDIO SOUND]`, `DISCOVER` wireframe globe), tiny barcode/QR code, vertical toolbars, solid geometric `□` or figure-8 emblems.

---

## 4. Zero-Repeat Transition Vocabulary (9 Unique Mechanics Measured in Reference)
Every single transition in `DgqLTxXxvNU` is distinct — ZERO repeated wipes:
1. `T1 (f043)`: Continuous rightward-to-leftward horizontal pan-glide across shared warm grey paper (`last3_dx = +2.5`).
2. `T2 (f091)`: Accelerating upward whip with real vertical motion blur (`last3_dy = [-7.5, -3.1, -1.1]`) slamming straight into `#030303` black void.
3. `T3 (f134)`: Exponential camera zoom-through straight into/past the centered white typography (`scale 1→2.8×`) revealing bright backlit gallery paper.
4. `T4 (f172)`: Lateral slide-out drift into beat-locked hard cut onto dark slate + cobalt sun.
5. `T5 (f216)`: **Cobalt-Sun Anchor Match-Cut** — the cobalt circle stays pinned in frame while the outgoing B&W portrait glides right and the incoming 3D cutout glides in from right.
6. `T6 (f264)`: Stark tonal snap-cut (`0 ms` vocal sync) from slate+cobalt directly to pure `#030303` black.
7. `T7 (f284)`: **Subject-Scale Jump-Punch-In** — wide 4-camera cluster (`0.67 s`) cuts instantaneously into a looming hero close-up lens (`1.03 s`).
8. `T8 (f315)`: Directional lateral sweep-out into gliding futuristic profile + scrolling giant charcoal marquee.
9. `T9 (f355)`: **Unbroken Single-Take Tracking Pan** — NO cut at all; camera tracks smoothly rightward across the same visor profile while the giant background marquee morphs behind her and the closing title lands in the open black space on the right.

---

## 5. Audio Architecture (`earshot`-Verified)
- **Measured Reference:** `-14.1 LUFS` integrated, `-1.2 dBTP` true peak, `LRA 2.5 LU`, `0` clipped samples, brightness `1.75 kHz`.
- **Balance:** Confident, crisp male voiceover carrying the reel (`AST Speech 0.76`) over a dark minimalist sub-bass pulse/editorial underscore + punchy low impacts & deep cinematic air whooshes landing within `12 ms` median of cuts (`80%` within `100 ms`).
- **Dynamic Breathing:** Includes a clean mid-reel breath/drop (`0.5–0.65 s`) and a crisp resonant closing tail (`0.8 s`).
- **Workspace Audio Discipline:** Original dark minimalist pulse underscore (NO recycled `bed/warm` lo-fi!) + strictly motivated real transition whooshes, sub-drops, and mechanical/camera foley (NO random `tap/tick/ding/pop` spam on every word!), audited via `earshot describe` + `timeline`.