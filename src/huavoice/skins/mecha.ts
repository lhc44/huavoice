import {surface} from "./surface.ts";
import type {Anatomy3D} from "../../ui/render/anatomy3d.ts";
export const createSkin=(h:Anatomy3D)=>surface(h,{color:0x71879b,emissive:0x103858,opacity:1,roughness:.36,metalness:.78,flat:true,drawing:{inner:.45,bone:.65,outline:.55,shell:.24,features:1.5}});
