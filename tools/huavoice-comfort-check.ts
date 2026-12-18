/** Physical-engine comparison, not a human listening score. */
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {initChimera,call,chimeraModule} from "../src/wasm/chimera.ts";
import {renderWav} from "../src/huavoice/offlineRender.ts";
import {speechSource} from "../src/huavoice/natural.ts";
import {comfortSource,blendVowels} from "../src/huavoice/softVoice.ts";
import {mandarinProsody} from "../src/huavoice/prosody.ts";
import {refinePrecision} from "../src/huavoice/precision.ts";
import {refineRetroflex} from "../src/huavoice/retroflex.ts";
import type {Plan,Phrase,Syllable} from "../src/wasm/types.ts";
await initChimera(readFileSync("src/wasm/chimera.wasm"));
call("zhLoad",{text:gunzipSync(readFileSync("public/data/mandarin.txt.gz")).toString()});
const {planPhrases,DEFAULT_SOURCE,NEUTRAL,DEMO_SONGS,lyricsToSyllables}=await import("../src/wasm/engine.ts");
const {prepareSong}=await import("../src/huavoice/songProfiles.ts");
const {defaultF0,PRESETS}=await import("../src/ui/body.ts");
const dir="out/calibration/comfort";mkdirSync(dir,{recursive:true});
const fs=32000;
function spectrum(wav:ArrayBuffer){
 const a=new Int16Array(wav,44),n=512,win=Array.from({length:n},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(n-1)));
 let high=0,total=0,cent=0,peak=0,sq=0;
 for(const v of a){peak=Math.max(peak,Math.abs(v)/32768);sq+=(v/32768)**2;}
 for(let i=0;i+n<=a.length;i+=n){
  let energy=0;for(let j=0;j<n;j++)energy+=a[i+j]**2;if(energy/n<10000)continue;
  for(let k=2;k<=128;k++){
   let re=0,im=0;for(let j=0;j<n;j++){const x=a[i+j]*win[j],t=2*Math.PI*j*k/n;re+=x*Math.cos(t);im-=x*Math.sin(t);}
   const p=re*re+im*im,hz=k*fs/n;total+=p;cent+=p*hz;if(hz>=2500&&hz<=6500)high+=p;
  }
 }
 return {rms:Math.sqrt(sq/a.length),peak,highBandRatio:high/total,centroidHz:cent/total};
}
for(const voice of ["male","female","child"] as const){
 if(process.argv[2]&&process.argv[2]!==voice)continue;
 const body=PRESETS[voice],f0=defaultF0(body),opts={body,f0,t0:0,rate:1,mandarinVowels:true,mandarinPrecision:true};
 const p=call<Phrase[]>("speakPhrases",{text:"你去西边。",lang:"en",forceMandarin:true});
 for(const profile of ["v8","v9"] as const){
  const phrases=mandarinProsody(p,profile),calibrated=planPhrases(phrases,opts);
  const raw=profile==="v9"?blendVowels(calibrated,planPhrases(phrases,{...opts,mandarinVowels:false})):calibrated;
  const changed=raw.gestures.filter((g,i)=>g!==calibrated.gestures[i]).length;
  const plan=refinePrecision(refineRetroflex(raw));
  if(profile==="v9"&&!changed)throw Error("No comfort targets blended");
  const wav=renderWav({module:chimeraModule(),plan,body,source:{...DEFAULT_SOURCE,f0,...(profile==="v9"?comfortSource(body):speechSource(body))},artic:{...NEUTRAL},tipFree:true,volume:.8,vibrato:0,sampleRate:fs});
  const m=spectrum(wav);if(!Number.isFinite(m.centroidHz)||m.rms<.001)throw Error("Invalid render");
  writeFileSync(dir+"/"+voice+"-"+profile+".wav",new Uint8Array(wav));console.log(JSON.stringify({voice,profile,changed,end:plan.end,...m}));
 }
 const song=DEMO_SONGS.find(s=>s.name==="送别")!,sy=lyricsToSyllables(song.lyrics,"zh"),notes=song.notes.map(([midi,beats],i)=>({midi:midi+song.octave[voice]*12,beats,syl:sy[i]}));
 const o={body,bpm:song.bpm,t0:.35,vibrato:35},old=prepareSong(notes,o,"v8").plan,next=prepareSong(notes,o,"v9").plan;
 const pitches=(p:Plan)=>p.gestures.filter(g=>g.targets.f0!==undefined).map(g=>[g.t0,g.t1,g.targets.f0]);
 if(old.end!==next.end||JSON.stringify(pitches(old))!==JSON.stringify(pitches(next)))throw Error("Score changed");
 console.log(voice,"song",notes.length,"notes, identical pitch timeline and duration",next.end);
}
