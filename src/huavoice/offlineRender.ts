import {writeGestures,CONTROL_KEYS} from "../wasm/wire.ts";
import type {BodyMix,HumanArtic,Plan,VoiceSource} from "../wasm/types.ts";
export interface OfflineRequest {module:WebAssembly.Module;plan:Plan;body:BodyMix;source:Partial<VoiceSource>;artic:HumanArtic;tipFree:boolean;volume:number;vibrato:number;sampleRate?:number}
type Exports={memory:WebAssembly.Memory}&Record<string,(...args:number[])=>number>;
/** Same Rust WASM ABI as the audio worklet, in an isolated on-demand worker. */
export function renderWav(req:OfflineRequest,progress:(n:number)=>void=()=>{}):ArrayBuffer{
 const {plan}=req,fs=req.sampleRate??48000;
 if(!Number.isFinite(plan.end)||plan.end<=0||plan.end>300||plan.gestures.length>4000)throw Error("Plan exceeds 300 seconds or 4000 gestures");
 const x=new WebAssembly.Instance(req.module,{}).exports as unknown as Exports,h=x.engine_new(fs);
 try{
  x.engine_set_body(h,req.body.female,req.body.child);
  const values=()=>new Float64Array(x.memory.buffer,x.engine_values(h),32).fill(NaN);
  const a=values();CONTROL_KEYS.slice(0,17).forEach((k,i)=>{a[i]=req.artic[k as keyof HumanArtic];});x.engine_set_artic(h,req.tipFree?1:0);
  const src=values();["f0","glide","pressure","breathiness","tension","fry","roughness","vibratoDepth","vibratoRate","drift","voiced","brightness"].forEach((k,i)=>{const v=req.source[k as keyof VoiceSource];if(v!==undefined)src[i]=Number(v);});x.engine_set_source(h);x.engine_set_sung_vibrato(h,req.vibrato);
  const count=writeGestures(x.memory.buffer,x.engine_records(h),plan.gestures,4000),offset=x.engine_schedule(h,count,.03,1);
  const n=Math.ceil((plan.end+offset+.3)*fs),buf=new ArrayBuffer(44+n*2),v=new DataView(buf);
  const tag=(at:number,s:string)=>Array.from(s).forEach((c,i)=>v.setUint8(at+i,c.charCodeAt(0)));
  tag(0,"RIFF");v.setUint32(4,buf.byteLength-8,true);tag(8,"WAVE");tag(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,fs,true);v.setUint32(28,fs*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,"data");v.setUint32(40,n*2,true);
  let last=-1;
  for(let i=0;i<n;i+=128){const len=Math.min(128,n-i),ptr=x.engine_render(h,len),a=new Float32Array(x.memory.buffer,ptr,len);
   for(let j=0;j<len;j++){if(!Number.isFinite(a[j]))throw Error("Non-finite sample");const z=Math.max(-1,Math.min(1,a[j]*req.volume));v.setInt16(44+(i+j)*2,Math.round(z*(z<0?32768:32767)),true);}
   const p=Math.floor(100*i/n);if(p!==last){last=p;progress(p);}
  }
  progress(100);return buf;
 }finally{x.engine_free(h);}
}
