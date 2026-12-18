import {surface} from "./surface.ts";
import type {Anatomy3D} from "../../ui/render/anatomy3d.ts";
import {V} from "../../ui/colors.ts";
export const createSkin=(h:Anatomy3D)=>surface(h,{color:0xd6a38d,opacity:.24,roughness:.84,metalness:0,coat:0,cutaway:true,palette:{[V.blue]:"#edc1a2",[V.blueMid]:"#c78b81",[V.blueDim]:"#755d58",[V.green]:"#f38c93",[V.pink]:"#ffaeac",[V.white]:"#fdf0d2"},drawing:{inner:1,bone:1,outline:.92,shell:.35,features:1,parts:{brain:.42,spine:.8,ears:.6}}});
