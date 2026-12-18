/** Conservative Mandarin 1.0 lexical fixes. The existing lexicon remains the authority
 * for readings; corrections are limited to unambiguous common spoken constructions.
 * No neural segmentation or dictionary dependency.
 */
import type {Phrase,Segment,Syllable} from "../wasm/types.ts";
import {call} from "../wasm/chimera.ts";
const DIGITS="零一二三四五六七八九";
const digitRead=(s:string)=>Array.from(s,d=>DIGITS[Number(d)]).join("");
function cardinal(s:string):string{
 if(s.length>12||s.length>1&&s[0]==="0")return digitRead(s);
 const units=["","十","百","千"],large=["","万","亿"];
 const groups:string[]=[];
 for(let end=s.length;end>0;end-=4)groups.unshift(s.slice(Math.max(0,end-4),end));
 let result="",zeroGap=false;
 for(let i=0;i<groups.length;i++){
  const group=groups[i],value=Number(group);
  if(value===0){if(result)zeroGap=true;continue;}
  if(result&&(zeroGap||value<1000))result+="零";
  let part="",zero=false;
  for(let j=0;j<group.length;j++){
   const d=Number(group[j]),place=group.length-1-j;
   if(!d){if(part)zero=true;continue;}
   if(zero){part+="零";zero=false;}
   part+=DIGITS[d]+units[place];
  }
  result+=part+large[groups.length-i-1];zeroGap=false;
 }
 return (result||"零").replace(/^一十/,"十");
}
// Only ordinary numeric tokens in Chinese text. Preserve embedded product codes,
// URLs, phone-like strings, timestamps and comma-separated numbers as supplied.
export function normalizeMandarinText(text:string):string{
 if(!/\p{Script=Han}/u.test(text))return text;
 return text.replace(/(?<![A-Za-z0-9_./:+-])\d+(?:\.\d+)?(?![A-Za-z0-9_./:+-])/g,(raw,offset:number)=>{
  const before=text.slice(Math.max(0,offset-1),offset),after=text.slice(offset+raw.length);
  if((before===","||after[0]===",")&&/\d/.test(before===","?text[offset-2]??"":after[1]??""))return raw;
  const [a,b]=raw.split(".");
  if(!b&&a.length===4&&after.startsWith("年"))return digitRead(a);
  if(!b&&a.length>=7&&/(?:电话|手机|编号|号码|账号)[：:\s]*$/.test(text.slice(Math.max(0,offset-12),offset)))return digitRead(a);
  return cardinal(a)+(b?"点"+digitRead(b):"");
 });
}
const RELATIVES=new Map([["妈妈",1],["爸爸",4],["爷爷",2],["奶奶",3],["哥哥",1],["姐姐",3],["弟弟",4],["妹妹",4]]);
const NEUTRAL=new Set(["朋友","时候","认识","喜欢","谢谢","衣服"]);
const NUM=/^[零一二三四五六七八九]$/;
function curve(t:number):[number,number][]{
 return t===1?[[0,8],[1,8]]:t===2?[[0,3],[.3,2.5],[1,8]]:t===3?[[0,.5],[.45,-2],[1,5.5]]:t===4?[[0,8],[.15,8],[1,-2]]:[[0,1.75],[1,.5]];
}
export function correctLexicalTones(phrases:Phrase[]):Phrase[]{
 return phrases.map(p=>{
  const anchors:number[]=[];let anchor=-1;
  for(let i=0;i<p.segments.length;i++){
   if(anchor<0&&p.segments[i].pitch?.length)anchor=i;
   if(p.segments[i].wordEnd||i===p.segments.length-1){anchors.push(anchor);anchor=-1;}
  }
  if(anchors.length!==p.words.length)return p;
  const changes=new Map<number,number>();
  const w=p.words;
  for(let i=0;i<w.length;i++){
   if(anchors[i]<0)continue;
   if(w[i]==="一"&&(w[i-1]==="第"||(NUM.test(w[i-1]??"")||NUM.test(w[i+1]??""))))changes.set(i,1);
   if((w[i]==="一"||w[i]==="不")&&w[i-1]===w[i+1]&&/\p{Script=Han}/u.test(w[i-1]??""))changes.set(i,5);
   const pair=w[i]+(w[i+1]??"");
   const first=RELATIVES.get(pair);
   if(first!==undefined){changes.set(i,first);changes.set(i+1,5);i++;}
   else if(NEUTRAL.has(pair)){changes.set(i+1,5);i++;}
   else if(pair==="东西"&&["买","拿","吃","找","卖","些","个","件"].includes(w[i-1])){changes.set(i+1,5);i++;}
  }
  if(!changes.size)return p;
  const segs=p.segments.slice();
  for(const [i,t] of changes){const a=anchors[i];if(a>=0)segs[a]={...segs[a],stress:t===5?0:1,pitch:curve(t)};}
  return {...p,segments:segs};
 });
}
/** The generic mixed-language router intentionally rejects one-letter pinyin.
 * In explicit Mandarin mode, a single numbered syllable has no such ambiguity. */
export function explicitShortPinyin(text:string):Phrase[]|null{
 const m=text.trim().match(/^([aeomn])([0-5])([。！？.!?]?)$/i);
 if(!m)return null;
 const tone=Number(m[2])||5,token=m[1].toLowerCase()+tone;
 const s=call<Syllable>("zhSyllable",{pinyin:token,text:m[1]+m[2]});
 const segments:Segment[]=[...s.onset,{...s.nucleus,stress:tone===5?0:1,pitch:curve(tone)},...s.coda];
 segments[segments.length-1]={...segments.at(-1)!,wordEnd:true};
 return [{words:[m[1]+m[2]],segments,pause:.35,intonation:m[3]==="?"||m[3]==="？"?"question":"statement"}];
}
