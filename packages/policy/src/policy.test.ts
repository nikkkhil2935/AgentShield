import {describe,it,expect} from 'vitest';
import {compilePolicy,loadPolicy,evaluate,evaluateWithSnapshot} from './policy.js';
const defaults={unknown_tool:'review',judge_unavailable:{read:'allow',write:'review',external:'review',destructive:'block',execute:'block'}};
const tools={'docs.read':{class:'read',default:'allow'},'db.execute':{class:'destructive'}};
const action={id:'a',agentId:'agent',sessionId:'s',tool:'docs.read',toolClass:'read',args:{},createdAt:'2026-12-08T00:00:00Z'};
const ctx={agentId:'agent',sessionId:'s'};
describe('policy safety',()=>{
 it('applies baseline, unknown tools, and rejects spoofing',()=>{const p=compilePolicy({version:1,defaults,tools,rules:[]});expect(evaluate(p,action,ctx).verdict).toBe('allow');expect(evaluate(p,{...action,tool:'other.read'},ctx).verdict).toBe('review');expect(evaluate(p,{...action,toolClass:'write'},ctx).verdict).toBe('block');});
 it('strictest wins independent of order',()=>{const rules=[{id:'a',when:{tool:'docs.read'},effect:'allow'},{id:'b',when:{tool:'docs.read'},effect:'block'}];for(const r of [rules,[...rules].reverse()])expect(evaluate(compilePolicy({version:1,defaults,tools,rules:r}),action,ctx).verdict).toBe('block');});
 it('missing parser attribute cannot bypass block',()=>{const p=compilePolicy({version:1,defaults,tools,rules:[{id:'x',when:{tool:'docs.read','sql.statement':['drop']},effect:'block'}]});expect(evaluate(p,action,ctx).verdict).toBe('block');});
 it('rejects unknown tools, duplicate IDs and unsupported matcher',()=>{for(const rules of [[{id:'x',when:{tool:'docs.typo'},effect:'block'}],[{id:'x',when:{nonsense:true},effect:'block'}],[{id:'x',when:{},effect:'block'},{id:'x',when:{},effect:'allow'}]])expect(()=>compilePolicy({version:1,defaults,tools,rules})).toThrow();});
 it('rejects unsafe YAML',()=>{for(const yaml of ['version: 1\nversion: 1','---\n{}\n---\n{}','x: &a 1\ny: *a','x: !foo 1','__proto__: 1'])expect(()=>loadPolicy(yaml)).toThrow();});
 it('invalid actions block without hash or raw input',()=>{const p=compilePolicy({version:1,defaults,tools,rules:[]});const r=evaluate(p,{args:'FAKE_SECRET'},ctx);expect(r.verdict).toBe('block');expect(r.actionHash).toBeNull();expect(JSON.stringify(r)).not.toContain('FAKE_SECRET');});
});

