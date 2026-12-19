// Fictional running app. The demo and the poster share these locally drawn
// screens. No uploads, project data or model requests are involved.
import {artwork} from "../templateStudio/artwork";
import {png} from "../templateStudio/library";
import {initial} from "../templateStudio/recipes";

function screen(state:number) {
  const board=document.createElement("canvas");
  board.width=720;board.height=1440;
  const c=board.getContext("2d")!;
  c.scale(2,2);
  const black="#132921", green="#b6f44d", paper="#fafcf8";
  function rect(x:number,y:number,w:number,h:number,color:string,r=0){
    c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
  }
  function text(label:string,x:number,y:number,size:number,color=black,weight=600){
    c.font=weight+" "+size+"px Inter, Arial, sans-serif";c.fillStyle=color;c.fillText(label,x,y);
  }
  function line(path:string,color:string,width:number){
    c.strokeStyle=color;c.lineWidth=width;c.lineJoin="round";c.lineCap="round";c.stroke(new Path2D(path));
  }
  rect(0,0,360,720,paper);
  rect(0,0,360,436,"#e3e8db");
  c.save();c.beginPath();c.rect(0,0,360,436);c.clip();
  c.translate(160,240);c.rotate(-.31);
  for(let i=-6;i<=6;i++)for(let j=-5;j<=5;j++){
    rect(i*56,j*70,51,65,(i*2+j)%4===0?"#c1dcad":"#f1eee6",6);
    rect(i*56+6,j*70+8,20,23,"#cfd3c43d",2);
  }
  c.restore();
  line("M-40 320Q110 425 188 299T391 125","#bae2ef",57);
  line("M-40 357Q107 455 217 313T421 152","#ffffff",4);
  line("M115 0L199 331L360 392","#fff",6);
  line("M0 177L245 99L352 80","#ffffff",7);
  const route="M96 294L62 158L189 116Q225 104 239 145L271 220Q278 242 247 252L220 262Q178 274 159 329L108 343L96 294";
  line(route,"#fff",11);line(route,"#f25a25",6);
  rect(84,282,24,24,"#fff",12);rect(88,286,16,16,black,8);
  rect(16,24,111,34,black,17);text("PACE   /   RUN",32,46,12,green,800);
  rect(0,388,360,350,paper,28);
  text("MORNING RUN",24,426,11,"#506859",700);
  text(state===1?"5.02 km":"Riverside loop",22,468,34,black,750);
  [["5.02 km","Distance"],["26:40","Time"],["5:19","Pace / km"]].forEach(([number,label],i)=>{
    text(number,24+112*i,518,20);text(label,24+112*i,538,12,"#52675c",500);
  });
  if(state>0){
    rect(0,0,360,376,black);
    text("PACE   /   WEEK",24,51,13,green,800);
    text("21.8 km",20,136,54,paper,760);
    text("This week",24,165,17,"#c0d0c6",500);
    [66,32,0,87,30,105,74].forEach((h,i)=>{
      rect(26+45*i,309-h,27,h||3,i===6?green:"#447662",6);
      text("MTWTFSS"[i],34+45*i,338,13,paper);
    });
  }
  if(state===2){
    rect(0,380,360,240,paper);
    text("YOUR GOAL",25,430,11,"#52675c",750);
    text("One more run",23,479,34,black,750);
    rect(25,517,310,17,"#e1e8de",9);rect(25,517,270,17,"#579b67",9);
    text("3.2 km to your weekly goal",25,562,16);
  }else{
    for(let i=0;i<48;i++){
      const h=10+Math.sin(i*.5)*6+(i*31%17)+i*.49;
      rect(25+i*6.48,614-h,4.5,h,i%7===0?"#93c93c":"#448365",3);
    }
  }
  rect(20,640,320,56,black,28);
  c.textAlign="center";text(["View my week","See my goal","Plan next run"][state],180,674,16,green,700);
  return board;
}

let assets:Promise<{poster:Blob;frames:string[]}>|undefined;
export function runningApp(){
  if(!assets)assets=document.fonts.ready.then(async()=>{
    const screens=[0,1,2].map(screen);
    const poster=await artwork({...initial("phone"),detail:"Start running",color:"#15775e"},"Every mile counts",await png(screens[0]));
    return {poster,frames:screens.map(c=>c.toDataURL("image/png"))};
  }).catch(e=>{assets=undefined;throw e;});
  return assets;
}
