/** Final-frame typography, independent of the screen's CSS dimensions. */
import type {TextEffect} from "./record.ts";
export interface ClipStats {
 word:string|null; pitch:string; f0:number|null; db:number|null; tempo:string; voice:string;
 parts:{label:string;value:string;fraction:number}[];
}
export interface ClipLayout {head:{x:number;y:number;w:number;h:number};panel:{x:number;y:number;w:number;h:number}|null;top:number;bottom:number;unit:number}
export function clipLayout(w:number,h:number,info:boolean,sub:boolean,footer:number):ClipLayout{
 const u=Math.min(w,h)/720,top=info?94*u:0,wide=w/h>=1.3,side=info&&wide?Math.min(440*u,w*.35):0;
 const bottom=footer+(sub?92*u:0)+(info&&!wide?128*u:0);
 const panel=info?wide?{x:w-side+8*u,y:top+Math.max(0,(h-top-bottom-120*u)/2),w:side-30*u,h:110*u}:{x:w-Math.min(w-92*u,470*u)-52*u,y:h-footer-(sub?92*u:0)-121*u,w:Math.min(w-92*u,470*u),h:110*u}:null;
 return {head:{x:0,y:top,w:w-side,h:Math.max(1,h-top-bottom)},panel,top,bottom,unit:u};
}
export function drawClipOverlay(ctx:CanvasRenderingContext2D,w:number,h:number,layout:ClipLayout,stats:ClipStats|undefined,word:string,info:boolean,sub:boolean,effect:TextEffect,clock:number,footer:number,en:boolean){
 const u=layout.unit,pad=22*u,c="#8dd5ed",dim="#82a4b3",line="#244554";
 const font=(n:number,bold=false)=>ctx.font=`${bold?600:400} ${n*u}px system-ui,"Microsoft YaHei",sans-serif`;
 const text=(s:string,x:number,y:number,n:number,color:string,bold=false,max?:number)=>{font(n,bold);ctx.fillStyle=color;ctx.fillText(s,x,y,max??w-pad*2);};
 ctx.save();ctx.globalCompositeOperation="source-over";ctx.globalAlpha=1;ctx.textBaseline="middle";ctx.textAlign="left";
 if(info){
  const a=[{label:en?"NOTE":"当前音符",v:stats?.pitch??"—",unit:stats?.voice??""},{label:en?"F0":"基频",v:stats?.f0==null?"—":stats.f0.toFixed(1),unit:"Hz"},{label:en?"RMS":"音量 RMS",v:stats?.db==null?"—":stats.db.toFixed(1),unit:"dBFS"},{label:en?"TEMPO":"演唱 / 朗读",v:stats?.tempo??"—",unit:""}];
  const col=(w-pad*2)/4;
  a.forEach((v,i)=>{const x=pad+col*i+7*u;ctx.fillStyle=line;ctx.fillRect(x-7*u,15*u,1*u,62*u);text(v.label,x,23*u,14,dim,false,col-12*u);text(v.v,x,48*u,26,"#d9f6ff",true,col-12*u);text(v.unit,x,72*u,13,c,false,col-12*u);});
  ctx.fillStyle=line;ctx.fillRect(pad,layout.top-8*u,w-2*pad,1*u);
  // Dedicated information strip; never covers the character or lyrics.
  const {x:px,y:panelY,w:pw,h:ph}=layout.panel!;
  ctx.fillStyle="#091820";ctx.fillRect(px,panelY,pw,ph);
  ctx.strokeStyle=line;ctx.lineWidth=u;ctx.strokeRect(px,panelY,pw,ph);
  text(en?"VOCAL TRACT":"发声部位",px+12*u,panelY+16*u,16,c,true);
  const parts=stats?.parts??(en?["Larynx","Lips","Velum"]:["喉部","嘴唇","软腭"]).map(label=>({label,value:"—",fraction:0}));
  parts.slice(0,3).forEach((p,i)=>{const y=panelY+(40+i*23)*u;
   text(p.label,px+12*u,y,16,"#d6e8ee",false,pw*.35);
   const bx=px+pw*.35,bw=pw*.43;ctx.fillStyle="#18313e";ctx.fillRect(bx,y-2*u,bw,4*u);
   ctx.fillStyle="#70cce6";ctx.fillRect(bx,y-2*u,bw*Math.max(0,Math.min(1,p.fraction)),4*u);
   ctx.textAlign="right";text(p.value,px+pw-12*u,y,16,"#badde9",false,pw*.2);ctx.textAlign="left";
  });
 }
 if(sub&&word){
  const y=h-footer-46*u,sz=Math.min(52*u,Math.max(26*u,(w-2*pad)/Math.max(1,[...word].length)*.85));
  ctx.font=`700 ${sz}px system-ui,"Microsoft YaHei",sans-serif`;ctx.textAlign="center";
  const width=Math.min(w-2*pad,ctx.measureText(word).width);
  ctx.lineJoin="round";ctx.strokeStyle="#061019";ctx.lineWidth=3*u;ctx.strokeText(word,w/2,y,w-2*pad);
  if(effect==="rainbow"){const g=ctx.createLinearGradient(w/2-width/2,y,w/2+Math.max(1,width/2),y);for(let i=0;i<=6;i++)g.addColorStop(i/6,`hsl(${(i*60+clock*90)%360} 95% 72%)`);ctx.fillStyle=g;}
  else if(effect==="gold"){const g=ctx.createLinearGradient(0,y-sz/2,0,y+sz/2);g.addColorStop(0,"#fff6d0");g.addColorStop(.5,"#ffda83");g.addColorStop(1,"#c58a37");ctx.fillStyle=g;}
  else {ctx.fillStyle=effect==="classic"?"#b7edff":"#f5fbff";if(effect==="neon"){ctx.shadowColor="#2ac9ff";ctx.shadowBlur=9*u;}}
  ctx.fillText(word,w/2,y,w-2*pad);ctx.shadowBlur=0;
 }
 ctx.restore();
}
