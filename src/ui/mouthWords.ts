import {recording} from "../song/record.ts";
/**
 * Words at the mouth: the syllable being sung or the word being spoken, written just in front of
 * the lips as it sounds. When the next one starts, it shrinks, dims and flies up and away, so a
 * fast scat run leaves a short trail instead of a pile-up.
 */
import { hfont, label, LABEL_MIN, labelWidth, seg } from "./render/vector.ts";
import type { OverlayFn } from "./components/AnatomyView.tsx";
import type { FaceView } from "./render/anatomy.ts";

/** What is being said now. `key` changes with each new syllable or word (equal text may repeat). */
export interface MouthWord {
  key: unknown;
  text: string;
}

/** how long a word takes to fly off (s) */
const FADE = 0.45;

export interface Trail {
  entries: { word: MouthWord; left: number | null }[];
}

/**
 * The trail at `clock` given the word sounding now: a new key starts a new entry and sends the
 * last one off; the same key coming back while its entry is still flying off brings it back
 * (a brief gap in what is being said is not a new word).
 */
export function advanceTrail(t: Trail, word: MouthWord | null, clock: number): void {
  const e = t.entries;
  const top = e[e.length - 1];
  if (top && word && top.word.key === word.key) top.left = null;
  else {
    if (top && top.left === null) top.left = clock;
    if (word) e.push({ word, left: null });
  }
  while (e.length && (e.length > 8 || (e[0].left !== null && clock - e[0].left > FADE))) e.shift();
}

/**
 * An overlay writing `now()`'s word at the mouth in `color`; each call keeps its own trail.
 * `facing` is where the face looks on screen, fixed or sampled each frame: 1 writes to the right of the lips, −1 to the left (a
 * head turned to face left), so the word is always in the open space in front of the mouth.
 */
export function mouthWords(
  now: () => MouthWord | null,
  color: string,
  facing: 1 | -1 | ((view: FaceView, lips: { x: number; y: number }) => 1 | -1) = 1,
): OverlayFn {
  const t: Trail = { entries: [] };
  const trail = t.entries;
  let clock = 0;
  return (ctx, r, m, f, a, { w, h, dt }) => {
    clock += dt;
    advanceTrail(t, now(), clock);
    if (!trail.length) return;
    const lips = r.handles(m, f, a).find((h) => h.id === "lips");
    if (!lips) return;
    const side = typeof facing === "function" ? facing(r, lips.pos) : facing;
    const lx = r.X(lips.pos), ly = r.Y(lips.pos);
    const x0 = lx + side * r.pxPerCm * 1.2;
    const ahead = side > 0 ? w - x0 - 14 : x0 - 14;
    // no room in front of the mouth (a narrow screen the head fills): the words go under the chin,
    // below the neck, and fall away downwards
    const below = ahead < 60;
    const base = Math.max(26, Math.min(64, r.pxPerCm * 1.7));
    const by = Math.min(h - 14, ly + r.pxPerCm * 18);
    let newestUnder = below;
    for (const { word: wd, left } of trail) {
      const age = left === null ? 0 : clock - left;
      const u = Math.min(1, age / FADE);
      const text = wd.text.toUpperCase();
      ctx.font = hfont(base, "m");
      const wide = ctx.measureText(text).width * 1.08;
      // label() draws nothing under LABEL_MIN: a word that wouldn't fit in front of the mouth even
      // at that size goes under the chin, where the whole width is free
      const under = below || (wide * LABEL_MIN) / base > ahead;
      const room = under ? w - 16 : ahead;
      const size = (wide > room ? (base * room) / wide : base) * (1 - 0.55 * u);
      const alpha = left === null ? 1 : 0.75 * (1 - u) ** 1.5;
      const o = { size, color, weight: "m" as const, ls: 0.05, alpha, moving: left !== null };
      const effect=recording.owner?.options.textEffect??"classic";
      const draw=(x:number,y:number,align:CanvasTextAlign)=>{
        if(effect==="classic"){label(ctx,text,x,y,{...o,align:align as "left"|"right"|"center"});return;}
        ctx.save();const sz=Math.max(LABEL_MIN,size);ctx.font=`700 ${sz}px system-ui, "Microsoft YaHei", sans-serif`;ctx.textAlign=align;ctx.textBaseline="alphabetic";ctx.globalAlpha=alpha;ctx.globalCompositeOperation="source-over";
        const tw=ctx.measureText(text).width,xl=align==="center"?x-tw/2:align==="right"?x-tw:x;
        ctx.lineJoin="round";ctx.lineWidth=Math.max(2,sz*.09);ctx.strokeStyle="#080c16";ctx.strokeText(text,x,y);
        if(effect==="rainbow"){
          const grad=ctx.createLinearGradient(xl,y-sz,xl+Math.max(tw,sz),y);for(let k=0;k<=6;k++)grad.addColorStop(k/6,`hsl(${(k*60+clock*100)%360} 95% 70%)`);
          ctx.fillStyle=grad;ctx.shadowColor="#b388ff";ctx.shadowBlur=sz*.12;
        }else if(effect==="gold"){const grad=ctx.createLinearGradient(x,y-sz,x,y);grad.addColorStop(0,"#fff7cf");grad.addColorStop(.45,"#ffe59d");grad.addColorStop(.73,"#cc8c39");grad.addColorStop(1,"#fff2b4");ctx.fillStyle=grad;}
        else if(effect==="neon"){ctx.fillStyle="#f2fbff";ctx.shadowColor="#17dfff";ctx.shadowBlur=sz*.23;ctx.strokeStyle="#358eff";ctx.lineWidth=sz*.05;ctx.strokeText(text,x,y);}
        else ctx.fillStyle="#fff";
        ctx.fillText(text,x,y);ctx.restore();
      };
      if (left === null) newestUnder = under;
      if (under) {
        // centred by the width it is drawn at (the floor can make it wider than the size asked for)
        const half = labelWidth(ctx, text, o) / 2;
        draw(Math.min(w - 8 - half, Math.max(8 + half, lx)), by + age * 120,"center");
      } else draw(x0 + side * age * 240, ly + size * 0.36 - age * 200,side > 0 ? "left" : "right");
    }
    if (!newestUnder && trail[trail.length - 1].left === null) seg(ctx, lx + side * 10, ly, x0 - side * 10, ly, color, 1, { dash: [2, 5], alpha: 0.7 });
  };
}
