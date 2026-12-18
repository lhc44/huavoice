import {clipLayout,drawClipOverlay,advanceHud,captionFrame,mouthPlacement,type HudHistory} from "../src/song/clipOverlay.ts";
import {test,expect} from "bun:test";
import {dimensions,videoBitrate,captureDpr} from "../src/song/record.ts";
test("video resolution presets stay identical across desktop and phone",()=>{
 expect(dimensions("9:16")).toEqual([720,1280]);
 expect(dimensions("9:16","1080p")).toEqual([1080,1920]);
 expect(dimensions("16:9","1080p")).toEqual([1920,1080]);
 expect(dimensions("1:1","1080p")).toEqual([1080,1080]);
 expect(videoBitrate("1080p")).toBe(8000000);
 expect(captureDpr(390,280,2)).toBe(2);
});

test("vocal data panel is present from first to final frame, with no lyric required",()=>{
 for(const [w,h] of [[720,1280],[1080,1920],[1280,720],[1920,1080],[900,900]]){
  const layout=clipLayout(w,h,true,true,60),p=layout.panel!,a=layout.head,c=layout.lyrics!;
  expect(c.y>=a.y+a.h-.001).toBe(true);expect(c.x>=0&&c.x+c.w<=w&&c.y+c.h<=h).toBe(true);
  expect(c.x+c.w<=p.x||c.y+c.h<=p.y+.001||p.y+p.h<=c.y).toBe(true);
  expect(p.x>=0&&p.y>=0&&p.x+p.w<=w&&p.y+p.h<=h).toBe(true);
  expect(a.x+a.w<=p.x||a.y+a.h<=p.y).toBe(true);
  for(const word of ["","啊",""]){
   const labels:string[]=[];
   const ctx={save(){},restore(){},fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},arc(){},fill(){},stroke(){},fillText(s:string){labels.push(s)},strokeText(){},measureText(){return {width:25}}} as unknown as CanvasRenderingContext2D;
   drawClipOverlay(ctx,w,h,layout,undefined,word,true,true,"classic",0,60,false);
   expect(labels).toContain("音高轨迹");expect(labels).toContain("声纹 / 实时");expect(labels).toContain("基频");expect(labels).toContain("喉位");expect(labels).not.toContain("3s");
  }
 }
});

test("pitch history is bounded to three seconds and preserves unvoiced gaps",()=>{const h:HudHistory={points:[]};for(let i=0;i<180;i++)advanceHud(h,i/30,i%10===0?null:220+i);expect(h.points.length).toBeLessThanOrEqual(90);expect(h.points.some(p=>p.hz===null)).toBe(true);expect(h.points[0].time).toBeGreaterThanOrEqual(179/30-3);});

test("rolling captions have real neighbours and preserve repeated characters",()=>{
 const words=["只","因","你","太","美","BA","BY"],c=captionFrame(words,3,"score:3",.2);
 expect(c.before).toEqual(["因","你"]);expect(c.after).toEqual(["美","BA"]);expect(c.text).toBe("太");
 const w=720,h=1280,layout=clipLayout(w,h,true,true,76),calls:{s:string;x:number;y:number;max:number;font:string}[]=[];
 const mock={font:"",save(){},restore(){},fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},arc(){},fill(){},stroke(){},rect(){},clip(){},strokeText(){},measureText(){return {width:120}},fillText(s:string,x:number,y:number,max:number){calls.push({s,x,y,max,font:this.font})}};
 drawClipOverlay(mock as unknown as CanvasRenderingContext2D,w,h,layout,undefined,c.text,true,true,"classic",0,76,false,undefined,"rolling",c);
 const lyrics=calls.filter(x=>["因","你","太","美","BA"].includes(x.s));expect(lyrics.length).toBe(5);
 expect(lyrics.every(x=>x.y>layout.lyrics!.y&&x.y<layout.lyrics!.y+layout.lyrics!.h)).toBe(true);
 expect(parseFloat(lyrics.find(x=>x.s==="太")!.font.split(" ")[1])).toBeGreaterThan(24);
 expect(captionFrame(["废","废"],1,"score:1",0).key).not.toBe(captionFrame(["废","废"],0,"score:0",0).key);
});

test("mouth text stays beside the projected mouth and clear of HUD and bottom inset",()=>{
 for(const [w,h] of [[720,1280],[1080,1920],[1280,720],[900,900]]){
  const u=Math.min(w,h)/720,layout=clipLayout(w,h,true,false,156*u),a=layout.head,p=layout.panel!;
  const image={x:a.x+a.w*.1,y:a.y+a.h*.1,w:a.w*.8,h:a.h*.8};
  expect(layout.lyrics).toBe(null);
  expect(p.y+p.h<=h-156*u).toBe(true);
  for(const side of [-1,1] as const)for(const x of [.08,.5,.92]){
   const anchor={x,y:.67,side},m=mouthPlacement(a,image,anchor,u,300*u,28,16);
   expect(m.x-m.max/2>=a.x).toBe(true);expect(m.x+m.max/2<=a.x+a.w).toBe(true);
   expect(m.y>=a.y+38*u&&m.y<=a.y+a.h-38*u).toBe(true);
   expect(m.y).toBeCloseTo(image.y+anchor.y*image.h-28*u);
  }
 }
});

import {safeFrame} from "../src/song/record.ts";
import {mixedSample} from "../src/huavoice/mix.ts";
test("Douyin portrait preserves resolution and puts entire composition inside safe area",()=>{
 expect(dimensions("douyin","1080p")).toEqual([1080,1920]);
 expect(dimensions("douyin")).toEqual([720,1280]);
 expect(safeFrame({ratio:"9:16"},720,1280)).toEqual({scale:1,x:0,y:0});
 for(const [w,h] of [[720,1280],[1080,1920]]){
  const f=safeFrame({ratio:"douyin"},w,h);
  expect(f.x/w).toBeGreaterThan(.1);
  expect((f.x+w*f.scale)/w).toBeLessThan(.81);
  expect(f.y/h).toBeCloseTo(.1);
  expect((f.y+h*f.scale)/h).toBeLessThan(.8);
 }
});
test("backing gains preserve ordinary samples and softly limit overload",()=>{
 expect(mixedSample(.3,.4,1,.25)).toBeCloseTo(.4);
 expect(mixedSample(.5,.7,1,0)).toBe(.5);
 expect(mixedSample(.5,.7,0,1)).toBe(.7);
 expect(mixedSample(1,1,1,1)).toBeLessThanOrEqual(1);
 expect(mixedSample(-1,-1,1,1)).toBeGreaterThanOrEqual(-1);
});
