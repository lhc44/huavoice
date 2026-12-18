/**
 * A video of the head singing: the face screen's canvas copied each frame into a 9:16 frame (black
 * above and below, which the vector look already is) with the wordmark at the foot, and the voice
 * from the audio graph, through the browser's MediaRecorder. MP4 where the browser records it
 * (Safari, recent Chrome: what Instagram and TikTok take), else WebM. While a clip records, the
 * face screens leave out their measurements (`recording`), so what you see is what you get.
 */

export type TextEffect="classic"|"rainbow"|"neon"|"gold"|"white";
export interface ClipOptions {ratio?:"9:16"|"16:9"|"1:1";title?:string;watermark?:boolean;background?:string;subtitles?:boolean;textEffect?:TextEffect}
export const dimensions=(ratio:ClipOptions["ratio"])=>ratio==="16:9"?[1280,720]:ratio==="1:1"?[900,900]:[720,1280];
/** the band at the foot that holds the wordmark */
const FOOT = 150;
const TYPES = ["video/mp4;codecs=avc1.42001f,mp4a.40.2","video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];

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

  /**
   * Starts recording `source()`, read every frame (the face's canvas changes when 2D/3D is
   * toggled); throws (having let go of everything it took) if the browser can't.
   */
  constructor(source: () => HTMLCanvasElement | null, audio: MediaStream, readonly options:ClipOptions={}) {
    this.type = pickType()!;
    this.ready=new Promise((resolve,reject)=>{this.started=resolve;this.startFailed=reject;});
    void this.ready.catch(()=>{});
    recording.owner = this;
    try {
      this.begin(source, audio);
    } catch (e) {
      this.release();
      throw e;
    }
  }

  private begin(source: () => HTMLCanvasElement | null, audio: MediaStream): void {
    const [W,H]=dimensions(this.options.ratio);
    const footer=this.options.watermark===false&&!this.options.title?0:Math.min(FOOT,H*.16);
    this.frame.width = W;
    this.frame.height = H;
    const ctx = this.frame.getContext("2d")!;
    const draw = () => {
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.fillStyle = this.options.background??"#000";
      ctx.fillRect(0, 0, W, H);
      const src = source();
      const sw = src?.width ?? 0, sh = src?.height ?? 0;
      if (src && sw > 0 && sh > 0) {
        const k = Math.min(W / sw, (H - footer) / sh);
        ctx.drawImage(src, (W - sw * k) / 2, (H - footer - sh * k) / 2, sw * k, sh * k);
      }
      if(footer){ctx.fillStyle="#edf6ff";ctx.font="500 26px system-ui, sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(this.options.title||"华声 HuaVoice",W/2,H-footer*(this.options.title&&this.options.watermark!==false?.63:.5),W*.92);
      if(this.options.watermark!==false&&this.options.title){ctx.font="16px system-ui, sans-serif";ctx.fillText("HuaVoice · Mandarin 1.0",W/2,H-footer*.27);}}
      this.raf = requestAnimationFrame(draw);
    };
    draw();
    this.video = this.frame.captureStream(30).getVideoTracks();
    this.rec = new MediaRecorder(new MediaStream([...this.video, ...audio.getAudioTracks()]), { mimeType: this.type, videoBitsPerSecond: 5_000_000 });
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    // a recorder can also stop by itself (an encoder or resource failure): it lets go of the
    // capture and shows the measurements again then, not when the song ends
    this.rec.onstart=()=>this.started();
    this.rec.onerror = () => {this.failed = true;this.startFailed(Error("视频编码器启动或录制失败"));};
    this.ended = new Promise((resolve) => {
      this.rec.onstop = () => {
        this.startFailed(Error("视频录制已停止"));
        this.release();
        resolve();
      };
    });
    this.rec.start(500);
  }

  get stopped(){return this.rec.state==="inactive";}

  /** Finish: the clip as a file named `name` (the extension is added); rejects if the recorder failed. */
  async stop(name: string): Promise<File> {
    cancelAnimationFrame(this.raf);
    // the face screens show their measurements again now, not when the browser hands the file over
    if (recording.owner === this) recording.owner = null;
    if (this.rec.state !== "inactive") this.rec.stop();
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{await Promise.race([this.ended,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error("Video recorder did not finalize")),12000);})]);}finally{clearTimeout(timer);this.release();}
    if (this.failed || !this.chunks.length) throw new Error("the recording failed");
    const type = (this.rec.mimeType||this.chunks[0].type||this.type).split(";")[0];
    return new File(this.chunks, `${name}.${type === "video/mp4" ? "mp4" : "webm"}`, { type });
  }

  /** Throw it away. */
  cancel(): void {
    if (this.rec.state !== "inactive") this.rec.stop();
    this.release();
  }

  private release(): void {
    if (recording.owner === this) recording.owner = null;
    cancelAnimationFrame(this.raf);
    for (const t of this.video) t.stop();
  }
}
