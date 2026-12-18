import {COMFORT_VOWEL_MIX,comfortSource} from "./softVoice.ts";
import {precisionOnset,refinePrecision} from "./precision.ts";
/** Singing profiles preserve written notes; they do not apply lexical speech tones. */
import type {BodyMix,Plan,SungNote,VoiceSource} from "../wasm/types.ts";
import {planSong} from "../wasm/engine.ts";
import {speechSource} from "./natural.ts";
import {retroflexOnset,refineRetroflex} from "./retroflex.ts";
import tableJson from "../../crates/chimera/src/phonetics/mandarinTargets.generated.json";
export type SongProfile="original"|"v4"|"v5"|"v6"|"v7"|"v8"|"v9";
const table=tableJson as Record<string,Record<string,{artic:Record<string,number>}>>;
const keys=["jaw","tbX","tbY","ttCurl","root","lipAp","lipProt","lipWidth","larynx"] as const;
export function getSongProfile():SongProfile{return "v9";}
export function setSongProfile(p:SongProfile){try{localStorage.setItem("huavoice.songProfile",p);}catch{}}
export function isChineseSong(notes:SungNote[]){return notes.some(n=>/\p{Script=Han}/u.test(n.syl.text))&&notes.every(n=>n.syl.melisma||n.syl.text==="~"||/^\p{Script=Han}+$/u.test(n.syl.text));}
export function songSource(body:BodyMix,p:SongProfile):Partial<VoiceSource>|undefined{
 if(!["v5","v6","v7","v8","v9"].includes(p))return undefined;
 const {vibratoDepth:_,...source}=p==="v9"?comfortSource(body):speechSource(body);
 return source;
}
type Options={body:BodyMix;bpm:number;t0:number;vibrato:number};
export function prepareSong(notes:SungNote[],o:Options,p:SongProfile){
 if(p==="original"||!isChineseSong(notes))return {plan:planSong(notes,o),source:undefined};
 const precision=p==="v8"||p==="v9";
 const refined=p==="v6"||p==="v7"||precision;
 const adjusted=refined?notes.map(n=>{
   const s=n.syl;if(s.melisma)return n;
   const onset=s.onset.map(x=>precision?precisionOnset(retroflexOnset(x)):p==="v7"?retroflexOnset(x):x);
   const lag=precision?(onset.at(-1)?.vot??s.voiceLag):p==="v7"&&s.onset.some(x=>x.ipa==="tʂ"&&x.aspirated)?.072:s.voiceLag;
   const coda=precision?s.coda.map(x=>x.ipa==="n"||x.ipa==="ŋ"?{...x,dur:Math.max(x.dur??0,x.ipa==="ŋ"?.075:.065)}:x):s.coda;
   return {...n,syl:{...s,onset,coda,voiceLag:lag,onsetShare:Math.min(s.onsetShare??.55,.49),closing:Math.min(s.closing??.2,.18)}};
 }):notes;
 let plan=planSong(adjusted,o);
 // Apply V4's measured OPEN monophthong targets only. Do not replace glides or nasal
 // approaches; associate each held vowel with its score note including the onset lead.
 const b=o.body,c=Math.max(0,Math.min(1,b.child)),f=Math.max(0,Math.min(1,b.female));
 const weights=[["male",(1-c)*(1-f)],["female",(1-c)*f],["child",c]] as const;
 let at=o.t0;const spans=adjusted.map((n,i)=>{
  const start=at;at+=n.beats*60/o.bpm;
  let parent=i;while(parent>0&&adjusted[parent].syl.melisma)parent--;
  let last=i;while(last+1<adjusted.length&&adjusted[last+1].syl.melisma)last++;
  const syl=adjusted[parent].syl,tail=adjusted[last].syl;
  return {start,end:at,ipa:syl.nucleus.ipa,open:!syl.coda.length&&!tail.coda.length&&!!table.male[syl.nucleus.ipa]};
 });
 plan={...plan,gestures:plan.gestures.map(g=>{
  if(!g.label||!table.male[g.label]||g.targets.tbX===undefined||g.strength!==1)return g;
  const mid=(g.t0+g.t1)/2;
  const n=spans.find(s=>mid>=s.start-.018&&mid<s.end&&s.ipa===g.label&&s.open);
  if(!n)return g;
  const targets={...g.targets};
  for(const k of keys)if(targets[k]!==undefined){const calibrated=weights.reduce((sum,[name,w])=>sum+w*table[name][n.ipa].artic[k],0);targets[k]=p==="v9"?targets[k]!+(calibrated-targets[k]!)*COMFORT_VOWEL_MIX:calibrated;}
  return {...g,targets};
 })};
 if(p==="v7"||precision)plan=refineRetroflex(plan);
 if(precision)plan=refinePrecision(plan);
 return {plan,source:songSource(o.body,p)};
}
