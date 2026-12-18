/** Browser-native recording and local trimming. No microphone or upload. */
export class AudioTake{
 readonly ready:Promise<void>;
 private rec:MediaRecorder;private chunks:Blob[]=[];private done:Promise<void>;private error=false;
 constructor(stream:MediaStream){
  const type=["audio/webm;codecs=opus","audio/mp4","audio/webm"].find(t=>MediaRecorder.isTypeSupported(t));
  this.rec=new MediaRecorder(new MediaStream(stream.getAudioTracks()),type?{mimeType:type}:undefined);
  this.ready=new Promise((resolve,reject)=>{this.rec.onstart=()=>resolve();this.rec.onerror=()=>{this.error=true;reject(Error("Audio encoder failed"));};});
  void this.ready.catch(()=>{});
  this.done=new Promise(resolve=>{this.rec.onstop=()=>resolve();});
  this.rec.ondataavailable=e=>{if(e.data.size)this.chunks.push(e.data);};
  this.rec.start(500);
 }
 get stopped(){return this.rec.state==="inactive";}
 async stop(name:string){if(this.rec.state!=="inactive")this.rec.stop();let timer:ReturnType<typeof setTimeout>|undefined;try{await Promise.race([this.done,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error("Audio recorder did not finalize")),12000);})]);}finally{clearTimeout(timer);}if(this.error||!this.chunks.length)throw Error("Audio recording failed");const type=(this.rec.mimeType||this.chunks[0].type||"audio/webm").split(";")[0];return new File(this.chunks,name+(type.includes("mp4")?".m4a":".webm"),{type});}
 cancel(){if(this.rec.state!=="inactive")this.rec.stop();}
}
export function encodeWav(audio:AudioBuffer,start=0,end=audio.duration):Blob{
 const a=Math.min(audio.length,Math.max(0,Math.floor(start*audio.sampleRate))),b=Math.min(audio.length,Math.ceil(end*audio.sampleRate)),n=Math.max(0,b-a),ch=audio.numberOfChannels;
 if(!n)throw Error("Empty interval");
 const buf=new ArrayBuffer(44+n*ch*2),v=new DataView(buf);
 const tag=(at:number,s:string)=>Array.from(s).forEach((c,i)=>v.setUint8(at+i,c.charCodeAt(0)));
 tag(0,"RIFF");v.setUint32(4,buf.byteLength-8,true);tag(8,"WAVE");tag(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,ch,true);v.setUint32(24,audio.sampleRate,true);v.setUint32(28,audio.sampleRate*ch*2,true);v.setUint16(32,ch*2,true);v.setUint16(34,16,true);tag(36,"data");v.setUint32(40,n*ch*2,true);
 const channels=Array.from({length:ch},(_,i)=>audio.getChannelData(i));
 for(let i=0;i<n;i++)for(let c=0;c<ch;c++){const x=Math.min(1,Math.max(-1,channels[c][a+i]));v.setInt16(44+(i*ch+c)*2,Math.round(x*(x<0?32768:32767)),true);}
 return new Blob([buf],{type:"audio/wav"});
}
export async function decode(file:Blob){const ctx=new AudioContext();try{return await ctx.decodeAudioData(await file.arrayBuffer());}finally{await ctx.close();}}
export function download(blob:Blob,name:string){const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download=name;a.style.display="none";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),120000);}
/** Video trim uses the already recorded video, not a second character scene.
 * Playback-rate 1 re-encoding; elapsed time is the selected clip length. */
export async function trimVideo(file:File,start:number,end:number,signal:AbortSignal):Promise<File>{
 if(signal.aborted)throw Error("Cancelled");
 const video=document.createElement("video"),u=URL.createObjectURL(file);video.preload="auto";video.playsInline=true;
 const ctx=new AudioContext();let track:MediaStreamTrack|null=null,rec:MediaRecorder|null=null,raf=0;
 try{
  const wait=(event:string)=>new Promise<void>((resolve,reject)=>{
   const cleanup=()=>{clearTimeout(timer);video.removeEventListener(event,ok);video.removeEventListener("error",bad);signal.removeEventListener("abort",cancel);};
   const ok=()=>{cleanup();resolve();},bad=()=>{cleanup();reject(Error("Cannot decode video"));},cancel=()=>{cleanup();reject(Error("Cancelled"));};
   const timer=setTimeout(()=>{cleanup();reject(Error("Video operation timed out"));},12000);
   video.addEventListener(event,ok,{once:true});video.addEventListener("error",bad,{once:true});signal.addEventListener("abort",cancel,{once:true});
   if(signal.aborted)cancel();
  });
  const metadata=wait("loadedmetadata");video.src=u;
  await Promise.all([ctx.resume(),metadata]);
  const canvas=document.createElement("canvas");canvas.width=video.videoWidth;canvas.height=video.videoHeight;
  if(!canvas.width||!canvas.height||!canvas.captureStream)throw Error("Video trimming unsupported");
  const gc=canvas.getContext("2d")!,dest=ctx.createMediaStreamDestination(),source=ctx.createMediaElementSource(video);source.connect(dest);
  video.currentTime=start;
  if(video.seeking)await wait("seeked");
  if(video.readyState<2)await wait("loadeddata");
  if(signal.aborted)throw Error("Cancelled");
  gc.drawImage(video,0,0);
  track=canvas.captureStream(30).getVideoTracks()[0];
  const type=["video/mp4;codecs=avc1.42001f,mp4a.40.2","video/mp4","video/webm;codecs=vp8,opus","video/webm"].find(t=>MediaRecorder.isTypeSupported(t));
  rec=new MediaRecorder(new MediaStream([track,...dest.stream.getAudioTracks()]),type?{mimeType:type,videoBitsPerSecond:5000000}:undefined);
  const chunks:Blob[]=[];const recorder=rec;
  const done=new Promise<void>((resolve,reject)=>{recorder.onstop=()=>resolve();recorder.onerror=()=>reject(Error("Video encoding failed"));});
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  const stop=()=>{video.pause();if(recorder.state!=="inactive")recorder.stop();};
  const loop=()=>{if(signal.aborted||video.currentTime>=end||video.ended){stop();return;}gc.drawImage(video,0,0);raf=requestAnimationFrame(loop);};
  const abort=()=>stop();signal.addEventListener("abort",abort,{once:true});
  try{recorder.start(300);await video.play();loop();await done;}finally{signal.removeEventListener("abort",abort);}
  if(signal.aborted)throw Error("Cancelled");
  const mime=recorder.mimeType.split(";")[0];return new File(chunks,"huavoice-clip."+(mime==="video/mp4"?"mp4":"webm"),{type:mime});
 }finally{cancelAnimationFrame(raf);video.pause();if(rec?.state==="recording")rec.stop();track?.stop();video.removeAttribute("src");video.load();URL.revokeObjectURL(u);await ctx.close();}
}
