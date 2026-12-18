import {create} from "zustand";
export type Locale="zh"|"en";
function initial():Locale{try{return localStorage.getItem("huavoice.locale")==="en"?"en":"zh";}catch{return "zh";}}
if(typeof document!=="undefined")document.documentElement.lang=initial()==="zh"?"zh-CN":"en";
export const useLocale=create<{locale:Locale;setLocale:(v:Locale)=>void}>(set=>({locale:initial(),setLocale:v=>{try{localStorage.setItem("huavoice.locale",v);}catch{} document.documentElement.lang=v==="zh"?"zh-CN":"en";set({locale:v});}}));
const pairs:Record<string,string>={
 "Precision Mandarin":"精准普通话",
 "Song engine":"演唱引擎","Original singing":"原版演唱","Mandarin diction":"中文咬字","Refined retroflex":"翘舌音优化",
 "Natural Mandarin":"自然普通话实验","New voice source":"独立声源",
 "Mandarin profile":"普通话模型","Calibrated vowels":"声道标定","Prosody":"韵律","Baseline":"基准",
 "Play":"自由发声","Speak":"朗读","Sing":"演唱","Beatbox":"口技节奏","Mode":"模式","Body":"声线","Male":"男声","Female":"女声","Child":"童声","Volume":"音量","Sound pressure":"声压","Airflow":"气流","Grid":"网格","Labels":"标注","Measurements":"测量","Voice":"人声","Breathe":"发声","Whisper":"耳语","Tube":"声道","Vocal folds":"声带","Spectrum":"频谱","Vowels":"元音","Keys":"键盘","Glottis to lips":"声门至嘴唇","Slowed 100×":"慢放 100 倍","Pitch":"音高","Lyrics":"歌词","Ring on":"共鸣开启","Song":"歌曲","Song voice":"演唱声线","Tune":"曲调","Rate":"速率","Examples":"示例","Text is IPA":"国际音标输入","What to say":"朗读文本","Gestural score":"发音动作时间线","Consonants":"辅音","Between two vowels":"元音之间","Breath":"气息","Pressed":"声带张力","Vibrato":"颤音","Tone":"音色","Bright":"明亮度","Breathy":"气声","Rough":"粗糙度","Fry":"低频声带振动","Glide":"滑音","Mouth":"口腔","Rounding":"圆唇","Lips open":"唇部开合","Protrude":"唇部前突","Jaw":"下颌","Tongue":"舌头","Root":"舌根","Tip curl":"卷舌","Lateral":"舌侧","Throat":"咽喉","Soft palate":"软腭","Larynx":"喉部","Twang":"咽部共鸣","False folds":"假声带","Ring":"共鸣","Tempo":"速度","Key":"调性","Beat":"节奏","Play beat":"播放节奏","Pattern":"节奏型","Transport":"播放控制","Step sequencer":"步进音序器","Spectrogram":"声谱图","Pads":"打击垫","Bass":"低音","Close mic":"近讲","Mic":"麦克风","Follow host":"跟随宿主","Accent":"口音","Stop":"停止","Starting…":"启动中…","Preparing…":"准备中…","Recording…":"录制中…","Cancel":"取消","Record video":"录制视频","Share":"分享","Save":"保存","Mandarin":"普通话","English":"英语","Spanish":"西班牙语","Turkish":"土耳其语","Finnish":"芬兰语","Shut":"关闭","Open":"打开","Sealed":"闭合","Round":"圆唇","Language":"语言","Swing":"摇摆","semitones":"半音","cents":"音分","Type the words to sing":"输入演唱歌词","Type something for the voice to say":"输入要朗读的中文或其他语言","Type IPA, for example ˈhɛloʊ":"输入国际音标，例如 ˈhɛloʊ","Engine load":"引擎负载","Chinese physical voice laboratory":"中文物理人声合成实验室","AI quick import":"AI 快速导入","Mandarin lab":"普通话实验室"
};
const aliases:Record<string,string>={"中文演唱":"Sing","中文朗读":"Speak","朗读":"Speak","语速":"Rate","示例":"Examples","准备中…":"Preparing…","启动中…":"Starting…","停止":"Stop"};
const reverse=Object.fromEntries(Object.entries(pairs).map(([en,zh])=>[zh,en]));
export function translate(value:string,locale=useLocale.getState().locale){const key=aliases[value]??reverse[value]??value;return locale==="en"?key:pairs[key]??value;}
export function useT(){const locale=useLocale(s=>s.locale);return (v:string)=>translate(v,locale);}
