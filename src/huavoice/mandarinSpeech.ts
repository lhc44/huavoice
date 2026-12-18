import {zhRead,zhSyllable,type Phrase,type Plan,type Segment} from "../wasm/engine.ts";
import type {WordSpan} from "../ui/words.ts";

export function isMandarinSpeech(text:string){return /[\u3400-\u9fff\uf900-\ufaff]/u.test(text)||/^[\s\p{L}1-5'，。！？、；,.!?;]+$/u.test(text)&&/[a-züv][1-5](?:\s|$|[a-züv])/i.test(text);}
export function mandarinSpeech(text:string):{phrases:Phrase[];tones:number[]}{
 const phrases:Phrase[]=[],tones:number[]=[];
 for(const phrase of text.match(/[^，。！？、；,.!?;：:\n]+[，。！？、；,.!?;：:]?/gu)??[]){
   const segments:Segment[]=[],words:string[]=[];
   const raw=phrase.replace(/[，。！？、；,.!?;：:]/gu,"").trim();
   const chunks=raw.match(/[\u3400-\u9fff\uf900-\ufaff]+|[a-züv]+[1-5]|[^\s']/giu)??[];
   for(const chunk of chunks){
     const han=/^[\u3400-\u9fff\uf900-\ufaff]+$/u.test(chunk);
     const labels=han?Array.from(chunk):[chunk];
     const readings=han?zhRead(chunk):[chunk.toLowerCase().replace(/ü/g,"v")];
     for(let i=0;i<labels.length;i++){
       const py=readings[i];if(!py||!/[1-5]$/.test(py))throw Error("暂不支持此发音，请使用带声调的拼音："+labels[i]);
       const syl=zhSyllable(py,labels[i]),tone=Number(py.slice(-1));
       const parts:Segment[]=[...syl.onset,{...syl.nucleus,dur:tone===5?.105:.20,stress:0,nasalized:syl.nasalLead!==undefined||syl.nucleus.nasalized},...syl.coda];
       parts[parts.length-1]={...parts[parts.length-1],wordEnd:true};
       segments.push(...parts);words.push(labels[i]);tones.push(tone);
     }
   }
   if(segments.length)phrases.push({segments,words,intonation:/[？?]$/.test(phrase)?"question":"statement",pause:/[，,、]$/.test(phrase)?.14:.26});
 }
 return {phrases,tones};
}
// Approximate Mandarin lexical contours in semitones, independent of melody.
// This is a first-pass acoustic model, not a measured native-speaker calibration.
const CONTOURS:Record<number,number[]>={1:[2.4,2.4,2.4],2:[-2,-.5,3],3:[-1.5,-3,-.8],4:[3,0,-3],5:[0,-.5,-1]};
export function applyMandarinTones(plan:Plan,words:WordSpan[],tones:number[],baseHz:number){
 if(words.length!==tones.length)throw Error("普通话音节时间线不一致");
 plan.gestures=plan.gestures.filter(g=>g.label!=="pitch");
 words.forEach((w,i)=>{
   const levels=CONTOURS[tones[i]]??CONTOURS[5];
   const d=w.t1-w.t0;if(d<=0)return;
   levels.forEach((st,j)=>{
     const t0=w.t0+d*j/3,t1=w.t0+d*(j+1)/3;
     plan.gestures.push({t0,t1,rampIn:Math.min(.04,d/4),rampOut:Math.min(.04,d/4),strength:6,targets:{f0:baseHz*Math.pow(2,st/12)*(1-.06*i/Math.max(1,words.length-1))},label:"pitch"});
   });
 });
 plan.gestures.sort((a,b)=>a.t0-b.t0);
}
