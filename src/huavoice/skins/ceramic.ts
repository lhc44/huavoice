import {surface} from "./surface.ts";
import type {Anatomy3D} from "../../ui/render/anatomy3d.ts";
export const createSkin=(h:Anatomy3D)=>surface(h,{color:0xf7eee2,opacity:1,roughness:.34,metalness:.05,drawing:{inner:.22,bone:.3,outline:.35,shell:0,features:1.1}});
