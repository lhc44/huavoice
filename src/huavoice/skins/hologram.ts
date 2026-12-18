import {surface} from "./surface.ts";
import type {Anatomy3D} from "../../ui/render/anatomy3d.ts";
import {V} from "../../ui/colors.ts";
export const createSkin=(h:Anatomy3D)=>surface(h,{color:0x286bb0,emissive:0x285fc0,opacity:.115,roughness:.3,metalness:.12,coat:.4,palette:{[V.blue]:"#55e5ff",[V.blueMid]:"#6a9cff",[V.blueDim]:"#504dba",[V.green]:"#74ffe1",[V.pink]:"#f7a3ff",[V.white]:"#e9efff"},drawing:{inner:1,bone:.78,outline:1.05,shell:.84,features:1.2,parts:{brain:.45,spine:.65,ears:.8,pop:1.05}}});
