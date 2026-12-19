import type { Beat, Settings } from "./library";

export type Mode = "art" | "edit" | "asmr" | "presenter" | "reference" | "brief" | "saas";
export interface Recipe {
  id:string; name:string; family:string; output:string; mode:Mode;
  label:string; example:string; detail:string; steps:string[]; review:string[];
}
import catalogue from "../../../resources/template-studio/production/recipes.json";
export const recipes: Recipe[] = catalogue as Recipe[];
export const initial=(id:string):Settings=>({version:1,recipe:id,brand:"",assetId:"",lines:"",detail:"",color:"#4f46e5",ratio:"9:16",position:"bottom",size:38});
export const linesFor=(s:Settings)=>s.lines.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
export function prompt(game:string,world:string){
  const material=world.trim();
  const patterns=[
    {match:/bubble|gel|pop\b|squish/i,world:"translucent jelly with bright fruit-colored cores on a pale blue glass surface",
      touch:"A tiny rounded glass plunger gently presses into a soft dome. The wall dimples and rolls into a clear ring, then slowly springs back as the plunger lifts",
      sound:"a soft suction squeak, a wet release and the short wobble of the jelly"},
    {match:/bead|ceramic|marble|pearl|ball\b/i,world:"glazed ceramic pieces in shallow satin-glaze channels under soft window light",
      touch:"A slender felt-tipped tool rolls one glossy piece slowly along the lip of its starting pocket. It slips over the ridge, circles once and settles exactly in the pocket",
      sound:"the soft drag of felt, a ceramic tick at the lip and a descending circular rattle"},
    {match:/cork|wood|tile|domino|path/i,world:"hand-cut wooden tiles, warm cork inlays and shallow tracks with smooth bevels",
      touch:"A flat burnisher glides along a raised edge in one slow pass. Fine ridges compress one after another and the newly polished bevel catches the light as the burnisher rises",
      sound:"the grainy scrape of the tool, a soft dry rasp and one quiet tap at the corner"},
    {match:/sand|clay|shape|mold|mould/i,world:"fine pressed clay in a stone tray with warm grazing light",
      touch:"A small embossed stamp descends into a soft piece. A narrow ridge gathers around its edge. The stamp rocks once, releases and leaves a crisp recessed symbol",
      sound:"a low granular crunch, a tiny release and grains skittering over stone"},
    {match:/.*/,world:"satin-finished tactile game pieces in a fitted tray under diffused studio light",
      touch:"A small padded tool seats one real piece into its starting position. The piece gives slightly, slides against the fitted edge, then settles flush as the tool lifts away",
      sound:"a close textured rub, a short scrape and the quiet click of the piece seating"}
  ];
  const p=patterns.find(v=>v.match.test(material))!;
  const action=material&&p!==patterns.at(-1)?p:patterns.find(v=>v.match.test(game))!;
  return {
    shot:"One single continuous shot from the first frame to the last: no cuts, no jump cuts, no dissolves, no crossfades, no fades, no flashes, no skipped frames. One camera, one unbroken take.",
    frame:"Vertical 9:16, 10 seconds. The picture fills the whole frame edge to edge at every moment: no borders, no bands, no letterboxing, no blurred fill, no frame inside the frame.",
    look:"One look for the whole clip: "+(material||action.world)+". Nothing changes style. The same material, lighting, shadows and relative sizes carry through the reveal.",
    camera:"Open in extreme close-up just above the playing surface. Stay locked for five to six seconds while the tool works. As it clears the piece, pull straight back and rise in one steady move to an overhead view. Ease to a stop and hold perfectly still for the last two seconds.",
    action:"The game is "+game+". Begin on an actual playable piece with a glimpse of its neighbors softly out of focus. "+action.touch+". The tool leaves the frame. As the last tiny movement settles, the pullback reveals adjacent pieces, their play area and then the full board, all already there. Blank control panels slide into their final positions as the camera stops.",
    board:"Make an original starting position for "+game+". Show a small fixed set of contrasting forms, distinguishable by shape as well as color. Leave space for the first move. Make at least two legal moves possible from the visible starting state.",
    end_frame:"From directly above, the whole play area fills the frame side to side. Every piece is visible, unobstructed and idle. Two empty rounded panels and one touch control use the same materials as the board. Nothing moves by itself.",
    continuity:"Keep the opening piece in its starting position through the reveal. Preserve all contact shadows and neighboring pieces. Only perspective and focus change during the camera move.",
    audio:"Close-miked ASMR: "+action.sound+". Synchronize each sound with contact. Then quiet room tone. No music, no voice.",
    avoid:"Cuts, dissolves, crossfades, double exposures, a change of style, flashes, skipped frames, sudden jumps, borders, bands, letterboxing, blurred fill, slow-motion footage, automatic gameplay, text, letters, numbers, logos, recognizable characters, brand names and watermarks."
  };
}
export interface Analysis {duration:number; candidates:number[]; width:number; height:number}
export function portableBrand(s:Settings){
  if(!s.kit)return undefined;
  const {id,productId,logoId,...brand}=s.kit;
  return {...brand,name:s.brand,primary:s.color,logo:logoId?"assets/logo.png":null,productImage:s.assetId?"assets/element.png":null};
}

export function shotsFor(s:Settings,a:Analysis,line:string){
  const bounds=[0,...a.candidates,a.duration],k=s.kit;
  return bounds.slice(1).map((end,i)=>{
    const start=bounds[i],last=i===bounds.length-2;
    const role=i===0?"Hook":last?"Call to action":i===1?"Demonstration":"Proof";
    const caption=i===0?line:last?k?.cta||k?.message||s.brand:i===1?k?.message||s.brand:k?.proof||k?.message||s.brand;
    const subject=s.brand||"the product";
    const beat:Beat={role,caption,showProduct:!!s.assetId&&(last||i===1),
      visual:i===0?"Introduce "+subject+" with a new opening shot.":last?"Show "+subject+" and the next action.":
        i===1?"Demonstrate "+(k?.product||subject)+" with your own assets.":"Show evidence for an approved claim.",
      camera:k?.motion||"Review the reference framing and match its pacing with original footage.",
      ...s.beats?.[String(start)]};
    return {start,end,beat:beat.role,camera:beat.camera,overlay:beat.caption,originalReplacement:beat.visual,showProduct:beat.showProduct};
  });
}
export function documentFor(r:Recipe,s:Settings,line:string,analysis?:Analysis){
  if(r.mode==="asmr")return prompt(line,s.detail);
  const base={template:r.id,version:s.version,brand:s.brand,brandKit:portableBrand(s),format:s.ratio,brief:line,context:s.detail,asset:s.assetId?"assets/element.png":null,steps:r.steps,review:r.review};
  if(r.mode==="presenter")return {...base,opening:line,sharedBody:s.detail,checkpoints:["script","voice timing","placement","performance","lip-sync","cutout","opening scene","base edit","alternate hook","review"]};
  if(r.mode==="reference"&&analysis){
    return {...base,source:analysis,shots:shotsFor(s,analysis,line),reviewed:false};
  }
  return base;
}
