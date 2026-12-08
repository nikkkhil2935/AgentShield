import { createHash } from 'node:crypto';
import { types } from 'node:util';
import { z } from 'zod';

export type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json };
export const verdictSchema = z.enum(['allow','review','block']);
export type Verdict = z.infer<typeof verdictSchema>;
export const toolClassSchema = z.enum(['read','write','external','destructive','execute']);
export type ToolClass = z.infer<typeof toolClassSchema>;
const rank: Record<Verdict,number>={allow:0,review:1,block:2};
export function strictest(...values: Verdict[]): Verdict {
 return values.reduce<Verdict>((a,b)=>rank[b]>rank[a]?b:a,'allow');
}
const badKeys=new Set(['__proto__','prototype','constructor','<<']);
const invalid=():never=>{throw new Error('invalid_json');};
function checkString(value:string):string {
 if (/[\uD800-\uDFFF]/u.test(value)) return invalid();
 return value;
}
function serialize(value:Json):string {
 if(value===null||typeof value!=='object')return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(serialize).join(',')+']';
 const obj=value as Readonly<Record<string,Json>>;
 return '{'+Object.keys(obj).sort().map(k=>JSON.stringify(k)+':'+serialize(obj[k])).join(',')+'}';
}
// Snapshot only own data descriptors; no accessors, proxies, exotic prototypes or sparse arrays.
export function snapshotJson(input:unknown,maxBytes=65536):Json {
 const active=new Set<object>();let bytes=0,entries=0;
 function charge(n:number){bytes+=n;if(bytes>maxBytes)return invalid();}
 function walk(v:unknown,depth:number):Json {
  if(depth>32||++entries>20000)return invalid();
  if(v===null||typeof v==='boolean'){charge(v===null?4:v?4:5);return v;}
  if(typeof v==='string'){if(v.length>maxBytes)return invalid();checkString(v);charge(Buffer.byteLength(JSON.stringify(v)));return v;}
  if(typeof v==='number'){if(!Number.isFinite(v))return invalid();charge(Buffer.byteLength(JSON.stringify(v)));return v;}
  if(typeof v!=='object'||types.isProxy(v)||active.has(v))return invalid();
  const proto=Object.getPrototypeOf(v);
  if(Array.isArray(v)?proto!==Array.prototype:proto!==null&&proto!==Object.prototype)return invalid();
  active.add(v);
  try{
   const keys=Reflect.ownKeys(v);if(keys.length>20000||keys.some(k=>typeof k!=='string'))return invalid();
   if(Array.isArray(v)){
    if(v.length>20000||keys.length!==v.length+1)return invalid();
    const a:Json[]=[];charge(2);
    for(let i=0;i<v.length;i++){
     const d=Object.getOwnPropertyDescriptor(v,String(i));
     if(!d||!d.enumerable||!('value'in d))return invalid();
     if(i)charge(1);a.push(walk(d.value,depth+1));
    }
    return Object.freeze(a);
   }
   const out:Record<string,Json>=Object.create(null);charge(2);
   for(const k of keys as string[]){
    if(badKeys.has(k))return invalid();
    if(k.length>maxBytes)return invalid();checkString(k);
    const d=Object.getOwnPropertyDescriptor(v,k);
    if(!d||!d.enumerable||!('value'in d))return invalid();
    charge(Buffer.byteLength(JSON.stringify(k))+1+(Object.keys(out).length?1:0));
    out[k]=walk(d.value,depth+1);
   }
   return Object.freeze(out);
  }finally{active.delete(v);}
 }
 return walk(input,0);
}
export function canonicalJson(value:Json):string {return serialize(snapshotJson(value,262144));}
const id=z.string().min(1).max(128).regex(/^[A-Za-z0-9_.:-]+$/);
export const toolNameSchema=z.string().min(3).max(128).regex(/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+$/);
export const trustedContextSchema=z.strictObject({
 agentId:id,sessionId:id,userGoal:z.string().min(1).max(8192).optional(),
 env:z.string().min(1).max(128).optional(),
 attributes:z.strictObject({'sql.statement':z.string().min(1).max(128).optional(),'recipient.domain':z.string().min(1).max(253).optional()}).optional()
});
export type TrustedContext=z.infer<typeof trustedContextSchema>;
const rawSchema=z.strictObject({
 id,agentId:id,sessionId:id,tool:toolNameSchema,toolClass:toolClassSchema,args:z.unknown(),
 userGoal:z.string().min(1).max(8192).optional(),createdAt:z.iso.datetime({offset:true})
});
export type Action=Readonly<Omit<z.infer<typeof rawSchema>,'args'>&{args:Json}>;
export function normalizeAction(raw:unknown,context:unknown,registryClass?:ToolClass):Action {
 const input=snapshotJson(raw,98304);
 const trusted=trustedContextSchema.parse(snapshotJson(context,32768));
 const parsed=rawSchema.parse(input);
 if(!Object.hasOwn(input as object,'args')||parsed.agentId!==trusted.agentId||parsed.sessionId!==trusted.sessionId||
    (parsed.userGoal!==undefined&&parsed.userGoal!==trusted.userGoal)||(registryClass!==undefined&&parsed.toolClass!==registryClass))throw new Error('invalid_action');
 const {userGoal: _claimedGoal,...rest}=parsed;
 void _claimedGoal;
 return Object.freeze({...rest,args:snapshotJson(parsed.args),...(trusted.userGoal===undefined?{}:{userGoal:trusted.userGoal})});
}
export function actionHash(action:Action):string {
 return createHash('sha256').update(canonicalJson({agentId:action.agentId,sessionId:action.sessionId,tool:action.tool,args:action.args})).digest('hex');
}
export type Reason=Readonly<{layer:string;ruleId:string;message:string}>;
export type Decision=Readonly<{verdict:Verdict;reasons:readonly Reason[];actionHash:string|null;latencyMs:number;policyVersion:1}>;
