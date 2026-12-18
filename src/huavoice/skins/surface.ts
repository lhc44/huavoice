import * as THREE from "three";
import type {Anatomy3D,HeadDrawing} from "../../ui/render/anatomy3d.ts";
import type {VoiceModel} from "../../ui/analysis.ts";
import type {HumanArtic} from "../../wasm/types.ts";
export interface SkinStyle {color:number;emissive?:number;opacity:number;roughness:number;metalness:number;flat?:boolean;cutaway?:boolean;wire?:boolean;palette?:Readonly<Record<string,string>>;coat?:number;drawing:Partial<HeadDrawing>}
export interface LiveSkin {update(model:VoiceModel,a:HumanArtic):void;dispose():void;drawing:Partial<HeadDrawing>;palette?:Readonly<Record<string,string>>}
export function surface(head:Anatomy3D,style:SkinStyle):LiveSkin{
 const group=new THREE.Group();head.headGroup.add(group);
 const mat=new THREE.MeshPhysicalMaterial({clearcoat:style.coat??.15,clearcoatRoughness:.35,color:style.color,emissive:style.emissive??0,emissiveIntensity:.22,roughness:style.roughness,metalness:style.metalness,flatShading:style.flat??false,opacity:style.opacity,transparent:style.opacity<1,depthWrite:style.opacity>=1,side:THREE.DoubleSide,wireframe:style.wire??false});
 const ambient=new THREE.HemisphereLight(0xf5f8ff,0x63748a,1.3),key=new THREE.DirectionalLight(0xfff4df,2.6),rim=new THREE.DirectionalLight(0xa1caff,2.2);
 key.position.set(17,23,22);rim.position.set(-16,16,-12);head.scene.add(ambient,key,rim);
 let model:VoiceModel|null=null,mesh:THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>|null=null;
 let rest=new Float32Array(0),jaw=new Float32Array(0),cheek=new Float32Array(0),pos=new Float32Array(0);
 let seams:{i:number;upper:boolean;t:number;z:number;weight:number}[]=[];
 function rebuild(m:VoiceModel){
  if(mesh){group.remove(mesh);mesh.geometry.dispose();}
  const shape=head.headShape(m),lip=head.lipBox(m);
  const rings=style.flat?40:70,cols=style.flat?52:80;
  const mid=(lip.top+lip.bottom)/2;
  const low=Array.from({length:rings+1},(_,i)=>shape.y0+(shape.y1-shape.y0)*i/rings).filter(y=>y<lip.bottom-.02||y>lip.top+.02);
  // Use explicit rows spanning the entire articulated lip patch, instead of
  // stretching a single generic face ring directly onto the lips.
  const rows=[lip.bottom,lip.bottom+(mid-lip.bottom)*.5,mid,mid,mid+(lip.top-mid)*.5,lip.top];
  const ys=[...low.filter(y=>y<lip.bottom),...rows,...low.filter(y=>y>lip.top)];
  const first=ys.findIndex(y=>y===lip.bottom),row=first+2,n=ys.length;
  rest=new Float32Array(n*(cols+1)*3);jaw=new Float32Array(n*(cols+1));cheek=new Float32Array(jaw.length);pos=new Float32Array(rest.length);seams=[];
  const indices:number[]=[];
  for(let j=0;j<n;j++)for(let c=0;c<=cols;c++){
   const ang=-Math.PI+2*Math.PI*c/cols,y=ys[j],i=j*(cols+1)+c;
   const p=head.skinAt(m,y,ang)??head.skinAt(m,Math.min(shape.y1-.01,Math.max(shape.y0+.01,y)),ang);
   if(!p)continue;
   rest.set([p.x,y,p.z],i*3);const w=head.skinWeights(m,p.x,y);jaw[i]=w.jaw;cheek[i]=w.cheek;
   if(j>=first&&j<=first+5&&Math.abs(ang)<Math.PI/2&&Math.abs(p.z)<=lip.half){
    const upper=j>row,t=upper?(j-row-1)/2:(row-j)/2;
    const z=Math.max(-lip.half,Math.min(lip.half,p.z));
    const edge=Math.abs(z)/lip.half,weight=edge<.85?1:Math.max(0,(1-edge)/.15);
    seams.push({i,upper,t,z,weight});
   }
   if(j===n-1||c===cols)continue;
   const next=i+cols+1;
   const mouth=j===row&&Math.abs(ang)<Math.PI/2&&Math.abs(p.z)<lip.half;
   const cut=style.cutaway&&ang>=0&&ang<Math.PI;
   if(!mouth&&!cut)indices.push(i,next,i+1,i+1,next,next+1);
  }
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));g.setIndex(indices);mesh=new THREE.Mesh(g,mat);mesh.frustumCulled=false;group.add(mesh);
 }
 return {drawing:style.drawing,palette:style.palette,update(m,a){
  if(model!==m){model=m;rebuild(m);}
  if(!mesh)return;
  head.skinNow(m,a,rest,jaw,cheek,pos);
  const lips=head.skinLipPatch(m,a);
  for(const s of seams){const q=lips.pt(s.upper,s.t,s.z);for(let k=0;k<3;k++)pos[s.i*3+k]+=(q[k]-pos[s.i*3+k])*s.weight;}
  mesh.geometry.attributes.position.needsUpdate=true;mesh.geometry.computeVertexNormals();
 },dispose(){if(mesh)mesh.geometry.dispose();mat.dispose();head.headGroup.remove(group);head.scene.remove(ambient,key,rim);}};
}
