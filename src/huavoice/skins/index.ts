import {create} from "zustand";
export type SkinId="classic"|"hologram"|"medical"|"ceramic"|"mecha";
export const skins:{value:SkinId;label:string}[]=[{value:"classic",label:"Classic wireframe"},{value:"hologram",label:"Hologram"},{value:"medical",label:"Medical cutaway"},{value:"ceramic",label:"Porcelain"},{value:"mecha",label:"Mechanical"}];
export const useSkin=create<{id:SkinId;set:(id:SkinId)=>void}>(set=>({id:"classic",set:id=>set({id})}));
export const loaders={hologram:()=>import("./hologram.ts"),medical:()=>import("./medical.ts"),ceramic:()=>import("./ceramic.ts"),mecha:()=>import("./mecha.ts")};
