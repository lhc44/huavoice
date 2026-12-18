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
export function promptFor(mode,task=mode==="speech"?"transcribe":"extract"){
 const objective=mode==="speech"?(task==="creative"?"根据我的主题创作自然、准确、适合朗读的中文稿。":"从我提供的语音、视频或文本提取忠实的中文朗读稿。保留语义与合理标点，不擅自改写。"):
 task==="compose"?"根据我的主题创作原创单声部中文歌曲，旋律优先可唱性、音域与歌词节拍。不得声称已分析未提供的音频。":
 task==="score"?"读取我提供的简谱、五线谱或 MIDI，明确调号、拍号、八度、临时升降号和音符时值，将主旋律转成绝对 MIDI 音高。":
 "从我提供的音频或视频提取单声部主唱旋律及对应歌词。去掉伴奏，不要将歌词的普通话四声当作旋律。";
 const rules=mode==="speech"?
 ["text 为非空中文文本，最多1000字符；rate 0.5–1.8，默认1；pitchHz 可省略，范围70–400。","常见多音字依上下文处理，数字或专名可改写为准确读法；不添加旁白式说明。"]:
 ["bpm 30–240；notes 1–500 个，整曲不超过300秒；beats 为拍数（四分音符=1），0.125–16；MIDI 整数24–96（60=C4）。","每个有声音符只对应一个可发音音节（优先单个汉字）。一字多音符时，第一个写汉字，后续写 ~；休止用 midi:0, lyric 为空字符串，休止后不可直接延音。","可选 pinyin 为单个带数字声调的拼音，例如行长的行 hang2。保留实际音符、时值与休止，不能把歌词和音符错位。","核对总时长=sum(beats)*60/bpm，逐句核对音节对应关系、八度、延音与休止。"];
 return ["你是华声 HuaVoice Mandarin 1.0 的离线作品数据助手。华声使用物理发声合成，不接受音频波形或神经网络权重。",objective,"如素材不可访问、无法辨认或没有音高依据，先说明限制并请求必要信息，禁止编造分析结果。",...rules,"version 固定 1.0；language 固定 zh-CN；voice 只允许 male/female/child。检查数据后仅输出一个合法 JSON 对象，不要 Markdown、注释、额外字段或解释。",JSON.stringify(EXAMPLES[mode],null,2)].join("\n");
}
