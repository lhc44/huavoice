export const voices = ["male","female","child"];
const fail = m => { throw new Error(m); };
const number = (x,min,max,name) => { if(typeof x!=="number"||!Number.isFinite(x)||x<min||x>max) fail(name+" 超出范围"); return x; };
const string = (x,max,name) => { if(typeof x!=="string"||!x.trim()||x.length>max) fail(name+" 无效"); return x; };
export function validateHVF(p) {
  if(!p||typeof p!=="object"||Array.isArray(p)) fail("需要 JSON 对象");
  if(p.version!=="1.0"||p.language!=="zh-CN") fail("需要 version 1.0 / zh-CN");
  if(!voices.includes(p.voice)) fail("voice 必须为 male/female/child");
  const base={version:"1.0",language:"zh-CN",voice:p.voice};
  if(p.mode==="speech") return {...base,mode:"speech",text:string(p.text,1000,"text"),rate:number(p.rate??1,.5,1.8,"rate"),...(p.pitchHz===undefined?{}:{pitchHz:number(p.pitchHz,70,400,"pitchHz")})};
  if(p.mode!=="sing") fail("mode 必须为 speech 或 sing");
  const bpm=number(p.bpm,30,240,"bpm");
  if(!Array.isArray(p.notes)||!p.notes.length||p.notes.length>500) fail("notes 需要 1–500 个音符");
  let prev=false,beats=0;
  const notes=p.notes.map((n,i)=>{
    if(!n||typeof n!=="object") fail("音符 "+(i+1)+" 无效");
    const duration=number(n.beats,.125,16,"beats"); beats+=duration;
    if(n.midi===0){prev=false;return {midi:0,beats:duration,lyric:""};}
    const midi=number(n.midi,24,96,"midi"); if(!Number.isInteger(midi)) fail("midi 必须是整数");
    if(n.lyric==="~"){if(!prev) fail("延音必须紧跟有声歌词");return {midi,beats:duration,lyric:"~"};}
    const lyric=string(n.lyric,32,"lyric"); prev=true;
    return {midi,beats:duration,lyric,...(n.pinyin===undefined?{}:{pinyin:string(n.pinyin,24,"pinyin")})};
  });
  if(!notes.some(n=>n.midi!==0)) fail("至少需要一个有声音符");
  if(beats*60/bpm>300) fail("歌曲最长 300 秒");
  return {...base,mode:"sing",title:typeof p.title==="string"?p.title.slice(0,120):"未命名",bpm,notes};
}
export const EXAMPLES={
 speech:{version:"1.0",mode:"speech",language:"zh-CN",voice:"female",text:"你好，欢迎来到华声实验室。",rate:1,pitchHz:205},
 sing:{version:"1.0",mode:"sing",language:"zh-CN",voice:"female",title:"原创测试旋律",bpm:90,notes:[{midi:60,beats:1,lyric:"你"},{midi:64,beats:1,lyric:"好"},{midi:67,beats:1,lyric:"呀"},{midi:65,beats:1,lyric:"~"},{midi:0,beats:1,lyric:""}]}
};
export function promptFor(mode){
 return "分析我提供的"+(mode==="sing"?"歌曲视频、音频、简谱、MIDI 或乐谱。提取单声部主唱旋律、歌词、音高和节奏；midi 为整数音高（60=C4），0=休止，beats 为拍数，~ 为上一字延音；一音符对应一个音节，可选 pinyin（带数字声调）。":"中文文本、语音或视频。提取准确文本，选择声线和语速。")+" 仅输出符合以下 HuaVoice HVF 1.0 示例的合法 JSON；voice 为 male/female/child。不确定的内容先询问或说明，不要编造旋律。\n"+JSON.stringify(EXAMPLES[mode],null,2);
}

