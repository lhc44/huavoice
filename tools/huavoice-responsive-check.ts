import {chromium} from "playwright-core";
import {mkdirSync} from "node:fs";
import {EXAMPLES} from "../src/huavoice/hvf.mjs";
const dir="out/responsive-check";mkdirSync(dir,{recursive:true});
const server=Bun.spawn(["python3","-m","http.server","18745","--bind","127.0.0.1","--directory","dist"],{stdout:"ignore",stderr:"ignore"});
const origin="http://127.0.0.1:18745/";
const browser=await chromium.launch({headless:true,args:["--disable-dev-shm-usage","--no-sandbox","--autoplay-policy=no-user-gesture-required"]});
let checks=0;const issues:string[]=[];
try{
 for(let i=0;i<20;i++){try{if((await fetch(origin)).ok)break;}catch{}await Bun.sleep(100);}
 for(const [w,h,mobile] of [[320,640,true],[390,844,true],[430,932,true],[853,384,true],[768,1024,true],[1440,900,false]] as const){
  if(process.argv[2]&&Number(process.argv[2])!==w)continue;
  const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
  const page=await ctx.newPage(),errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(origin);await page.locator(".wall .left canvas").waitFor({timeout:25000});
  for(const [i,mode] of ["play","speak","sing","beatbox"].entries()){
   await page.locator(".topbar>.segmented button").nth(i).click();
   await page.locator(".mode-"+mode+" .act-primary").waitFor();
   await Bun.sleep(120);
   const data=await page.evaluate(()=>{
    const rect=(s:string)=>{const e=document.querySelector(s)!;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,b:r.bottom};};
    const face=rect(".left .screen-body"),main=rect(".right .action-bar"),vw=document.documentElement.clientWidth;
    return {vw,scroll:document.documentElement.scrollWidth,face,main,header:rect(".topbar"),bad:[...document.querySelectorAll(".topbar button,.topbar select,.left .screen-head button,.right .action-bar button,.right .action-bar select")].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.left<-2||r.right>vw+2);}).map(e=>e.textContent?.slice(0,60))};
   });
   if(data.scroll>data.vw+2||data.bad.length||data.face.h<150||data.main.w<100)issues.push(w+"x"+h+" "+mode+" "+JSON.stringify(data));
   if(w===390&&mode==="speak"&&data.main.y>h)issues.push("phone play button below first screen "+JSON.stringify(data));
   if(w===1440&&data.main.x<data.face.x+data.face.w-2)issues.push("desktop lost two columns");
   if(w===390&&mode==="speak"||w===1440&&mode==="sing")await page.screenshot({path:dir+"/"+w+"-"+mode+".png"});
   checks++;
  }
  await page.locator(".hv-top-actions>.hv-trigger").nth(0).click();
  await page.locator(".hv-modal").waitFor();
  const modal=await page.locator(".hv-modal").boundingBox();
  if(!modal||modal.x<0||modal.x+modal.width>w+2||modal.y<0||modal.y+modal.height>h+2)issues.push(w+" import modal outside viewport "+JSON.stringify(modal));
  await page.locator(".hv-modal header button").click();
  await page.locator(".hv-top-actions>.hv-trigger").nth(1).click();
  await page.locator(".hv-studio").waitFor();
  const studio=await page.locator(".hv-studio").boundingBox();
  if(!studio||studio.x<0||studio.x+studio.width>w+2||studio.y<0||studio.y+studio.height>h+2)issues.push(w+" studio outside viewport "+JSON.stringify(studio));
  const localOverflow=await page.locator(".hv-studio").evaluate(e=>e.scrollWidth-e.clientWidth);
  if(localOverflow>2)issues.push(w+" studio horizontal overflow "+localOverflow);
  if(w===390||w===1440)await page.screenshot({path:dir+"/"+w+"-studio.png"});
  await page.locator(".hv-studio header button").click();
  if(errors.length)issues.push(w+" uncaught browser errors: "+errors.join("; "));
  console.log(JSON.stringify({viewport:w+"x"+h,checks:6,errors:errors.length,issues:issues.filter(x=>x.startsWith(String(w))).length}));
  checks+=2;
  if(w===390){
   await page.locator(".hv-top-actions>.hv-trigger").nth(0).click();
   await page.locator("textarea[aria-label='HVF JSON']").fill(JSON.stringify({...EXAMPLES.sing,title:"移动端测试作品"}));
   await page.locator(".hv-modal button").filter({hasText:"3. 导入工作台"}).click();
   await page.locator(".hv-studio").waitFor();
   await page.locator(".hv-studio button").filter({hasText:"保存导入作品"}).click();
   await page.waitForFunction(()=>[...document.querySelectorAll(".hv-work-library option")].some(e=>e.textContent?.includes("移动端测试作品")));
   await page.reload();await page.locator(".hv-top-actions>.hv-trigger").nth(1).click();
   await page.waitForFunction(()=>[...document.querySelectorAll(".hv-work-library option")].some(e=>e.textContent?.includes("移动端测试作品")));
   await page.locator(".hv-work-library select").selectOption({label:"移动端测试作品 · 演唱"});
   await page.locator(".hv-studio button").filter({hasText:"录制导入作品"}).waitFor();
   console.log("mobile import/save/reload/restore passed");checks++;
  }
  await ctx.close();
 }
 console.log(JSON.stringify({checks,issues},null,2));if(issues.length)throw Error("responsive checks failed");
}finally{await browser.close();server.kill();}
