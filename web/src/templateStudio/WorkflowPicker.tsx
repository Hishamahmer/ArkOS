import type { PageRoute } from "../types";
import { recipes } from "./recipes";

export const purpose:Record<string,string>={
  phone:"Add a headline to your screenshot and download a phone mockup as a PNG.",
  callout:"Highlight one feature, button or icon in a graphic.",
  overlay:"Add a logo or screenshot to your clip and export the result as an MP4.",
  saas:"Choose screens from a recording and preview the demo here. A connected AI tool creates the finished ads.",
  asmr:"Plan a close-up game reveal with matching sound effects.",
  presenter:"Try different opening lines with the same presenter and script.",
  reference:"Match the timing of a reference video with your own product and message.",
  "game-continuation":"Continue a game clip from the last playable moment.",
  reply:"Turn a viewer question into a short video response.",
  season:"Adapt an offer to different holidays and occasions.",
  story:"Show a customer solving an everyday problem.",
  commercial:"Demonstrate how a product works and why it helps.",
  graphic:"Plan a still image ad around your headline and offer.",
  fintech:"Show how a purchase changes a customer's balance.",
  drink:"Plan a drink ad around the pour, fizz and first sip.",
  supplement:"Explain how to use a product in a series of short videos.",
  outreach:"Pitch a brand with a sample ad for its own product.",
  white:"Give your topic to a connected AI tool to make a reel in the style of the example.",
  collage:"Tell a story with archive photos, dates and highlighted text.",
  swiss:"Make a poster-style reel with blue shapes and grayscale images.",
  match:"Connect shots by matching shapes, objects and letters.",
  paper:"Stage a scene with layers of cut paper.",
  doodle:"Add an illustrated character to a real location.",
  space:"Tell the story of a space mission in chronological order.",
  aispatial:"Explain a technology through a product demonstration.",
  chip:"Show the costs behind a tech product and its supply chain.",
  cooling:"Explain how heat moves through a system.",
  retail:"Combine a presenter with store footage and visual comparisons.",
  signal:"Build a mystery around an unusual sound or signal.",
  music:"Time cuts and animated lyrics to your music.",
  doc:"Build a sequence of reveals from sources and evidence.",
  podcast:"Find a self-contained moment for a short podcast clip.",
  ugc:"Shape raw creator footage into a product demo.",
  fashion:"Cut between outfits or show a grooming transformation.",
  pitch:"Turn a software demo into a narrated sales pitch.",
  personal:"Tailor the greeting and examples in a pitch for each recipient.",
  walkthrough:"Explain how to repeat a task from start to finish.",
  research:"Compare examples by opening, format and evidence.",
  idea:"An invitation, a trailer, a recipe, a place: describe it and ArkOS finds the form.",
};
export const examples:Record<string,string>={
  white:"cut-the-rest",collage:"marvel-vs-dc",doodle:"crazy-for-you",
  space:"artemis-ii",swiss:"claude-56-editors",paper:"thor-mythology",
};
export const groups=[
  {route:"create-ads",label:"Make an ad",hint:"Product spots, remakes and more",kind:"ads",sections:[
    {title:"Start with a video",ids:["saas","reference"]},
    {title:"Start with a product",ids:["commercial","presenter","story","reply","season","outreach"]},
    {title:"Plan a campaign",ids:["research"]},
    {title:"Industry examples",ids:["fintech","drink","supplement","retail"]},
  ]},
  {route:"create-video",label:"Make a video",hint:"Reels, stories and game clips",kind:"video",sections:[
    {title:"Start with an idea",ids:["idea"]},
    {title:"Choose a visual style",ids:["collage","white","swiss","paper","doodle","space"]},
    {title:"Explain a topic",ids:["doc","match","signal","aispatial","chip","cooling"]},
    {title:"Game videos",ids:["asmr","game-continuation"]},
  ]},
  {route:"create-edit",label:"Edit footage",hint:"Podcasts, music and tutorials",kind:"edit",sections:[
    {title:"Work with a recording",ids:["podcast","ugc","overlay","music","fashion"]},
    {title:"Present a product",ids:["pitch","personal","walkthrough"]},
  ]},
  {route:"create-graphics",label:"Design a graphic",hint:"Feature highlights and still ads",kind:"graphics",sections:[
    {title:"Use an image",ids:["phone","callout"]},
    {title:"Plan a design",ids:["graphic"]},
  ]},
] as const;
export const names:Record<string,string>={
  saas:"Turn an app demo into an ad",reference:"Remake an ad",presenter:"Try different ad openings",
  phone:"Phone mockup",callout:"Feature highlight",overlay:"Put an image on a video",
  podcast:"Cut a podcast clip",pitch:"Edit a product demo",personal:"Personalize a sales pitch",
  ugc:"Edit creator footage",music:"Cut to music",walkthrough:"Make a how-to video",
  asmr:"ASMR game intro","game-continuation":"Continue a game clip",
  graphic:"Plan a still ad",white:"Kinetic typography",swiss:"Editorial type",
  chip:"The cost of technology",aispatial:"Explain a technology",research:"Research ad ideas",idea:"Any video idea",
};
export function titleFor(id:string){
  return names[id]||recipes.find(r=>r.id===id)?.name||id;
}
export function parentFor(id:string){
  return groups.find(g=>g.sections.some(section=>section.ids.some(key=>key===id)))||groups[0];
}
export const workRoute=(id:string):PageRoute=>"work:"+id as PageRoute;
const aliases:Record<string,string>={
  saas:"saas demo application software app walkthrough screen recording ad variations hooks facebook meta ads",
  reference:"competitor reference ad meta ads facebook instagram reverse engineer",
  overlay:"watermark logo screenshot overlay", phone:"app store ui screenshot iphone",
  callout:"screenshot ui asset app store",white:"cut the rest kinetic typography",
  research:"creative research ad analysis",presenter:"hooks variations",
};
export const tasks=recipes.map(r=>({
  id:r.id,label:titleFor(r.id),purpose:purpose[r.id],
  words:[titleFor(r.id),purpose[r.id],r.name,r.family,aliases[r.id]].join(" ").toLowerCase()
}));
export const matches=(query:string,words:string)=>query.trim().toLowerCase().split(/\s+/).every(q=>words.includes(q));

