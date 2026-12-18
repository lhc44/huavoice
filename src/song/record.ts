import {clipLayout,drawClipOverlay,advanceHud,mouthPlacement,type MouthAnchor,type MouthPlacement,type HudHistory,type ClipStats,type CaptionFrame} from "./clipOverlay.ts";
/**
 * A video of the head singing: the face screen's canvas copied each frame into a 9:16 frame (black
 * above and below, which the vector look already is) with the wordmark at the foot, and the voice
 * from the audio graph, through the browser's MediaRecorder. MP4 where the browser records it
 * (Safari, recent Chrome: what Instagram and TikTok take), else WebM. While a clip records, the
 * face screens leave out their measurements (`recording`), so what you see is what you get.
 */

export type TextEffect="classic"|"rainbow"|"neon"|"gold"|"white";
export type VideoQuality="720p"|"1080p";
export interface ClipOptions {captionPosition?:"mouth"|"bottom";captionMode?:"mouth"|"single"|"rolling";mouthLift?:number;mouthGap?:number;bottomInset?:number;headScale?:number;info?:boolean;english?:boolean;stats?:()=>ClipStats;quality?:VideoQuality;ratio?:"9:16"|"16:9"|"1:1"|"douyin";safeScale?:number;title?:string;watermark?:boolean;background?:string;subtitles?:boolean;textEffect?:TextEffect}
export const dimensions=(ratio:ClipOptions["ratio"],quality:VideoQuality="720p")=>quality==="1080p"?(ratio==="16:9"?[1920,1080]:ratio==="1:1"?[1080,1080]:[1080,1920]):(ratio==="16:9"?[1280,720]:ratio==="1:1"?[900,900]:[720,1280]);
export function safeFrame(o:ClipOptions,w:number,h:number){
 const k=o.ratio==="douyin"?Math.max(.58,Math.min(.76,o.safeScale??.68)):1;
 return {scale:k,x:o.ratio==="douyin"?w*(1-k)*.36:0,y:o.ratio==="douyin"?h*.10:0};
}
export const videoBitrate=(quality:VideoQuality="720p")=>quality==="1080p"?8_000_000:5_000_000;

/** the band at the foot that holds the wordmark */
const FOOT = 76;
export const clipFooter=(o:ClipOptions,w:number,h:number)=>o.watermark===false&&!o.title?0:Math.min(FOOT*Math.min(w,h)/720,h*.14);
export const clipBottomInset=(o:ClipOptions,w:number,h:number)=>Math.max(0,Math.min(144,o.bottomInset??0))*Math.min(w,h)/720;
const bottomCaption=(o:ClipOptions)=>o.subtitles!==false&&!!o.stats&&o.captionMode!=="mouth";
const TYPES = ["video/mp4;codecs=avc1,mp4a.40.2","video/mp4","video/webm;codecs=vp8,opus","video/webm;codecs=vp9,opus","video/webm"];

function pickType(): string | null {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement === "undefined" || !("captureStream" in HTMLCanvasElement.prototype)) return null;
  return TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

/**
 * A clip is recording: the face screens draw the head without readouts or measurements. Owned by
 * the clip that set it, so an earlier clip finishing late can't clear a newer one's.
 */
export const recording = {
  owner: null as Clip | null,
  get on(): boolean {
    return this.owner !== null;
  },
};

/** One shared renderer, reframed to the actual video head area while recording.
 * Its logical layout is identical on desktop and mobile; physical resolution follows export.
 * The screen preview uses object-fit:contain, so no stretching is introduced. */
export function captureSize(width:number,height:number,normal:number){
 const o=recording.owner?.options;
 if(!o||!o.stats)return {w:width,h:height,dpr:normal,clean:false};
 const [w,h]=dimensions(o.ratio,o.quality),u=Math.min(w,h)/720;
 const box=clipLayout(w,h,o.info===true,bottomCaption(o),clipFooter(o,w,h)+clipBottomInset(o,w,h)).head;
 return {w:box.w/u,h:box.h/u,dpr:u,clean:true};
}
export function captureDpr(width:number,height:number,normal:number):number{
 return captureSize(width,height,normal).dpr;
}
/** whether this browser can record a clip at all */
export const canRecord = (): boolean => pickType() !== null;

