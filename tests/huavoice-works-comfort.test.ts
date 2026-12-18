import {test,expect} from "bun:test";
import {snapshotWork} from "../src/huavoice/works.ts";
import {validateHVF,EXAMPLES,promptFor} from "../src/huavoice/hvf.mjs";
import {blendVowels,comfortSource,COMFORT_SPEECH_REGISTER} from "../src/huavoice/softVoice.ts";
import {mandarinProsody} from "../src/huavoice/prosody.ts";
import {BASE_SPEECH_SOURCE} from "../src/huavoice/natural.ts";
import type {Phrase,Plan} from "../src/wasm/types.ts";

test("imported score snapshot retains exact notes, rests, pinyin, voice and bpm",()=>{
 const song=validateHVF({...EXAMPLES.sing,voice:"male",bpm:120,notes:[{midi:50,beats:.5,lyric:"废",pinyin:"fei4"},{midi:50,beats:.5,lyric:"废",pinyin:"fei4"},{midi:52,beats:.5,lyric:"~"},{midi:0,beats:1,lyric:""}]});
 const w=snapshotWork(song,"测试作品","id",123);
 expect(w.project).toEqual(song);expect(w.project).not.toBe(song);expect(w.name).toBe("测试作品");expect(w.created).toBe(123);
 expect(snapshotWork(EXAMPLES.speech,"朗读","s",0).project).toEqual(EXAMPLES.speech);
});
test("prompt explains real physics and absolute pitch with no stricter import rules",()=>{
 const p=promptFor("sing","extract");
 for(const s of ["物理发声","不会自动把导入曲谱移高或移低八度","60=C4","beats 是以四分音符为1","~","不重新发声母","不可访问","真实歌词"])expect(p).toContain(s);
 expect(validateHVF({...EXAMPLES.sing,notes:[{midi:50,beats:.5,lyric:"废",pinyin:"fei4"},{midi:50,beats:.5,lyric:"废",pinyin:"fei4"}]}).mode).toBe("sing");
});
test("comfort blend changes calibrated vowels only and retains gesture times and pitch",()=>{
 const g={label:"i",t0:.1,t1:.3,rampIn:.04,rampOut:.04,strength:1,targets:{tbX:4,tbY:8,f0:220}};
 const p:Plan={segments:[],end:1,gestures:[g,{...g,label:"pitch",targets:{f0:220}},{...g,label:"tɕ",strength:40}]};
 const base:Plan={...p,gestures:[{...g,targets:{tbX:2,tbY:6,f0:100}},p.gestures[1],p.gestures[2]]};
 const q=blendVowels(p,base);
 expect(q.gestures[0].targets.tbX).toBeCloseTo(3.1);expect(q.gestures[0].targets.f0).toBe(220);expect(q.gestures[1]).toBe(p.gestures[1]);expect(q.gestures[2]).toBe(p.gestures[2]);expect(q.end).toBe(p.end);
 expect(p.gestures[0].targets.tbX).toBe(4);
});
test("comfort speech register preserves lexical shape and source softens conservatively",()=>{
 const phrase:Phrase={words:["妈","马"],pause:.25,intonation:"statement",segments:[{ipa:"m"},{ipa:"a",stress:1,pitch:[[0,8],[1,8]],wordEnd:true},{ipa:"m"},{ipa:"a",stress:1,pitch:[[0,.5],[.5,-2],[1,5.5]],wordEnd:true}]};
 const a=mandarinProsody([phrase],"v8")[0],b=mandarinProsody([phrase],"v9")[0];
 expect(b.segments.map(s=>s.dur)).toEqual(a.segments.map(s=>s.dur));
 a.segments.forEach((s,i)=>s.pitch?.forEach(([t,v],j)=>{expect(b.segments[i].pitch![j][0]).toBe(t);expect(b.segments[i].pitch![j][1]-v).toBeCloseTo(COMFORT_SPEECH_REGISTER);}));
 const body={female:1,child:0};expect(comfortSource(body)).toEqual(BASE_SPEECH_SOURCE);expect(comfortSource(body)).not.toBe(BASE_SPEECH_SOURCE);
});
