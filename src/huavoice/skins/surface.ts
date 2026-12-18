import * as THREE from "three";
import type {Anatomy3D,HeadDrawing} from "../../ui/render/anatomy3d.ts";
import type {VoiceModel} from "../../ui/analysis.ts";
import type {HumanArtic} from "../../wasm/types.ts";
export interface SkinStyle {color:number;emissive?:number;opacity:number;roughness:number;metalness:number;flat?:boolean;cutaway?:boolean;wire?:boolean;drawing:Partial<HeadDrawing>}
export interface LiveSkin {update(model:VoiceModel,a:HumanArtic):void;dispose():void;drawing:Partial<HeadDrawing>}
export function surface(head:Anatomy3D,style:SkinStyle):LiveSkin{
 const group=new THREE.Group();head.headGroup.add(group);
 const mat=new THREE.MeshStandardMaterial({color:style.color,emissive:style.emissive??0,emissiveIntensity:.22,roughness:style.roughness,metalness:style.metalness,flatShading:style.flat??false,opacity:style.opacity,transparent:style.opacity<1,depthWrite:style.opacity>=1,side:THREE.DoubleSide,wireframe:style.wire??false});
 const ambient=new THREE.HemisphereLight(0xe5f4ff,0x43536a,2.0),key=new THREE.DirectionalLight(0xffffff,3.3),rim=new THREE.DirectionalLight(0x7fb7ff,2);
 key.position.set(12,24,15);rim.position.set(-15,8,-12);head.scene.add(ambient,key,rim);
 let model:VoiceModel|null=null,mesh:THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>|null=null;
 let rest=new Float32Array(0),jaw=new Float32Array(0),cheek=new Float32Array(0),pos=new Float32Array(0);
 let seams:{i:number;upper:boolean;f:number}[]=[];
 function rebuild(m:VoiceModel){
  if(mesh){group.remove(mesh);mesh.geometry.dispose();}
  const shape=head.headShape(m),lip=head.lipBox(m);
  const rings=style.flat?30:54,cols=style.flat?38:64;
  const ys=Array.from({length:rings+1},(_,i)=>shape.y0+(shape.y1-shape.y0)*i/rings);
  const mid=(lip.top+lip.bottom)/2;let row=ys.findIndex(y=>y>=mid);row=Math.max(1,Math.min(rings-1,row));ys[row]=mid;
  // Duplicate the mouth row: the two seam edges follow the engine's actual lip opening.
  ys.splice(row+1,0,mid);const n=ys.length;
  rest=new Float32Array(n*(cols+1)*3);jaw=new Float32Array(n*(cols+1));cheek=new Float32Array(jaw.length);pos=new Float32Array(rest.length);seams=[];
  const indices:number[]=[];
  for(let j=0;j<n;j++)for(let c=0;c<=cols;c++){
   const ang=-Math.PI+2*Math.PI*c/cols,y=ys[j],i=j*(cols+1)+c;
   const p=head.skinAt(m,y,ang)??head.skinAt(m,Math.min(shape.y1-.01,Math.max(shape.y0+.01,y)),ang);
   if(!p)continue;
   rest.set([p.x,y,p.z],i*3);const w=head.skinWeights(m,p.x,y);jaw[i]=w.jaw;cheek[i]=w.cheek;
   if((j===row||j===row+1)&&Math.abs(ang)<Math.PI/2&&Math.abs(p.z)<=lip.half*1.08)seams.push({i,upper:j===row+1,f:Math.max(0,Math.min(1,(p.z/lip.half+1)/2))});
   if(j===n-1||c===cols)continue;
   const next=i+cols+1;
   const mouth=j===row&&Math.abs(ang)<Math.PI/2&&Math.abs(p.z)<lip.half*1.08;
   const cut=style.cutaway&&ang>0&&ang<Math.PI;
   if(!mouth&&!cut)indices.push(i,next,i+1,i+1,next,next+1);
  }
  const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));g.setIndex(indices);mesh=new THREE.Mesh(g,mat);mesh.frustumCulled=false;group.add(mesh);
 }
 return {drawing:style.drawing,update(m,a){
  if(model!==m){model=m;rebuild(m);}
  if(!mesh)return;
  head.skinNow(m,a,rest,jaw,cheek,pos);
  const lips=head.lipEdges(m,a,32);
  for(const s of seams){const edge=s.upper?lips.upper:lips.lower,t=s.f*32,j=Math.min(31,Math.floor(t)),f=t-j;for(let k=0;k<3;k++)pos[s.i*3+k]=edge[j*3+k]*(1-f)+edge[(j+1)*3+k]*f;}
  mesh.geometry.attributes.position.needsUpdate=true;mesh.geometry.computeVertexNormals();
 },dispose(){if(mesh)mesh.geometry.dispose();mat.dispose();head.headGroup.remove(group);head.scene.remove(ambient,key,rim);}};
}
