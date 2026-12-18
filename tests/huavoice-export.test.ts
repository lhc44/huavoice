import {clipLayout,drawClipOverlay} from "../src/song/clipOverlay.ts";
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
   const ctx={save(){},restore(){},fillRect(){},strokeRect(){},fillText(s:string){labels.push(s)},strokeText(){},measureText(){return {width:25}}} as unknown as CanvasRenderingContext2D;
   drawClipOverlay(ctx,w,h,layout,undefined,word,true,true,"classic",0,60,false);
   expect(labels).toContain("发声部位");expect(labels).toContain("当前音符");expect(labels).toContain("基频");expect(labels).toContain("喉部");
  }
 }
});
