import {create} from "zustand";
import {planImportedSong} from "./importPlan.ts";
import {engine} from "../audio/AudioEngine.ts";
import {useStore} from "../ui/store.ts";
import {useSing,stopSinging,scheduleImportedPlan,type TuneHooks} from "../ui/singing.ts";
import {zh,useSpeech,stopSpeaking,speakText} from "../ui/speech.ts";
import {PRESETS,defaultF0} from "../ui/body.ts";
import type {Song,HVF,Speech} from "./hvf.mjs";

export const useImportedSong=create<{song:Song|null;project:HVF|null;workId:string|null;studioRequest:number}>(()=>({song:null,project:null,workId:null,studioRequest:0}));
export function openStudio(){useImportedSong.setState(s=>({studioRequest:s.studioRequest+1}));}
export function clearImportedProject(){if(useImportedSong.getState().project)stopImport();useImportedSong.setState({song:null,project:null,workId:null});}
function rememberProject(project:HVF,workId:string|null=null){useImportedSong.setState({project,song:project.mode==="sing"?project:null,workId});}
/** Loading an imported work changes the editor, not the audio transport. */
export function loadImportedProject(project:HVF,workId:string|null=null){
 stopImport();const s=useStore.getState();s.setMode(project.mode==="sing"?"sing":"speak");useSing.getState().setLang("zh");s.setBody(PRESETS[project.voice]);
 if(project.mode==="sing"){useSing.getState().setTempo(1);useSing.getState().setLyrics(project.notes.filter(n=>n.midi!==0).map(n=>n.lyric==="~"?" - ":n.lyric).join(""));}
 else{s.setSource({f0:project.pitchHz??defaultF0(PRESETS[project.voice])});useSpeech.getState().edit({text:project.text,ipa:false,rate:project.rate});}
 rememberProject(project,workId);
}
let generation=0;
export function stopImport(){generation++;stopSpeaking();stopSinging();engine.stopSpeech();}
export async function playImportedSong(song:Song,hooks:TuneHooks={}){
  stopImport(); const g=generation;
  const store=useStore.getState();
  if(!hooks.onPrepared){store.setMode("sing"); useSing.getState().setLang("zh"); store.setBody(PRESETS[song.voice]);
  await store.start(); if(!useStore.getState().started)throw new Error("音频启动失败，请使用 HTTPS 或 localhost");}
  await zh.load(); if(g!==generation||(!hooks.onPrepared&&useStore.getState().mode!=="sing"))return false;
  const bpm=song.bpm*useSing.getState().tempo;
  if(song.notes.reduce((a,n)=>a+n.beats,0)*60/bpm>300)throw Error("当前速度下超过单次5分钟上限");
  const {plan,source,events}=planImportedSong({...song,bpm});
  if(hooks.onPrepared){hooks.onPrepared(plan,source);return true;}
  const selected=useImportedSong.getState();
  rememberProject(song,selected.project===song?selected.workId:null);
  useSing.getState().setLyrics(song.notes.filter(n=>n.midi!==0).map(n=>n.lyric==="~"?" - ":n.lyric).join(""));
  return g===generation?await scheduleImportedPlan(plan,events,source,hooks):false;
}
export async function importSpeech(p:Speech){
  const selected=useImportedSong.getState();loadImportedProject(p,selected.project===p?selected.workId:null);const s=useStore.getState();
  await speakText(p.text,{ipa:false,lang:"zh",body:PRESETS[p.voice],rate:p.rate,f0:p.pitchHz??defaultF0(PRESETS[p.voice])},async()=>{await s.start();if(!useStore.getState().started)throw new Error("音频启动失败");});
}
