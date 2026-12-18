/** On-demand standard MP4 packaging. Copy existing AVC/AAC packets when possible;
 * WebCodecs is only needed for incompatible source codecs or a non-keyframe trim. */
import {ALL_FORMATS,BlobSource,BufferTarget,Conversion,Input,Mp4OutputFormat,Output} from "mediabunny";
export async function standardMP4(file:File,range?:[number,number],signal?:AbortSignal,progress?:(v:number)=>void):Promise<{file:File;duration:number}>{
 const input=new Input({source:new BlobSource(file),formats:ALL_FORMATS});
 let conversion:Conversion|undefined;
 const cancel=()=>{void conversion?.cancel().catch(()=>{});};
 signal?.addEventListener("abort",cancel,{once:true});
 try{
  if(signal?.aborted)throw Error("Cancelled");
  const video=await input.getPrimaryVideoTrack(),audio=await input.getPrimaryAudioTrack();
  if(!video||!audio)throw Error("Video or audio track missing");
  const target=new BufferTarget(),output=new Output({format:new Mp4OutputFormat({fastStart:"in-memory"}),target});
  conversion=await Conversion.init({input,output,tracks:"primary",video:{codec:"avc"},audio:{codec:"aac"},...(range?{trim:{start:range[0],end:range[1]}}:{}),showWarnings:false});
  if(!conversion.isValid||!conversion.utilizedTracks.includes(video)||!conversion.utilizedTracks.includes(audio))throw Error("H.264/AAC encoding is unavailable");
  if(signal?.aborted)throw Error("Cancelled");
  if(progress)conversion.onProgress=progress;
  await conversion.execute();
  if(!target.buffer?.byteLength)throw Error("Empty MP4");
  const result=new File([target.buffer],file.name.replace(/\.[^.]+$/,"")+(range?"-clip":"")+".mp4",{type:"video/mp4"});
  const check=new Input({source:new BlobSource(result),formats:ALL_FORMATS});
  try{
   const v=await check.getPrimaryVideoTrack(),a=await check.getPrimaryAudioTrack(),duration=await check.computeDuration();
   if(await v?.getCodec()!=="avc"||await a?.getCodec()!=="aac"||!Number.isFinite(duration)||duration<=0)throw Error("Invalid MP4 tracks");
   return {file:result,duration};
  }finally{check.dispose();}
 }finally{signal?.removeEventListener("abort",cancel);input.dispose();}
}
