import {surface} from "./surface.ts";
import type {Anatomy3D} from "../../ui/render/anatomy3d.ts";
export const createSkin=(h:Anatomy3D)=>surface(h,{color:0x4f9ee9,emissive:0x6945ff,opacity:.22,roughness:.35,metalness:.15,drawing:{inner:1,bone:.8,outline:1,shell:.55,features:1.5}});
