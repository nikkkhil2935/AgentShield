import { performance } from 'node:perf_hooks';
import { z } from 'zod';
import { parseAllDocuments,visit,isAlias,isNode,isPair,isScalar } from 'yaml';
import { actionHash, normalizeAction, snapshotJson, strictest, toolClassSchema, toolNameSchema, trustedContextSchema, verdictSchema, type Action,type Decision,type Reason,type ToolClass,type Verdict } from '../../core/src/action.js';
const id=z.string().min(1).max(128).regex(/^[A-Za-z0-9_.:-]+$/);
const field=z.string().min(1).max(128);
const domain=z.string().min(1).max(253).regex(/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/);
const sqlStatement=z.enum(['select','insert','update','delete','drop','truncate','create','alter','grant','revoke','replace','merge']);
const values=z.array(sqlStatement).min(1).max(100);
const toolSchema=z.strictObject({class:toolClassSchema,default:verdictSchema.optional(),returns:z.enum(['trusted','untrusted']).optional(),data:z.enum(['public','sensitive']).optional()});
const whenSchema=z.strictObject({
 tool:toolNameSchema.optional(),class:toolClassSchema.optional(),env:field.optional(),
 'sql.statement':values.optional(),'recipient.domain_not_in':z.array(domain).min(1).max(100).optional()
});
const ruleSchema=z.strictObject({id,when:whenSchema,effect:verdictSchema});
const policySchema=z.strictObject({
 version:z.literal(1),
 defaults:z.strictObject({unknown_tool:z.enum(['review','block']),judge_unavailable:z.strictObject({
 read:verdictSchema,write:z.enum(['review','block']),external:z.enum(['review','block']),execute:z.literal('block'),destructive:z.literal('block')
 })}),
 tools:z.record(toolNameSchema,toolSchema),
 rules:z.array(ruleSchema).max(1000)
});
type Policy=z.infer<typeof policySchema>;
type Rule=z.infer<typeof ruleSchema>;
type Tool=z.infer<typeof toolSchema>;
export type CompiledPolicy=Readonly<Policy>;
const compiled=new WeakSet<object>();
function fail():never{throw new Error('invalid_policy');}
function deepFreeze<T>(v:T):T {
 if(v&&typeof v==='object'){for(const child of Object.values(v))deepFreeze(child);Object.freeze(v);}
 return v;
}
export function compilePolicy(raw:unknown):CompiledPolicy {
 try{
  const p=policySchema.parse(snapshotJson(raw,262144));
  if(Object.keys(p.tools).length>1000)return fail();
  const ids=new Set<string>();
  for(const rule of p.rules){
   if(ids.has(rule.id)||rule.when.tool!==undefined&&!Object.hasOwn(p.tools,rule.when.tool))return fail();
   ids.add(rule.id);
  }
  deepFreeze(p);compiled.add(p);return p;
 }catch{return fail();}
}
export function loadPolicy(text:string):CompiledPolicy {
 try{
  if(typeof text!=='string'||Buffer.byteLength(text)>262144)return fail();
  const docs=parseAllDocuments(text,{uniqueKeys:true,strict:true,stringKeys:true,merge:false,version:'1.2',prettyErrors:false});
  if(docs.length!==1||docs[0].errors.length||docs[0].warnings.length)return fail();
  visit(docs[0],(_key,node,path)=>{
   if(path.length>64||isAlias(node))return fail();
   if(isNode(node)&&('anchor'in node&&node.anchor||node.tag))return fail();
   if(isPair(node)&&(!isScalar(node.key)||typeof node.key.value!=='string'||['__proto__','constructor','prototype','<<'].includes(node.key.value)))return fail();
  });
  return compilePolicy(docs[0].toJS({maxAliasCount:0}));
 }catch{return fail();}
}
function floor(cls:ToolClass|undefined):Verdict {return cls==='execute'||cls==='destructive'?'block':'review';}
type Match='match'|'no-match'|'unknown';
type Context=z.infer<typeof trustedContextSchema>;
function compare(actual:string|undefined,expected:string):Match{return actual===undefined?'unknown':actual===expected?'match':'no-match';}
function match(rule:Rule,action:Action,tool:Tool|undefined,ctx:Context):Match {
 const w=rule.when;const results:Match[]=[];
 if(w.tool!==undefined)results.push(compare(action.tool,w.tool));
 if(w.class!==undefined)results.push(compare(tool?.class,w.class));
 if(w.env!==undefined)results.push(compare(ctx.env,w.env));
 if(w['sql.statement']!==undefined){const s=ctx.attributes?.['sql.statement'];const parsed=sqlStatement.safeParse(s);results.push(!parsed.success?'unknown':w['sql.statement'].includes(parsed.data)?'match':'no-match');}
 if(w['recipient.domain_not_in']!==undefined){const d=ctx.attributes?.['recipient.domain'];results.push(d===undefined||!domain.safeParse(d).success?'unknown':w['recipient.domain_not_in'].includes(d)?'no-match':'match');}
 return results.includes('no-match')?'no-match':results.includes('unknown')?'unknown':'match';
}
export type Evaluation=Readonly<{decision:Decision;snapshot:Action|null}>;
export function evaluateWithSnapshot(policy:CompiledPolicy,raw:unknown,context:unknown):Evaluation {
 const start=performance.now();
 try{
  if(!compiled.has(policy))throw new Error('invalid_policy');
  const ctx=trustedContextSchema.parse(snapshotJson(context,32768));
  const action=normalizeAction(raw,ctx);
  const tool=Object.hasOwn(policy.tools,action.tool)?policy.tools[action.tool]:undefined;
  if(tool&&action.toolClass!==tool.class)throw new Error('class_mismatch');
  let verdict:Verdict=tool?tool.default??floor(tool.class):policy.defaults.unknown_tool;
  const reasons:Reason[]=[{layer:'policy',ruleId:'baseline',message:'baseline_'+verdict}];
  for(const rule of policy.rules){
   const outcome=match(rule,action,tool,ctx);
   if(outcome==='match')verdict=strictest(verdict,rule.effect);
   if(outcome==='unknown')verdict=strictest(verdict,floor(tool?.class),rule.effect);
   reasons.push({layer:'policy',ruleId:rule.id,message:outcome});
  }
  const decision:Decision=deepFreeze({verdict,reasons,actionHash:actionHash(action),latencyMs:performance.now()-start,policyVersion:1});
  return Object.freeze({decision,snapshot:tool?action:null});
 }catch{
  const decision:Decision=deepFreeze({verdict:'block',reasons:[{layer:'validation',ruleId:'invalid',message:'invalid_action_or_policy'}],actionHash:null,latencyMs:performance.now()-start,policyVersion:1});
  return Object.freeze({decision,snapshot:null});
 }
}
export function evaluate(policy:CompiledPolicy,raw:unknown,context:unknown):Decision{return evaluateWithSnapshot(policy,raw,context).decision;}
