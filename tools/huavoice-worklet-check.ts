import {blendVowels,comfortSource} from "../src/huavoice/softVoice.ts";
/** Execute the actual worklet class against the real WASM, with a mocked MessagePort.
 * No browser microphone, no network, no neural audio. bun tools/huavoice-worklet-check.ts [voice] [profile]
 */
import {mkdirSync,writeFileSync,readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {initChimera,call,chimeraModule} from "../src/wasm/chimera.ts";
import {speechSource,BASE_SPEECH_SOURCE} from "../src/huavoice/natural.ts";
import {mandarinProsody,type MandarinProfile} from "../src/huavoice/prosody.ts";
import {refinePrecision} from "../src/huavoice/precision.ts";
import {refineRetroflex} from "../src/huavoice/retroflex.ts";
import type {Phrase,Plan} from "../src/wasm/types.ts";
import type {ToWorklet} from "../src/worklet/protocol.ts";
const FS=32000;
const voice=process.argv[2]??"female",profile=(process.argv[3]??"v6") as MandarinProfile;
const scenario=process.argv[4]??"speech";
if(!["male","female","child"].includes(voice)||!["v4","v5","v6","v7","v8","v9"].includes(profile))throw Error("bad args");
const body={female:voice==="female"?1:0,child:voice==="child"?1:0},base=voice==="female"?205:voice==="child"?260:110;
await initChimera(readFileSync("src/wasm/chimera.wasm"));
call("zhLoad",{text:gunzipSync(readFileSync("public/data/mandarin.txt.gz")).toString()});
let C:any;
Object.assign(globalThis,{sampleRate:FS,AudioWorkletProcessor:class {port={onmessage:null as any,postMessage:(_m:any)=>{}};},registerProcessor:(_name:string,c:any)=>{C=c;}});
await import("../src/worklet/processor.ts");
const w=new C({processorOptions:{module:chimeraModule()}});
const send=(m:ToWorklet)=>w.port.onmessage({data:m});
send({type:"body",body});send({type:"source",values:{...BASE_SPEECH_SOURCE,f0:base}});
send({type:"telemetry",enabled:false});
const text=scenario==="precision"?"连声叫，脸生脚，联系声音交换。":scenario==="retroflex"?"知吃诗，陈实城市。":scenario==="song-full"?"送别（整曲）":scenario==="song"?"送别（首句）":"你好，今天我们一起回家。";
const p=call<Phrase[]>("speakPhrases",{text,lang:"en",forceMandarin:true});
const phrases=mandarinProsody(p,profile);
const opts={body,f0:base,rate:1,t0:0,mandarinVowels:true,mandarinPrecision:profile==="v8"||profile==="v9"};
let plan=call<Plan>("planPhrases",{phrases,options:opts});
if(profile==="v9")plan=blendVowels(plan,call<Plan>("planPhrases",{phrases,options:{...opts,mandarinVowels:false}}));
if(profile==="v7"||profile==="v8"||profile==="v9")plan=refineRetroflex(plan);
if(profile==="v8"||profile==="v9")plan=refinePrecision(plan);
let songPatch:undefined|Partial<import("../src/wasm/types.ts").VoiceSource>;
let scoreNotes:number|undefined;
if(scenario==="song"||scenario==="song-full"){
 const {DEMO_SONGS,lyricsToSyllables}=await import("../src/wasm/engine.ts");
 const {prepareSong}=await import("../src/huavoice/songProfiles.ts");
 const d=DEMO_SONGS.find(s=>s.name==="送别")!;
 const sy=lyricsToSyllables(d.lyrics,"zh");
 const notes=d.notes.slice(0,scenario==="song-full"?d.notes.length:4).map(([midi,beats],i)=>({midi:midi+d.octave[voice as "male"|"female"|"child"]*12,beats,syl:sy[i]}));
 const r=prepareSong(notes,{body,bpm:d.bpm,t0:.35,vibrato:35},profile as "v4"|"v5"|"v6"|"v7"|"v8"|"v9");
 plan=r.plan;songPatch=r.source;scoreNotes=notes.length;
}
if(plan.gestures.length>4000||plan.segments.some(s=>s.kind==="?"))throw Error("invalid plan");
const patch=scenario.startsWith("song")?songPatch:profile==="v4"?undefined:profile==="v9"?comfortSource(body):speechSource(body);
const schedule={type:"schedule",gestures:plan.gestures,segments:plan.segments,end:plan.end,id:1,replace:true,speechSource:patch} as const;
send(schedule);
if(!!w.speechSource!==!!patch)throw Error("source override not received");
const audio=new Float32Array(Math.ceil((plan.end+.4)*FS/128)*128);
let peak=0,sum=0;
const renderStart=performance.now();
for(let i=0;i<audio.length;i+=128){
 const block=new Float32Array(128);w.process([],[[block]]);
 if(w.failed)throw Error("worklet failure");
 for(const x of block){if(!Number.isFinite(x))throw Error("nonfinite");peak=Math.max(peak,Math.abs(x));sum+=x*x;}
 audio.set(block,i);
}
if(w.speechSource!==null||w.speechFrames!==0)throw Error("source not restored at end");
const renderMs=performance.now()-renderStart;
const rms=Math.sqrt(sum/audio.length);if(peak<.005||rms<.001)throw Error("silence");
if(patch){
 send(schedule);send({type:"stopSpeech"});
 if(w.speechSource!==null)throw Error("source not restored on stop");
 send(schedule);send({type:"body",body:{female:0,child:0}});
 if(w.speechSource!==null)throw Error("source not restored on body switch");
}
const dir="out/calibration/natural"+(scenario==="speech"?"":"/"+scenario);mkdirSync(dir,{recursive:true});
const b=Buffer.alloc(44+audio.length*2);b.write("RIFF",0);b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(FS,24);b.writeUInt32LE(FS*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(audio.length*2,40);for(let i=0;i<audio.length;i++)b.writeInt16LE(Math.round(Math.max(-1,Math.min(1,audio[i]))*32767),44+i*2);
writeFileSync(dir+"/"+voice+"-"+profile+".wav",b);
const row={voice,profile,text,seconds:+plan.end.toFixed(3),peak:+peak.toFixed(4),rms:+rms.toFixed(5),offlineRenderRatio:+(renderMs/(audio.length/FS*1000)).toFixed(3),syllables:scoreNotes===undefined?phrases.flatMap(p=>p.words).length:undefined,scoreNotes,gestures:plan.gestures.length,source:patch??BASE_SPEECH_SOURCE,restored:true};
writeFileSync(dir+"/"+voice+"-"+profile+".json",JSON.stringify(row,null,2));console.log(JSON.stringify(row));