describe('extended security invariants',()=>{
 it('known tool default never inferred from untrusted class',()=>{
  const p=compilePolicy({version:1,defaults,tools:{'docs.read':{class:'read'},'db.execute':{class:'destructive'}},rules:[]});
  expect(evaluate(p,action,ctx).verdict).toBe('review');
  expect(evaluate(p,{...action,tool:'db.execute',toolClass:'destructive'},ctx).verdict).toBe('block');
 });
 it('exhaustive verdict monotonicity across baseline, rule effects and matching conditions',()=>{
  const v=['allow','review','block'] as const;
  for(const baseline of v)for(const first of v)for(const next of v)for(const env of [undefined,'prod','test']){
   const t={'docs.read':{class:'read',default:baseline}};
   const a={id:'first',when:{tool:'docs.read'},effect:first};
   const b={id:'next',when:{env:'prod'},effect:next};
   const c=env===undefined?ctx:{...ctx,env};
   const before=evaluate(compilePolicy({version:1,defaults,tools:t,rules:[a]}),action,c).verdict;
   const after=evaluate(compilePolicy({version:1,defaults,tools:t,rules:[a,b]}),action,c).verdict;
   expect(v.indexOf(after)).toBeGreaterThanOrEqual(v.indexOf(before));
   expect(evaluate(compilePolicy({version:1,defaults,tools:t,rules:[b,a]}),action,c).verdict).toBe(after);
  }
 });
 it('distinguishes matching, nonmatching and missing trusted parser attributes',()=>{
  const p=compilePolicy({version:1,defaults,tools,rules:[{id:'x',when:{class:'read','recipient.domain_not_in':['example.invalid']},effect:'block'}]});
  expect(evaluate(p,action,{...ctx,attributes:{'recipient.domain':'example.invalid'}}).verdict).toBe('allow');
  expect(evaluate(p,action,{...ctx,attributes:{'recipient.domain':'other.invalid'}}).verdict).toBe('block');
  expect(evaluate(p,action,{...ctx,attributes:{'recipient.domain':'INVALID!'}}).verdict).toBe('block');
  expect(evaluate(p,action,ctx).verdict).toBe('block');
  expect(evaluate(p,{...action,tool:'db.execute',toolClass:'destructive'},ctx).reasons.at(-1)?.message).toBe('no-match');
 });
 it('matches known SQL statement and evaluates nonmatching rule',()=>{
  const p=compilePolicy({version:1,defaults,tools,rules:[{id:'x',when:{tool:'docs.read','sql.statement':['drop']},effect:'review'}]});
  expect(evaluate(p,action,{...ctx,attributes:{'sql.statement':'select'}}).verdict).toBe('allow');
  expect(evaluate(p,action,{...ctx,attributes:{'sql.statement':'drop'}}).verdict).toBe('review');
  expect(evaluate(p,action,ctx).verdict).toBe('review');
 });
 it('rejects invalid policies rather than permitting unknown tools',()=>{
  for(const patch of [{version:2},{defaults:{...defaults,unknown_tool:'allow'}},{defaults:{...defaults,judge_unavailable:{...defaults.judge_unavailable,execute:'allow'}}},{tools:{...tools,'invalid tool':{class:'read'}}},{rules:Array.from({length:1001},(_,i)=>({id:'r'+i,when:{},effect:'review'}))}])expect(()=>compilePolicy({version:1,defaults,tools,rules:[],...patch})).toThrow();
 });
 it('fails closed on forged compiled policy and malformed context',()=>{
  const p=compilePolicy({version:1,defaults,tools,rules:[]});
  expect(evaluate({...p},action,ctx).verdict).toBe('block');
  expect(evaluate(p,action,null).verdict).toBe('block');
  expect(evaluate(p,action,{...ctx,sessionId:'wrong'}).verdict).toBe('block');
 });
});

describe('untrusted and unsupported context boundaries',()=>{
 it('does not provide an executable snapshot for an unknown tool',()=>{
  const p=compilePolicy({version:1,defaults,tools,rules:[]});
  const result=evaluateWithSnapshot(p,{...action,tool:'unknown.read'},ctx);
  expect(result.decision.verdict).toBe('review');expect(result.snapshot).toBeNull();
 });
 it('treats unrecognized SQL parser output as unknown, not a clean match failure',()=>{
  const p=compilePolicy({version:1,defaults,tools,rules:[{id:'x',when:{tool:'docs.read','sql.statement':['drop']},effect:'block'}]});
  expect(evaluate(p,action,{...ctx,attributes:{'sql.statement':'unrecognized'}}).verdict).toBe('block');
  expect(()=>compilePolicy({version:1,defaults,tools,rules:[{id:'x',when:{'sql.statement':['typo']},effect:'block'}]})).toThrow();
 });
 it('rejects policy resource limits',()=>{
  const tooMany=Object.fromEntries(Array.from({length:1001},(_,i)=>['tool.t'+i,{class:'read'}]));
  expect(()=>compilePolicy({version:1,defaults,tools:tooMany,rules:[]})).toThrow();
  expect(()=>loadPolicy('x'.repeat(262145))).toThrow();
 });
});
