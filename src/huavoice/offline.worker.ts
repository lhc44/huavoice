import {renderWav,type OfflineRequest} from "./offlineRender.ts";
self.onmessage=(e:MessageEvent<OfflineRequest>)=>{
 try{const wav=renderWav(e.data,progress=>self.postMessage({progress}));self.postMessage({wav}, {transfer:[wav]});}
 catch(err){self.postMessage({error:String(err)});}
};
