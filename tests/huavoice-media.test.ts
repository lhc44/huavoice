import {test,expect} from "bun:test";
import {encodeWav} from "../src/huavoice/media.ts";
import {promptFor,EXAMPLES,validateHVF} from "../src/huavoice/hvf.mjs";
import {translate,canvasText,useLocale} from "../src/huavoice/i18n.ts";
test("PCM WAV selection has exact frame count and interleaved samples",async()=>{
 const channels=[new Float32Array([0,.25,.5,-1]),new Float32Array([0,-.25,-.5,1])];
 const audio={sampleRate:4,length:4,numberOfChannels:2,duration:1,getChannelData:(i:number)=>channels[i]} as AudioBuffer;
 const blob=encodeWav(audio,.25,.75),v=new DataView(await blob.arrayBuffer());
 expect(blob.type).toBe("audio/wav");expect(v.getUint16(22,true)).toBe(2);expect(v.getUint32(24,true)).toBe(4);expect(v.getUint32(40,true)).toBe(8);
 expect(v.getInt16(44,true)).toBe(8192);expect(v.getInt16(46,true)).toBe(-8192);expect(v.getInt16(48,true)).toBe(16384);expect(v.getInt16(50,true)).toBe(-16384);
 expect(()=>encodeWav(audio,.5,.5)).toThrow();
});
test("all five creation prompts retain the valid HVF example and limits",()=>{
 for(const [mode,task] of [["speech","transcribe"],["speech","creative"],["sing","extract"],["sing","score"],["sing","compose"]] as const){
  const p=promptFor(mode,task);expect(p).toContain(JSON.stringify(EXAMPLES[mode],null,2));expect(p).toContain("zh-CN");expect(validateHVF(EXAMPLES[mode]).mode).toBe(mode);
 }
 expect(promptFor("sing","compose")).not.toBe(promptFor("sing","score"));
});
test("character skin and core chart labels localized",()=>{
 expect(translate("Classic wireframe","zh")).toBe("经典线框");expect(translate("Porcelain","zh")).toBe("白瓷雕塑");
 expect(translate("经典线框","en")).toBe("Classic wireframe");
 expect(canvasText("GLOTTIS")).toBe("声门");
});
