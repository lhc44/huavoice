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
/** Explain the actual engine contract, without imposing new validation on existing HVF files. */
export function promptFor(mode,task=mode==="speech"?"transcribe":"extract"){
 const objective=mode==="speech"?(task==="creative"?"根据我的主题创作自然、清晰、适合机器朗读的中文稿。":"忠实转写我提供的语音、视频或文本。先确认内容和语境，再恢复合理的标点。不要把听不清的发音硬猜成汉字。"):
 task==="compose"?"根据我的主题创作原创单声部中文歌曲。先写有语义、有节奏的歌词，再设计可唱的旋律并逐音节配谱。":
 task==="score"?"读取我提供的简谱、五线谱或 MIDI，先确认调号、拍号、速度、八度、临时升降号、附点、连音和休止，再转成绝对 MIDI 音高及拍数。":
 "忠实还原我提供的音频或视频中的主唱。先独立确定准确歌词，再提取实际主旋律与节拍，最后逐字对齐。不要从伴奏或人声四声猜旋律；不能辨认时先完成可辨认的短段；确有困难时走下方近似方案，不要把近音猜测冒充原歌词。";
 const common=[
 "【华声是什么】HuaVoice Mandarin 1.0 是独立的浏览器本地物理发声合成器。它根据声道、舌头、嘴唇、下颌、软腭及声带的物理模型产生人声，不是录音播放、声音克隆、神经网络 TTS，也不会调用在线服务。输入 HVF 1.0 JSON 只是作品控制数据；导入后由引擎自己生成声音和同步人体动画。",
 "【输出任务】"+objective,
 mode==="speech"?"【工作原则：尽可能完成】先使用可实际读取的音频、字幕、文本和用户描述；有可靠转写就完整转写，部分可辨认就输出可确认的连续段落，只有字幕就按字幕整理并在 JSON 外说明。无法读取素材时说明限制，若用户允许原创则写一段明确标注原创的示范稿，不冒充转写；严格忠实任务只请求最少必要材料。": "【工作原则：尽可能完成，而不是遇到困难就停止】先充分使用你能实际读取的素材（音频、视频字幕、画面、歌词、简谱、用户描述、时间戳）。逐级选择最可用的方案：A 有可靠音高和歌词：按素材还原；B 仅能可靠分析部分：优先输出10–30秒可辨认片段，曲名加“片段”或“近似”；C 有准确歌词但无法提取音高：在用户允许近似或没有明确要求精确还原时，为这些歌词配一条可唱的原创旋律，曲名加“原创配曲（非原旋律）”；D 能识别旋律但无可靠歌词：可用“啦”或“啊”制作无词试唱，标题标明“无词试唱”。E 完全无法读取素材：说明这一点；若用户接受示范或改编，仍可输出明确标为原创的可导入样例。不可访问的素材不要声称已分析；明确要求忠实原曲且缺少必要信息时，只请求最少的关键材料，不拿原创冒充原曲。",
 "【通用协议】version 固定字符串 1.0，language 固定 zh-CN，voice 仅 male（成年男）、female（成年女）、child（童声）。选择声线改变人体结构与音色，不会自动把导入曲谱移高或移低八度。以用户指定声线、风格、原始旋律为准。"
 ];
 const rules=mode==="speech"?[
 "【朗读机制】mode=speech；引擎从中文文本进行字词、音素、四声、轻声、变调、停顿与发声规划。无需自行生成音符、逐字 F0、音频、SSML 或音素序列。text 是非空自然中文文本，最多1000字符。标点影响停顿和句调；不要把舞台指令、音效标记、拼音括注或格式说明当作朗读内容。",
 "rate 是相对正常语速，范围0.5–1.8，默认1；pitchHz 是可选的基准基频（Hz），范围70–400，而不是每个字的固定音高。通常省略，让引擎使用选定人体的基准（男110、女205、童260Hz）和中文声调。不要为了所谓清晰度无故提高 pitchHz。",
 "【实用朗读指导】长稿按段落拆为独立作品（每份1000字符以内，建议每段100–300字），保持原有顺序。识别不完整时优先输出可确认的连续句子；缺失之处在 JSON 外单独说明，不让引擎朗读“听不清”等标记。原创稿应有语义完整的起承转合和适当标点，句子长短交替。自查转写、标点、数字读法；多音字靠上下文消歧，不擅自改写忠实转写任务。"
 ]:[
 "【演唱机制】mode=sing；title 为曲名；bpm 为四分音符每分钟拍数，30–240。notes 按时间顺序排列1–500个事件。华声只唱单声部主旋律，无伴奏、和弦、鼓点或自动编曲，不会根据歌词猜音符，也不会根据普通话四声改动旋律。每个有声音符指定绝对音高和时长，歌词驱动音素，二者独立。开头的短发声准备时间由引擎处理，不要人为补偿。",
 "【绝对音高】midi 为整数24–96；60=C4（中央C），69=A4=440Hz，57=A3=220Hz，48=C3。频率换算 Hz=440×2^((midi-69)/12)。简谱的 1 取决于调号，绝不能默认所有曲子的1都是C；上下加点改变八度。音频扒谱以主唱基频为依据，不要把泛音、伴奏低音或普通话声调当音符。除非用户明确要求移调，否则保留实际音高、调性与八度。华声导入曲不自动移调；若原曲音域不适合指定声线，先说明，不擅自升八度。",
 "【时值】beats 是以四分音符为1的拍数，不是秒。范围0.125–16；八分音符0.5，十六分音符0.25，附点四分1.5，二分2。单音符秒数=beats×60/bpm。顺序事件的起点=之前所有事件的拍数之和×60/bpm；不要把累计起点填成beats。bpm=120时0.5拍=0.25秒，1拍=0.5秒。遇到变速素材，用统一 bpm 下的相对拍数逼近真实时间，必要时分片；不要丢掉休止或长音。总时长≤300秒。",
 "【歌词与音素】每个新发音事件只写一个可发音音节，中文优先一个真实汉字。不要把一句话塞进一个 lyric，也不要把歌词听成无意义的同音字。pinyin 可选，建议对多音字填写一个准确的带数字声调拼音：例如 行长 的 行 写 hang2；声调1–4、轻声5，ü 可写 v。拼音用于准确选择发音，不是旋律音高，不应随音符上下行改变。普通单音字可省略，让华声词典处理。",
 "【连音与延音】一个汉字唱多个连续音符时，仅第一个音符写汉字及可选拼音，后续音符写 lyric 为 ~，不再提供拼音。~ 表示沿用前一字的元音、改变或保持曲谱音高，不重新发声母。例：同一个“啊”唱 C4、D4、C4，歌词依次是 啊、~、~；若素材确实重新咬字三次，才写 啊、啊、啊。同音高连续拖长可合并 beats，重复咬字则必须保留独立事件。不要靠重复歌词凑拍数。",
 "【休止】midi:0 且 lyric 为空字符串表示无声休止，beats 仍为正常时值。不写拼音，不使用 ~ 代替休止。休止之后必须以新音节重新开始，不能直接延音。不要把音乐伴奏或背景声音当歌词。",
 "【逐步执行】1 先选择可靠片段和声线，列出逐字歌词；2 能处理音频时，从主唱基频、起音和节拍估计 MIDI，抑制伴奏/泛音干扰，合并稳定音高，保留明显音高变化；能处理简谱时按调号和八度换算；只能读取字幕时，不宣称提取了旋律，可按上方 C 方案创作。3 用实际起止时间或拍格对齐每个音节、延音和休止，优先选择清晰短段。4 对音高、时值不确定的部分以最接近的可唱音符和八分/四分拍格合理近似，标题标明“近似”，不要把推测冒充实测。5 将每段独立输出，避免一个 JSON 超过500事件/300秒。用户想多段导入时每段独立完整对象，不拼成数组。",
 "【创作高质量流行旋律】如果用户要原创或允许自由配曲，默认可采用4/4拍、80–120 BPM、16–32小节；例如主歌8小节→预副歌4小节→副歌8小节→尾声4小节。先定调性和舒适音域，男声可从 MIDI 48–64、女声60–72、童声60–74附近起步（仅参考，不是导入限制）。主歌多用中低音级和级进，预副歌逐渐抬升，副歌建立重复而有变化的记忆点，并安排一两个高潮长音，尾声回主音。调性内音符为主，避免随机跳八度；短音适合弱拍和连接词，重要词用较长音或高点，句尾保留0.5–1拍换气休止。优先0.5、1、1.5、2拍的音符，少用过密的短音以给物理引擎留出辅音与韵母时间。每句4或8拍，歌词自然有韵脚，不要全曲每字同一时值或同一音高。创作时先构思每小节再展开 notes，核算拍数，不添加 bars、chords 等不支持的字段。",
 "【具体例子】4/4拍，C大调，96 BPM。一小节“追着光”可写 67(0.5拍,追)、69(0.5拍,着,zhe5)、72(2拍,光)、69(0.5拍,~)、0(0.5拍,空歌词)，共4拍，2.5秒。下一小节可变奏而不是机械复制。长音分配给元音，melisma 不重复汉字。仅在确有再次咬字时写重复汉字；多音字用 pinyin 明确读法。",
 "【提交前自查】逐项检查合法 JSON、模式、音域、单音节对应、延音、休止、总时长。忠实还原时核对去掉 ~ 和休止的真实歌词与原文一致；近似或原创时确保标题清楚标明性质。如果发现问题，先自行修正再交付。不要因为不能100%确认整曲就放弃可用片段。"
 ];
 return [...common,...rules,"【最终输出】每份作品提供一个可以直接复制导入的合法 JSON 对象，不添加协议外字段、注释、音频URL。若只有一个确定作品，直接输出 JSON；近似、原创替代或多段作品时，可在每个 JSON 代码块外用一句话说明来源、段落和不确定性，让用户分别复制每个对象。绝不要把多份作品合并成数组。下方只是格式示例，不能把示例旋律/歌词误当成用户素材：",JSON.stringify(EXAMPLES[mode],null,2)].join("\n\n");
}
