/** Comfort refinement of Mandarin 1.0. Articulation timing stays intact.
 * Blend only calibrated open-vowel postures with the upstream posture.
 * Keep score pitch targets untouched. Constants are listening-test candidates. */
import type {BodyMix,Plan} from "../wasm/types.ts";
import {BASE_SPEECH_SOURCE,type SpeechSource} from "./natural.ts";

export const COMFORT_VOWEL_MIX=.55;
export const COMFORT_SPEECH_REGISTER=-.8;
const VOWELS=new Set(["i","y","a","ɤ"]);
const KEYS=["jaw","tbX","tbY","ttCurl","root","lipAp","lipProt","lipWidth","larynx"] as const;
/** A/B renders favored the original physical excitation over the independently
 * tuned V5–V8 source. Restore its reference parameters, not just brightness.
 * Body geometry still selects adult male, adult female or child. */
export function comfortSource(_body:BodyMix):SpeechSource{
 return {...BASE_SPEECH_SOURCE};
}
/** Match the exact gesture geometry in two plans with identical timing/options
 * except the original/Chinese vowel calibration switch. Never blend F0,
 * constrictions, aspiration, airflow or the timing of any gesture. */
export function blendVowels(calibrated:Plan,base:Plan,mix=COMFORT_VOWEL_MIX):Plan{
 if(calibrated.segments.length!==base.segments.length||Math.abs(calibrated.end-base.end)>1e-7)return calibrated;
 const key=(g:Plan["gestures"][number])=>[g.label,g.t0,g.t1,g.strength].join("|");
 const match=new Map(base.gestures.filter(g=>VOWELS.has(g.label??"")&&g.strength===1&&g.targets.tbX!==undefined).map(g=>[key(g),g]));
 return {...calibrated,gestures:calibrated.gestures.map(g=>{
  if(!VOWELS.has(g.label??"")||g.strength!==1||g.targets.tbX===undefined)return g;
  const b=match.get(key(g));if(!b)return g;
  const targets={...g.targets};let changed=false;
  for(const k of KEYS){const a=targets[k],v=b.targets[k];if(a!==undefined&&v!==undefined&&Number.isFinite(a)&&Number.isFinite(v)&&a!==v){targets[k]=v+(a-v)*mix;changed=true;}}
  return changed?{...g,targets}:g;
 })};
}
