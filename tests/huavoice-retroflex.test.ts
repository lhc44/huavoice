import {test,expect} from "bun:test";
import {retroflexOnset,refineRetroflex} from "../src/huavoice/retroflex.ts";
import type {Plan} from "../src/wasm/types.ts";
test("aspirated and unaspirated retroflex remain distinct",()=>{
 const a=retroflexOnset({ipa:"tʂ",aspirated:true,vot:.09}), b=retroflexOnset({ipa:"tʂ",aspirated:false});
 expect(a.aspirated).toBe(true);expect(b.aspirated).toBe(false);expect(a.dur!).toBeGreaterThan(b.dur!);expect(a.vot!).toBeGreaterThan(.05);
});
test("V7 only adjusts targeted articulations, never melody",()=>{
 const p:Plan={end:1,segments:[],gestures:[
 {label:"ʅ",t0:.1,t1:.2,rampIn:.03,rampOut:.03,strength:1,targets:{ttCurl:.9,root:-.9,ttY:9.4,lipWidth:1}},
 {label:"tʂ",t0:0,t1:.1,rampIn:.03,rampOut:.03,strength:40,targets:{ttCurl:.95,ttY:10},releaseHold:.045},
 {label:"pitch",t0:.1,t1:.2,rampIn:.03,rampOut:.03,strength:1,targets:{f0:220}},
 {label:"i",t0:.3,t1:.4,rampIn:.03,rampOut:.03,strength:1,targets:{tbX:3}}
 ]};
 const q=refineRetroflex(p);expect(q.gestures[0].targets.ttCurl!).toBeLessThan(.9);expect(q.gestures[1].targets).toEqual(p.gestures[1].targets);expect(q.gestures[1].releaseHold!).toBeLessThan(.045);expect(q.gestures[2]).toBe(p.gestures[2]);expect(q.gestures[3]).toBe(p.gestures[3]);expect(p.gestures[0].targets.ttCurl).toBe(.9);expect(q.end).toBe(p.end);
});
