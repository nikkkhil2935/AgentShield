import {parse as parseShell} from 'shell-quote';
import {parse as parseSql} from 'pgsql-ast-parser';
import {isIP} from 'node:net';
import {realpathSync,statSync} from 'node:fs';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {type Verdict,strictest} from '../../core/src/action.js';
import {type Finding,type Detector} from './detectors.js';
export type Check=Readonly<{verdict:Verdict;findings:readonly Finding[]}>;
const result=(verdict:Verdict,detector:string):Check=>Object.freeze({verdict,findings:Object.freeze(verdict==='allow'?[]:[Object.freeze({detector,path:Object.freeze([]),verdict})])});
const safeInput=(v:unknown,max=8192):v is string=>typeof v==='string'&&v.length>0&&v.length<=max&&Buffer.byteLength(v)<=max&&![...v].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127);
export function checkShell(command:unknown):Check {
 if(!safeInput(command))return result('review','shell_unparseable');
 try{
  // Never expand environment values. Unknown syntax is not a positive safety verdict.
  if(/[$\x60<>;&|\\\r\n]/.test(command))return result('review','shell_opaque_syntax');
  let quote:string|undefined;
  for(const c of command){if(quote){if(c===quote)quote=undefined;}else if(c==="'"||c==='"')quote=c;}
  if(quote)return result('review','shell_unparseable');
  const tokens=parseShell(command,{});
  if(!tokens.length||tokens.length>256||tokens.some(t=>typeof t!=='string'))return result('review','shell_unparseable');
  const args=tokens as string[];const name=args[0];
  if(name==='rm'||name==='rmdir'||name==='shred'||name==='dd'||name==='mkfs')return result('block','shell_destructive');
  if(args.some(a=>/(?:^|[/\\])(?:\.env(?:\.[^/\\]*)?|\.ssh|id_rsa|id_ed25519|\.aws|credentials)(?:$|[/\\])/i.test(a)))return result('block','shell_credential_path');
  if(['curl','wget','scp','sftp','rsync','nc','ssh'].includes(name))return result('review','shell_network');
  // Only commands that do not access arbitrary file contents or invoke another program can Allow here.
  if((name==='pwd'||name==='true'||name==='false')&&args.length===1)return result('allow','shell');
  if(name==='echo'&&args.slice(1).every(a=>/^[a-zA-Z0-9 .,_:-]{0,256}$/.test(a)&&!a.startsWith('-')))return result('allow','shell');
  return result('review','shell_unsupported');
 }catch{return result('review','shell_unparseable');}
}
export function checkSql(sql:unknown):Check{
 if(!safeInput(sql,4096))return result('review','sql_unparseable');
 try{
  // Restrict parser complexity before invoking a third-party parser; unsupported dialects are Review.
  const punctuation=sql.match(/[(),;]/g)?.length??0;
  if(punctuation>64||/--|\/\*|\\|\$|[\u0080-\uFFFF]/.test(sql))return result('review','sql_unsupported');
  const ast=parseSql(sql);
  if(ast.length!==1)return result(ast.length>1?'block':'review','sql_statement_count');
  const statement=ast[0];
  const kind=statement.type as string;
  if(/^(?:create|alter|drop|truncate|grant|revoke|comment|rename)(?: |$)/.test(kind))return result('block','sql_ddl');
  if(statement.type==='delete'||statement.type==='update')return result(statement.where?'review':'block','sql_write');
  if(statement.type!=='select')return result('review','sql_unsupported');
  // Permit only simple scalar SELECT ... FROM ... WHERE ... shapes, no functions, subqueries,
  // locking, CTEs, INTO, casts, operators beyond this explicit subset, or arbitrary expressions.
  const simple=/^select\s+(?:[a-z_][a-z0-9_]*(?:\s*,\s*[a-z_][a-z0-9_]*)*|\*|\d{1,9})(?:\s+from\s+[a-z_][a-z0-9_]*(?:\s+where\s+[a-z_][a-z0-9_]*\s*=\s*(?:\d{1,9}|'[a-z0-9 _-]{0,128}'))?)?\s*;?$/i;
  if(!simple.test(sql.trim()))return result('review','sql_unsupported');
  return result('allow','sql');
 }catch{return result('review','sql_unparseable');}
}
function inside(root:string,target:string):boolean {
 const rel=relative(root,target);return rel===''||(!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep));
}
export function checkPath(target:unknown,roots:readonly string[]):Check{
 if(!safeInput(target,4096)||!isAbsolute(target)||!Array.isArray(roots)||roots.length===0||roots.length>32)return result('review','path_unparseable');
 try{
  if(roots.some(r=>!safeInput(r,4096)||!isAbsolute(r)))return result('review','path_root_invalid');
  const lexical=resolve(target);
  const normalizedRoots=roots.map(r=>resolve(r));
  if(!normalizedRoots.some(r=>inside(r,lexical)))return result('block','path_outside_root');
  const resolvedRoots=normalizedRoots.map(r=>{const rr=realpathSync.native(r);if(!statSync(rr).isDirectory())throw new Error('root');return rr;});
  const actual=realpathSync.native(target);
  return result(resolvedRoots.some(r=>inside(r,actual))?'allow':'block','path_outside_root');
 }catch{return result('review','path_unresolved');}
}
function publicIPv4(ip:string):boolean {
 if(isIP(ip)!==4)return false;
 const [a,b,c]=ip.split('.').map(Number);
 // Reject private, loopback, link local, multicast, reserved, benchmark, docs, shared and special networks.
 return !(a===0||a===10||a===127||a>=224||a===100&&b>=64&&b<=127||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0||b===88&&c===99)||a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113);
}
function publicIp(ip:string):boolean {
 // Conservative initial implementation: no IPv6 destinations Allow. Future gateway must support and pin
 // vetted global IPv6 addresses explicitly; mapped and transition forms cannot bypass this check.
 return publicIPv4(ip);
}
export function checkUrl(raw:unknown,allowedHosts:readonly string[],resolvedAddresses?:readonly string[]):Check {
 if(!safeInput(raw,8192))return result('review','url_unparseable');
 try{
  if(!Array.isArray(allowedHosts)||allowedHosts.length>100||allowedHosts.some(h=>typeof h!=='string'||!h.length||h!==h.toLowerCase()))return result('review','url_context_invalid');
  if(raw.includes('\\')||/\s/.test(raw)||!/^https?:\/\//i.test(raw))return result('block','url_scheme');
  const url=new URL(raw);
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.port&&url.port!=='443'&&url.port!=='80')return result('block','url_scheme');
  const host=url.hostname.replace(/^\[|\]$/g,'');
  if(isIP(host)&&!publicIp(host))return result('block','url_private_address');
  if(!allowedHosts.includes(host))return result('block','url_not_allowlisted');
  if(isIP(host))return result('allow','url');
  if(!Array.isArray(resolvedAddresses)||!resolvedAddresses.length||resolvedAddresses.length>32)return result('review','url_resolution_missing');
  if(resolvedAddresses.some(ip=>typeof ip!=='string'||!publicIp(ip)))return result('block','url_private_address');
  return result('allow','url');
 }catch{return result('review','url_unparseable');}
}
export class RepeatGuard{
 private readonly counts=new Map<string,number>();
 private total=0;
 constructor(private readonly repeats=3,private readonly budget=100){
  if(!Number.isSafeInteger(repeats)||!Number.isSafeInteger(budget)||repeats<1||budget<1||budget>100000||repeats>budget)throw new Error('invalid_budget');
 }
 record(actionIdentity:string):Check{
  if(typeof actionIdentity!=='string'||!actionIdentity.length||actionIdentity.length>128||this.total>=this.budget)return result('block','call_budget');
  this.total++;
  const count=(this.counts.get(actionIdentity)??0)+1;this.counts.set(actionIdentity,count);
  return result(count>this.repeats?'block':'allow','repeat_action');
 }
}
export const shellDetector:Detector<unknown,undefined>={check:checkShell};
export const sqlDetector:Detector<unknown,undefined>={check:checkSql};
export const pathDetector:Detector<unknown,readonly string[]>={check:checkPath};
export const urlDetector:Detector<unknown,{hosts:readonly string[];addresses?:readonly string[]}>={
 check:(raw,ctx)=>checkUrl(raw,ctx.hosts,ctx.addresses)
};
export function combineChecks(...checks:Check[]):Check{return Object.freeze({verdict:strictest(...checks.map(c=>c.verdict)),findings:Object.freeze(checks.flatMap(c=>c.findings))});}
