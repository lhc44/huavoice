import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {initChimera,call,chimeraModule} from "../src/wasm/chimera.ts";
import {renderWav} from "../src/huavoice/offlineRender.ts";
import {speechSource} from "../src/huavoice/natural.ts";
import type {Plan,Syllable} from "../src/wasm/types.ts";
await initChimera(readFileSync("src/wasm/chimera.wasm"));
call("zhLoad",{text:gunzipSync(readFileSync("public/data/mandarin.txt.gz")).toString()});
const {NEUTRAL,DEFAULT_SOURCE}=await import("../src/wasm/engine.ts");
const {prepareSong}=await import("../src/huavoice/songProfiles.ts");
const {defaultF0,PRESETS}=await import("../src/ui/body.ts");
function estimate(a:Int16Array,fs:number,hz:number){
 const center=Math.floor(.85*fs),n=Math.floor(.065*fs);
 const start=center-n/2|0,lo=Math.floor(fs/hz*.78),hi=Math.ceil(fs/hz*1.22);
 let best=-1,lag=0;
 for(let k=lo;k<=hi;k++){let xy=0,xx=0,yy=0;for(let j=0;j<n;j++){const x=a[start+j],y=a[start+j+k];xy+=x*y;xx+=x*x;yy+=y*y;}const r=xy/Math.sqrt(xx*yy);if(r>best){best=r;lag=k;}}
 return fs/lag;
}
for(const voice of ["male","female","child"] as const){
 if(process.argv[2]&&process.argv[2]!==voice)continue;
 const body=PRESETS[voice],base=defaultF0(body),midi=voice==="male"?45:voice==="female"?57:60,hz=440*2**((midi-69)/12);
 const syl=call<Syllable>("zhSyllable",{pinyin:"a1",text:"啊"});
 const {plan,source}=prepareSong([{midi,beats:2,syl}],{body,bpm:80,t0:.35,vibrato:0},"v8");
 const vals=[];
 for(const fs of [32000,48000]){
  const wav=renderWav({module:chimeraModule(),plan,body,source:{...DEFAULT_SOURCE,f0:base,...source,vibratoDepth:0,drift:0},artic:{...NEUTRAL},tipFree:true,volume:.8,vibrato:0,sampleRate:fs});
  const measured=estimate(new Int16Array(wav,44),fs,hz);vals.push(measured);
  if(Math.abs(12*Math.log2(measured/hz))>.6)throw Error("Pitch mismatch "+voice+" "+fs+" "+measured);
 }
 console.log(JSON.stringify({voice,base,midi,expected:hz,measured32k:vals[0],measured48k:vals[1],differenceSemitones:12*Math.log2(vals[1]/vals[0])}));
}
