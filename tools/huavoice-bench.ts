/** Offline WASM regression: use the same binary ABI as the AudioWorklet, no external model.
 * Run from the repository root: bun tools/huavoice-bench.ts
 * Output: out/calibration/audio/*.wav and metrics.json; generated audio is not committed.
 */
import {mkdirSync,writeFileSync,readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {initChimera,call,chimeraModule} from "../src/wasm/chimera.ts";
import {writeGestures} from "../src/wasm/wire.ts";
import {mandarinProsody,type MandarinProfile} from "../src/huavoice/prosody.ts";
import type {Phrase,Plan} from "../src/wasm/types.ts";
const FS=48000,dir="out/calibration/audio";
const [voiceFilter,caseFilter]=process.argv.slice(2);
if(voiceFilter&&!["male","female","child"].includes(voiceFilter))throw Error("Invalid voice filter");
if(caseFilter&&!["tones","sentence","vowels"].includes(caseFilter))throw Error("Invalid case filter");
mkdirSync(dir,{recursive:true});
await initChimera(readFileSync("src/wasm/chimera.wasm"));
call("zhLoad",{text:gunzipSync(readFileSync("public/data/mandarin.txt.gz")).toString()});
const x=new WebAssembly.Instance(chimeraModule(),{}).exports as unknown as Record<string,(...a:number[])=>number>&{memory:WebAssembly.Memory};
const cases=[{id:"tones",text:"妈，麻，马，骂。"},{id:"sentence",text:"你好，今天的天气很好，我们一起去公园吧。"},{id:"vowels",text:"衣，鱼，发，鹅。"}];
function wav(file:string,a:Float32Array){const b=Buffer.alloc(44+a.length*2);b.write("RIFF",0);b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(FS,24);b.writeUInt32LE(FS*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(a.length*2,40);for(let i=0;i<a.length;i++)b.writeInt16LE(Math.round(Math.max(-1,Math.min(1,a[i]))*32767),44+i*2);writeFileSync(file,b);}
function f0(a:Float32Array,t:number,base:number){
 // 40-ms normalized autocorrelation, at 12 kHz; choose first strong local peak.
 const center=Math.round(t*FS),start=center-960;if(start<0||start+1920>=a.length)return null;
 const w=Array.from({length:480},(_,i)=>(a[start+i*4]+a[start+i*4+1]+a[start+i*4+2]+a[start+i*4+3])/4);
 const mean=w.reduce((s,v)=>s+v,0)/w.length;for(let i=0;i<w.length;i++)w[i]-=mean;
 const lo=Math.max(12,Math.floor(12000/(base*2.1))),hi=Math.min(240,Math.ceil(12000/(base*.52)));const ac:number[]=[];
 for(let k=lo;k<=hi;k++){let xy=0,xx=0,yy=0;for(let i=0;i<w.length-k;i++){xy+=w[i]*w[i+k];xx+=w[i]**2;yy+=w[i+k]**2;}ac[k]=xy/Math.sqrt(xx*yy+1e-20);}
 let best=lo;for(let k=lo;k<=hi;k++)if(ac[k]>ac[best])best=k;
 for(let k=lo+1;k<hi;k++)if(ac[k]>=ac[best]*.94&&ac[k]>=ac[k-1]&&ac[k]>=ac[k+1]){best=k;break;}
 return ac[best]>.65?Math.round(12000/best):null;
}
const results:unknown[]=[];
for(const [voice,female,child,base] of [["male",0,0,110],["female",1,0,205],["child",0,1,260]] as const){
 if(voiceFilter&&voice!==voiceFilter)continue;
 for(const c of cases){
  if(caseFilter&&c.id!==caseFilter)continue;
  const original=call<Phrase[]>("speakPhrases",{text:c.text,lang:"en",forceMandarin:true});
  for(const profile of ["v2","v3","v4"] as MandarinProfile[]){
   const phrases=mandarinProsody(original,profile);
   const plan=call<Plan>("planPhrases",{phrases,options:{body:{female,child},f0:base,rate:1,t0:.12,mandarinVowels:profile==="v4"}});
   if(!plan.gestures.length||!Number.isFinite(plan.end)||plan.gestures.length>4000)throw Error("invalid plan");
   const h=x.engine_new(FS);x.engine_set_body(h,female,child);
   const src=new Float64Array(x.memory.buffer,x.engine_values(h),32);src.fill(NaN);src[0]=base;x.engine_set_source(h);
   const count=writeGestures(x.memory.buffer,x.engine_records(h),plan.gestures,4000);
   const offset=x.engine_schedule(h,count,.03,1);
   const audio=new Float32Array(Math.ceil((plan.end+offset+.3)*FS));
   for(let i=0;i<audio.length;i+=128){const n=Math.min(128,audio.length-i);const ptr=x.engine_render(h,n);audio.set(new Float32Array(x.memory.buffer,ptr,n),i);}
   x.engine_free(h);
   let peak=0,sum=0;for(const v of audio){if(!Number.isFinite(v))throw Error("non-finite audio");peak=Math.max(peak,Math.abs(v));sum+=v*v;}
   const rms=Math.sqrt(sum/audio.length);if(peak<.001||rms<.0001)throw Error("silent "+voice+" "+profile);
   const vowels=plan.segments.filter(s=>s.kind==="vowel").map(s=>({ipa:s.ipa,f0:[.2,.5,.8].map(q=>f0(audio,offset+s.t0+q*(s.t1-s.t0),base))}));
   const row={voice,case:c.id,profile,seconds:+plan.end.toFixed(3),peak:+peak.toFixed(4),rms:+rms.toFixed(5),vowels};
   results.push(row);wav(dir+"/"+voice+"-"+c.id+"-"+profile+".wav",audio);console.log(JSON.stringify(row));
  }
 }
}
writeFileSync(dir+"/metrics"+(voiceFilter?"-"+voiceFilter:"")+(caseFilter?"-"+caseFilter:"")+".json",JSON.stringify(results,null,2));
