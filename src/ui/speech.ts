import {captionFrame,type CaptionFrame} from "../song/clipOverlay.ts";
import {blendVowels,comfortSource} from "../huavoice/softVoice.ts";
import {normalizeMandarinText,correctLexicalTones,explicitShortPinyin} from "../huavoice/language.ts";
import {refinePrecision} from "../huavoice/precision.ts";
import {refineRetroflex} from "../huavoice/retroflex.ts";
import {speechSource,type SpeechSource} from "../huavoice/natural.ts";
import {mandarinProsody,getMandarinProfile,type MandarinProfile} from "../huavoice/prosody.ts";
/**
 * Main-thread speech planning: text/IPA → phrases → gestural plan → worklet. In the plugin Rust plans
 * and plays, and this follows what it says (docs/plugin.md, "Speak").
 */
import { create } from "zustand";
import {mandarinSpeech,applyMandarinTones} from "../huavoice/mandarinSpeech.ts";
import { inPlugin } from "../audio/pluginBridge.ts";
import type { BodyMix } from "../wasm/types.ts";
import { EnglishG2P, MandarinLexicon, hasHan, isMandarinText, readSpeech, type DialectPreset, type Lang, type Phrase } from "../wasm/engine.ts";
import { tokenizeIpa } from "../wasm/engine.ts";
import { planPhrases, type Plan, type Segment } from "../wasm/engine.ts";
import { engine } from "../audio/AudioEngine.ts";
import type { Gesture } from "../wasm/types.ts";
import { ipaPhraseTexts } from "./skipped.ts";
import { wordSpans, type WordSpan } from "./words.ts";

export const g2p = new EnglishG2P();
/** the Mandarin front end's lexicon, loaded when lyrics first have Han characters */
export const zh = new MandarinLexicon();

interface SpeechState {
  text: string;
  /** the text is IPA */
  ipa: boolean;
  rate: number;
  /** in the plugin: the lines a note says, and the next one */
  lines: string[];
  cursor: number;
  edit: (e: { text?: string; ipa?: boolean; rate?: number }) => void;
  setCursor: (i: number) => void;
}

function speechDraft():Pick<SpeechState,"text"|"ipa"|"rate">{
 const fallback={text:"你好，欢迎来到华声实验室。",ipa:false,rate:1};
 if(inPlugin)return fallback;
 try{const x=JSON.parse(localStorage.getItem("huavoice.speechDraft")??"null");return x&&typeof x.text==="string"&&typeof x.ipa==="boolean"&&typeof x.rate==="number"?{text:x.text.slice(0,20000),ipa:x.ipa,rate:Math.min(1.8,Math.max(.5,x.rate))}:fallback;}catch{return fallback;}
}
export const useSpeech = create<SpeechState>((set) => ({
  ...speechDraft(),
  lines: [],
  cursor: 0,
  edit: (e) => {
    set(e);
    if(inPlugin)engine.pluginSpeech(e);else try{const st=useSpeech.getState();localStorage.setItem("huavoice.speechDraft",JSON.stringify({text:st.text,ipa:st.ipa,rate:st.rate}));}catch{}
  },
  setCursor: (i) => {
    set({ cursor: i });
    engine.pluginSpeechCursor(i);
  },
}));

export interface SpokenPlan {
  plan: Plan;
  /** worklet-clock offset of the plan's time 0 (set when the worklet confirms) */
  offset: number | null;
  id: number;
  transcription: string;
  /** each word's span in the plan */
  words: WordSpan[];
}

let current: SpokenPlan | null = null;
/** the plan a stop cut short: its words are no longer being said */
let cutId = -1;
/**
 * bumped by every stop by the player and every new request: text still waiting for audio or the
 * dictionary then gives up (the audio rebuilt lighter isn't a stop: see `cutSpeech`)
 */
let speakToken = 0;
const listeners = new Set<(p: SpokenPlan | null) => void>();
engine.onPlanned((m) => {
  if (current && m.id === current.id) {
    current = { ...current, offset: m.t0 };
    for (const l of listeners) l(current);
  }
});

