import {useState} from "react";
import {EXAMPLES,promptFor,validateHVF,type HVF} from "./hvf.mjs";
import {playImportedSong,importSpeech,stopImport} from "./play.ts";
import {useT,useLocale} from "./i18n.ts";
export function QuickImport(){
 const t=useT(),en=useLocale(s=>s.locale)==="en",l=(zh:string,eng:string)=>en?eng:zh;
 const [open,setOpen]=useState(false),[mode,setMode]=useState<"speech"|"sing">("sing"),[raw,setRaw]=useState(""),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
 const [project,setProject]=useState<HVF|null>(null);
 function change(v:string){setRaw(v);setProject(null);setStatus("");}
 function parse(){const text=raw.trim().replace(/^\x60\x60\x60(?:json)?\s*\n/i,"").replace(/\n\x60\x60\x60\s*$/,"");if(text.length>1000000)throw Error(l("文件过大","File too large"));const p=validateHVF(JSON.parse(text));setProject(p);setMode(p.mode);return p;}
 const load=async()=>{setBusy(true);try{const p=parse();if(p.mode==="sing")await playImportedSong(p);else await importSpeech(p);setStatus(l("已提交引擎播放","Sent to voice engine"));}catch(e){setStatus(String(e));}finally{setBusy(false);}};
 function save(){try{const p=parse(),u=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download="huavoice.hvf";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}catch(e){setStatus(String(e));}}
 return <><button type="button" className="hv-trigger" onClick={()=>setOpen(true)}>{t("AI quick import")}</button>{open&&<div className="hv-backdrop" onClick={()=>setOpen(false)}><section className="hv-modal" role="dialog" aria-modal="true" aria-label={t("AI quick import")} onClick={e=>e.stopPropagation()}>
 <header><h2>{t("AI quick import")}</h2><button onClick={()=>setOpen(false)}>{l("关闭","Close")}</button></header>
 <p>{l("复制提示词，与音频、视频或乐谱一起发送给支持该素材的 AI。粘贴返回的 JSON 即可试听，不需要 MCP。","Send the prompt and your audio, video or score to an AI that supports it. Paste its JSON to preview. No MCP needed.")}</p>
 <div className="hv-actions"><button onClick={()=>setMode("speech")} aria-pressed={mode==="speech"}>{t("Speak")}</button><button onClick={()=>setMode("sing")} aria-pressed={mode==="sing"}>{t("Sing")}</button><button onClick={async()=>{try{await navigator.clipboard.writeText(promptFor(mode));setStatus(l("提示词已复制","Prompt copied"));}catch{setStatus(l("复制失败，请手动选择下方提示词","Copy failed; select the prompt below"));}}}>{l("1. 复制提示词","1. Copy prompt")}</button><button onClick={()=>change(JSON.stringify(EXAMPLES[mode],null,2))}>{t("Examples")}</button></div>
 <details><summary>{l("查看提示词","View prompt")}</summary><textarea readOnly value={promptFor(mode)} rows={5}/></details>
 <div className="hv-actions"><button onClick={async()=>{try{change(await navigator.clipboard.readText());}catch{setStatus(l("请在下方手动粘贴","Paste into the box below"));}}}>{l("2. 粘贴导入","2. Paste data")}</button></div>
 <textarea aria-label="HVF JSON" value={raw} onChange={e=>change(e.target.value)} rows={10} placeholder={l("粘贴 AI 返回的 HVF JSON","Paste HVF JSON")}/>
 <label>{l("或打开 HVF / JSON 文件","Or open HVF / JSON")}<input type="file" accept=".json,.hvf,application/json" onChange={async e=>{const f=e.target.files?.[0];if(f){if(f.size>1000000){setStatus(l("文件过大","File too large"));return;}change(await f.text());}}}/></label>
 {project?.mode==="sing"&&<p>{project.title} · {project.bpm} BPM · {project.notes.length} {l("音符","notes")} · {Math.round(project.notes.reduce((a,n)=>a+n.beats,0)*60/project.bpm)} s</p>}
 <div className="hv-actions"><button disabled={busy} onClick={()=>void load()}>{l("3. 立即试听","3. Preview")}</button><button onClick={()=>{stopImport();setStatus(t("Stop"));}}>{t("Stop")}</button><button onClick={save}>{l("导出 HVF","Export HVF")}</button></div>
 <p role="status">{status}</p></section></div>}</>;
}
