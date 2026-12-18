/** V3: Mandarin-only, experimentally tuned prosody, independent of physical vowel fitting.
 * Preserve lexical tone ordering/sandhi; use a centred register, gradual coarticulation,
 * tone-dependent vowel durations and shorter phrase boundaries. V2 remains the control.
 * These constants are hypotheses, not a fit to a recorded speech corpus.
 */
import {precisionPhrases} from "./precision.ts";
import {naturalPhrases} from "./natural.ts";
import type {Phrase} from "../wasm/types.ts";
export type MandarinProfile = "v2"|"v3"|"v4"|"v5"|"v6"|"v7"|"v8";
export function mandarinProsody(phrases:Phrase[],profile:MandarinProfile):Phrase[]{
 if(profile==="v2")return phrases;
 if(profile==="v8")return precisionPhrases(naturalPhrases(phrases,true));
 if(profile==="v6"||profile==="v7")return naturalPhrases(phrases,profile==="v7");
 return phrases.map(p=>{
  if(!p.segments.some(s=>s.pitch?.length))return p;
  const indices=p.segments.map((s,i)=>s.pitch?.length?i:-1).filter(i=>i>=0);
  let previous:number|undefined,previousIndex=-1;
  const segments=p.segments.map((s,i)=>{
   if(!s.pitch?.length)return s;
   const points=s.pitch,first=points[0][1],last=points[points.length-1][1];
   const neutral=s.stress===0,final=i===indices.at(-1),single=indices.length===1;
   const descending=first-last>4,ascending=last-first>3,low=points.some(x=>x[1]<0);
   const scale=single?.84:.77;
   // Centre the high/low tone space around the selected speaker's base F0.
   const mapped=points.map(([at,st])=>[at,(st-2.8)*scale] as [number,number]);
   // Only connect neighbouring Mandarin syllables; Latin speech is a separate run.
   const interrupted=p.segments.slice(previousIndex+1,i).some(x=>x.english);
   if(previous!==undefined&&!interrupted&&!single){
    const delta=Math.max(-1.2,Math.min(1.2,(previous-mapped[0][1])*.20));
    mapped[0][1]+=delta;
   }
   previous=mapped.at(-1)![1];previousIndex=i;
   const length=single?1:neutral?(final?.96:.88):descending?.92:ascending?1.04:low?(final?1.02:.92):.96;
   return {...s,pitch:mapped,length:(s.length??1)*length};
  });
  return {...p,segments,pause:p.pause>=.3?.28:p.pause*.78};
 });
}

/** Keep a listener's chosen profile for normal speech; laboratory previews override it. */
export function getMandarinProfile():MandarinProfile{try{let v=localStorage.getItem("huavoice.mandarinProfile");if(!localStorage.getItem("huavoice.precisionMigration")){if(v===null||v==="v7"){v="v8";localStorage.setItem("huavoice.mandarinProfile",v);}localStorage.setItem("huavoice.precisionMigration","1");}return v==="v2"||v==="v3"||v==="v4"||v==="v5"||v==="v6"||v==="v7"||v==="v8"?v:"v8";}catch{return "v8";}}
export function setMandarinProfile(v:MandarinProfile){try{localStorage.setItem("huavoice.mandarinProfile",v);}catch{}}
