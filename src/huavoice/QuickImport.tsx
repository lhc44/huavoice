import {useState,useRef} from "react";
import {EXAMPLES,promptFor,validateHVF,type HVF} from "./hvf.mjs";
import {playImportedSong,importSpeech,stopImport,loadImportedProject,openStudio} from "./play.ts";
import {useT,useLocale} from "./i18n.ts";
export function QuickImport(){
 const t=useT(),en=useLocale(s=>s.locale)==="en",l=(zh:string,eng:string)=>en?eng:zh;
 const [open,setOpen]=useState(false),[mode,setMode]=useState<"speech"|"sing">("sing"),[raw,setRaw]=useState(""),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
 const [task,setTask]=useState<"transcribe"|"creative"|"extract"|"score"|"compose">("extract");
 const [project,setProject]=useState<HVF|null>(null);
 const jsonInput=useRef<HTMLTextAreaElement>(null),promptInput=useRef<HTMLTextAreaElement>(null),promptDetails=useRef<HTMLDetailsElement>(null);
 const [pasteHint,setPasteHint]=useState("");
 const focusPaste=()=>{const el=jsonInput.current;if(el){el.focus({preventScroll:true});el.select();el.scrollIntoView({block:"nearest"});}};
 const paste=async()=>{
  // The native textarea remains usable if clipboard permissions are blocked.
  // Do not rely on execCommand("paste"), which is disabled by most browsers.
  focusPaste();setPasteHint(l("可直接长按输入框粘贴；如浏览器允许，也会自动读取剪贴板。","Long-press the input to paste; automatic clipboard read is used when allowed."));
  try{
   if(!navigator.clipboard?.readText)throw Error("clipboard unavailable");
   const value=await navigator.clipboard.readText();
   if(!value.trim()){setPasteHint(l("剪贴板为空，请先复制 HVF JSON。","Clipboard empty; copy the HVF JSON first."));return;}
   change(value);setStatus(l("已粘贴，可以验证或导入。","Pasted; validate or import."));
  }catch{setPasteHint(l("浏览器限制自动粘贴。已定位输入框，请长按选择「粘贴」，或使用下方文件导入。","Automatic paste is blocked. Long-press the focused field and choose Paste, or open a file below."));}
 };
 const copyPrompt=async()=>{
  const value=promptFor(mode,task);
  try{
   if(!navigator.clipboard?.writeText)throw Error("clipboard unavailable");
   await navigator.clipboard.writeText(value);setStatus(l("提示词已复制","Prompt copied"));return;
  }catch{
   if(promptDetails.current)promptDetails.current.open=true;
   promptInput.current?.focus();promptInput.current?.select();
   setStatus(l("自动复制受限，已选中提示词，请长按选择「复制」。","Automatic copy blocked. The prompt is selected; long-press and choose Copy."));
  }
 };

 function change(v:string){setRaw(v);setProject(null);setStatus("");setPasteHint("");}
 function parse(){const text=raw.trim().replace(/^\x60\x60\x60(?:json)?\s*\n/i,"").replace(/\n\x60\x60\x60\s*$/,"");if(text.length>1000000)throw Error(l("文件过大","File too large"));const p=validateHVF(JSON.parse(text));setProject(p);setMode(p.mode);if(p.mode!==mode)setTask(p.mode==="sing"?"extract":"transcribe");return p;}
 const load=async(preview=false)=>{setBusy(true);try{const p=parse();loadImportedProject(p);if(preview){if(p.mode==="sing")await playImportedSong(p);else await importSpeech(p);}setOpen(false);openStudio();setStatus(l("已导入工作台","Imported into studio"));}catch(e){setStatus(String(e));}finally{setBusy(false);}};
 async function popDemo(){setBusy(true);try{const p=validateHVF((await import("./demos/chasing-light.json")).default);setMode("sing");setTask("compose");setRaw(JSON.stringify(p,null,2));setProject(p);setStatus(l("原创《追着光》已载入：主歌、预副歌、副歌、尾声，约60秒。点击导入工作台或导入并试听。","Original pop demo loaded: verse, pre-chorus, chorus and outro, about 60 seconds."));}catch(e){setStatus(String(e));}finally{setBusy(false);}}
 function save(){try{const p=parse(),u=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download=(p.mode==="sing"?p.title.replace(/[\\/:*?"<>|]/g,"_").slice(0,80)||"huavoice":"huavoice")+".hvf";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}catch(e){setStatus(String(e));}}
 return <><button type="button" className="hv-trigger" onClick={()=>setOpen(true)}>{t("AI quick import")}</button>{open&&<div className="hv-backdrop" onClick={()=>setOpen(false)}><section className="hv-modal" role="dialog" aria-modal="true" aria-label={t("AI quick import")} onClick={e=>e.stopPropagation()}>
 <header><h2>{t("AI quick import")}</h2><button onClick={()=>setOpen(false)}>{l("关闭","Close")}</button></header>
 <p>{l("复制提示词，与音频、视频或乐谱一起发送给支持该素材的 AI。粘贴返回的 JSON 后导入工作台，试听、保存作品或录制，无需 MCP。","Send the prompt and your audio, video or score to an AI that supports it. Paste its JSON to load, preview, save or record. No MCP needed.")}</p>
 <div className="hv-actions"><button onClick={()=>{setMode("speech");setTask("transcribe");}} aria-pressed={mode==="speech"}>{t("Speak")}</button><button onClick={()=>{setMode("sing");setTask("extract");}} aria-pressed={mode==="sing"}>{t("Sing")}</button><button onClick={()=>void copyPrompt()}>{l("1. 复制提示词","1. Copy prompt")}</button><button onClick={()=>change(JSON.stringify(EXAMPLES[mode],null,2))}>{t("Examples")}</button><button disabled={busy} onClick={()=>void popDemo()}>{l("原创流行示范 · 追着光","Original pop · Chasing the Light")}</button></div>
 <label>{l("创作任务","Task")}<select value={task} onChange={e=>setTask(e.target.value as typeof task)}>{mode==="speech"?<><option value="transcribe">{l("语音/文本提取","Transcribe")}</option><option value="creative">{l("原创朗读稿","Write narration")}</option></>:<><option value="extract">{l("音频/视频旋律提取","Extract melody")}</option><option value="score">{l("简谱/MIDI/五线谱识别","Read score")}</option><option value="compose">{l("原创歌曲","Compose")}</option></>}</select></label>
 <details ref={promptDetails}><summary>{l("查看提示词","View prompt")}</summary><textarea ref={promptInput} readOnly value={promptFor(mode,task)} rows={5}/></details>
 <div className="hv-actions"><button onClick={()=>void paste()}>{l("2. 粘贴导入","2. Paste data")}</button></div>
 <textarea ref={jsonInput} aria-label="HVF JSON" value={raw} onChange={e=>change(e.target.value)} rows={10} placeholder={l("粘贴 AI 返回的 HVF JSON","Paste HVF JSON")}/>
 {pasteHint&&<p className="hv-paste-hint" role="status">{pasteHint}</p>}
 <label>{l("或打开 HVF / JSON 文件","Or open HVF / JSON")}<input type="file" accept=".json,.hvf,application/json" onChange={async e=>{const f=e.target.files?.[0];if(f){if(f.size>1000000){setStatus(l("文件过大","File too large"));return;}change(await f.text());}}}/></label>
 {project?.mode==="speech"&&<p>{project.text.slice(0,180)} · {project.voice} · {project.rate}×</p>}
 {project?.mode==="sing"&&<p>{project.title} · {project.bpm} BPM · {project.notes.length} {l("音符","notes")} · {Math.round(project.notes.reduce((a,n)=>a+n.beats,0)*60/project.bpm)} s</p>}
 <div className="hv-actions"><button onClick={()=>{try{parse();setStatus(l("数据验证通过","Validated"));}catch(e){setStatus(String(e));}}}>{l("验证并预览","Validate & preview")}</button><button disabled={busy} onClick={()=>void load()}>{l("3. 导入工作台","3. Import to studio")}</button><button disabled={busy} onClick={()=>void load(true)}>{l("导入并试听","Import & preview")}</button><button onClick={()=>{stopImport();setStatus(t("Stop"));}}>{t("Stop")}</button><button onClick={save}>{l("导出 HVF","Export HVF")}</button></div>
 <p role="status">{status}</p></section></div>}</>;
}
