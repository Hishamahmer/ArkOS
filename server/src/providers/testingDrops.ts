import type { DropBundlePayload } from "./proDrops.js";

// Product decision for this desktop beta. Change only after the test cycle is signed off.
// A subscription is never issued or inferred from this switch.
export const OPEN_TESTING = true;

function director(slug:string, title:string, category:string, brief:string, steps:string[], tokens:Record<string,unknown>):DropBundlePayload {
  return {
    composerPrompt:brief+"\n\n"+steps.map((s,i)=>(i+1)+". "+s).join("\n"),
    skillSlug:"studio-"+slug, skillCategory:category,
    skillMarkdown:["# "+title,brief,"## Production sequence",...steps.map((s,i)=>(i+1)+". "+s),
      "## Review","Check the first frame, final frame and both sides of every cut. Return the editable source, required assets and a preview. Flag missing inputs or an unrendered plan clearly."].join("\n\n"),
    styleTokens:tokens
  };
}

// Locally authored, editable exercises for the five preview-only catalog entries.
// They require no private repository, vault download or licence key.
export const testingDrops:Record<string,DropBundlePayload>={
  "drop-editorial-cobalt-reel":director("cobalt","Editorial Cobalt One-Shot Reel","Motion Graphics",
    "Build a 1080 × 1920 editorial reel at 24 fps from the approved script and reference cutouts. Keep the brand message readable without sound.",[
      "Mark the hook, reversal, supporting evidence and final action on the spoken track. Choose one visual noun per beat.",
      "Cut the subject from its background. Pair a coarse ink halftone with a crisp cobalt silhouette and near-white paper. Keep faces clear and the strongest word in solid ink.",
      "Use one travelling camera. Hold each title for the spoken phrase. Push 8% in 12 frames, mask the cut behind a foreground object, and settle over six frames. Keep the type sharp.",
      "Place a paper tap on the first reveal and a short low impact on the reversal. Target −16 LUFS, then check at phone size."
    ],{fps:24,format:[1080,1920],ink:"#121625",paper:"#faf9f4",cobalt:"#143cff",pushFrames:12,settleFrames:6}),
  "drop-viral-motion-commentary":{
    composerPrompt:"Use the Clean Studio Motion workflow. Start from my script, propose three hooks, then build a white-canvas commentary reel with one prop per idea and speech-led typography.",
    flowTitle:"Clean Studio Motion · 4 beats",
    flowSteps:[
      {title:"Find the opening",kind:"analyze",prompt:"Write a concrete question, a surprising contrast and a consequence. Choose the strongest supported hook. Map each following claim to a source and a spoken interval."},
      {title:"Stage the props",kind:"motion",prompt:"On warm white, frame one dimensional prop per claim with a soft contact shadow. Reserve the central 80% for the prop and title. Match perspective across cuts."},
      {title:"Time the typography",kind:"video",prompt:"Build at 1080 × 1920, 24 fps. Land 2–5 words on their stressed syllables, growing from 90% to 104% and settling to 100% over eight frames. Keep captions clear of platform controls."},
      {title:"Listen and review",kind:"review",prompt:"Duck music under speech, check −16 LUFS and peak below −1.2 dBTP. Review every cut and the final action on a phone."}
    ],styleTokens:{fps:24,paper:"#fafaf8",overshoot:1.04,settleFrames:8}
  },
  "drop-archive-collage-documentary":director("archive","Archive-Collage Documentary","Storytelling",
    "Create an archive-led documentary edit from the supplied sources. Keep an attribution list and label reconstructions.",[
      "Build a dated shot list. Pair each narrated fact with one permitted document, map or photograph. Request an original paper cutout with irregular torn edges for missing illustrative beats.",
      "Separate foreground and background on a warm paper field. Add restrained sepia, grain and a soft directional shadow under the foreground. Keep faces and dates legible.",
      "Sweep a translucent yellow mark behind a key phrase in eight frames. Hold the reveal through the full phrase, then cut on the next stressed word.",
      "Use a dry page turn only for a time jump. Leave a beat of room tone after each important quote and review source labels."
    ],{fps:24,highlight:"#f3d23d",paper:"#e9ddc5",sweepFrames:8}),
  "drop-photo-doodle-music-reel":director("street-doodle","Photo-Doodle Music Reel","Design",
    "Create a music-led reel using my cleared photographs, original drawn character and approved song.",[
      "Mark the downbeats and choose a three-shot loop. Lock a character sheet with silhouette, two ink colors and a consistent stroke width.",
      "Place the character on each photographed ground plane. Match the sun angle with a soft contact shadow, preserve foreground occlusion and keep real photographic grain.",
      "Cut on bars. Land a gesture on beat one, reveal one drawn accent on beat three, then clear it before the next pose. Express frame times as round(beat × fps × 60 / BPM).",
      "Match the last pose to the opening. Preview without audio to catch sliding feet, inconsistent light and mismatched scale."
    ],{fps:24,beatsPerBar:4,accentBeat:3,ink:"#1b1923"}),
  "drop-space-science-explainer":director("science","Minimalist Space & Science Explainer","Motion & 3D",
    "Build a vertical science explainer with a real question, a diagram and a verified conclusion. Use my approved sources for every value.",[
      "Write the question in one sentence. Follow with a measured observation, its mechanism and an implication. Check units and separate observations from predictions.",
      "Draw a dark field with a thin orbit path, primary body and moving marker. For a circular illustration, place the marker at (cx + r cos θ, cy + r sin θ) using elapsed time over one stated period. Label schematic scale.",
      "Use tabular figures, explicit units and one red signal only when a source supports the threshold. Keep the narration synchronized with the marker and hold the final reading.",
      "Compare all labels to the provided data and include source credits."
    ],{fps:24,background:"#080d16",path:"#dbe5f6",alert:"#fa4944",numbers:"tabular-nums"})
};
