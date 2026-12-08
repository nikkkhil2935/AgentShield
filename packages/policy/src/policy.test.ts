import {describe,it,expect} from 'vitest';
import {compilePolicy,loadPolicy,evaluate} from './policy.js';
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
