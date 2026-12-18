import {chromium} from "playwright-core";
import {mkdirSync,statSync} from "node:fs";
import {Input,BlobSource,ALL_FORMATS} from "mediabunny";
const dir="out/mobile-export-check";mkdirSync(dir,{recursive:true});
const server=Bun.spawn(["python3","-m","http.server","18746","--bind","127.0.0.1","--directory","dist"],{stdout:"ignore",stderr:"ignore"});
const browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--autoplay-policy=no-user-gesture-required"]});
const origin="http://127.0.0.1:18746/";
try{
 await Bun.sleep(400);
 for(const [w,h,mobile,quality] of [[390,844,true,"1080p"],[1440,900,false,"720p"]] as const){
  if(process.argv[2]&&Number(process.argv[2])!==w)continue;
  const ctx=await browser.newContext({viewport:{width:w,height:h},hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1,acceptDownloads:true});
  await ctx.addInitScript(()=>{
    Object.defineProperty(navigator,"clipboard",{configurable:true,value:{readText:()=>Promise.reject(new DOMException("Blocked","NotAllowedError")),writeText:()=>Promise.reject(new DOMException("Blocked","NotAllowedError"))}});
  });
  const p=await ctx.newPage();const errors:string[]=[];p.on("pageerror",e=>errors.push(e.message));p.on("console",m=>{if(m.type()==="error"||m.type()==="warning")console.log("browser",m.type(),m.text().slice(0,400));});
  await p.goto(origin);await p.locator(".hv-top-actions>.hv-trigger").nth(0).click();
  await p.getByRole("button",{name:"2. 粘贴导入",exact:true}).click();
  await p.locator(".hv-paste-hint").waitFor();
  if(!(await p.locator("textarea[aria-label='HVF JSON']").evaluate(e=>e===document.activeElement)))throw Error("paste field not focused");
  const project={version:"1.0",language:"zh-CN",mode:"sing",voice:"female",title:"导出验证",bpm:120,notes:[{midi:60,beats:1,lyric:"你"},{midi:64,beats:1,lyric:"好"},{midi:65,beats:1,lyric:"呀"},{midi:0,beats:.5,lyric:""}]};
  await p.locator("textarea[aria-label='HVF JSON']").fill(JSON.stringify(project));
  await p.getByRole("button",{name:"3. 导入工作台",exact:true}).click();
  await p.locator(".hv-studio").waitFor();
  await p.getByLabel("视频清晰度").selectOption(quality);
  await p.getByRole("button",{name:"录制导入作品",exact:true}).click();
  const link=p.getByRole("link",{name:"下载视频",exact:true}).first();
  try{await link.waitFor({timeout:38000});}catch(e){console.log("Studio",await p.locator(".hv-studio").innerText(),"errors",errors);throw e;}
  // Download the original even if standard MP4 normalization is still running.
  const pending=p.waitForEvent("download",{timeout:15000});
  await link.click();const d=await pending;const path=dir+"/"+w+"-"+d.suggestedFilename();await d.saveAs(path);
  const f=Bun.file(path);const input=new Input({source:new BlobSource(f),formats:ALL_FORMATS});
  try{
   const v=await input.getPrimaryVideoTrack(),a=await input.getPrimaryAudioTrack();
   if(!v||!a||f.size<1000)throw Error("missing video or audio");
   const vw=await v.getDisplayWidth(),vh=await v.getDisplayHeight(),seconds=await input.computeDuration();
   if(!((vw===720&&vh===1280)||(quality==="1080p"&&vw===1080&&vh===1920))||!(seconds>0))throw Error("incorrect dimensions or duration "+vw+"x"+vh+" "+seconds);
   console.log(JSON.stringify({viewport:w+"x"+h,quality,dimensions:[vw,vh],video:await v.getCodec(),audio:await a.getCodec(),seconds,bytes:f.size,clipboardFallback:true,download:true,errors}));
  }finally{input.dispose();}
  if(errors.length)throw Error(errors.join("; "));
  await ctx.close();
 }
}finally{await browser.close();server.kill();}
