import {snapshotJson,strictest,type Json,type Verdict} from '../../core/src/action.js';
import {scanArguments,type ScanOptions,type ScanResult,type Finding} from './detectors.js';
import {checkShell,checkSql,checkPath,checkUrl,RepeatGuard,type Check} from './parsers.js';
type ArgumentPath=readonly (string|number)[];
type Route={kind:'shell'|'sql';path:ArgumentPath}|{kind:'path';path:ArgumentPath;roots:readonly string[]}|{kind:'url';path:ArgumentPath;hosts:readonly string[];addresses?:readonly string[]};
export type DetectorContext=ScanOptions&{routes:readonly Route[];repeat?:{guard:RepeatGuard;identity:string}};
function lookup(root:Json,path:ArgumentPath):{value:Json|undefined;indices:number[]}{
 let value:Json|undefined=root;const indices:number[]=[];
 for(const segment of path){
  if(value===null||typeof value!=='object')return {value:undefined,indices};
  const key=String(segment);const keys=Object.keys(value);const index=keys.indexOf(key);
  if(index===-1)return {value:undefined,indices};
  indices.push(index);value=(value as Record<string,Json>)[key];
 }
 return {value,indices};
}
export function inspectAction(upstream:Verdict,args:unknown,context:DetectorContext):ScanResult{
 try{
  if(!['allow','review','block'].includes(upstream)||!Array.isArray(context.routes)||context.routes.length>64)throw new Error('invalid_context');
  const snapshot=snapshotJson(args,131072);const content=scanArguments(snapshot,context);
  if(content.findings.some(f=>f.detector==='scan_incomplete'))return content;
  let verdict=strictest(upstream,content.verdict);const findings:Finding[]=[...content.findings];
  for(const route of context.routes){
   if(!Array.isArray(route.path)||route.path.length>32||route.path.some((s:unknown)=>typeof s!=='string'&&typeof s!=='number'))throw new Error('invalid_route');
   const {value,indices}=lookup(snapshot,route.path);let checked:Check;
   switch(route.kind){
    case 'shell':checked=checkShell(value);break;
    case 'sql':checked=checkSql(value);break;
    case 'path':checked=checkPath(value,route.roots);break;
    case 'url':checked=checkUrl(value,route.hosts,route.addresses);break;
    default:throw new Error('invalid_route');
   }
   verdict=strictest(verdict,checked.verdict);
   for(const f of checked.findings)findings.push(Object.freeze({...f,path:Object.freeze(indices)}));
  }
  if(context.repeat){const repeat=context.repeat.guard.record(context.repeat.identity);verdict=strictest(verdict,repeat.verdict);findings.push(...repeat.findings);}
  return Object.freeze({verdict,findings:Object.freeze(findings),redacted:content.redacted});
 }catch{return Object.freeze({verdict:'block',findings:Object.freeze([{detector:'pipeline_incomplete',path:Object.freeze([]),verdict:'block' as const}]),redacted:'[UNSCANNED_1]'});}
}
