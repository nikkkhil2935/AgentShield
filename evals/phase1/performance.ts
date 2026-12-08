import {performance} from 'node:perf_hooks';
import {cpus,platform,release} from 'node:os';
import {compilePolicy,evaluate} from '../../packages/policy/src/policy.js';
const defaults={unknown_tool:'review',judge_unavailable:{read:'allow',write:'review',external:'review',execute:'block',destructive:'block'}};
const tools={'docs.read':{class:'read',default:'allow'},'docs.write':{class:'write',default:'review'},'db.execute':{class:'destructive',default:'block'}};
const ctx={agentId:'agent',sessionId:'session',env:'test'};
const actions=Object.entries(tools).map(([tool,t])=>({id:'fixture',agentId:ctx.agentId,sessionId:ctx.sessionId,tool,toolClass:t.class,args:{payload:'x'.repeat(1000)},createdAt:'2026-12-08T00:00:00Z'}));
function percentile(samples:number[],p:number){return samples[Math.ceil(samples.length*p)-1];}
const results=[];
for(const count of [10,100,1000]){
 const rules=Array.from({length:count},(_,i)=>({id:'rule-'+i,when:{tool:actions[i%3].tool,env:i%2?'test':'other'},effect:i%4?'review':'block'}));
 const start=performance.now();const policy=compilePolicy({version:1,defaults,tools,rules});const compilationMs=performance.now()-start;
 for(let i=0;i<1000;i++)evaluate(policy,actions[i%3],ctx);
 for(let run=1;run<=3;run++){
  const samples:number[]=[];let errors=0;
  for(let i=0;i<10000;i++){
   const start=performance.now();const d=evaluate(policy,actions[i%3],ctx);samples.push(performance.now()-start);if(d.actionHash===null)errors++;
  }
  samples.sort((a,b)=>a-b);
  results.push({rules:count,run,calls:samples.length,compilationMs,p50Ms:percentile(samples,.5),p95Ms:percentile(samples,.95),p99Ms:percentile(samples,.99),errors});
 }
}
console.log(JSON.stringify({node:process.version,os:platform(),release:release(),cpu:cpus()[0]?.model,argumentBytes:Buffer.byteLength(JSON.stringify(actions[0].args)),results}));
if(results.some(r=>r.errors||r.rules===100&&r.p95Ms>=2))process.exitCode=1;
