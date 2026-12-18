import {clipLayout,drawClipOverlay,advanceHud,type HudHistory} from "../src/song/clipOverlay.ts";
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
  const layout=clipLayout(w,h,true,true,60),p=layout.panel!,a=layout.head;
  expect(p.x>=0&&p.y>=0&&p.x+p.w<=w&&p.y+p.h<=h).toBe(true);
  expect(a.x+a.w<=p.x||a.y+a.h<=p.y).toBe(true);
  for(const word of ["","啊",""]){
   const labels:string[]=[];
   const ctx={save(){},restore(){},fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},arc(){},fill(){},stroke(){},fillText(s:string){labels.push(s)},strokeText(){},measureText(){return {width:25}}} as unknown as CanvasRenderingContext2D;
   drawClipOverlay(ctx,w,h,layout,undefined,word,true,true,"classic",0,60,false);
   expect(labels).toContain("音高轨迹");expect(labels).toContain("声纹 / 实时");expect(labels).toContain("基频");expect(labels).toContain("喉位");
  }
 }
});

test("pitch history is bounded to three seconds and preserves unvoiced gaps",()=>{const h:HudHistory={points:[]};for(let i=0;i<180;i++)advanceHud(h,i/30,i%10===0?null:220+i);expect(h.points.length).toBeLessThanOrEqual(90);expect(h.points.some(p=>p.hz===null)).toBe(true);expect(h.points[0].time).toBeGreaterThanOrEqual(179/30-3);});
