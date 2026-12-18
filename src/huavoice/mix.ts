/** Local post-production. The original encoded video is copied verbatim.
 * Stream only the required audio interval in 1-second blocks, not a whole-song PCM allocation. */
import {ALL_FORMATS,AudioBufferSink,AudioBufferSource,BlobSource,BufferTarget,EncodedPacketSink,EncodedVideoPacketSource,Input,Mp4OutputFormat,Output,WebMOutputFormat,canEncodeAudio,type InputAudioTrack,type WrappedAudioBuffer} from "mediabunny";
export interface MixSettings {voice:number;music:number;offset:number}
const RATE=48000;
export function mixedSample(v:number,m:number,voice:number,music:number){
 const n=v*voice+m*music;
 // Soft knee only when peaks would otherwise clip. Preserve quieter samples.
 return Math.abs(n)<=.85?n:Math.sign(n)*(.85+.15*Math.tanh((Math.abs(n)-.85)/.15));
}
function check(signal?:AbortSignal){if(signal?.aborted)throw Error("已取消 / Cancelled");}
/** Place decoded samples on the output timeline, honoring timestamp gaps.
 * Positive offset delays the backing track; negative skips its introduction. */
async function* blocks(track:InputAudioTrack,duration:number,origin:number,offset:number,signal?:AbortSignal){
 const first=await track.getFirstTimestamp(),last=origin+duration-offset;
 const it=new AudioBufferSink(track).buffers(first,Math.max(first,last));
 let next:IteratorResult<WrappedAudioBuffer>|undefined;
 try{
  next=last>first?await it.next():{done:true,value:undefined};
  for(let base=0;base<Math.ceil(duration*RATE);base+=RATE){
   check(signal);
   const count=Math.min(RATE,Math.ceil(duration*RATE)-base),left=new Float32Array(count),right=new Float32Array(count);
   while(!next.done){
    const {buffer,timestamp}=next.value,start=(timestamp-origin+offset)*RATE,end=start+buffer.duration*RATE;
    if(start>=base+count)break;
    const a=Math.max(0,Math.ceil(start-base)),b=Math.min(count,Math.ceil(end-base));
    const l=buffer.getChannelData(0),r=buffer.getChannelData(Math.min(1,buffer.numberOfChannels-1));
    for(let i=a;i<b;i++){
     const x=Math.max(0,(base+i-start)*buffer.sampleRate/RATE),j=Math.min(l.length-1,Math.floor(x)),k=Math.min(l.length-1,j+1),f=x-j;
     left[i]=l[j]*(1-f)+l[k]*f;right[i]=r[j]*(1-f)+r[k]*f;
    }
    if(end>base+count)break;
    next=await it.next();check(signal);
   }
   yield [left,right] as const;
  }
 }finally{await it.return?.();}
}
export async function mixVideo(file:File,musicFile:File,settings:MixSettings,signal?:AbortSignal,progress?:(n:number)=>void){
 const input=new Input({source:new BlobSource(file),formats:ALL_FORMATS}),music=new Input({source:new BlobSource(musicFile),formats:ALL_FORMATS});
 let output:Output|undefined;
 const cancel=()=>{void output?.cancel().catch(()=>{});};
 signal?.addEventListener("abort",cancel,{once:true});
 try{
  check(signal);
  if(![settings.voice,settings.music,settings.offset].every(Number.isFinite)||settings.voice<0||settings.voice>2||settings.music<0||settings.music>2||Math.abs(settings.offset)>300)throw Error("Invalid mix settings");
  const video=await input.getPrimaryVideoTrack(),voice=await input.getPrimaryAudioTrack(),backing=await music.getPrimaryAudioTrack();
  if(!video||!voice||!backing)throw Error("需要有声视频与可解码的伴奏文件 / Missing media tracks");
  const codec=await video.getCodec(),mp4=codec==="avc";
  if(!mp4&&codec!=="vp8"&&codec!=="vp9"&&codec!=="av1")throw Error("不支持此视频编码 / Unsupported video codec");
  const ac=mp4?"aac":"opus";
  if(!await canEncodeAudio(ac,{numberOfChannels:2,sampleRate:RATE,bitrate:192000}))throw Error("此浏览器不支持混音音频编码，请尝试系统 Chrome 或 Edge / Audio encoder unavailable");
  const origin=Math.min(0,await input.getFirstTimestamp()),duration=await input.computeDuration()-origin;
  if(!Number.isFinite(duration)||duration<=0||duration>310)throw Error("视频时长无效或超过5分钟");
  const target=new BufferTarget(),out=new Output({format:mp4?new Mp4OutputFormat({fastStart:"in-memory"}):new WebMOutputFormat(),target});
  output=out;const vs=new EncodedVideoPacketSource(codec),as=new AudioBufferSource({codec:ac,bitrate:192000});
  out.addVideoTrack(vs);out.addAudioTrack(as);await out.start();check(signal);
  const config=await video.getDecoderConfig();if(!config)throw Error("Missing video decoder config");
  const vo=blocks(voice,duration,origin,0,signal),mu=blocks(backing,duration,await backing.getFirstTimestamp(),settings.offset,signal);
  const audioTask=async()=>{
   try{let done=0;for await(const v of vo){check(signal);const m=await mu.next();const n=v[0].length,b=new AudioBuffer({numberOfChannels:2,sampleRate:RATE,length:n});
    for(let c=0;c<2;c++){const d=b.getChannelData(c);for(let i=0;i<n;i++)d[i]=mixedSample(v[c][i],m.done?0:m.value[c][i],settings.voice,settings.music);}
    await as.add(b);done+=n;progress?.(Math.min(.99,done/RATE/duration));
   }as.close();}finally{await mu.return?.();}
  };
  const videoTask=async()=>{let first=true;for await(const packet of new EncodedPacketSink(video).packets()){
    check(signal);await vs.add(packet.clone({timestamp:packet.timestamp-origin}),first?{decoderConfig:config}:undefined);first=false;
   }vs.close();};
  await Promise.all([videoTask(),audioTask()]);check(signal);await out.finalize();check(signal);
  if(!target.buffer?.byteLength)throw Error("Empty mix");
  const ext=mp4?"mp4":"webm",result=new File([target.buffer],file.name.replace(/\.[^.]+$/,"")+"-mix."+ext,{type:"video/"+ext});
  const probe=new Input({source:new BlobSource(result),formats:ALL_FORMATS});
  try{const v=await probe.getPrimaryVideoTrack(),a=await probe.getPrimaryAudioTrack(),d=await probe.computeDuration();
   if(await v?.getCodec()!==codec||await a?.getCodec()!==ac||!Number.isFinite(d)||Math.abs(d-duration)>.25)throw Error("混音成品验证失败 / Invalid mix");
   progress?.(1);return {file:result,duration:d};
  }finally{probe.dispose();}
 }catch(e){await output?.cancel().catch(()=>{});throw e;}
 finally{signal?.removeEventListener("abort",cancel);input.dispose();music.dispose();}
}