// Fields reflect what the person is bringing to this task.
export const briefs:Record<string,[string,string,string]>={
 podcast:["Which moment should become a clip?","The guest explains how to make the first sale","Length, captions or framing"],
 ugc:["What should the edit show?","Open with the result, then show how I use the product","Audience, pace or offer"],
 music:["What should happen in the edit?","Cut the rehearsal footage to the chorus","Lyrics, timestamps or beats"],
 fashion:["Which looks should appear?","Show the three outfits in order","Transitions or music"],
 pitch:["What are you demonstrating?","Show a manager assigning the week's tasks","Talking points or voiceover"],
 personal:["Who should receive the pitch?","One recipient per line","What to personalize in the recording"],
 walkthrough:["What will someone learn?","How to export a report","Steps to include or skip"],
 "game-continuation":["What happens next?","The player clears the second puzzle","Game rules and visual details"],
 doc:["What story should the film tell?","The search for a missing ship","Sources and verified facts"],
 reply:["Which question are you answering?","Does this work without Wi-Fi?","Your answer or product details"],
 commercial:["What product are you promoting?","A portable coffee grinder","Audience, benefit or offer"],
 story:["Who is the story about?","A parent planning dinners for the week","What changes for them"],
 season:["What occasion is the campaign for?","Back to school","Product, dates and offer"],
 outreach:["Which brand are you pitching?","A local coffee roaster","Product, audience and offer"],
 fintech:["Which transaction should the ad show?","A commuter earns cashback on a train ticket","Offer terms and approved amounts"],
 drink:["Which drink are you advertising?","A citrus soda served over ice","Taste, audience and offer"],
 supplement:["What should customers understand?","How to prepare a single serving","Approved product information"],
 retail:["What should the presenter show?","Compare two sizes of the same suitcase","Product details or script"],
 research:["What should we research?","Opening lines in meal delivery ads","Examples, dates or market"],
 graphic:["What should the ad communicate?","Same-day delivery for local orders","Brand, headline and offer"],
 idea:["What should the video be about?","An invitation to our summer party on Saturday","Who it is for, names, dates and mood"],
};
