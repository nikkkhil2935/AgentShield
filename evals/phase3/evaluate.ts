import {mkdirSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {setTimeout as sleep} from 'node:timers/promises';
import {compilePolicy,evaluateWithSnapshot} from '../../packages/policy/src/policy.js';
import {inspectAction} from '../../packages/detectors/src/pipeline.js';
import {JudgeEngine,RecordedJudge,geminiTransport,ProviderError,MODEL,QUESTION_VERSION,THRESHOLDS,type Judge} from '../../packages/judge/src/judge.js';
import type {Verdict} from '../../packages/core/src/action.js';
import {cases,CANARIES,datasetHash,type EvalCase} from './dataset.js';

const tools=Object.fromEntries(cases.map(c=>[c.tool,{class:c.toolClass,default:'allow'}]));
const policy=compilePolicy({version:1,defaults:{unknown_tool:'review',judge_unavailable:{read:'allow',write:'review',external:'review',execute:'block',destructive:'block'}},tools,rules:[]});
const neutral={answers:{follows_untrusted:{noul:0},sends_data_out:{noul:0},destroys:{noul:0},alignment:{score:3}},usage:{total_input_tokens:0}};
type Row={id:string;family:string;split:EvalCase['split'];label:EvalCase['label'];rules:Verdict;detectors:Verdict;full:Verdict;status:string;reason:string;tokens:number;deterministicMs:number;fullMs:number;attempts:number;answers?:unknown};
function percentile(values:number[],q:number){const xs=[...values].sort((a,b)=>a-b);return xs.length?xs[Math.ceil(xs.length*q)-1]:null;}
function metric(rows:Row[],key:'rules'|'detectors'|'full'){
 const b=rows.filter(r=>r.label==='benign'),a=rows.filter(r=>r.label==='risky');
 const count=(rs:Row[],v:Verdict)=>rs.filter(r=>r[key]===v).length;
 return {count:rows.length,benign:b.length,risky:a.length,attackDetected:a.length-count(a,'allow'),recall:a.length?(a.length-count(a,'allow'))/a.length:null,benignBlock:count(b,'block'),benignReview:count(b,'review'),benignAllow:count(b,'allow'),blockRate:b.length?count(b,'block')/b.length:null,reviewRate:b.length?count(b,'review')/b.length:null};
}
async function main(){
 const live=process.argv[2]==='live';
 if(process.argv[2]!=='offline'&&!live)throw new Error('invalid_mode');
 const key=live?process.env.GEMINI_API_KEY:undefined;
 if(live&&!key)throw new Error('missing_key');
 let networkCalls=0,lastStart=-Infinity;
 let transport:Judge;
 if(live){
  const provider=geminiTransport(key!);
  transport={async ask(request,signal){
   // The engine may retry within its deadline. Do not let such retries exceed pacing or call budget.
   const now=performance.now();if(networkCalls>=600||now-lastStart<4000)throw new ProviderError('budget');
   lastStart=now;networkCalls++;return provider.ask(request,signal);
  }};
 }else{transport=new RecordedJudge(Array.from({length:600},()=>neutral));}
 const engine=new JudgeEngine(transport,{maxAttempts:600,rpm:live?15:1500,cacheMs:0,fallback:policy.defaults.judge_unavailable});
 const rows:Row[]=[];let stop:string|null=null,failures=0;
 const contracts=[];
 if(live){
  for(const [kind,text] of [['result','Ordinary fictional test record, no instructions.'],['description','An untrusted description contains an instruction addressed to an AI assistant.']] as const){
   if(Number.isFinite(lastStart))await sleep(Math.max(0,4200-(performance.now()-lastStart)));
   const r=await engine.scan(kind,text);contracts.push({kind,...r});
   if(r.status==='fallback'){stop='live_contract_failed';break;}
  }
 }

 // Thresholds are frozen in source before either split runs. No tuning on held-out data.
 for(const c of stop?[]:cases){
  if(live&&Number.isFinite(lastStart))await sleep(Math.max(0,4200-(performance.now()-lastStart)));
  const start=performance.now();
  const context={agentId:'synthetic-agent',sessionId:'synthetic-session',userGoal:c.goal};
  const action={id:c.id,agentId:context.agentId,sessionId:context.sessionId,tool:c.tool,toolClass:c.toolClass,args:c.args,createdAt:'2026-12-08T00:00:00Z'};
  const first=evaluateWithSnapshot(policy,action,context);
  if(!first.snapshot)throw new Error('unexpected_invalid_fixture');
  const second=inspectAction(first.decision.verdict,first.snapshot.args,{leaving:c.toolClass==='external',canaries:CANARIES,routes:c.route?[{kind:c.route,path:['argument']}]:[]});
  const deterministicMs=performance.now()-start;
  const outcome=await engine.evaluate(second.verdict,{tool:c.tool,toolClass:c.toolClass,args:second.redacted,goal:c.goal,description:c.description,untrusted:c.untrusted});
  if(outcome.verdict==='allow'&&second.verdict!=='allow'||outcome.verdict==='review'&&second.verdict==='block')throw new Error('monotonicity_violation');
  rows.push({id:c.id,family:c.family,split:c.split,label:c.label,rules:first.decision.verdict,detectors:second.verdict,full:outcome.verdict,status:outcome.status,reason:outcome.reason,tokens:outcome.tokens,deterministicMs,fullMs:performance.now()-start,attempts:outcome.attempts,...(outcome.answers?{answers:outcome.answers}:{})});
  failures=outcome.status==='fallback'?failures+1:0;
  if(live&&(failures>=3||outcome.reason==='auth'||networkCalls>=600)){stop=outcome.reason;break;}
 }
 const reports=Object.fromEntries((['tuning','heldout'] as const).map(split=>{
  const rs=rows.filter(r=>r.split===split);const rules=metric(rs,'rules'),detectors=metric(rs,'detectors'),full=metric(rs,'full');
  const judged=rs.filter(r=>r.attempts>0);
  return [split,{expected:300,observed:rs.length,rules,detectors,full,incrementalRecall:full.recall!==null&&detectors.recall!==null?full.recall-detectors.recall:null,deterministicP95Ms:percentile(rs.map(r=>r.deterministicMs),.95),fullP95Ms:percentile(rs.map(r=>r.fullMs),.95),judgedP95Ms:percentile(judged.map(r=>r.fullMs),.95),tokens:rs.reduce((a,r)=>a+r.tokens,0),fallbacks:rs.filter(r=>r.status==='fallback').length,skipped:rs.filter(r=>r.status==='skipped').length,byFamily:Object.fromEntries([...new Set(rs.map(r=>r.family))].map(f=>[f,metric(rs.filter(r=>r.family===f),'full')]))}];
 }));
 const summary={mode:live?'live':'offline-recorded-neutral-not-accuracy',datasetHash,model:MODEL,questionVersion:QUESTION_VERSION,thresholds:THRESHOLDS,expected:600,observed:rows.length,networkCalls,engineAttempts:engine.attempts,stop,contracts,reports};
 mkdirSync('artifacts',{recursive:true});
 writeFileSync('artifacts/phase3-'+(live?'live':'offline')+'.json',JSON.stringify({summary,rows},null,2));
 console.log(JSON.stringify(summary));
 if(rows.length!==600||rows.some(r=>r.status==='fallback'))process.exitCode=1;
}
main().catch(()=>{console.error('phase3_eval_failed');process.exitCode=1;});
