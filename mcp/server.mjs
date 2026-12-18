// Local stdio MCP server; stdout is reserved for JSON-RPC.
import readline from "node:readline";
import {mkdir,writeFile} from "node:fs/promises";
import {randomUUID} from "node:crypto";
import {resolve,join} from "node:path";
import {validateHVF,EXAMPLES,promptFor} from "../src/huavoice/hvf.mjs";
const dir=resolve(process.env.HUAVOICE_PROJECT_DIR||"out/hvf");
const tool=(name,description,properties={},required=[])=>({name,description,inputSchema:{type:"object",properties,required,additionalProperties:false}});
const list=[tool("get_capabilities","获取华声当前导入能力"),tool("get_import_schema","获取 HVF 示例及提示词",{mode:{type:"string",enum:["speech","sing"]}},["mode"]),tool("validate_project","校验 HVF 数据",{project:{type:"object"}},["project"]),tool("import_project","校验并保存为 HVF 文件；不自动控制浏览器",{project:{type:"object"}},["project"])];
async function call(name,args){
 if(name==="get_capabilities")return {format:"HVF 1.0",modes:["speech","sing"],browserPlayback:false,notes:"本地文件导入；中文朗读调校中"};
 if(name==="get_import_schema"){if(!["speech","sing"].includes(args.mode))throw Error("invalid mode");return {example:EXAMPLES[args.mode],prompt:promptFor(args.mode)};}
 if(name==="validate_project")return {valid:true,project:validateHVF(args.project)};
 if(name==="import_project"){const p=validateHVF(args.project);await mkdir(dir,{recursive:true});const file=join(dir,randomUUID()+".hvf");await writeFile(file,JSON.stringify(p,null,2),{flag:"wx",mode:0o600});return {file,project:p};}
 throw Error("Unknown tool");
}
const rl=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
const send=x=>process.stdout.write(JSON.stringify(x)+"\n");
for await(const line of rl){
 let r;try{r=JSON.parse(line);}catch{send({jsonrpc:"2.0",id:null,error:{code:-32700,message:"Parse error"}});continue;}
 if(!r||r.id===undefined)continue;
 try{
 let result;
 if(r.method==="initialize")result={protocolVersion:["2024-11-05","2025-03-26","2025-06-18","2025-11-25"].includes(r.params?.protocolVersion)?r.params.protocolVersion:"2025-03-26",capabilities:{tools:{}},serverInfo:{name:"huavoice-mcp",version:"0.1.0"}};
 else if(r.method==="ping")result={};
 else if(r.method==="tools/list")result={tools:list};
 else if(r.method==="tools/call"){try{const x=await call(r.params.name,r.params.arguments??{});result={content:[{type:"text",text:JSON.stringify(x,null,2)}]};}catch(e){result={isError:true,content:[{type:"text",text:String(e)}]};}}
 else {send({jsonrpc:"2.0",id:r.id,error:{code:-32601,message:"Method not found"}});continue;}
 send({jsonrpc:"2.0",id:r.id,result});
 }catch(e){send({jsonrpc:"2.0",id:r.id,error:{code:-32603,message:String(e)}});}
}