export class Clip {
  private frame = document.createElement("canvas");
  private rec!: MediaRecorder;
  private chunks: Blob[] = [];
  private raf = 0;
  private type: string;
  /** the frame's capture track: ours to stop (the audio track is the engine's, shared) */
  private video: MediaStreamTrack[] = [];
  /** settles once the recorder has stopped, however it stopped (stop(), cancel(), or a failure) */
  private ended!: Promise<void>;
  readonly ready:Promise<void>;
  private started!:()=>void;
  private startFailed!:(e:Error)=>void;
  /** the recorder reported an error: what it holds isn't a whole clip */
  private failed = false;
  private cleanSource:HTMLCanvasElement|null=null;
  private mouth:MouthAnchor|null=null;
  /** Called only after the shared renderer finished a complete clean frame. */
  markSourceFrame(canvas:HTMLCanvasElement,mouth:MouthAnchor|null=null){this.cleanSource=canvas;this.mouth=mouth;}


  /**
   * Starts recording `source()`, read every frame (the face's canvas changes when 2D/3D is
   * toggled); throws (having let go of everything it took) if the browser can't.
   */
  constructor(source: () => HTMLCanvasElement | null, audio: MediaStream, readonly options:ClipOptions={}, preferWebM=false) {
    this.type = pickType()!;
    this.ready=new Promise((resolve,reject)=>{this.started=resolve;this.startFailed=reject;});
    void this.ready.catch(()=>{});
    recording.owner = this;
    try {
      this.begin(source, audio,preferWebM);
    } catch (e) {
      this.release();
      throw e;
    }
  }

