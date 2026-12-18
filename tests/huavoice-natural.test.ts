import {test,expect} from "bun:test";
import {speechSource,naturalPhrases,BASE_SPEECH_SOURCE} from "../src/huavoice/natural.ts";
import type {Phrase} from "../src/wasm/types.ts";
const p:Phrase={words:["你","好","吗"],intonation:"question",pause:.35,segments:[
 {ipa:"n"},{ipa:"i",stress:1,pitch:[[0,3],[.3,2.8],[1,8]],wordEnd:true},
 {ipa:"h"},{ipa:"aʊ̠",stress:1,pitch:[[0,.5],[.45,-2],[1,5.5]],wordEnd:true},
 {ipa:"m"},{ipa:"a",stress:0,pitch:[[0,5.5],[1,5.5]],wordEnd:true}
]};
test("source profiles differ by physical source parameters, blend within bounds",()=>{
 const m=speechSource({female:0,child:0}),f=speechSource({female:1,child:0}),c=speechSource({female:0,child:1});
 expect(f.tension).toBeLessThan(m.tension);expect(f.breathiness).toBeGreaterThan(m.breathiness);expect(f.roughness).toBeLessThan(BASE_SPEECH_SOURCE.roughness);expect(c).not.toEqual(f);
 const b=speechSource({female:.5,child:0});
 expect(b.pressure).toBeCloseTo((m.pressure+f.pressure)/2);
});
test("native syllable planning preserves phonemes, tones, text, and source immutability",()=>{
 const before=JSON.stringify(p);const q=naturalPhrases([p])[0];
 expect(JSON.stringify(p)).toBe(before);expect(q.words).toEqual(p.words);
 expect(q.segments.map(s=>s.ipa)).toEqual(p.segments.map(s=>s.ipa));
 expect(q.segments.every(s=>s.dur!>0)).toBe(true);
 expect(q.segments[1].pitch!.at(-1)![1]).toBeGreaterThan(q.segments[1].pitch![0][1]);
 expect(q.segments[5].dur!).toBeLessThan(q.segments[3].dur!);
});
test("aspirated syllables keep room for release and a voiced vowel",()=>{
 const q=naturalPhrases([{words:["七"],intonation:"statement",pause:.35,segments:[{ipa:"tɕ",aspirated:true,vot:.09},{ipa:"i",stress:1,pitch:[[0,8],[1,8]],wordEnd:true}]}])[0];
 expect(q.segments[0].vot).toBe(.09);expect(q.segments[1].dur!).toBeGreaterThanOrEqual(.155);
});
test("untagged non-Mandarin phrase left untouched",()=>{
 const q:Phrase={words:["hello"],intonation:"statement",pause:.35,segments:[{ipa:"h"},{ipa:"ɛ",stress:1,wordEnd:true}]};
 expect(naturalPhrases([q])[0]).toBe(q);
});
