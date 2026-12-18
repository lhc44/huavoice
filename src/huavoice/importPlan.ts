import {call} from "../wasm/chimera.ts";
import {lyricsToSyllables,type Plan,type SungNote,type Syllable} from "../wasm/engine.ts";
import {getSongProfile,prepareSong,isChineseSong,songSource,type SongProfile} from "./songProfiles.ts";
import {PRESETS} from "../ui/body.ts";
import type {Song} from "./hvf.mjs";
/** Shared exact-score plan. No transport, mutation or automatic transposition. */
export function planImportedSong(song:Song,profile:SongProfile=getSongProfile()){
  let chineseOnly=true;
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
  return {plan,source,events};
}
