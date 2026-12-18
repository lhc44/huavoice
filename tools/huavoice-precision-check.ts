/** Full inventory planning audit. Synthetic tone coverage, not all combinations
 * necessarily occur in the lexicon. Run after compiling the current WASM. */
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {initChimera,call} from "../src/wasm/chimera.ts";
import {mandarinProsody} from "../src/huavoice/prosody.ts";
import {refineRetroflex} from "../src/huavoice/retroflex.ts";
import {refinePrecision} from "../src/huavoice/precision.ts";
import type {Phrase,Plan,Syllable} from "../src/wasm/types.ts";
await initChimera(readFileSync("src/wasm/chimera.wasm"));
call("zhLoad",{text:gunzipSync(readFileSync("public/data/mandarin.txt.gz")).toString()});
const file=readFileSync("crates/chimera/src/phonetics/mandarin.rs","utf8");
const keys=[...file.match(/const SYLLABLES:.*?= &\[([\s\S]*?)\];/)![1].matchAll(/"([^"]+)"/g)].map(x=>x[1]);
const errors:string[]=[];
let checked=0,unchanged=0,maxSeconds=0;
for(const syllable of keys)for(let tone=1;tone<=5;tone++){
 // Explicit pinyin API avoids the English-vs-pinyin ambiguity of single letters.
 const s=call<Syllable>("zhSyllable",{pinyin:syllable+tone,text:syllable});
 const pitch: [number,number][]=tone===1?[[0,8],[1,8]]:tone===2?[[0,3],[.3,2.5],[1,8]]:tone===3?[[0,.5],[.45,-2],[1,5.5]]:tone===4?[[0,8],[.15,8],[1,-2]]:[[0,1.75],[1,.5]];
 const segments=[...s.onset,{...s.nucleus,stress:tone===5?0:1,pitch},...s.coda];
 segments.at(-1)!.wordEnd=true;
 const phrases:Phrase[]=[{words:[syllable],segments,pause:.25,intonation:"statement"}];
 const old=mandarinProsody(phrases,"v7"),next=mandarinProsody(phrases,"v8");
 if(JSON.stringify(old.flatMap(p=>p.segments.map(s=>s.ipa)))!==JSON.stringify(next.flatMap(p=>p.segments.map(s=>s.ipa))))errors.push(syllable+tone+": phoneme identity changed");
 for(const [name,female,child,f0] of [["male",0,0,110],["female",1,0,205],["child",0,1,260]] as const){
 const options={body:{female,child},f0,rate:1,t0:0,mandarinVowels:true};
 const plan=refinePrecision(refineRetroflex(call<Plan>("planPhrases",{phrases:next,options:{...options,mandarinPrecision:true}})));
 const baseline=refineRetroflex(call<Plan>("planPhrases",{phrases:old,options}));
 const tag=syllable+tone+"/"+name;
 if(!Number.isFinite(plan.end)||plan.end<=0||plan.end>1.5||plan.segments.some(x=>x.kind==="?"||!Number.isFinite(x.t0)||x.t1<=x.t0)||plan.gestures.some(g=>!Number.isFinite(g.t0)||!Number.isFinite(g.t1)||Object.values(g.targets).some(v=>!Number.isFinite(v))))errors.push(tag+": invalid plan");
 if(JSON.stringify(plan)===JSON.stringify(baseline))unchanged++;
 maxSeconds=Math.max(maxSeconds,plan.end);checked++;
 }
}
const result={syllables:keys.length,syntheticTones:5,voices:3,checked,unchanged,maxSeconds,errors};
mkdirSync("out/calibration/precision",{recursive:true});writeFileSync("out/calibration/precision/inventory.json",JSON.stringify(result,null,2));console.log(JSON.stringify(result));if(errors.length)process.exit(1);