  private begin(source: () => HTMLCanvasElement | null, audio: MediaStream,preferWebM:boolean): void {
    const [W,H]=dimensions(this.options.ratio,this.options.quality);
    const scale=this.options.quality==="1080p"?1.5:1;
    const footer=clipFooter(this.options,W,H);
    const inset=clipBottomInset(this.options,W,H),mouthMode=this.options.captionMode==="mouth"&&this.options.subtitles!==false&&!!this.options.stats;
    const safe=safeFrame(this.options,W,H);
    const layout=clipLayout(W,H,this.options.info===true,bottomCaption(this.options),footer+inset);
    this.frame.width = W;
    this.frame.height = H;
    const ctx = this.frame.getContext("2d")!;
    let lastDraw=-Infinity,lastWord="",lastWordAt=-Infinity,lastCaption:CaptionFrame|null=null;const origin=performance.now();const history:HudHistory={points:[]};
    const draw = (now=performance.now()) => {
      if(now-lastDraw<30){this.raf=requestAnimationFrame(draw);return;}lastDraw=now;
      ctx.setTransform(1,0,0,1,0,0);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.fillStyle = this.options.background??"#000";
      ctx.fillRect(0, 0, W, H);
      ctx.setTransform(safe.scale,0,0,safe.scale,safe.x,safe.y);
      const stats=this.options.stats?.();let mouth:MouthPlacement|null=null;
      const src = source();
      const sw = src?.width ?? 0, sh = src?.height ?? 0;
      if (src && sw > 0 && sh > 0 && (!this.options.stats||this.cleanSource===src)) {
        const area=layout.head,k=Math.min(area.w/sw,area.h/sh)*Math.max(.7,Math.min(1,this.options.headScale??.94))*(mouthMode?.84:1);
        const image={x:area.x+(area.w-sw*k)/2,y:area.y+(area.h-sh*k)/2,w:sw*k,h:sh*k};
        ctx.drawImage(src,image.x,image.y,image.w,image.h);
        if(mouthMode&&this.mouth){
          // Measure with the same font as the overlay. Reserve glow and a small margin.
          ctx.font=`700 ${48*layout.unit}px system-ui,"Microsoft YaHei",sans-serif`;
          const wordWidth=ctx.measureText(stats?.word??lastWord??"").width+12*layout.unit;
          mouth=mouthPlacement(area,image,this.mouth,layout.unit,wordWidth,this.options.mouthLift??28,this.options.mouthGap??16);
        }
      }
      if(stats?.word){lastWord=stats.word;lastWordAt=now;lastCaption=stats.caption??null;}else if(now-lastWordAt>350){lastWord="";lastCaption=null;}
      const clock=(now-origin)/1000;if(this.options.info)advanceHud(history,clock,stats?.f0??null);
      drawClipOverlay(ctx,W,H,layout,stats,lastWord,this.options.info===true,this.options.subtitles!==false&&!!this.options.stats,this.options.textEffect??"classic",clock,footer+inset,!!this.options.english,history,this.options.captionMode??"single",lastCaption,mouth);
      if(footer){ctx.fillStyle="#dce7e4";ctx.font=`500 ${24*scale}px system-ui, sans-serif`;ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(this.options.title||"华声 HuaVoice",W/2,H-inset-footer*(this.options.title&&this.options.watermark!==false?.63:.5),W*.92);
      if(this.options.watermark!==false&&this.options.title){ctx.fillStyle="#91a8a4";ctx.font=`${14*scale}px system-ui, sans-serif`;ctx.fillText("HuaVoice · Mandarin 1.0",W/2,H-inset-footer*.27);}}
      ctx.setTransform(1,0,0,1,0,0);
      (this.video[0] as CanvasCaptureMediaStreamTrack|undefined)?.requestFrame?.();
      this.raf = requestAnimationFrame(draw);
    };
    draw();
    this.video = this.frame.captureStream(30).getVideoTracks();
    (this.video[0] as CanvasCaptureMediaStreamTrack|undefined)?.requestFrame?.();
    const stream=new MediaStream([...this.video,...audio.getAudioTracks()]);
    // A browser's advertised codec support is not a guarantee that the encoder
    // will accept a particular resolution/track combination. Try each candidate.
    const order=preferWebM?[...TYPES.filter(t=>t.includes("webm")),...TYPES.filter(t=>t.includes("mp4"))]:TYPES;
    let failure:unknown;
    for(const type of order){
      if(!MediaRecorder.isTypeSupported(type))continue;
      try{
        const rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:videoBitrate(this.options.quality),audioBitsPerSecond:128_000});
        this.rec=rec;this.type=type;
        rec.ondataavailable=e=>{if(e.data.size)this.chunks.push(e.data);};
        rec.onstart=()=>this.started();
        rec.onerror=()=>{this.failed=true;this.startFailed(Error("视频编码器启动或录制失败"));};
        this.ended=new Promise(resolve=>{rec.onstop=()=>{this.startFailed(Error("视频录制已停止"));this.release();resolve();};});
        rec.start(500);
        return;
      }catch(e){failure=e;}
    }
    throw Error("没有可用的视频编码器："+String(failure??"不支持录制"));

  }

  get stopped(){return this.rec.state==="inactive";}

  /** Finish: the clip as a file named `name` (the extension is added); rejects if the recorder failed. */
  async stop(name: string): Promise<File> {
    cancelAnimationFrame(this.raf);
    // Freeze the composed frame and keep the clean renderer until the encoder stops.
    if (this.rec.state !== "inactive") this.rec.stop();
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{await Promise.race([this.ended,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error("Video recorder did not finalize")),12000);})]);}finally{clearTimeout(timer);this.release();}
    if (this.failed || !this.chunks.length) throw new Error("the recording failed");
    const type = (this.rec.mimeType||this.chunks[0].type||this.type).split(";")[0];
    return new File(this.chunks, `${name}.${type === "video/mp4" ? "mp4" : "webm"}`, { type });
  }

  /** Throw it away. */
  cancel(): void {
    try{if(this.rec&&this.rec.state!=="inactive")this.rec.stop();}catch{}
    this.release();
  }

  private release(): void {
    if (recording.owner === this) recording.owner = null;
    cancelAnimationFrame(this.raf);
    for (const t of this.video) t.stop();
  }
}
