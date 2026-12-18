import {test,expect} from "bun:test";
import {mandarinProsody} from "../src/huavoice/prosody.ts";
import {precisionOnset,refinePrecision} from "../src/huavoice/precision.ts";
import type {Phrase,Plan} from "../src/wasm/types.ts";
const pitch:[[number,number],[number,number]]=[[0,8],[1,8]];
const p:Phrase={words:["连","声","交"],intonation:"statement",pause:.25,segments:[
 {ipa:"l̪"},{ipa:"iɛ",pitch,stress:1},{ipa:"n",wordEnd:true},
 {ipa:"ʂ"},{ipa:"ɤ",pitch,stress:1},{ipa:"ŋ",wordEnd:true},
 {ipa:"tɕ",aspirated:false},{ipa:"iaʊ̠",pitch,stress:1,wordEnd:true}
]};
test("1.0 preserves V7 text, phonemes and lexical pitch targets",()=>{
 const raw=JSON.stringify(p),v7=mandarinProsody([p],"v7")[0],v8=mandarinProsody([p],"v8")[0];
 expect(JSON.stringify(p)).toBe(raw);expect(v8.words).toEqual(v7.words);
 expect(v8.segments.map(s=>s.ipa)).toEqual(v7.segments.map(s=>s.ipa));
 expect(v8.segments.map(s=>s.pitch)).toEqual(v7.segments.map(s=>s.pitch));
 expect(v8.segments[0].dur!).toBeGreaterThan(v7.segments[0].dur!);
 expect(v8.segments[2].dur!).toBeGreaterThan(v7.segments[2].dur!);
 expect(v8.segments[5].dur!).toBeGreaterThan(v7.segments[5].dur!);
});
test("palatal affricates preserve aspiration contrast",()=>{
 const j=precisionOnset({ipa:"tɕ",aspirated:false}),q=precisionOnset({ipa:"tɕ",aspirated:true,vot:.09});
 expect(q.aspirated).toBe(true);expect(j.aspirated).toBe(false);expect(q.dur!).toBeGreaterThan(j.dur!);expect(q.vot!).toBeGreaterThan(.05);
});
test("precision gestures preserve pitch and skip ambiguous nasal onset",()=>{
 const p:Plan={end:1,segments:[{ipa:"a",kind:"vowel",t0:0,t1:.2},{ipa:"n",kind:"nasal",t0:.2,t1:.3},{ipa:"i",kind:"vowel",t0:.3,t1:.5}],gestures:[
 {label:"n",t0:.2,t1:.3,rampIn:.03,rampOut:.03,strength:40,targets:{ttY:9},releaseHold:.045},
 {label:"pitch",t0:.1,t1:.2,rampIn:.03,rampOut:.03,strength:1,targets:{f0:220}}
 ]};
 const next=refinePrecision(p);expect(next.gestures).toEqual(p.gestures);expect(next.end).toBe(p.end);
});
