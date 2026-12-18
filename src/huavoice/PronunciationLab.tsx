import {clearImportedProject} from "./play.ts";
import type {SongProfile} from "./songProfiles.ts";
import type {MandarinProfile} from "./prosody.ts";
import {useState} from "react";
import {useStore} from "../ui/store.ts";
import {useSpeech,speakText,stopSpeaking} from "../ui/speech.ts";
import {useSing,playTune,stopSinging,TUNES} from "../ui/singing.ts";
import {PRESETS,defaultF0} from "../ui/body.ts";
import {useLocale,useT} from "./i18n.ts";
const groups=[
 {zh:"四声与轻声",en:"Tones",items:["妈 mā","麻 má","马 mǎ","骂 mà","妈妈 māma","你好 nǐhǎo"]},
 {zh:"平翘舌及舌面音",en:"Sibilants",items:["知识","吃饭","诗歌","陈实","城市","诚实","资 zī","知 zhī","鸡 jī","七 qī","西 xī","诗 shī","吃 chī","日 rì","沙 shā","书 shū","说 shuō"]},
 {zh:"韵母",en:"Finals",items:["连 lián","良 liáng","林 lín","灵 líng","声 shēng","深 shēn","交 jiāo","街 jiē","纠 jiū","安 ān","昂 áng","恩 ēn","亨 hēng","音 yīn","英 yīng","鱼 yú","火 huǒ","外 wài","月 yuè"]},
 {zh:"连续语句",en:"Sentences",items:["我刚才在花园里看见一只黄色的小猫，它跑得很快。","银行的行长正在行走。","小朋友喜欢吃糖，也喜欢唱歌。","妈妈骑马，麻花真香。"]}
];
export function PronunciationLab(){
 const t=useT(),en=useLocale(s=>s.locale)==="en";
 const [open,setOpen]=useState(false),[text,setText]=useState("你好，欢迎来到华声实验室。"),[voice,setVoice]=useState<"male"|"female"|"child">("female"),[status,setStatus]=useState("");
 async function play(v:string,profile:MandarinProfile="v9"){
  setStatus(en?"Preparing…":"准备中…");
  try{const s=useStore.getState();s.setMode("speak");useSing.getState().setLang("zh");s.setBody(PRESETS[voice]);useSpeech.getState().edit({text:v,ipa:false,rate:1});const opts={body:PRESETS[voice],rate:1,f0:defaultF0(PRESETS[voice])};const ready=async()=>{await s.start();if(!useStore.getState().started)throw Error("Audio failed");};await speakText(v,{...opts,ipa:false,lang:"zh",profile},ready);setStatus(profile.toUpperCase());}catch(e){setStatus(String(e));}
 }
 async function compareSong(profile:SongProfile){
  try{clearImportedProject();const s=useStore.getState(),song=TUNES.find(t=>t.name==="送别");if(!song)throw Error("Song unavailable");s.setMode("sing");s.setBody(PRESETS[voice]);const sing=useSing.getState();sing.setLang("zh");sing.setTune(song.id);if(song.lyrics)sing.setLyrics(song.lyrics);await playTune(song.id,PRESETS[voice],async()=>{await s.start();if(!useStore.getState().started)throw Error("Audio failed");},{},profile);setStatus(profile==="v9"?"1.0 舒适音色":profile==="v8"?"1.0 原调校":profile.toUpperCase());}catch(e){setStatus(String(e));}
 }
 return <><button className="hv-trigger" onClick={()=>setOpen(true)}>{t("Mandarin lab")}</button>{open&&<div className="hv-backdrop" onClick={()=>setOpen(false)}><section className="hv-modal" role="dialog" aria-modal="true" aria-label={t("Mandarin lab")} onClick={e=>e.stopPropagation()}>
 <header><h2>{t("Mandarin lab")}</h2><button onClick={()=>setOpen(false)}>{en?"Close":"关闭"}</button></header>
 <div className="hv-actions">{(["male","female","child"] as const).map(v=><button key={v} aria-pressed={v===voice} onClick={()=>setVoice(v)}>{t(v==="male"?"Male":v==="female"?"Female":"Child")}</button>)}</div>
 {groups.map(g=><div key={g.zh}><h3>{en?g.en:g.zh}</h3><div className="hv-actions">{g.items.map(v=><button key={v} onClick={()=>{const s=v.split(" ")[0];setText(s);void play(s);}}>{v}</button>)}</div></div>)}
 <textarea value={text} onChange={e=>setText(e.target.value)} rows={3}/>
 <div className="hv-actions"><button onClick={()=>void play(text)}>{en?"1.0 Comfort":"1.0 舒适音色"}</button><button onClick={()=>void play(text,"v8")}>{en?"1.0 previous":"1.0 原调校"}</button><button onClick={()=>void play(text,"v7")}>{en?"V7 baseline":"V7 基准"}</button><button onClick={()=>void play(text,"v6")}>{en?"V6 syllables":"V6 中文音节引擎"}</button><button onClick={()=>void play(text,"v5")}>{en?"V5 source":"V5 独立声源"}</button><button onClick={()=>void play(text,"v4")}>{en?"V4 baseline":"V4 对照"}</button><button onClick={()=>void play(text,"v3")}>{en?"V3 prosody":"V3 韵律"}</button><button onClick={()=>void play(text,"v2")}>{en?"V2 baseline":"V2 原版对照"}</button><button onClick={()=>{stopSpeaking();setStatus(t("Stop"));}}>{t("Stop")}</button></div>
 <h3>{en?"Song comparison · Farewell":"演唱对照 · 送别"}</h3><div className="hv-actions">{(["v9","v8","v7","v6","v5","v4","original"] as const).map(p=><button key={p} onClick={()=>void compareSong(p)}>{p==="v9"?(en?"1.0 Comfort":"1.0 舒适"):p==="v8"?(en?"1.0 Previous":"1.0 原调校"):p==="original"?(en?"Original":"原版"):p.toUpperCase()}</button>)}<button onClick={()=>stopSinging()}>{t("Stop")}</button></div>
 <p>{en?"1.0 refines compound finals and consonant releases. Compare with V7.":"1.0 精准普通话强化韵腹、前后鼻音和声母释放，V7 保留作对照。"}</p><p role="status">{status}</p>
 </section></div>}</>;
}
