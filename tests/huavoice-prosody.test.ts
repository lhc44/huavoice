import {test,expect} from "bun:test";
import {mandarinProsody} from "../src/huavoice/prosody.ts";
import type {Phrase} from "../src/wasm/types.ts";
const source:Phrase[]=[{words:["妈","麻","马","骂"],pause:.35,intonation:"statement",segments:[
 {ipa:"a",stress:1,pitch:[[0,8],[1,8]],wordEnd:true},
 {ipa:"a",stress:1,pitch:[[0,3],[.3,2.5],[1,8]],wordEnd:true},
 {ipa:"a",stress:1,pitch:[[0,.5],[.6,-2],[1,-2]],wordEnd:true},
 {ipa:"a",stress:1,pitch:[[0,8],[.15,8],[1,-2]],wordEnd:true}
]}];
test("V2 control unchanged, V3/V4 preserve source and lexical pitch directions",()=>{
 const before=JSON.stringify(source),a=mandarinProsody(source,"v3"),b=mandarinProsody(source,"v4");
 expect(mandarinProsody(source,"v2")).toBe(source);
 expect(JSON.stringify(source)).toBe(before);expect(a).toEqual(b);
 const curves=a[0].segments.map(s=>s.pitch!);
 expect(curves[0][0][1]).toBeLessThan(8);
 expect(curves[1].at(-1)![1]).toBeGreaterThan(curves[1][0][1]);
 expect(curves[2].at(-1)![1]).toBeLessThan(curves[2][0][1]);
 expect(curves[3].at(-1)![1]).toBeLessThan(curves[3][0][1]);
 expect(a[0].pause).toBeLessThan(source[0].pause);
});
test("non-Mandarin phrase untouched",()=>{
 const p:Phrase={words:["hello"],segments:[{ipa:"h"},{ipa:"ɛ",stress:1}],intonation:"statement",pause:.35};
 expect(mandarinProsody([p],"v4")[0]).toBe(p);
});
