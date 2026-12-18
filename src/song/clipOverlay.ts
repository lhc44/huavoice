/** HuaVoice's own recording identity: a living pitch ribbon and three articulation dials.
 * Everything in the HUD is measured or derived from the current synth; no simulated readings. */
import type {TextEffect} from "./record.ts";
export type CaptionFrame={key:unknown;text:string;before:string[];after:string[];progress:number};
/** Stable neighbours from the actual score; melisma belongs to one lyric. */
export function captionFrame(words:readonly string[],i:number,key:unknown,progress:number):CaptionFrame{
 return {key,text:words[i]??"",before:words.slice(Math.max(0,i-2),i),after:words.slice(i+1,i+3),progress:Math.max(0,Math.min(1,progress))};
}
export interface ClipStats {
 caption?:CaptionFrame|null;
 word:string|null; pitch:string; f0:number|null; db:number|null; tempo:string; voice:string;
 parts:{label:string;value:string;fraction:number}[];
 /** Signed, real samples of the audio graph, reused by the caller. */
 wave?:Float32Array;
}
export type Box={x:number;y:number;w:number;h:number};
export type MouthAnchor={x:number;y:number;side:1|-1};
export type MouthPlacement={x:number;y:number;max:number;size:number};
/** Keep the whole word and its glow inside the head region. Prefer the real
 * facing direction; if needed fit it in the opposite free margin. */
