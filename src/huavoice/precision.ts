/** Mandarin 1.0 precision candidate: deterministic timing/gesture refinement.
 * Does not change voice source, fundamental frequency targets or the score.
 * The V7 baseline is retained. Only tone-tagged Mandarin syllables are modified.
 */
import type {Phrase,Segment,Plan,Gesture} from "../wasm/types.ts";

const MEDIAL=new Set(["ia","iɛ","iɑ","iʊ̠","yɛ","u̠a","u̠ɔ","u̠ɑ","u̠ə"]);
const TRIPLE=new Set(["iaʊ̠","iəʊ̠","u̠aɪ","u̠eɪ"]);
const FALLING=new Set(["aɪ","eɪ","aʊ̠","əʊ̠"]);
const clamp=(x:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,x));
const hasNasal=(s:Segment)=>s.ipa==="n"||s.ipa==="ŋ";
export function precisionOnset(s:Segment):Segment{
 // Retain the lateral contact, but allow a distinct initial before the medial.
 if(s.ipa==="l̪"||s.ipa==="l")return {...s,dur:Math.max(s.dur??0,.061)};
 if(s.ipa==="tɕ"&&s.aspirated===false)return {...s,dur:.064};
 if(s.ipa==="tɕ"&&s.aspirated===true)return {...s,dur:.092,vot:.080};
 if(s.ipa==="ɕ")return {...s,dur:.078,vot:.020};
 // Preserve the aspiration contrasts of the remaining initials.
 if(s.ipa==="f")return {...s,dur:Math.max(.085,s.dur??0),vot:.01};
 return s;
}
export function precisionPhrases(phrases:Phrase[]):Phrase[]{
 return phrases.map(p=>{
  if(!p.segments.some(s=>s.pitch?.length))return p;
  const out:Segment[]=[];let begin=0;
  for(let i=0;i<p.segments.length;i++){
   if(!p.segments[i].wordEnd&&i!==p.segments.length-1)continue;
   const u=p.segments.slice(begin,i+1);begin=i+1;
   const k=u.findIndex(s=>s.pitch?.length);
   if(k<0){out.push(...u);continue;}
   const v=u[k],on=u.slice(0,k).map(s=>precisionOnset(s)),tail=u.slice(k+1);
   const nasal=tail.some(hasNasal);
   const final=i===p.segments.length-1;
   const base=v.dur??.15;
   // V7 occasionally left too little time for the principal vowel after aspiration
   // and the short nasal closure. Give the rhyme a limited extra budget.
   const complex=MEDIAL.has(v.ipa)||TRIPLE.has(v.ipa)||FALLING.has(v.ipa);
   const aspiration=on.reduce((m,s)=>Math.max(m,s.aspirated?s.vot??.09:0),0);
   const min=v.stress===0?.11:TRIPLE.has(v.ipa)?.222:MEDIAL.has(v.ipa)?.170:FALLING.has(v.ipa)?.165:nasal?.138:.10;
   const target=Math.max(base,min,aspiration+(complex?.10:.068));
   const vowel={...v,dur:clamp(target,.08,Math.max(base,.32))};
   const coda=tail.map(s=>hasNasal(s)?{...s,dur:Math.max(s.dur??0,s.ipa==="ŋ"?(final?.077:.067):(final?.070:.059))}:s);
   out.push(...on,vowel,...coda);
  }
  return {...p,segments:out};
 });
}

/** Match gestures to actual planned segments. This prevents the new nasal/onset
 * rules from touching a different consonant with the same IPA elsewhere. */
function nearest(plan:Plan,g:Gesture,indices:number[]){
 // Binary search the sorted segment end times, then consider the closest neighbours.
 let lo=0,hi=indices.length;
 while(lo<hi){const m=(lo+hi)>>>1;if(plan.segments[indices[m]].t1<g.t1)lo=m+1;else hi=m;}
 let best=-1,d=Infinity;
 for(let j=Math.max(0,lo-2);j<Math.min(indices.length,lo+3);j++){
  const i=indices[j],s=plan.segments[i];
  const distance=Math.abs(g.t1-s.t1)+Math.abs(g.t0-s.t0)*.15;
  if(distance<d){d=distance;best=i;}
 }
 return d<.105?best:-1;
}
export function refinePrecision(plan:Plan,rate=1):Plan{
 const r=Math.max(.5,Math.min(1.8,rate));
 const nasals:Record<string,number[]>={n:[],ŋ:[]};
 plan.segments.forEach((s,i)=>nasals[s.ipa]?.push(i));
 return {...plan,gestures:plan.gestures.map(g=>{
  if((g.label==="l̪"||g.label==="l")&&g.targets.lateral!==undefined){
   // The tongue side channel should not remain open through the medial vowel.
   return {...g,releaseHold:Math.min(g.releaseHold??.045,.023/r),rampOut:Math.min(g.rampOut,.017/r)};
  }
  if(g.label==="tɕ"&&g.targets.ttY!==undefined){
   return {...g,releaseHold:Math.min(g.releaseHold??.045,.027/r)};
  }
  if((g.label==="n"||g.label==="ŋ")&&g.strength>=30){
   const i=nearest(plan,g,nasals[g.label]);
   if(i>0&&plan.segments[i-1].kind==="vowel"&&(g.label==="ŋ"||plan.segments[i+1]?.kind!=="vowel")){
    // A coda needs its place gesture before the nasal murmur, not a long
    // independent consonant. Keep calibrated closure geometry intact.
    return {...g,rampIn:Math.max(g.rampIn,.041/r),releaseHold:Math.min(g.releaseHold??.045,.031/r)};
   }
  }
  return g;
 })};
}
