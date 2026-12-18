import {useState} from "react";
import {EXAMPLES,promptFor,validateHVF,type HVF} from "./hvf.mjs";
import {playImportedSong,importSpeech,stopImport} from "./play.ts";
export function QuickImport(){
 const [open,setOpen]=useState(false),[mode,setMode]=useState<"speech"|"sing">("sing"),[raw,setRaw]=useState(""),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
 const [project,setProject]=useState<HVF|null>(null);
 function change(v:string){setRaw(v);setProject(null);setStatus("");}
 function parse(){const p=validateHVF(JSON.parse(raw));setProject(p);return p;}
 const check=()=>{try{parse();setStatus("格式校验成功");}catch(e){setStatus(String(e));}};
 const load=async()=>{setBusy(true);try{const p=parse();if(p.mode==="sing"){await playImportedSong(p);setStatus("已提交物理引擎播放");}else{importSpeech(p);setStatus("已导入朗读文本；普通话朗读为实验功能，尚未完成声调校准。");setOpen(false);}}catch(e){setStatus(String(e));}finally{setBusy(false);}};
 return <><button type="button" className="hv-trigger" onClick={()=>setOpen(true)}>AI 快速导入</button>{open&&<div className="hv-backdrop" onClick={()=>setOpen(false)}><section className="hv-modal" role="dialog" aria-modal="true" aria-label="AI 快速导入" onClick={e=>e.stopPropagation()}>
 <header><h2>AI 快速导入</h2><button onClick={()=>setOpen(false)}>关闭</button></header>
 <p>复制提示词给 AI，附带你有权使用的素材，将返回的 JSON 粘贴在这里。</p>
 <div className="hv-actions"><button onClick={()=>setMode("speech")} aria-pressed={mode==="speech"}>中文朗读</button><button onClick={()=>setMode("sing")} aria-pressed={mode==="sing"}>中文演唱</button><button onClick={async()=>{try{await navigator.clipboard.writeText(promptFor(mode));setStatus("提示词已复制");}catch{setStatus("复制失败，请手动选择下方提示词");}}}>复制提示词</button><button onClick={()=>change(JSON.stringify(EXAMPLES[mode],null,2))}>示例</button></div>
 <details><summary>查看提示词</summary><textarea readOnly value={promptFor(mode)} rows={5}/></details>
 <textarea aria-label="HVF JSON" value={raw} onChange={e=>change(e.target.value)} rows={12} placeholder="粘贴 AI 返回的 HVF JSON"/>
 <label>或打开 HVF / JSON 文件<input type="file" accept=".json,.hvf,application/json" onChange={async e=>{const f=e.target.files?.[0];if(f){if(f.size>1000000){setStatus("文件过大");return;}change(await f.text());}}}/></label>
 {project?.mode==="sing"&&<p>{project.title} · {project.bpm} BPM · {project.notes.length} 音符 · {Math.round(project.notes.reduce((a,n)=>a+n.beats,0)*60/project.bpm)} 秒</p>}
 <div className="hv-actions"><button disabled={busy} onClick={check}>校验</button><button disabled={busy} onClick={()=>void load()}>导入 / 试听</button><button onClick={()=>{stopImport();setStatus("已停止");}}>停止</button></div>
 <p role="status">{status}</p></section></div>}</>;
}

