import {surface} from "./surface.ts";
import type {Anatomy3D} from "../../ui/render/anatomy3d.ts";
export const createSkin=(h:Anatomy3D)=>surface(h,{color:0xc69484,opacity:.75,roughness:.85,metalness:0,cutaway:true,drawing:{inner:1,bone:1,outline:.8,shell:0,features:1.2}});
