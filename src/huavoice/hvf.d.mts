export type Voice = "male"|"female"|"child";
export type Speech = {version:"1.0";language:"zh-CN";mode:"speech";voice:Voice;text:string;rate:number;pitchHz?:number};
export type Song = {version:"1.0";language:"zh-CN";mode:"sing";voice:Voice;title:string;bpm:number;notes:{midi:number;beats:number;lyric:string;pinyin?:string}[]};
export type HVF = Speech|Song;
export function validateHVF(p:unknown):HVF;
export const EXAMPLES:{speech:Speech;sing:Song};
export function promptFor(mode:"speech"|"sing",task?:"transcribe"|"creative"|"extract"|"score"|"compose"):string;

