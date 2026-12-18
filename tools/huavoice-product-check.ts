/** Product regression without WebGL or a browser encoder. Real WASM, real THREE meshes. */
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {initChimera,call,chimeraModule} from "../src/wasm/chimera.ts";
import {renderWav} from "../src/huavoice/offlineRender.ts";
import {speechSource} from "../src/huavoice/natural.ts";
import {mandarinProsody} from "../src/huavoice/prosody.ts";
import {refineRetroflex} from "../src/huavoice/retroflex.ts";
import {refinePrecision} from "../src/huavoice/precision.ts";
import type {Phrase,Plan} from "../src/wasm/types.ts";
import {loaders} from "../src/huavoice/skins/index.ts";
import * as THREE from "three";
await initChimera(readFileSync("src/wasm/chimera.wasm"));
call("zhLoad",{text:gunzipSync(readFileSync("public/data/mandarin.txt.gz")).toString()});
const {VoiceModel}=await import("../src/ui/analysis.ts"),{Anatomy3D,REST_ARTIC}=await import("../src/ui/render/anatomy3d.ts"),{NEUTRAL,DEFAULT_SOURCE}=await import("../src/wasm/engine.ts");
let meshes=0;
for(const [voice,female,child] of [["male",0,0],["female",1,0],["child",0,1]] as const){
 const model=new VoiceModel({female,child},48000),head=new Anatomy3D();
 for(const id of Object.keys(loaders) as (keyof typeof loaders)[]){
  const before=head.headGroup.children.length,lights=head.scene.children.length;
  const skin=(await loaders[id]()).createSkin(head);skin.update(model,{...REST_ARTIC});
  const group=head.headGroup.children.at(-1)!;const mesh=group.children.find(x=>x instanceof THREE.Mesh) as THREE.Mesh;
  if(!mesh||!mesh.geometry.index?.count)throw Error(id+": no mesh");
  const positions=mesh.geometry.attributes.position.array,rest=Array.from(positions);
  skin.update(model,{...NEUTRAL,jaw:1.3,lipAp:1.3,lipWidth:.5});
  const after=mesh.geometry.attributes.position.array;
  if(Array.from(after).some(v=>!Number.isFinite(v))||!Array.from(after).some((v,i)=>Math.abs(v-rest[i])>.01))throw Error(id+": invalid or unmoving mesh");
  skin.dispose();if(head.headGroup.children.length!==before||head.scene.children.length!==lights)throw Error(id+": leaked scene objects");
  console.log(voice,id,after.length/3,"vertices",mesh.geometry.index.count/3,"triangles");meshes++;
 }
 head.dispose();model.dispose();
}
const body={female:1,child:0},f0=205;
const phrases=mandarinProsody(call<Phrase[]>("speakPhrases",{text:"你好，华声。",lang:"en",forceMandarin:true}),"v8");
const plan=refinePrecision(refineRetroflex(call<Plan>("planPhrases",{phrases,options:{body,f0,rate:1,t0:0,mandarinVowels:true,mandarinPrecision:true}})));
const wav=renderWav({module:chimeraModule(),plan,body,source:{...DEFAULT_SOURCE,f0,...speechSource(body)},artic:{...NEUTRAL},tipFree:true,volume:.8,vibrato:0,sampleRate:32000});
const v=new DataView(wav),a=new Int16Array(wav,44);let peak=0;for(const x of a)peak=Math.max(peak,Math.abs(x));
if(v.getUint32(24,true)!==32000||v.getUint32(40,true)!==a.length*2||peak<100)throw Error("WAV invalid");
console.log(JSON.stringify({meshCases:meshes,wavBytes:wav.byteLength,seconds:a.length/32000,peak}));
