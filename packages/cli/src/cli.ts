import {readFileSync,writeFileSync,statSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {z} from 'zod';
import {loadPolicy,evaluate} from '../../policy/src/policy.js';
import {snapshotJson,verdictSchema} from '../../core/src/action.js';

const starters=['coding-agent','support-agent','data-analyst'] as const;
type Io={out:(text:string)=>void;err:(text:string)=>void};
const invalid=():never=>{throw new Error('invalid_json');};
// Validate JSON grammar first, then scan every object key before returning parsed data.
export function parseJsonStrict(source:string):unknown {
 if(Buffer.byteLength(source)>262144)return invalid();
 let parsed:unknown;
 try{parsed=JSON.parse(source)}catch{return invalid()}
 let i=0;
 const whitespace=()=>{while(i<source.length&&/\s/.test(source[i]))i++;};
 function str():string {
  whitespace();const start=i++;
  while(i<source.length){const c=source[i++];if(c==='\\'){i++;continue;}if(c==='"')return JSON.parse(source.slice(start,i)) as string;}
  return invalid();
 }
 function value(depth:number):void {
  if(depth>32)return invalid();whitespace();const c=source[i];
  if(c==='{'){
   i++;whitespace();const seen=new Set<string>();
   if(source[i]==='}'){i++;return;}
   while(i<source.length){const k=str();if(seen.has(k))return invalid();seen.add(k);whitespace();i++;value(depth+1);whitespace();if(source[i++]==='}')return;}
   return invalid();
  }
  if(c==='['){
   i++;whitespace();if(source[i]===']'){i++;return;}
   while(i<source.length){value(depth+1);whitespace();if(source[i++]===']')return;}
   return invalid();
  }
  if(c==='"'){str();return;}
  while(i<source.length&&!/[\s,}\]]/.test(source[i]))i++;
 }
 value(0);whitespace();if(i!==source.length)return invalid();
 return snapshotJson(parsed,262144);
}
function readBounded(path:string):string{
 const stat=statSync(path);if(!stat.isFile()||stat.size>262144)throw new Error('invalid_file');
 const text=readFileSync(path,'utf8');if(Buffer.byteLength(text)>262144)throw new Error('invalid_file');
 return text;
}
const fixtureSchema=z.array(z.strictObject({id:z.string().min(1).max(128).regex(/^[A-Za-z0-9_.:-]+$/),action:z.unknown(),context:z.unknown(),expected:verdictSchema})).min(1).max(1000);
export function runCli(args:string[],io:Io={out:console.log,err:console.error}):number{
 const [command,...rest]=args;
 try{
  if(command==='init'&&rest.length<=2){
   const starter=rest[0]??'coding-agent';if(!starters.some(s=>s===starter))return 2;
   const content=readFileSync(new URL('../../../examples/policies/'+starter+'.yaml',import.meta.url),'utf8');
   loadPolicy(content);writeFileSync(rest[1]??'shield.yaml',content,{flag:'wx',mode:0o600});io.out('Policy initialized');return 0;
  }
  if(command==='validate'&&rest.length<=1){
   const text=readBounded(rest[0]??'shield.yaml');try{loadPolicy(text)}catch{io.err('Invalid policy');return 1;}
   io.out('Policy valid');return 0;
  }
  if(command==='test'&&(rest.length===1||rest.length===2)){
   const policy=loadPolicy(readBounded(rest[1]??'shield.yaml'));
   const raw=parseJsonStrict(readBounded(rest[0]));const cases=fixtureSchema.parse(raw);
   let failures=0;const ids=new Set<string>();
   for(const f of cases){
    if(ids.has(f.id)||!Object.hasOwn(f,'action')||!Object.hasOwn(f,'context'))throw new Error('invalid_fixture');
    ids.add(f.id);
    const result=evaluate(policy,f.action,f.context);
    const pass=result.verdict===f.expected;if(!pass)failures++;
    io.out(JSON.stringify({case:ids.size,pass,verdict:result.verdict,expected:f.expected}));
   }
   io.out(JSON.stringify({count:cases.length,failures}));return failures?1:0;
  }
  if(command==='explain'&&(rest.length===2||rest.length===3)){
   const policy=loadPolicy(readBounded(rest[2]??'shield.yaml'));
   const result=evaluate(policy,parseJsonStrict(readBounded(rest[0])),parseJsonStrict(readBounded(rest[1])));
   io.out(JSON.stringify(result));return result.actionHash===null?1:0;
  }
  io.err('Usage: shield init [starter] [path] | validate [policy] | test <fixtures.json> [policy] | explain <action.json> <context.json> [policy]');return 2;
 }catch(error){
  // Never emit arbitrary input, parser diagnostics, filesystem paths or error text.
  if(error instanceof Error&&['invalid_json','invalid_policy','invalid_fixture'].includes(error.message)){io.err('Invalid input');return 1;}
  if(error instanceof z.ZodError){io.err('Invalid input');return 1;}
  io.err('Command failed');return 2;
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)process.exitCode=runCli(process.argv.slice(2));
