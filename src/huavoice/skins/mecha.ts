import {surface} from "./surface.ts";
import type {Anatomy3D} from "../../ui/render/anatomy3d.ts";
import {V} from "../../ui/colors.ts";
export const createSkin=(h:Anatomy3D)=>surface(h,{color:0x637e91,emissive:0x102439,opacity:.71,roughness:.39,metalness:.46,coat:.3,flat:true,palette:{[V.blue]:"#90cde5",[V.blueMid]:"#607e94",[V.blueDim]:"#3c5a70",[V.green]:"#93eed2",[V.pink]:"#e9b974",[V.white]:"#e4edf3"},drawing:{inner:.34,bone:.68,outline:.8,shell:.34,features:1.03,parts:{brain:.16,spine:.65,skull:.45,ears:.9,pop:1.05}}});
