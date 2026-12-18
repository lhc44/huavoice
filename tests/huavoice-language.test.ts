import {test,expect} from "bun:test";
import {normalizeMandarinText,correctLexicalTones} from "../src/huavoice/language.ts";
import type {Phrase} from "../src/wasm/types.ts";
test("Chinese numeric tokens, decimal points and year readings",()=>{
 expect(normalizeMandarinText("2026年有12个月，价格3.50元")).toBe("二零二六年有十二个月，价格三点五零元");
 expect(normalizeMandarinText("共有10001人和100000001元")).toBe("共有一万零一人和一亿零一元");
 expect(normalizeMandarinText("型号A100，ni3 hao3")).toBe("型号A100，ni3 hao3");
 expect(normalizeMandarinText("English 12.5")).toBe("English 12.5");
});
test("ordinal and conservative lexical neutral tones do not change phoneme identities",()=>{
 const make=(words:string[]):Phrase=>({words,intonation:"statement",pause:.25,segments:words.map(()=>({ipa:"a",wordEnd:true,stress:1,pitch:[[0,8],[1,-2]]}))});
 const p=make(["第","一","名","妈","妈","奶","奶","朋","友"]);
 const q=correctLexicalTones([p])[0];
 expect(q.segments[1].pitch).toEqual([[0,8],[1,8]]);
 expect(q.segments[4].stress).toBe(0);expect(q.segments[6].stress).toBe(0);expect(q.segments[8].stress).toBe(0);
 expect(p.segments[4].stress).toBe(1);expect(q.words).toEqual(p.words);
 expect(q.segments.map(s=>s.ipa)).toEqual(p.segments.map(s=>s.ipa));
});
