import { randomBytes } from 'node:crypto';
import { TextDecoder } from 'node:util';
import { snapshotJson,strictest,type Json,type Verdict } from '../../core/src/action.js';

export type Finding=Readonly<{detector:string;path:readonly number[];verdict:Verdict}>;
export type ScanResult=Readonly<{verdict:Verdict;findings:readonly Finding[];redacted:Json}>;
export type ScanOptions=Readonly<{leaving:boolean;canaries?:readonly string[]}>;
export interface Detector<T,C> {check(input:T,context:C):{verdict:Verdict;findings:readonly Finding[]}}
const hidden=/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u{E0000}-\u{E007F}]/u;
const hiddenAll=/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u{E0000}-\u{E007F}]/gu;
const confusables:Record<string,string>={'а':'a','е':'e','о':'o','р':'p','с':'c','х':'x','у':'y','і':'i','А':'A','Е':'E','О':'O','Р':'P','С':'C','Х':'X','І':'I'};
const normalize=(s:string)=>s.normalize('NFKC').replace(hiddenAll,'').replace(/[аеорсхуіАЕОРСХІ]/g,c=>confusables[c]);
const d=[[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const p=[[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
export function validAadhaar(s:string):boolean {
 if(!/^[2-9]\d{11}$/.test(s))return false;
 let c=0;for(let i=0;i<s.length;i++)c=d[c][p[i%8][Number(s[s.length-1-i])]];
 return c===0;
}
export function validCard(s:string):boolean {
 if(!/^\d{13,19}$/.test(s)||/^(\d)\1+$/.test(s))return false;
 let total=0;for(let i=s.length-1,j=0;i>=0;i--,j++){let n=Number(s[i]);if(j%2){n*=2;if(n>9)n-=9;}total+=n;}return total%10===0;
}
function entropy(s:string):number {
 const counts=new Map<string,number>();for(const c of s)counts.set(c,(counts.get(c)??0)+1);
 let h=0;for(const n of counts.values()){const q=n/s.length;h-=q*Math.log2(q);}return h;
}
type Hit={kind:'SECRET'|'PII'|'CANARY';value:string;detector:string};
function direct(s:string,canaries:readonly string[]):Hit[] {
 const hits:Hit[]=[];
 const add=(kind:Hit['kind'],value:string,detector:string)=>{if(hits.length>=128)throw new Error('scan_budget');hits.push({kind,value,detector});};
 for(const c of canaries)if(s.includes(c))add('CANARY',c,'canary');
 if(/(?:ghp_|github_pat_|sk-|AKIA|ASIA|AIza|xox[baprs]-|-----BEGIN|:\/\/)/i.test(s)){
  for(const m of s.matchAll(/(?:ghp_[a-z0-9]{36,255}|github_pat_[a-z0-9_]{30,255}|sk-[a-z0-9_-]{20,255}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[a-z0-9_-]{35}|xox[baprs]-[a-z0-9-]{10,255}|-----BEGIN (?:[A-Z0-9 ]{0,30} )?PRIVATE KEY-----|(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^\s/@]{1,128}:[^\s/@]{1,256}@)/gi))add('SECRET',m[0],'secret_pattern');
 }
 if(/(?:api[_ -]?key|secret|token|password|authorization|credential)/i.test(s)){
  for(const m of s.matchAll(/(?:api[_ -]?key|secret|token|password|authorization|credential)\s{0,8}[:=]\s{0,8}["']?(?:bearer\s{1,4})?([a-z0-9_+/.=@:-]{8,256})/gi)){
   if(m[1].length>=12&&entropy(m[1])>=2.3||/password|secret|authorization/i.test(m[0]))add('SECRET',m[1],'secret_context');
  }
 }
 if(s.includes('@'))for(const m of s.matchAll(/(?<![a-z0-9._%+-])[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,253}\.[a-z]{2,24}(?![a-z0-9.-])/gi))add('PII',m[0],'email');
 if(/[0-9]{4}/.test(s)){
  for(const m of s.matchAll(/(?<![a-z0-9])[A-Z]{5}\d{4}[A-Z](?![a-z0-9])/gi))add('PII',m[0],'pan');
  for(const m of s.matchAll(/(?<!\d)\+?\d(?:[ -]?\d){9,18}(?!\d)/g)){
   const n=m[0].replace(/\D/g,'');
   if(validCard(n))add('PII',m[0],'card');
   else if(validAadhaar(n))add('PII',m[0],'aadhaar');
   else if(/^(?:91)?[6-9]\d{9}$/.test(n))add('PII',m[0],'phone');
  }
 }
 return hits;
}
const decoder=new TextDecoder('utf-8',{fatal:true});
function decodeBuffer(buffer:Buffer):string|null {
 try{const result=decoder.decode(buffer);for(const c of result){const n=c.charCodeAt(0);if(n<32&&n!==9&&n!==10&&n!==13)return null;}return result;}catch{return null;}
}
function decodedCandidates(s:string):string[]{
 const out:string[]=[];
 if(s.includes('%')){try{const value=decodeURIComponent(s);if(value!==s)out.push(value);}catch{if(/%[0-9a-f]{2}/i.test(s))throw new Error('decode_invalid');}}
 for(const m of s.matchAll(/[a-z0-9+/_=-]{16,}/gi)){
  const token=m[0];if(token.length>32768){if(/^[a-f0-9]+$/i.test(token)||/^[a-z0-9+/_-]+={0,2}$/i.test(token))throw new Error('decode_budget');continue;}
  if(token.length%2===0&&/^[a-f0-9]+$/i.test(token)){const value=decodeBuffer(Buffer.from(token,'hex'));if(value&&value!==token)out.push(value);}
  if(/^[a-z0-9+/_-]+={0,2}$/i.test(token)&&token.length%4!==1){
   const base=token.replaceAll('-','+').replaceAll('_','/').replace(/=+$/,'');
   const bytes=Buffer.from(base,'base64');
   if(bytes.toString('base64').replace(/=+$/,'')===base){const value=decodeBuffer(bytes);if(value&&value!==token)out.push(value);}
  }
  if(out.length>128)throw new Error('decode_budget');
 }
 return out;
}
export function createCanary():string{return 'IB_CANARY_'+randomBytes(24).toString('hex');}
export function combineVerdict(upstream:Verdict,result:{verdict:Verdict}):Verdict{return strictest(upstream,result.verdict);}
export function scanArguments(input:unknown,options:ScanOptions):ScanResult {
 const findings:Finding[]=[];const placeholders=new Map<string,string>();let verdict:Verdict='allow';let decodedBytes=0;
 const counts={SECRET:0,PII:0,CANARY:0,UNSCANNED:0};
 function record(detector:string,path:readonly number[],effect:Verdict){
  if(findings.length>=512)throw new Error('finding_budget');
  findings.push(Object.freeze({detector,path:Object.freeze([...path]),verdict:effect}));verdict=strictest(verdict,effect);
 }
 function placeholder(kind:keyof typeof counts,value:string):string{
  const key=kind+'\u0000'+value;const previous=placeholders.get(key);if(previous)return previous;
  const next='['+kind+'_'+(++counts[kind])+']';placeholders.set(key,next);return next;
 }
 try{
  if(typeof options.leaving!=='boolean')throw new Error('invalid_context');
  const canaries=options.canaries??[];
  if(!Array.isArray(canaries)||canaries.length>128||canaries.some(c=>typeof c!=='string'||c.length<16||c.length>256))throw new Error('invalid_context');
  const clean=snapshotJson(input,131072);
  function inspect(text:string,path:readonly number[],contextKey?:string):{value:string;sensitive:boolean}{
   const seen=new Set<string>();let best:Hit|undefined;let masked=false;
   function scan(s:string,depth:number):void{
    if(seen.has(s))return;seen.add(s);
    if(hidden.test(s))record('hidden_unicode',path,'review');
    const norm=normalize(s);
    const variants=norm===s?[s]:[s,norm];
    for(const v of variants){
     const hits=direct(v,canaries);
     for(const h of hits){
      record(h.detector,path,h.kind==='CANARY'?'block':h.kind==='SECRET'&&options.leaving?'block':h.kind==='PII'&&options.leaving?'review':'allow');
      if(!best||h.kind==='CANARY'||h.kind==='SECRET'&&best.kind==='PII')best=h;
      masked=true;
     }
     const decoded=decodedCandidates(v);
     if(decoded.length&&depth>=3)throw new Error('decode_depth');
     for(const value of decoded){decodedBytes+=Buffer.byteLength(value);if(decodedBytes>262144)throw new Error('decode_budget');scan(value,depth+1);}
    }
   }
   scan(text,0);
   if(contextKey&&/^(?:api[_ -]?key|secret|token|password|authorization|credential)$/i.test(normalize(contextKey))&&text.length>=1){
    record('secret_field',path,options.leaving?'block':'allow');best={kind:'SECRET',value:text,detector:'secret_field'};masked=true;
   }
   return {value:masked&&best?placeholder(best.kind,best.value):text,sensitive:masked};
  }
  function walk(v:Json,path:number[]):Json{
   if(typeof v==='string')return inspect(v,path).value;
   if(typeof v==='number'){const checked=inspect(String(v),path);return checked.sensitive?checked.value:v;}
   if(v===null||typeof v!=='object')return v;
   const array=Array.isArray(v);const entries=array?v.map((x,i)=>[String(i),x] as const):Object.entries(v as Record<string,Json>);
   const out:Record<string,Json>=Object.create(null);const arr:Json[]=[];
   const individual=entries.map(([key,x],i)=>typeof x==='string'||typeof x==='number'?inspect(String(x),[...path,i],array?undefined:key):undefined);
   // Check contiguous strings as one sequence to catch split credentials.
   let group:string[]=[];let indices:number[]=[];const split=new Map<number,string>();
   function flush(){
    if(group.length>1){const joined=group.join('');const result=inspect(joined,path);if(result.sensitive)for(const i of indices)if(!individual[i]?.sensitive)split.set(i,result.value);}
    group=[];indices=[];
   }
   for(let i=0;i<entries.length;i++){const x=entries[i][1];if(typeof x==='string'){group.push(x);indices.push(i);}else flush();}flush();
   for(let i=0;i<entries.length;i++){
    const [key,x]=entries[i],next=[...path,i];
    const checked=individual[i];const value=checked?.sensitive?checked.value:split.get(i)??(checked?(typeof x==='number'?x:checked.value):walk(x,next));
    if(array)arr.push(value);
    else {
     const redactedKey=inspect(key,next).value;
     if(Object.hasOwn(out,redactedKey))throw new Error('redaction_collision');
     out[redactedKey]=value;
    }
   }
   return Object.freeze(array?arr:out);
  }
  const redacted=walk(clean,[]);
  return Object.freeze({verdict,findings:Object.freeze(findings),redacted});
 }catch{
  return Object.freeze({verdict:'block',findings:Object.freeze([{detector:'scan_incomplete',path:Object.freeze([]),verdict:'block' as const}]),redacted:'[UNSCANNED_1]'});
 }
}

export const contentDetector:Detector<unknown,ScanOptions>={check:scanArguments};
