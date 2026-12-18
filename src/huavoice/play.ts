import {call} from "../wasm/chimera.ts";
import {create} from "zustand";
import {getSongProfile,prepareSong,isChineseSong,songSource} from "./songProfiles.ts";
import {engine} from "../audio/AudioEngine.ts";
import {lyricsToSyllables,type Plan,type SungNote,type Syllable} from "../wasm/engine.ts";
import {useStore} from "../ui/store.ts";
import {useSing,stopSinging,scheduleImportedPlan,type TuneHooks} from "../ui/singing.ts";
import {zh,useSpeech,stopSpeaking,speakText} from "../ui/speech.ts";
import {PRESETS,defaultF0} from "../ui/body.ts";
import type {Song} from "./hvf.mjs";

export const useImportedSong=create<{song:Song|null}>(()=>({song:null}));
let generation=0;
export function stopImport(){generation++;stopSpeaking();stopSinging();engine.stopSpeech();}
export async function playImportedSong(song:Song,hooks:TuneHooks={}){
  stopImport(); const g=generation;
  const store=useStore.getState();
  if(!hooks.onPrepared){store.setMode("sing"); useSing.getState().setLang("zh"); store.setBody(PRESETS[song.voice]);
  await store.start(); if(!useStore.getState().started)throw new Error("音频启动失败，请使用 HTTPS 或 localhost");}
  await zh.load(); if(g!==generation||(!hooks.onPrepared&&useStore.getState().mode!=="sing"))return;
  const profile=getSongProfile();let chineseOnly=true;
  const body=PRESETS[song.voice], plan:Plan={gestures:[],segments:[],end:0};
  let t=.35, start=t, phrase:SungNote[]=[], previous:Syllable|undefined;
  const events:{midi:number;t0:number;t1:number;syl:Syllable}[]=[];
  const flush=()=>{if(!phrase.length)return; const isChinese=isChineseSong(phrase);chineseOnly=chineseOnly&&isChinese;const {plan:p}=prepareSong(phrase,{body,bpm:song.bpm,t0:start,vibrato:0},profile);plan.gestures.push(...p.gestures);plan.segments.push(...p.segments);plan.end=Math.max(plan.end,p.end);phrase=[];};
  for(const n of song.notes){
    if(n.midi===0){flush();previous=undefined;}
    else{
      if(!phrase.length)start=t;
      let syl:Syllable;
      if(n.lyric==="~"){if(!previous)throw new Error("延音缺少前一音节");syl={...previous,text:"~",onset:[],coda:[],melisma:true,phraseEnd:false};}
      else{const s=n.pinyin&&/[0-5]$/.test(n.pinyin)?[call<Syllable>("zhSyllable",{pinyin:n.pinyin,text:n.lyric})]:lyricsToSyllables(n.pinyin??n.lyric,"zh");if(s.length!==1)throw new Error("无法转换为单音节："+n.lyric);syl={...s[0],text:n.lyric,phraseEnd:false};previous=syl;}
      phrase.push({midi:n.midi,beats:n.beats,syl});
      events.push({midi:n.midi,t0:t,t1:t+n.beats*60/song.bpm,syl});
    }
    t+=n.beats*60/song.bpm;
  }
  flush(); plan.end=Math.max(plan.end,t);
  const source=chineseOnly?songSource(body,profile):undefined;
  if(hooks.onPrepared){hooks.onPrepared(plan,source);return;}
  useImportedSong.setState({song});
  useSing.getState().setLyrics(song.notes.filter(n=>n.midi!==0).map(n=>n.lyric==="~"?" - ":n.lyric).join(""));
  if(g===generation)await scheduleImportedPlan(plan,events,source,hooks);
}
export async function importSpeech(p:{text:string;voice:"male"|"female"|"child";rate:number;pitchHz?:number}){
  stopImport(); const s=useStore.getState();s.setMode("speak");useSing.getState().setLang("zh");s.setBody(PRESETS[p.voice]);s.setSource({f0:p.pitchHz??defaultF0(PRESETS[p.voice])});useSpeech.getState().edit({text:p.text,ipa:false,rate:p.rate});
  await speakText(p.text,{ipa:false,lang:"zh",body:PRESETS[p.voice],rate:p.rate,f0:p.pitchHz??defaultF0(PRESETS[p.voice])},async()=>{await s.start();if(!useStore.getState().started)throw new Error("音频启动失败");});
}