export function onPlan(l: (p: SpokenPlan | null) => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function currentPlan(): SpokenPlan | null {
  return current;
}

export function ipaToPhrases(text: string): Phrase[] {
  return ipaPhraseTexts(text).map((p) => ({ segments: tokenizeIpa(p), intonation: "statement" as const, pause: 0.3, words: [] }));
}

export function transcribe(phrases: { segments: Segment[]; intonation?: string }[]): string {
  return phrases.map((p) => p.segments.map((s) => (s.stress === 1 ? "ˈ" : s.stress === 2 ? "ˌ" : "") + s.ipa + (s.wordEnd ? " " : "")).join("").trim() + (p.intonation === "question" ? "?" : "")).join(" | ");
}

export interface SpeechRenderPlan {plan:Plan;source?:SpeechSource}
export function speakPhrases(phrases: { segments: Segment[]; intonation?: "statement" | "question" | "flat"; pause?: number; words?: string[] }[], o: { body: BodyMix; rate: number; f0: number; englishSpeech?: boolean; lang?: Lang; tones?: number[]; mandarinVowels?: boolean; speechSource?: SpeechSource; retroflex?: boolean; mandarinPrecision?: boolean; comfort?:boolean; onPrepared?:(render:SpeechRenderPlan)=>void }): SpokenPlan {
  const calibrated = planPhrases(phrases, { ...o, t0: 0 });
  const raw=o.comfort&&phrases.some(p=>p.segments.some(s=>s.pitch?.length&&s.wordEnd&&["i","y","a","ɤ"].includes(s.ipa)))?blendVowels(calibrated,planPhrases(phrases,{...o,t0:0,mandarinVowels:false})):calibrated;
  const retro=o.retroflex?refineRetroflex(raw):raw;
  const pureMandarin=phrases.every(p=>p.segments.some(s=>s.pitch?.length)&&!p.segments.some(s=>s.english));
  const plan=o.mandarinPrecision&&pureMandarin?refinePrecision(retro,o.rate):retro;
  if (o.tones) applyMandarinTones(plan, wordSpans(phrases, plan), o.tones, o.f0);
  if(o.onPrepared){o.onPrepared({plan,source:o.speechSource});return {plan,offset:null,id:-1,transcription:transcribe(phrases),words:wordSpans(phrases,plan)};}
  const id = engine.schedule({ gestures: plan.gestures.map((g: Gesture) => ({ ...g, targets: { ...g.targets } })), segments: plan.segments, end: plan.end },true,o.speechSource);
  current = { plan, offset: null, id, transcription: transcribe(phrases), words: wordSpans(phrases, plan) };
  for (const l of listeners) l(current);
  return current;
}

/**
 * Say text: IPA, or words read as `lang` (English unless said), after `ready` (e.g. audio startup)
 * resolves. Says nothing (null) if stopped meanwhile (the tab or the body changing) or asked to say
 * something else; a rebuild of the audio done meanwhile doesn't stop it.
 */
export async function speakText(text: string, o: { ipa: boolean; lang?: Lang; dialect?: DialectPreset; body: BodyMix; rate: number; f0: number; profile?: MandarinProfile; beforeSchedule?:()=>void|Promise<void>; onPrepared?:(render:SpeechRenderPlan)=>void }, ready?: () => Promise<void>): Promise<SpokenPlan | null> {
  const token = ++speakToken;
  await ready?.();
  if (token !== speakToken || !text.trim()) return null;
  const lang = o.lang ?? "zh";
  const mandarin = !o.ipa && (lang === "zh" || isMandarinText(text));
  const profile=o.profile??getMandarinProfile();
  const precise=mandarin&&["v8","v9"].includes(profile)&&lang==="zh";
  const input=precise?normalizeMandarinText(text):text;
  let phrases: Phrase[];
  if (o.ipa) phrases = ipaToPhrases(text);
  else {
    await Promise.all([lang === "en" || mandarin ? g2p.load().catch(() => {}) : null, hasHan(input) ? zh.load() : null]);
    if (token !== speakToken) return null;
    phrases = (precise?explicitShortPinyin(input):null)??readSpeech(input,lang,o.dialect);
    if(precise)phrases=correctLexicalTones(phrases);
  }
  if (!phrases.length) return null;
  const prepared=mandarin?mandarinProsody(phrases,profile):phrases;
  const options={...o,lang,retroflex:mandarin&&["v7","v8","v9"].includes(profile),mandarinPrecision:mandarin&&["v8","v9"].includes(profile),comfort:mandarin&&profile==="v9",mandarinVowels:mandarin&&["v4","v5","v6","v7","v8","v9"].includes(profile),speechSource:mandarin&&["v5","v6","v7","v8","v9"].includes(profile)&&phrases.some(p=>p.segments.some(s=>s.pitch?.length))?(profile==="v9"?comfortSource(o.body):speechSource(o.body)):undefined,englishSpeech:o.ipa || (!mandarin && lang === "en")};
  if(!o.beforeSchedule)return speakPhrases(prepared,options);
  const draft=speakPhrases(prepared,{...options,onPrepared:()=>{}});
  if(!draft.plan.segments.length||!draft.plan.gestures.length||draft.plan.gestures.length>4000||draft.plan.end>300)throw Error("朗读为空或超过单次录制上限");
  await o.beforeSchedule();
  if(token!==speakToken)return null;
  const id=engine.schedule(draft.plan,true,options.speechSource);
  current={...draft,id};
  for(const l of listeners)l(current);
  return current;
}

/** The player stops speech (Stop, the tab, the body): what is being said, and text still waiting. */
/** V1 tone planner, for side-by-side algorithm comparison on the same current airway. */
export async function speakLegacy(text:string,o:{body:BodyMix;rate:number;f0:number},ready:()=>Promise<void>){
  const token=++speakToken;await ready();await zh.load();
  if(token!==speakToken)return null;
  const p=mandarinSpeech(text);
  if(!p.phrases.length)return null;
  return speakPhrases(p.phrases,{...o,englishSpeech:false,tones:p.tones});
}
export function stopSpeaking(): void {
  speakToken++;
  cutSpeech();
}

/**
 * What the engine is saying ends, but text still waiting is said after all: the audio rebuilt
 * lighter (an overloaded device) took the old engine's score, and the player stopped nothing.
 */
export function cutSpeech(): void {
  engine.stopSpeech();
  if (current) cutId = current.id;
}

/** Whether an utterance is sounding: scheduled (or waiting for the worklet) and not over or stopped. */
export function speakingNow(): boolean {
  const p = current;
  if (!p || p.id === cutId) return false;
  const t = engine.voiceClock();
  if (p.offset === null || t === null) return true;
  return t - p.offset < p.plan.end;
}

/** The word being spoken now (null between words and once the speech is over or stopped). */
export function spokenWordNow(): { key: string; text: string } | null {
  const p = current;
  const t = engine.voiceClock();
  if (!p || p.offset === null || t === null || p.id === cutId) return null;
  const pt = t - p.offset;
  const i = p.words.findIndex((w) => pt >= w.t0 && pt < w.t1 + 0.05);
  return i < 0 ? null : { key: `${p.id}:${i}`, text: p.words[i].text };
}

export function spokenCaptionNow():CaptionFrame|null{
 const p=current,t=engine.voiceClock();
 if(!p||p.offset===null||t===null||p.id===cutId)return null;
 const pt=t-p.offset,i=p.words.findIndex(w=>pt>=w.t0&&pt<w.t1+.05);
 if(i<0)return null;const w=p.words[i];return captionFrame(p.words.map(x=>x.text),i,`${p.id}:${i}`,(pt-w.t0)/Math.max(.001,w.t1-w.t0));
}

// ---- in the plugin: what Rust is saying

/** `spokenLine` values: bridge's NOT_SPEAKING and SAYING_PAD. */
const NOT_SPEAKING = -1, SAYING_PAD = -2;
let spokenSerial = -1;

/** Rust's spoken serial changed: fetch that plan, unless it has been replaced since it started. */
export async function followSpoken(serial: number, line: number, generation: number, t0: number): Promise<void> {
  if (serial === spokenSerial) return;
  spokenSerial = serial;
  // what was sounding has stopped, whether or not the reply below is usable
  if (current) cutId = current.id;
  if (line === NOT_SPEAKING) return;
  const r = await fetch(line === SAYING_PAD ? "/speech/pad" : `/speech/${line}`, { cache: "no-store" });
  if (!r.ok) return;
  const got = (await r.json()) as { generation: number; phrases: Phrase[]; plan: Plan };
  // a plan from another generation isn't what's sounding, and another line may have started by now
  if (got.generation !== generation || serial !== spokenSerial) return;
  current = { plan: got.plan, offset: t0, id: serial, transcription: transcribe(got.phrases), words: wordSpans(got.phrases, got.plan) };
  for (const l of listeners) l(current);
}
