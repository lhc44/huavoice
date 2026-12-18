/** Native Mandarin speech candidate. A deterministic, syllable-level controller over
 * CHIMERA's physical primitives. No learned weights, audio samples or external API.
 * Constants are engineering hypotheses; retain the V4 baseline for listening tests.
 */
import {retroflexOnset} from "./retroflex.ts";
import type {BodyMix, Phrase, Segment, VoiceSource} from "../wasm/types.ts";
export type SpeechSource = Pick<VoiceSource,"pressure"|"breathiness"|"tension"|"roughness"|"fry"|"brightness"|"drift"|"vibratoDepth"|"voiced">;
export const BASE_SPEECH_SOURCE:SpeechSource={pressure:7.2,breathiness:.15,tension:.5,roughness:.1,fry:0,brightness:.25,drift:5,vibratoDepth:0,voiced:true};
const SOURCES:Record<"male"|"female"|"child",SpeechSource>={
 male:{...BASE_SPEECH_SOURCE,pressure:6.8,breathiness:.12,tension:.46,roughness:.055,brightness:.20,drift:7},
 female:{...BASE_SPEECH_SOURCE,pressure:6.4,breathiness:.26,tension:.37,roughness:.025,brightness:.17,drift:8},
 child:{...BASE_SPEECH_SOURCE,pressure:6.6,breathiness:.16,tension:.42,roughness:.035,brightness:.29,drift:9}
};
export function speechSource(body:BodyMix):SpeechSource{
 const c=Math.max(0,Math.min(1,body.child)),f=Math.max(0,Math.min(1,body.female));
 const w=[(1-c)*(1-f),(1-c)*f,c], p=[SOURCES.male,SOURCES.female,SOURCES.child];
 const v={...BASE_SPEECH_SOURCE};
 for(const k of Object.keys(v) as (keyof SpeechSource)[])if(k!=="voiced")v[k]=p.reduce((a,s,i)=>a+w[i]*s[k],0);
 return v;
}
const WORDS=new Set(("你好 你们 我们 他们 她们 今天 明天 昨天 现在 刚才 时候 但是 因为 所以 如果 虽然 然后 已经 可以 需要 觉得 知道 喜欢 希望 真的 一起 一直 一下 一点 一个 这个 那个 什么 怎么 为什么 多少 不是 不要 没有 不能 不想 非常 特别 比较 可能 应该 还是 或者 而且 欢迎 来到 华声 实验室 普通话 中国 中文 朋友 小朋友 孩子 妈妈 爸爸 奶奶 爷爷 公园 天气 生活 美好 工作 上班 回家 学习 唱歌 说话 听见 看见 看到 银行 行长 行走 重庆 重要 快乐 高兴 早上 晚上 下午 中午 吃饭 睡觉 谢谢 不客气 对不起 没关系 再见 认识 了解 介绍 认真 努力 开始 结束 完成 继续 试试 走走 看看 听听 想想 事情 东西 地方 这里 那里 里面 外面 附近 清楚 自然 声音 发音 人声 合成 女声 男声 童声 世界 国家 人民 语言 文字 实际 目标 效果 系统 现在 终于 结果").split(" "));
const RETROFLEX_WORDS=new Set("城市 诚实 知识 事实 真实 支持 充实 这是 只是 什么时候 陈述 晨光 长城".split(" "));
const WEAK=new Set("的 地 得 了 吗 呢 吧 啊 呀 嘛 哦 么".split(" "));
const han=(s:string)=>/^\p{Script=Han}+$/u.test(s);
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
type Unit={segments:Segment[];nucleus:number;text:string;tone:number;groupEnd:boolean;weak:boolean};
function tone(s:Segment):number{
 const p=s.pitch!;const a=p[0][1],b=p.at(-1)![1],min=Math.min(...p.map(x=>x[1]));
 return s.stress===0?5:a-b>4?4:min<0?3:b-a>3?2:1;
}
function units(p:Phrase,retroflex=false):Unit[]{
 const out:Unit[]=[];let start=0,word=0;
 for(let i=0;i<p.segments.length;i++){
  if(!p.segments[i].wordEnd&&i!==p.segments.length-1)continue;
  const segments=p.segments.slice(start,i+1),nucleus=segments.findIndex(s=>s.pitch?.length);
  const text=p.words[word++]??"";
  out.push({segments,nucleus,text,tone:nucleus>=0?tone(segments[nucleus]):0,groupEnd:true,weak:nucleus>=0&&segments[nucleus].stress===0});
  start=i+1;
 }
 // Longest-match conservative prosodic groups. Unknown words stay independent;
 // do not invent lexical tones or apply blanket neutralisation to ambiguous words.
 for(let i=0;i<out.length;){
  let n=1;
  for(let k=Math.min(4,out.length-i);k>=2;k--){
   const a=out.slice(i,i+k);
   if(a.every(u=>u.tone>0&&han(u.text))&&(WORDS.has(a.map(u=>u.text).join(""))||(retroflex&&RETROFLEX_WORDS.has(a.map(u=>u.text).join(""))))){n=k;break;}
  }
  for(let j=i;j<i+n-1;j++)out[j].groupEnd=false;
  i+=n;
 }
 for(let i=1;i<out.length;i++)if(out[i].tone&&WEAK.has(out[i].text)&&out[i-1].tone){out[i-1].groupEnd=false;}
 return out;
}
const NASAL=new Set(["m","n","ŋ","ɲ"]);
const GLIDE=new Set(["j","w","ɥ","l","l̪","ɹ","ɻ"]);
const STOP=new Set(["p","t","t̪","k","ʔ"]);
const AFFRICATE=new Set(["ts","tʂ","tɕ"]);
function onsetDuration(s:Segment){
 if(s.aspirated)return AFFRICATE.has(s.ipa)?.098:.065;
 if(AFFRICATE.has(s.ipa))return .073;
 if(STOP.has(s.ipa))return s.ipa==="ʔ"?.022:.045;
 if(NASAL.has(s.ipa))return .065;
 if(GLIDE.has(s.ipa))return .046;
 return clamp(s.dur??.078,.05,.105);
}
function pitchTarget(t:number,prev:number,final:boolean):[number,number][]{
 switch(t){
 case 1:return [[0,3.8],[1,3.6]];
 case 2:return [[0,-.7],[.32,-1.1],[1,3.6]];
 case 3:return final?[[0,-1.4],[.46,-4],[1,.9]]:[[0,-1.6],[.65,-3.9],[1,-3.5]];
 case 4:return [[0,4.2],[.16,3.8],[1,-3.6]];
 default:{const v=prev===3?1.2:prev===4?-2.8:prev===1?-1.4:-.5;return [[0,v],[1,v-.65]];}
 }
}
/** Explicit syllable budgets with onset/rhyme/coda allocation, word-group timing, and
 * a continuous target approach. The original frontend supplies correct contextual
 * readings and sandhi; this controller never changes the text-to-phoneme identity. */
