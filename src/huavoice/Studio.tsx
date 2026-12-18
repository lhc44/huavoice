import {VoiceModel} from "../ui/analysis.ts";
import {ARTIC_SPECS} from "../wasm/engine.ts";
import {nearestBody} from "../ui/body.ts";
import {useWorks,workName} from "./works.ts";
import {loadImportedProject,clearImportedProject,importSpeech,stopImport} from "./play.ts";
import {chimeraModule} from "../wasm/chimera.ts";
import {playImportedSong,useImportedSong} from "./play.ts";
import {PRESETS,defaultF0} from "../ui/body.ts";
import type {Plan,VoiceSource} from "../wasm/types.ts";
import {useEffect,useRef,useState} from "react";
import {useLocale} from "./i18n.ts";
import {engine} from "../audio/AudioEngine.ts";
import {useStore} from "../ui/store.ts";
import {useSing,playTune,stopSinging,sungNow,sungCaptionNow,sungMidiNow,TUNES,tickSinging} from "../ui/singing.ts";
import {useSpeech,speakText,speakingNow,stopSpeaking,currentPlan,spokenWordNow,spokenCaptionNow} from "../ui/speech.ts";
import {Clip,canRecord,type ClipOptions,type TextEffect,type VideoQuality,dimensions} from "../song/record.ts";
import {AudioTake,decode,encodeWav,download,trimVideo} from "./media.ts";
type Take=Clip|AudioTake;
type Saved={file:File;url:string;duration:number};
export function Studio(){
 const en=useLocale(s=>s.locale)==="en",l=(zh:string,eng:string)=>en?eng:zh;
 const imported=useImportedSong(s=>s.song),project=useImportedSong(s=>s.project),workId=useImportedSong(s=>s.workId),studioRequest=useImportedSong(s=>s.studioRequest);
 const works=useWorks(s=>s.items);const [workBusy,setWorkBusy]=useState(false),[workNameEdit,setWorkNameEdit]=useState("");

 const tempo=useSing(s=>s.tempo),setTempo=useSing(s=>s.setTempo);
 const mode=useStore(s=>s.mode),[open,setOpen]=useState(false),[format,setFormat]=useState<"video"|"audio">("video"),[ratio,setRatio]=useState<NonNullable<ClipOptions["ratio"]>>("9:16"),[safeScale,setSafeScale]=useState(.68),[quality,setQuality]=useState<VideoQuality>("720p"),[info,setInfo]=useState(true),[captionMode,setCaptionMode]=useState<"mouth"|"single"|"rolling">("mouth"),[mouthLift,setMouthLift]=useState(28),[mouthGap,setMouthGap]=useState(16),[bottomInset,setBottomInset]=useState(80),[headScale,setHeadScale]=useState(.94),[sub,setSub]=useState(true),[mark,setMark]=useState(true),[title,setTitle]=useState(""),[background,setBackground]=useState("#000000"),[textEffect,setTextEffect]=useState<TextEffect>("classic");
 const [status,setStatus]=useState(""),[active,setActive]=useState(false),[busy,setBusy]=useState(false),[elapsed,setElapsed]=useState(0),[saved,setSaved]=useState<Saved|null>(null),[range,setRange]=useState<[number,number]>([0,0]),[audio,setAudio]=useState<AudioBuffer|null>(null),[trimming,setTrimming]=useState(false);
 const [exported,setExported]=useState<Saved|null>(null),[finalizing,setFinalizing]=useState<number|null>(null),[videoInfo,setVideoInfo]=useState(""),[qualityNotice,setQualityNotice]=useState("");
 const resultRef=useRef<HTMLDivElement|null>(null),exportUrl=useRef<string|null>(null);
 const [backing,setBacking]=useState<File|null>(null),[voiceGain,setVoiceGain]=useState(100),[musicGain,setMusicGain]=useState(25),[musicOffset,setMusicOffset]=useState(0),[mixProgress,setMixProgress]=useState<number|null>(null);
 const [offline,setOffline]=useState<number|null>(null);const worker=useRef<Worker|null>(null);
 const releaseStream=useRef<(()=>void)|null>(null);
 const unpin=()=>{releaseStream.current?.();releaseStream.current=null;};
 const take=useRef<Take|null>(null),token=useRef(0),timer=useRef<ReturnType<typeof setInterval>|null>(null),began=useRef(0),media=useRef<HTMLMediaElement|null>(null),abort=useRef<AbortController|null>(null),url=useRef<string|null>(null),alive=useRef(true);
 const clear=()=>{if(timer.current)clearInterval(timer.current);timer.current=null;};
 const publish=(file:File,length:number)=>{
  if(url.current)URL.revokeObjectURL(url.current);
  const next=URL.createObjectURL(file);url.current=next;setSaved({file,url:next,duration:length});setRange([0,length]);setAudio(null);setVideoInfo("");setOpen(true);
  // Avoid eagerly decoding a large video on a phone: the original is already downloadable.
  if(file.type.startsWith("audio/")||file.size<12*1048576)void decode(file).then(a=>{if(alive.current&&url.current===next)setAudio(a);}).catch(()=>{});
 };
 const setClipResult=(file:File,length:number)=>{
  if(exportUrl.current)URL.revokeObjectURL(exportUrl.current);
  const u=URL.createObjectURL(file);exportUrl.current=u;setExported({file,url:u,duration:length});
 };
 const finish=async()=>{
  const c=take.current;if(!c)return;
  take.current=null;clear();setActive(false);setBusy(true);setOpen(true);setStatus(l("正在结束录制…","Finalizing recording…"));
  const duration=(performance.now()-began.current)/1000;const gen=token.current;
  try{
   const file=await c.stop("huavoice-"+Date.now()).finally(unpin);
   if(!alive.current||gen!==token.current)return;
   setExported(null);if(exportUrl.current){URL.revokeObjectURL(exportUrl.current);exportUrl.current=null;}
   publish(file,duration);
   if(file.type.startsWith("video/")){
    // Keep the original available immediately. MP4 conversion may require a
    // second encoder on phones, so never make it a prerequisite for saving.
    setStatus(l("原始视频已可保存，正在整理标准 MP4…","Original ready; preparing standard MP4…"));
    setFinalizing(0);
    const ctl=new AbortController();abort.current=ctl;
    let timeout:ReturnType<typeof setTimeout>|undefined;
    try{
     const operation=(await import("./mp4.ts")).standardMP4(file,undefined,ctl.signal,v=>{if(!ctl.signal.aborted)setFinalizing(Math.round(v*100));});
     const deadline=new Promise<never>((_,reject)=>{timeout=setTimeout(()=>{ctl.abort();reject(Error("MP4 conversion timed out"));},Math.min(180000,Math.max(45000,duration*3000)));});
     const result=await Promise.race([operation,deadline]);
     if(!alive.current||gen!==token.current||ctl.signal.aborted)return;
     publish(result.file,result.duration);setStatus(l("标准 MP4 · H.264/AAC · 已完成","Standard MP4 · H.264/AAC · complete"));
    }catch(e){console.warn(e);if(alive.current&&gen===token.current)setStatus(l("原始视频已保留。此浏览器未完成标准 MP4 转换，可直接下载或分享原文件。","Original kept. Standard MP4 conversion did not finish; download or share the original."));}
    finally{clearTimeout(timeout);abort.current=null;setFinalizing(null);}
   }else setStatus(l("录制完成","Recording complete"));
  }catch(e){if(alive.current)setStatus(String(e));}finally{if(alive.current&&gen===token.current)setBusy(false);}
 };
 const startTake=async()=>{
  if(take.current)throw Error("Recording in progress");
  releaseStream.current=await engine.pinRecordingStream();
  const stream=engine.recordStream();if(!stream)throw Error(l("音频尚未启动","Audio not ready"));
  const face=()=>document.querySelector<HTMLCanvasElement>(".screen.left .anatomy canvas");
  if(format==="video"&&(!canRecord()||!face()))throw Error(l("当前浏览器或画布不支持视频录制，请使用系统 Chrome / Edge / Safari，或先切换经典线框 2D。","Video capture unavailable. Try Chrome / Edge / Safari or the classic 2D view."));
  let waveBuffer:Float32Array<ArrayBuffer>|undefined;const wave=new Float32Array(84);
  const stats=()=>{
   const analyser=engine.analyserFast;
   if(info&&analyser){if(!waveBuffer||waveBuffer.length!==analyser.fftSize)waveBuffer=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(waveBuffer);for(let i=0;i<wave.length;i++)wave[i]=waveBuffer[Math.floor(i*(waveBuffer.length-1)/(wave.length-1))];}

   const st=useStore.getState(),t=engine.latest?.t,a=t?VoiceModel.articFromArray(t.artic):st.artic,s=useSing.getState();
   const note=st.mode==="sing"?sungMidiNow():null;
   const midi=note??(t&&t.voicing>.3&&t.f0>20?Math.round(69+12*Math.log2(t.f0/440)):null);
   const pitch=midi===null?"—":["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"][(midi%12+12)%12]+(Math.floor(midi/12)-1);
   const part=(k:"larynx"|"lipAp"|"velum",label:string)=>{const spec=ARTIC_SPECS[k],v=a[k];return {label,value:Number.isFinite(v)?v.toFixed(2):"—",fraction:Number.isFinite(v)?(v-spec.min)/(spec.max-spec.min):0};};
   const bpm=(useImportedSong.getState().song?.bpm??TUNES.find(x=>x.id===s.tune)?.bpm??0)*tempo;
   const body=nearestBody(st.body);
   const caption=st.mode==="sing"?sungCaptionNow():st.mode==="speak"?spokenCaptionNow():null;
   return {caption,wave:info&&analyser?wave:undefined,word:(st.mode==="sing"?sungNow():st.mode==="speak"?spokenWordNow():null)?.text?.replace(/-$/,"")??null,pitch,f0:t&&t.voicing>.3&&t.f0>20?t.f0:null,db:t&&Number.isFinite(t.outRms)?Math.max(-90,20*Math.log10(Math.max(1e-5,t.outRms))):null,tempo:st.mode==="sing"?bpm.toFixed(0)+" BPM":st.mode==="speak"?useSpeech.getState().rate.toFixed(2)+"×":"—",voice:body==="male"?l("男声","Male"):body==="female"?l("女声","Female"):l("童声","Child"),parts:[part("larynx",l("喉位变化","Larynx")),part("lipAp",l("唇开度","Lips")),part("velum",l("软腭开度","Velum"))]};
  };
  const options={ratio,quality,safeScale,title,subtitles:sub,watermark:mark,background,textEffect,info,captionMode,headScale,mouthLift,mouthGap,bottomInset,english:en,stats};
  const waitReady=async(c:Take)=>{let timeout:ReturnType<typeof setTimeout>|undefined;try{await Promise.race([c.ready,new Promise<never>((_,reject)=>{timeout=setTimeout(()=>reject(Error(l("录制编码器启动超时","Recorder startup timed out"))),8000);})]);}finally{clearTimeout(timeout);}};
  let c:Take|undefined;
  const attempt=async(q:VideoQuality,webm:boolean)=>{
   let result:Take|undefined;
   try{result=format==="video"?new Clip(face,stream,{...options,quality:q},webm):new AudioTake(stream);take.current=result;await waitReady(result);return result;}
   catch(e){result?.cancel();take.current=null;throw e;}
  };
  setQualityNotice("");
  try{c=await attempt(quality,false);}
  catch(e){
   if(format!=="video")throw e;
   setStatus(l("正在尝试兼容视频编码器…","Trying a compatible video encoder…"));
   try{c=await attempt(quality,true);}
   catch(second){
    if(quality!=="1080p")throw second;
    setStatus(l("1080p 编码启动失败，尝试高清 720p…","1080p encoder failed; trying HD 720p…"));
    c=await attempt("720p",true);setQuality("720p");
    setQualityNotice(l("此设备未能启动 1080p 编码，已改用高清 720p。","This device could not start 1080p; recorded in HD 720p."));
   }
  }
  await new Promise<void>(resolve=>setTimeout(resolve,150));
  if(!c||c.stopped||take.current!==c)throw Error(l("录制器未能持续启动，请尝试720p或经典线框。","Recorder stopped; try 720p or the classic wireframe."));
  began.current=performance.now()-150;setElapsed(0);setActive(true);setStatus(l("录制中，请保持页面可见。","Recording; keep this page visible."));clear();
  timer.current=setInterval(()=>{if(useStore.getState().mode==="sing")tickSinging();const secs=(performance.now()-began.current)/1000;setElapsed(secs);if(secs>=300||take.current?.stopped)void finish();},200);
 };
 const ready=async()=>{
  const st=useStore.getState();if(st.started&&!engine.running)await Promise.race([engine.start(),new Promise<void>(r=>setTimeout(r,3000))]);else await st.start();
  if(!useStore.getState().started||!engine.running)throw Error(l("音频未运行，请重新点击播放或录制，并保持页面在前台。","Audio not running. Tap play or record again and keep the page visible."));
 };
 const run=async(full:boolean,importedScore=!!imported)=>{
  if(active||busy)return;setBusy(true);setStatus("");const n=++token.current;
  try{
   if(!full){await ready();if(n!==token.current)return;await startTake();return;}
   stopSpeaking();stopSinging();
   await ready();await engine.quiet();if(n!==token.current)return;
   const st=useStore.getState(),s=useSing.getState();
   if(st.mode==="sing"){
    const hooks={onStart:()=>{if(n!==token.current)throw Error("Cancelled");return startTake();},onEnd:()=>{if(token.current===n)void finish();},onStop:()=>{if(token.current===n)void finish();}};
    const ok=importedScore&&imported?await playImportedSong(imported,hooks):await playTune(s.tune,st.body,undefined,hooks,"v9");
    if(!ok)throw Error(l("没有可录制的曲谱","No song to record"));
   }else if(st.mode==="speak"){
    const speech=useSpeech.getState();
    const p=await speakText(speech.text,{ipa:speech.ipa,lang:s.lang,dialect:s.dialect,body:st.body,rate:speech.rate,f0:st.source.f0,profile:"v9",beforeSchedule:()=>{if(n!==token.current)throw Error("Cancelled");return startTake();}});
    if(!p)throw Error(l("请输入朗读文字","Enter text"));
    clear();timer.current=setInterval(()=>{const secs=(performance.now()-began.current)/1000;setElapsed(secs);
     if(currentPlan()?.id!==p.id||!speakingNow()||take.current?.stopped||secs>=300||(currentPlan()?.offset===null&&secs>8)){clear();setTimeout(()=>{if(token.current===n)void finish();},250);}},150);
   }else throw Error(l("请切换到朗读或演唱","Choose speech or singing"));
  }catch(e){take.current?.cancel();unpin();take.current=null;clear();setActive(false);setStatus(String(e));}finally{if(n===token.current)setBusy(false);}
 };
 useEffect(()=>{if(studioRequest)setOpen(true);},[studioRequest]);
 useEffect(()=>{if(open)void useWorks.getState().refresh().catch(e=>setStatus(String(e)));},[open]);
 useEffect(()=>{const w=useWorks.getState().items.find(w=>w.id===workId);setWorkNameEdit(w?.name??(project?workName(project):""));if(project)setTitle((w?.name??workName(project)).slice(0,60));},[project]);
 const saveWork=async()=>{
  if(!project||workBusy)return;setWorkBusy(true);
  try{const w=await useWorks.getState().save(project,workNameEdit);if(useImportedSong.getState().project===project)useImportedSong.setState({workId:w.id});setStatus(l("已保存导入作品","Imported work saved"));}
  catch(e){setStatus(String(e));}finally{setWorkBusy(false);}
 };
 const chooseWork=(id:string)=>{const w=useWorks.getState().items.find(w=>w.id===id);if(w){loadImportedProject(w.project,w.id);setTitle(w.name.slice(0,60));setStatus(l("已载入作品","Work loaded"));}};
 const removeWork=async()=>{if(!workId||workBusy)return;if(!confirm(l("删除这份本地作品？当前导入内容仍保留。","Delete this saved work? Current import is kept.")))return;setWorkBusy(true);try{await useWorks.getState().remove(workId);useImportedSong.setState({workId:null});}catch(e){setStatus(String(e));}finally{setWorkBusy(false);}};
 const previewWork=async()=>{if(!project||busy||active)return;setBusy(true);try{if(project.mode==="sing")await playImportedSong(project);else await importSpeech(project);}catch(e){setStatus(String(e));}finally{setBusy(false);}};
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;token.current++;clear();take.current?.cancel();unpin();abort.current?.abort();worker.current?.terminate();if(url.current)URL.revokeObjectURL(url.current);if(exportUrl.current)URL.revokeObjectURL(exportUrl.current);};},[]);
 useEffect(()=>{if(open&&saved&&resultRef.current){const box=resultRef.current.closest(".hv-studio");if(box)box.scrollTop=0;}},[saved?.url,open]);
 const shareable=(f:File)=>{try{return !!navigator.share&&!!navigator.canShare?.({files:[f]});}catch{return false;}};
 const shareFile=(f:File)=>{try{void navigator.share({files:[f],title:f.name}).catch(e=>{if(e?.name!=="AbortError")setStatus(l("系统分享失败，请点击下载文件。","Share failed; use download."));});}catch(e){setStatus(String(e));}};
 const fileActions=(f:Saved)=><div className="hv-actions hv-file-actions"><a className="hv-save-link" href={f.url} download={f.file.name}>{f.file.type.startsWith("video/")?l("下载视频","Download video"):l("下载音频","Download audio")}</a>{shareable(f.file)&&<button onClick={()=>shareFile(f.file)}>{l("系统分享 / 保存到手机","Share / save to device")}</button>}<a className="hv-save-link" href={f.url} target="_blank" rel="noreferrer">{l("打开文件","Open file")}</a></div>;
 // Stop and preserve a partial take if the main mode changes.
 useEffect(()=>{if(take.current)void finish();},[mode]);
 function duration(d:number){if(!saved||!Number.isFinite(d)||d<=0||Math.abs(d-saved.duration)<.02)return;setSaved({...saved,duration:d});setRange([0,d]);}
 const valid=range[1]-range[0]>.05;
 const preview=()=>{const m=media.current;if(!m||!valid)return;m.currentTime=range[0];void m.play().catch(e=>setStatus(String(e)));};
 const exportAudio=async(trim:boolean)=>{if(!saved||busy||trimming)return;try{const a=audio??await decode(saved.file);setAudio(a);const blob=encodeWav(a,trim?range[0]:0,trim?range[1]:a.duration);setClipResult(new File([blob],"huavoice"+(trim?"-clip":"")+".wav",{type:"audio/wav"}),trim?range[1]-range[0]:a.duration);setStatus(l("WAV 已准备好，请点击下方下载。","WAV ready; click download below."));}catch(e){setStatus(l("浏览器无法解码该录制格式，可下载原文件。","Cannot decode this format; save the original file.")+" "+String(e));}};
 const exportClip=async()=>{if(!saved||!valid||busy||trimming)return;if(!saved.file.type.startsWith("video/"))return exportAudio(true);
  const ctl=new AbortController();abort.current=ctl;setTrimming(true);setStatus(l("正在按选中时长重新编码视频，请保持本页可见","Re-encoding the selected interval; keep this page visible"));
  try{media.current?.pause();let f:File;try{f=(await (await import("./mp4.ts")).standardMP4(saved.file,range,ctl.signal)).file;}catch(e){if(ctl.signal.aborted)throw e;f=await trimVideo(saved.file,range[0],range[1],ctl.signal);try{f=(await (await import("./mp4.ts")).standardMP4(f,undefined,ctl.signal)).file;}catch(e){if(ctl.signal.aborted)throw e;console.warn(e);}}setClipResult(f,range[1]-range[0]);setStatus(l("片段已生成，请点击下载：","Clip ready; click download: ")+f.name);}catch(e){setStatus(String(e));}finally{abort.current=null;setTrimming(false);}
 };
 const mergeBacking=async()=>{
  if(!saved||!backing||busy||active||trimming||abort.current)return;
  const ctl=new AbortController();abort.current=ctl;setTrimming(true);setBusy(true);setMixProgress(0);
  setStatus(l("正在本地混音，原视频保留不变…","Mixing locally; original video is kept…"));
  try{
   media.current?.pause();
   const result=await (await import("./mix.ts")).mixVideo(saved.file,backing,{voice:voiceGain/100,music:musicGain/100,offset:musicOffset},ctl.signal,v=>{if(alive.current&&!ctl.signal.aborted)setMixProgress(Math.round(v*100));});
   if(!alive.current||ctl.signal.aborted)return;
   setClipResult(result.file,result.duration);
   setStatus(l("伴奏合成完成，原画面未重新编码。请试听成品，再下载。","Mix ready; original video packets preserved. Preview and download."));
  }catch(e){if(alive.current)setStatus(l("未修改原视频。","Original video unchanged. ")+String(e));}
  finally{if(abort.current===ctl)abort.current=null;if(alive.current){setMixProgress(null);setTrimming(false);setBusy(false);}}
 };
 const generate=async(importedScore=!!imported)=>{
  if(active||busy||offline!==null)return;stopSpeaking();stopSinging();setBusy(true);setOffline(0);setStatus("");const n=++token.current;
  try{
   const st=useStore.getState(),s=useSing.getState(),speech=useSpeech.getState();
   let planned:{plan:Plan;source?:Partial<VoiceSource>}|undefined;
   const onPrepared=(plan:Plan,source?:Partial<VoiceSource>)=>{planned={plan,source};};
   if(st.mode==="sing"){
    if(importedScore&&imported)await playImportedSong(imported,{onPrepared});
    else await playTune(s.tune,st.body,undefined,{onPrepared},"v9");
   }else if(st.mode==="speak")await speakText(speech.text,{ipa:speech.ipa,lang:s.lang,dialect:s.dialect,body:st.body,rate:speech.rate,f0:st.source.f0,profile:"v9",onPrepared:r=>onPrepared(r.plan,r.source)});
   if(n!==token.current)return;
   if(!planned)throw Error(l("没有可生成的作品","No renderable content"));
   const w=new Worker(new URL("./offline.worker.ts",import.meta.url),{type:"module"});worker.current=w;
   w.onmessage=e=>{
    if(n!==token.current)return;
    if(e.data.progress!==undefined)setOffline(e.data.progress);
    if(e.data.error||e.data.wav){
     w.terminate();worker.current=null;setOffline(null);setBusy(false);
     if(e.data.error){setStatus(e.data.error);return;}
     const file=new File([e.data.wav],"huavoice-"+Date.now()+".wav",{type:"audio/wav"}),d=(file.size-44)/96000;
     setExported(null);if(exportUrl.current){URL.revokeObjectURL(exportUrl.current);exportUrl.current=null;}
     if(url.current)URL.revokeObjectURL(url.current);const u=URL.createObjectURL(file);url.current=u;setSaved({file,url:u,duration:d});setRange([0,d]);setAudio(null);setVideoInfo("");setQualityNotice("");setOpen(true);setStatus(l("无损 WAV 生成完成","Lossless WAV generated"));void decode(file).then(a=>{if(alive.current&&url.current===u)setAudio(a);}).catch(()=>{});
    }
   };
   w.onerror=e=>{if(n!==token.current)return;w.terminate();worker.current=null;setOffline(null);setBusy(false);setStatus(e.message);};
   w.postMessage({module:chimeraModule(),plan:planned.plan,body:st.mode==="sing"&&importedScore&&imported?PRESETS[imported.voice]:st.body,source:{...st.source,...(st.mode==="sing"&&importedScore&&imported?{f0:defaultF0(PRESETS[imported.voice])}:{}),...planned.source},artic:st.artic,tipFree:st.tipFree,volume:st.volume,vibrato:st.mode==="sing"&&!importedScore?s.vibrato:0});
  }catch(e){if(n===token.current){setOffline(null);setBusy(false);setStatus(String(e));}}
 };
 const cancelOffline=()=>{token.current++;worker.current?.terminate();worker.current=null;setOffline(null);setBusy(false);setStatus(l("已取消生成","Generation cancelled"));};
 const waveform=audio?Array.from({length:96},(_,i)=>{const a=audio.getChannelData(0),start=Math.floor(i*a.length/96),end=Math.floor((i+1)*a.length/96);let max=0;for(let j=start;j<end;j+=Math.max(1,Math.floor((end-start)/160)))max=Math.max(max,Math.abs(a[j]));return Math.max(2,max*65);}):null;
 return <><button className="hv-trigger" onClick={()=>setOpen(x=>!x)}>{active?"● "+elapsed.toFixed(0)+"s":l("录制工作台","Recording studio")}</button>
 {open&&<section className="hv-studio" role="dialog" aria-label={l("录制工作台","Recording studio")}>
 <header><strong>{l("录制工作台","Recording studio")}</strong><button onClick={()=>setOpen(false)}>{l("收起","Collapse")}</button></header>
 {(active||busy||trimming)&&<div className="hv-render-progress" role="status">{status||l("正在准备…","Preparing…")}{mixProgress!==null&&<><progress max={100} value={mixProgress}/><button onClick={()=>abort.current?.abort()}>{l("取消混音","Cancel mix")}</button></>}{finalizing!==null&&<><progress max={100} value={finalizing}/><button onClick={()=>abort.current?.abort()}>{l("取消 MP4 整理，保留原视频","Cancel MP4 processing, keep original")}</button></>}</div>}
 {saved&&!active&&<div className="hv-take" ref={resultRef}><strong>{l("录制成品","Recorded file")}</strong><small>{saved.file.name} · {(saved.file.size/1048576).toFixed(2)} MB {videoInfo&&" · "+videoInfo}</small>{qualityNotice&&saved.file.type.startsWith("video/")&&<small>{qualityNotice}</small>}
 {saved.file.type.startsWith("video/")?<video ref={x=>{media.current=x;}} src={saved.url} controls playsInline onLoadedMetadata={e=>{const v=e.currentTarget;duration(v.duration);setVideoInfo(v.videoWidth+" × "+v.videoHeight);}} onTimeUpdate={e=>{if(e.currentTarget.currentTime>=range[1]-.01)e.currentTarget.pause();}}/>:<audio ref={x=>{media.current=x;}} src={saved.url} controls onLoadedMetadata={e=>duration(e.currentTarget.duration)} onTimeUpdate={e=>{if(e.currentTarget.currentTime>=range[1]-.01)e.currentTarget.pause();}}/>}
 {fileActions(saved)}
 {saved.file.type.startsWith("video/")&&<details className="hv-visual-settings hv-mix"><summary>{l("添加伴奏 / 后期混音","Add backing track / mix")}</summary><div className="hv-visual-content">
 <label>{l("本地伴奏文件","Local backing file")}<input disabled={busy||trimming} type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus,.webm" onChange={e=>{const f=e.target.files?.[0];if(f)setBacking(f);e.target.value="";}}/></label>
 <small>{backing?backing.name:l("选择自己下载且有权使用的伴奏。文件不上传。","Choose a backing track you may use. No upload.")}</small>
 <label>{l("人声音量","Voice volume")} {voiceGain}%<input disabled={busy||trimming} type="range" min={0} max={150} step={5} value={voiceGain} onChange={e=>setVoiceGain(Number(e.target.value))}/></label>
 <label>{l("伴奏音量","Backing volume")} {musicGain}%<input disabled={busy||trimming} type="range" min={0} max={100} step={5} value={musicGain} onChange={e=>setMusicGain(Number(e.target.value))}/></label>
 <label>{l("伴奏时间偏移（秒）","Backing offset (seconds)")}<input disabled={busy||trimming} type="number" min={-300} max={300} step={.05} value={musicOffset} onChange={e=>setMusicOffset(Math.max(-300,Math.min(300,Number(e.target.value)||0)))}/></label>
 <small>{l("正数：伴奏晚开始；负数：跳过伴奏前奏。伴奏过长自动截断，过短补静音，不改变视频速度。","Positive: delay backing. Negative: skip intro. Trim or pad backing to the video, no speed change.")}</small>
 <div className="hv-actions"><button disabled={!backing||busy||trimming} onClick={()=>void mergeBacking()}>{l("合成伴奏视频","Create mixed video")}</button><button disabled={!backing||busy||trimming} onClick={()=>{setBacking(null);setMusicOffset(0);}}>{l("移除伴奏","Remove backing")}</button></div>
 </div></details>}

 <details className="hv-trim-settings"><summary>{l("剪辑与音频提取","Trim & extract audio")}</summary><div className="hv-trim-content">
 {waveform&&<svg viewBox="0 0 288 70" role="img" aria-label={l("录制波形","Recorded waveform")}>{waveform.map((h,i)=><rect key={i} x={i*3} y={(70-h)/2} width={2} height={h} fill={i/96*saved.duration>=range[0]&&i/96*saved.duration<range[1]?"#67d7e9":"#3b657b"}/>)}</svg>}
 <label>{l("起点","Start")} {range[0].toFixed(2)}s<input type="range" min={0} max={saved.duration} step={.01} value={range[0]} onChange={e=>setRange([Math.min(Number(e.target.value),range[1]-.05),range[1]])}/></label>
 <label>{l("终点","End")} {range[1].toFixed(2)}s<input type="range" min={0} max={saved.duration} step={.01} value={range[1]} onChange={e=>setRange([range[0],Math.max(Number(e.target.value),range[0]+.05)])}/></label>
 <div className="hv-actions"><button onClick={preview} disabled={!valid||trimming||busy}>{l("试听选段","Preview selection")}</button><button disabled={busy||trimming} onClick={()=>void exportAudio(false)}>{l("完整 WAV","Full WAV")}</button><button disabled={!valid||trimming||busy} onClick={()=>void exportAudio(true)}>{l("选段 WAV","Selected WAV")}</button>{saved.file.type.startsWith("video/")&&<button disabled={!valid||trimming||busy} onClick={()=>void exportClip()}>{l("导出视频片段","Export video selection")}</button>}{trimming&&<button onClick={()=>abort.current?.abort()}>{l("取消导出","Cancel export")}</button>}</div>
 </div></details>
 {exported&&<div className="hv-exported"><strong>{exported.file.name.includes("-mix.")?l("混音成品","Mixed result"):l("导出成品","Exported result")}</strong>{exported.file.type.startsWith("video/")&&<video src={exported.url} controls playsInline preload="metadata"/>}<small>{exported.file.name} · {(exported.file.size/1048576).toFixed(2)} MB</small>{fileActions(exported)}</div>}
 </div>}
 <details className="hv-work-library" open={!!project}><summary>{l("我的作品","My works")}{project&&<span>{workName(project)}</span>}</summary><div className="hv-work-content">
 <label>{l("我的作品","My works")}<select disabled={active||busy||workBusy||trimming} value={workId??""} onChange={e=>chooseWork(e.target.value)}><option value="">{l("选择已保存的作品","Choose a saved work")}</option>{works.map(w=><option key={w.id} value={w.id}>{w.name} · {w.project.mode==="sing"?l("演唱","Song"):l("朗读","Speech")}</option>)}</select></label>
 {project&&<><small>{l("当前导入：","Imported: ")}{workName(project)}{project.mode==="sing"?" · "+project.notes.length+" "+l("音符","notes")+" · "+(project.notes.reduce((a,n)=>a+n.beats,0)*60/project.bpm).toFixed(2)+"s":""}</small><label>{l("作品名称","Work name")}<input value={workNameEdit} maxLength={120} disabled={active||busy||workBusy} onChange={e=>setWorkNameEdit(e.target.value)}/></label>
 <div className="hv-actions"><button disabled={active||busy||workBusy||trimming} onClick={()=>void saveWork()}>{workId?l("另存导入作品","Save a copy"):l("保存导入作品","Save imported work")}</button><button disabled={active||busy||trimming} onClick={()=>void previewWork()}>{l("试听作品","Preview work")}</button><button disabled={active||busy} onClick={()=>stopImport()}>{l("停止试听","Stop preview")}</button>{workId&&<button disabled={active||busy||workBusy} onClick={()=>void removeWork()}>{l("删除保存方案","Delete saved work")}</button>}<button disabled={active||busy} onClick={()=>download(new Blob([JSON.stringify(project,null,2)],{type:"application/json"}),workName(project).replace(/[\\/:*?"<>|]/g,"_")+".hvf")}>{l("导出方案","Export HVF")}</button><button disabled={active||busy||trimming} onClick={()=>clearImportedProject()}>{l("退出导入作品","Unload import")}</button></div></>}
 <small>{l("仅保存导入后的曲谱/朗读数据；音视频文件仍需自行下载。","Saves imported score/text only. Download media separately.")}</small>
 </div></details>
 <div className="hv-actions hv-format-choice"><button disabled={active||busy} aria-pressed={format==="video"} onClick={()=>setFormat("video")}>{l("视频","Video")}</button><button disabled={active||busy} aria-pressed={format==="audio"} onClick={()=>setFormat("audio")}>{l("纯音频","Audio")}</button></div>
 {format==="video"&&<div className="hv-studio-settings"><h3>{l("视频规格","Video format")}</h3>
 <label>{l("画面比例","Aspect")}<select disabled={active||busy} value={ratio} onChange={e=>setRatio(e.target.value as typeof ratio)}><option value="9:16">9:16 {l("（普通竖屏）","(Portrait)")}</option><option value="douyin">9:16 {l("（抖音安全竖屏）","(Douyin safe portrait)")}</option><option value="16:9">16:9 {l("（横屏）","(Landscape)")}</option><option value="1:1">1:1 {l("（方形）","(Square)")}</option></select></label>
 {ratio==="douyin"&&<><label>{l("全画面内缩","Whole-frame scale")}<select disabled={active||busy} value={safeScale} onChange={e=>setSafeScale(Number(e.target.value))}>{[.60,.64,.68,.72,.76].map(v=><option key={v} value={v}>{Math.round(v*100)}% {v===.68?l("（推荐）","(recommended)"):""}</option>)}</select></label><small>{l("人物、HUD、歌词、水印统一内缩并偏左上，为平台裁切及按钮预留空间。实际遮挡因平台版本而异。","All content inset toward upper-left to reduce cropping and controls overlap. Platform behavior varies.")}</small></>}
 <label>{l("视频清晰度","Video quality")}<select disabled={active||busy} value={quality} onChange={e=>setQuality(e.target.value as VideoQuality)}><option value="720p">{l("高清（推荐，较稳定）","HD (recommended)")}</option><option value="1080p">{l("1080p 超清（高性能设备）","1080p (fast devices)")}</option></select></label>
 <small>{dimensions(ratio,quality).join(" × ")} · 30 FPS · {quality==="1080p"?"8":"5"} Mbps {l("目标码率；实际取决于设备。","target bitrate; device dependent.")}</small>
 <details className="hv-visual-settings"><summary>{l("画面与文字","Visuals & text")}<span>{info?l("声纹轨道","Voice Trace"):l("纯净画面","Clean")}</span></summary><div className="hv-visual-content">
 <label>{l("标题","Title")}<input disabled={active||busy} value={title} maxLength={60} onChange={e=>setTitle(e.target.value)}/></label>
 <label>{l("留白背景","Matte color")}<input disabled={active||busy} type="color" value={background} onChange={e=>setBackground(e.target.value)}/></label>
 <label><input disabled={active||busy} type="checkbox" checked={info} onChange={e=>setInfo(e.target.checked)}/>{l("声纹轨道 HUD（波形 / 音高轨迹 / 发声仪表）","Voice Trace HUD (waveform / pitch / articulation)")}</label>
 <label><input disabled={active||busy} type="checkbox" checked={sub} onChange={e=>setSub(e.target.checked)}/>{l("歌词/文字","Lyrics/text")}</label>
 {sub&&<label>{l("歌词样式","Lyrics style")}<select disabled={active||busy} value={captionMode} onChange={e=>setCaptionMode(e.target.value as typeof captionMode)}><option value="mouth">{l("嘴边单字","Single · at mouth")}</option><option value="single">{l("底部单字","Single · bottom")}</option><option value="rolling">{l("底部滚动（当前字放大）","Rolling · bottom")}</option></select></label>}
 {sub&&captionMode==="mouth"&&<><label>{l("嘴边高度","Mouth height")}<select disabled={active||busy} value={mouthLift} onChange={e=>setMouthLift(Number(e.target.value))}><option value={0}>{l("平齐","Level")}</option><option value={14}>{l("略高","Slightly raised")}</option><option value={28}>{l("中高（推荐）","Raised (recommended)")}</option><option value={48}>{l("高","High")}</option><option value={72}>{l("更高","Higher")}</option></select></label><label>{l("嘴边距离","Mouth gap")}<select disabled={active||busy} value={mouthGap} onChange={e=>setMouthGap(Number(e.target.value))}><option value={8}>{l("近","Near")}</option><option value={16}>{l("标准","Standard")}</option><option value={32}>{l("远","Far")}</option></select></label></>}
 <label>{l("底部安全留白","Bottom safe margin")}<select disabled={active||busy} value={bottomInset} onChange={e=>setBottomInset(Number(e.target.value))}><option value={0}>{l("无","None")}</option><option value={40}>{l("少","Small")}</option><option value={80}>{l("标准（推荐）","Standard (recommended)")}</option><option value={120}>{l("更多","More")}</option><option value={144}>{l("最大","Maximum")}</option></select></label>
 <label>{l("人物大小","Character size")}<select disabled={active||busy} value={headScale} onChange={e=>setHeadScale(Number(e.target.value))}><option value={1}>100%</option><option value={.94}>94% {l("（推荐）","(recommended)")}</option><option value={.85}>85%</option><option value={.75}>75%</option></select></label>

 {sub&&captionMode==="mouth"&&<small>{l("嘴边模式自动留出文字空间，避免挤到画面之外。","Mouth mode automatically reserves room for the text.")}</small>}
 {sub&&<label>{l("文字特效","Text effect")}<select disabled={active||busy} value={textEffect} onChange={e=>setTextEffect(e.target.value as TextEffect)}><option value="classic">{l("经典文字","Classic text")}</option><option value="rainbow">{l("彩虹流光","Rainbow")}</option><option value="neon">{l("霓虹描边","Neon")}</option><option value="gold">{l("鎏金文字","Gold")}</option><option value="white">{l("电影白字","Cinema white")}</option></select></label>}
 <label><input disabled={active||busy} type="checkbox" checked={mark} onChange={e=>setMark(e.target.checked)}/>{l("华声标识","Brand")}</label>
 </div></details></div>}
 {mode==="sing"&&imported&&<div className="hv-studio-settings hv-song-tempo"><h3>{l("演唱速度（不移调）","Song tempo (pitch unchanged)")}</h3><label>{l("速度","Tempo")}<select disabled={active||busy||trimming} value={tempo} onChange={e=>setTempo(Number(e.target.value))}>{[...new Set([1,.95,.9,.85,.8,.75,.65,.5,tempo])].sort((a,b)=>b-a).map(v=><option key={v} value={v}>{Math.round(v*100)}% · {(imported.bpm*v).toFixed(1)} BPM {v===.85?l("（清晰试唱）","(clear preview)"):""}</option>)}</select></label><small>{l("快速说唱吞音时，先试85%或80%。仅影响下次试听、录制和WAV，原作品不变。","Try 85% or 80% for fast rap. Applies to next preview, recording or WAV; score unchanged.")}</small></div>}
 <div className="hv-record-controls"><div className="hv-actions hv-record-main">{active?<button onClick={()=>void finish()}>{l("结束并保存","Finish & keep")} · {elapsed.toFixed(1)}s</button>:<><button disabled={busy||trimming||!(mode==="speak"||mode==="sing")} onClick={()=>void run(true)}>{mode==="sing"?imported?l("录制导入作品","Record imported work"):l("录制整曲","Record song"):l("录制全文","Record text")}</button><button disabled={busy||trimming} onClick={()=>void run(false)}>{l("手动开始录制","Start manual recording")}</button></>}</div>
 {!active&&<div className="hv-actions hv-record-secondary"><button disabled={busy||trimming||!(mode==="speak"||mode==="sing")} onClick={()=>void generate()}>{l("直接生成无损 WAV","Generate lossless WAV")}</button>{offline!==null&&<button onClick={cancelOffline}>{l("取消生成","Cancel render")} {offline}%</button>}</div>}
 <small>{l("仅录制合成声与人物，最长5分钟。录制请保持页面在前台。","Synthetic audio and character only, max 5 minutes. Keep the page visible.")}</small></div>

 {!active&&!busy&&!trimming&&status&&<p className="hv-status" role="status">{status}</p>}
 </section>}</>;
}