export function mouthPlacement(area:Box,image:Box,anchor:MouthAnchor,u:number,width:number,lift:number,gap:number):MouthPlacement{
 const edge=12*u,sz=48,max=Math.min(150*u,Math.max(48*u,area.w*.23),Math.max(48*u,width)),half=max/2;
 const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
 const lx=clamp(image.x+anchor.x*image.w,area.x+edge,area.x+area.w-edge);
 const ly=clamp(image.y+anchor.y*image.h,area.y+edge,area.y+area.h-edge);
 const left=lx-gap*u-half,right=lx+gap*u+half;
 const lo=area.x+edge+half,hi=area.x+area.w-edge-half;
 const preferred=anchor.side===1?right:left,alternate=anchor.side===1?left:right;
 // When a mouth is close to the edge, keep the word in the free side margin
 // rather than dropping it below the character.
 const x=preferred>=lo&&preferred<=hi?preferred:alternate>=lo&&alternate<=hi?alternate:clamp(preferred,lo,hi);
 return {x,y:clamp(ly-lift*u,area.y+38*u,area.y+area.h-38*u),max,size:sz};
}
export interface ClipLayout {head:Box;panel:Box|null;lyrics:Box|null;top:number;bottom:number;unit:number}
export interface HudHistory {points:{time:number;hz:number|null}[]}
export function advanceHud(h:HudHistory,time:number,hz:number|null){
 const p=h.points,last=p.at(-1);
 if(last&&time-last.time<1/24)return;
 p.push({time,hz:hz!==null&&Number.isFinite(hz)&&hz>0?hz:null});
 while(p.length&&(p[0].time<time-3||p.length>90))p.shift();
}
export function clipLayout(w:number,h:number,info:boolean,sub:boolean,footer:number):ClipLayout{
 const u=Math.min(w,h)/720,top=info?112*u:0,wide=w/h>=1.3,side=info&&wide?Math.min(390*u,w*.32):0;
 const band=sub?112*u:0,bottom=footer+band+(info&&!wide?174*u:0);
 const panel=info?wide?{x:w-side+12*u,y:top+Math.max(0,(h-top-bottom-270*u)/2),w:side-34*u,h:270*u}:{x:30*u,y:h-footer-166*u,w:w-60*u,h:158*u}:null;
 const head={x:0,y:top,w:w-side,h:Math.max(1,h-top-bottom)};
 const lyrics=sub?{x:24*u,y:top+head.h,w:head.w-48*u,h:band}:null;
 return {head,panel,lyrics,top,bottom,unit:u};
}
export function drawClipOverlay(ctx:CanvasRenderingContext2D,w:number,h:number,layout:ClipLayout,stats:ClipStats|undefined,word:string,info:boolean,sub:boolean,effect:TextEffect,clock:number,footer:number,en:boolean,history?:HudHistory,captionMode:"single"|"rolling"|"mouth"="single",caption?:CaptionFrame|null,mouth?:MouthPlacement|null){
 const u=layout.unit,pad=30*u,ink="#dce7e4",quiet="#91a8a4",mint="#8ce8ca",amber="#f2ca85",rail="#29423e";
 const font=(n:number,bold=false,mono=false)=>ctx.font=`${bold?600:400} ${n*u}px ${mono?"ui-monospace, monospace":'system-ui,"Microsoft YaHei",sans-serif'}`;
 const text=(s:string,x:number,y:number,n:number,color:string,bold=false,max?:number,mono=false)=>{font(n,bold,mono);ctx.fillStyle=color;ctx.fillText(s,x,y,max??w-pad*2);};
 const stroke=(color:string,width:number)=>{ctx.strokeStyle=color;ctx.lineWidth=width*u;ctx.stroke();};
 const ring=(x:number,y:number,r:number,a:number,b:number,color:string,width:number)=>{ctx.beginPath();ctx.arc(x,y,r,a,b);stroke(color,width);};
 ctx.save();ctx.globalCompositeOperation="source-over";ctx.globalAlpha=1;ctx.textBaseline="middle";ctx.textAlign="left";ctx.lineCap="round";ctx.lineJoin="round";
 if(info){
  // Asymmetric title lockup: big musical note, one fine audio trace, quiet metadata.
  const live=stats?.f0!=null;
  ctx.fillStyle=live?mint:rail;ctx.beginPath();ctx.arc(pad+4*u,19*u,3.5*u,0,Math.PI*2);ctx.fill();
  text(en?"VOICE / LIVE":"声纹 / 实时",pad+16*u,19*u,14,mint,true);
  text(stats?.pitch??"—",pad,54*u,46,amber,true,w*.23,true);
  text(en?"FUNDAMENTAL":"基频",pad+116*u,38*u,13,quiet);
  text(stats?.f0!=null?stats.f0.toFixed(1)+" Hz":"— Hz",pad+116*u,59*u,20,ink,true,w*.27,true);
  const wx=w*.56,ww=w-pad-wx,wy=48*u,wh=27*u;
  ctx.beginPath();ctx.moveTo(wx,wy);ctx.lineTo(wx+ww,wy);stroke(rail,1);
  const samples=stats?.wave;
  if(samples?.length){ctx.beginPath();for(let i=0;i<samples.length;i++){const x=wx+i/Math.max(1,samples.length-1)*ww,y=wy-Math.max(-1,Math.min(1,samples[i]))*wh;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}stroke(mint,1.5);}
  ctx.textAlign="right";text(en?"OUTPUT WAVE":"输出波形",w-pad,19*u,13,quiet);ctx.textAlign="left";
  text([stats?.voice,stats?.tempo].filter(Boolean).join("  /  ")||"—",pad,89*u,16,quiet,false,w*.48);
  ctx.textAlign="right";text(stats?.db!=null?"RMS  "+stats.db.toFixed(1)+" dBFS":"RMS  — dBFS",w-pad,89*u,15,ink,false,w*.48,true);ctx.textAlign="left";
  // Real 3-second pitch history, silence is a gap, not an invented note.
  const p=layout.panel!,wide=w/h>=1.3;
  const gx=p.x,gy=p.y+24*u,gw=p.w,gh=(wide?95:48)*u;
  text(en?"PITCH TRACE":"音高轨迹",gx,p.y+9*u,14,quiet,true);

  for(let i=0;i<3;i++){const y=gy+gh*i/2;ctx.beginPath();ctx.moveTo(gx,y);ctx.lineTo(gx+gw,y);stroke(rail,.7);}
  if(history){let connected=false;ctx.beginPath();for(const q of history.points){if(q.hz===null||q.time<clock-3){connected=false;continue;}const x=gx+gw*Math.max(0,Math.min(1,1-(clock-q.time)/3));const level=Math.max(0,Math.min(1,Math.log2(q.hz/55)/4.5));const y=gy+gh*(1-level);if(connected)ctx.lineTo(x,y);else ctx.moveTo(x,y);connected=true;}stroke(amber,1.8);}
  // The three dials are purposely open, with no dashboard card or horizontal bars.
  const parts=stats?.parts??(en?["Larynx","Lips","Velum"]:["喉位","唇开","软腭"]).map(label=>({label,value:"—",fraction:0}));
  const colors=["#93d9bf","#efc487","#b8a9ef"];
  const cy=p.y+(wide?186:116)*u,r=(wide?32:26)*u;
  parts.slice(0,3).forEach((a,i)=>{
   const cx=p.x+p.w*(i+.5)/3,col=colors[i],start=Math.PI*.75,end=Math.PI*2.25;
   ring(cx,cy,r,start,end,rail,3);
   const v=Number.isFinite(a.fraction)?Math.max(0,Math.min(1,a.fraction)):0;
   if(v>0)ring(cx,cy,r,start,start+(end-start)*v,col,3);
   ctx.textAlign="center";text(a.value,cx,cy,wide?16:18,ink,true,r*1.65,true);
   text(a.label,cx,cy+r+9*u,wide?13:14,col,false,p.w/3-8*u);ctx.textAlign="left";
  });
 }
 if(sub&&word&&(layout.lyrics||mouth)){
  const b=layout.lyrics??layout.head,y=mouth?.y??(b.y+b.h/2),center=b.x+b.w/2;
  // Captions never enter the character canvas or the HUD. Fit every token in
  // its own slot; even very long English words cannot escape the safe zone.
  const drawWord=(value:string,x:number,sz:number,max:number,current:boolean,alpha=1)=>{
   if(!value)return;
   ctx.save();ctx.globalAlpha=alpha;ctx.font=`700 ${sz*u}px system-ui,"Microsoft YaHei",sans-serif`;ctx.textAlign="center";
   const width=Math.min(max,ctx.measureText(value).width);
   if(!current)ctx.fillStyle="#91a8a4";
   else {
    ctx.lineJoin="round";ctx.strokeStyle="#061019";ctx.lineWidth=2*u;ctx.strokeText(value,x,y,max);
    if(effect==="rainbow"){const g=ctx.createLinearGradient(x-width/2,y,x+Math.max(1,width/2),y);for(let i=0;i<=6;i++)g.addColorStop(i/6,`hsl(${(i*60+clock*90)%360} 95% 72%)`);ctx.fillStyle=g;}
    else if(effect==="gold"){const g=ctx.createLinearGradient(0,y-sz*u/2,0,y+sz*u/2);g.addColorStop(0,"#fff6d0");g.addColorStop(.5,"#ffda83");g.addColorStop(1,"#c58a37");ctx.fillStyle=g;}
    else {ctx.fillStyle=effect==="classic"?"#b7edff":"#f5fbff";if(effect==="neon"){ctx.shadowColor="#2ac9ff";ctx.shadowBlur=6*u;}}
   }
   ctx.fillText(value,x,y,max);ctx.restore();
  };
  if(captionMode==="mouth"&&mouth){
   drawWord(word,mouth.x,mouth.size,mouth.max,true);
  }else if(captionMode==="rolling"&&caption){
   // Five slots, current word centered and enlarged. Advance from the actual
   // note clock rather than a timer, so repeated characters and ties stay correct.
   const slot=b.w/5,prev=caption.before,next=caption.after;
   const list=[prev.at(-2)??"",prev.at(-1)??"",word,next[0]??"",next[1]??""];
   const ease=Math.min(1,caption.progress*6),grow=1-(1-ease)**3;
   ctx.save();ctx.beginPath();ctx.rect(b.x,b.y,b.w,b.h);ctx.clip();
   for(let i=0;i<5;i++)drawWord(list[i],b.x+slot*(i+.5+1-grow),i===2?38+14*grow:24,slot-12*u,i===2,i===2?1:Math.abs(i-2)===1?.72:.4);
   ctx.restore();
  }else drawWord(word,center,52,b.w-20*u,true);
 }

 ctx.restore();
}
