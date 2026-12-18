/** V7 experiment: less persistent retroflex constriction during the voiced rhyme.
 * Preserve stop closure and affricate release geometry; soften only the tail and
 * apical vowel. Same physical engine, no post-processing of the audio.
 */
import type {Plan,Segment} from "../wasm/types.ts";
export function retroflexOnset(s:Segment):Segment{
 if(s.ipa==="tʂ")return s.aspirated?{...s,dur:.090,vot:.072}:{...s,dur:.064};
 if(s.ipa==="ʂ")return {...s,dur:.064,vot:.018};
 return s;
}
export function refineRetroflex(plan:Plan):Plan{
 return {...plan,gestures:plan.gestures.map(g=>{
  if(g.label==="ʅ"&&g.targets.ttCurl!==undefined){
   const t={...g.targets};
   t.ttCurl=g.targets.ttCurl*.92;
   if(t.root!==undefined)t.root*=.78;
   if(t.ttY!==undefined)t.ttY-=.07;
   if(t.lipWidth!==undefined)t.lipWidth*=.94;
   return {...g,targets:t};
  }
  if((g.label==="tʂ"||g.label==="ʂ")&&g.targets.ttCurl!==undefined){
   return {...g,releaseHold:Math.min(g.releaseHold??.045,.026)};
  }
  return g;
 })};
}
