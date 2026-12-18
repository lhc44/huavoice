import {surface} from "./surface.ts";
import type {Anatomy3D} from "../../ui/render/anatomy3d.ts";
import {V} from "../../ui/colors.ts";
export const createSkin=(h:Anatomy3D)=>surface(h,{color:0xd6c9b5,opacity:.89,roughness:.27,metalness:.03,coat:.65,palette:{[V.blue]:"#d9c8a8",[V.blueMid]:"#a58d74",[V.blueDim]:"#685c53",[V.green]:"#c3a38c",[V.pink]:"#c48e77",[V.white]:"#fff1d9"},drawing:{inner:.08,bone:.12,outline:.45,shell:0,features:.7,parts:{brain:0,spine:0,skull:.08,ears:.35,pop:.85}}});