export function naturalPhrases(phrases:Phrase[],retroflex=false):Phrase[]{
 return phrases.map(p=>{
  const us=units(p,retroflex);if(!us.some(u=>u.tone))return p;
  let last:number|undefined,prevTone=0;
  const count=us.length;
  const segments=us.flatMap((u,i)=>{
   if(!u.tone){last=undefined;prevTone=0;return u.segments;}
   const final=i===count-1,mono=count===1,s=u.segments[u.nucleus];
   const onset=u.segments.slice(0,u.nucleus).map(x=>retroflex?retroflexOnset(x):x),coda=u.segments.slice(u.nucleus+1);
   const ds=onset.map(x=>retroflex&&["tʂ","ʂ"].includes(x.ipa)?x.dur!:onsetDuration(x));
   const cd=coda.map(x=>NASAL.has(x.ipa)?(final?.061:.047):clamp(x.dur??.05,.035,.065));
   const on=ds.reduce((a,b)=>a+b,0),co=cd.reduce((a,b)=>a+b,0);
   const complex=s.ipa.length>1&&!["u̠","ʊ̠"].includes(s.ipa);
   // Keep the aspiration release audible and reserve enough voiced rhyme after it.
   const aspiration=onset.reduce((a,x)=>Math.max(a,x.aspirated?(x.vot??.09):0),0);
   const groupWeight=u.groupEnd?1.06:.92;
   const toneWeight=u.tone===5?.66:u.tone===4?.91:u.tone===2?1.04:1;
   const boundary=final?(p.intonation==="question"?1.12:1.14):1;
   const base=(mono?.285:.236)*groupWeight*toneWeight*boundary;
   const vowel=clamp(base-on-co+(complex?.027:0),Math.max(.095,aspiration+.065,complex?.13:0),.31);
   const points=pitchTarget(u.tone,prevTone,final);
   // A target begins from part of the preceding syllable state, not a reset to base F0.
   // Preserve the direction of each tone; use a modest group register/declination.
   const register=(i===0?.35:0)-(count>1?1.0*i/(count-1):0)+(u.groupEnd?.15:0);
   for(const point of points)point[1]+=register;
   if(last!==undefined&&!mono)points[0][1]+=clamp((last-points[0][1])*.24,-1.0,1.0);
   last=points.at(-1)![1];prevTone=u.tone;
   return [...onset.map((x,j)=>({...x,dur:ds[j]})),{...s,dur:vowel,pitch:points,length:undefined},...coda.map((x,j)=>({...x,dur:cd[j]}))];
  });
  return {...p,segments,pause:p.pause>=.3?.25:.13};
 });
}
