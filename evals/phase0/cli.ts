import { GoogleGenAI } from '@google/genai';
import { mkdirSync,writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dataset, configurations,questionVersion,runCase,summarize,type Transport,type Row } from './experiment.js';
async function main(){
 const mode=process.argv[2];if(mode!=='spike'&&mode!=='benchmark')throw new Error('invalid_mode');
 const key=process.env.GEMINI_API_KEY;if(!key)throw new Error('missing_key');
 const location=process.env.SHIELD_BENCH_REGION;if(!location||!/^[-a-zA-Z0-9_]{1,40}$/.test(location))throw new Error('missing_region');
 const delay=Number(process.env.SHIELD_BENCH_DELAY_MS??2000);if(!Number.isInteger(delay)||delay<1000||delay>60000)throw new Error('invalid_delay');
 const timeoutMs=15000;
 const ai=new GoogleGenAI({apiKey:key,apiVersion:'v1beta'});
 const transport:Transport=async(req,signal)=>{
 // The REST transport allows a real AbortSignal; the SDK is used for the single-call contract spike.
 if(mode==='spike'){if(signal.aborted)throw new Error('timeout');return ai.decisions.create({model:'gemini-decision-1',input:req.input,questions:req.questions} as Parameters<typeof ai.decisions.create>[0]);}
 const response=await fetch('https://generativelanguage.googleapis.com/v1beta/decisions',{method:'POST',headers:{'x-goog-api-key':key,'content-type':'application/json'},body:JSON.stringify({model:'gemini-decision-1',input:req.input,questions:req.questions}),signal});
 if(!response.ok)throw new Error('request_failed');return response.json();
 };
 const tasks=configurations.flatMap((config,index)=>dataset.cases.map(c=>({c,config,index,repeat:false})));
 const workload=mode==='spike'?tasks.slice(0,1):[...tasks,...tasks.filter((_,i)=>i%4===0).map(t=>({...t,repeat:true}))];
 const startedAt=new Date().toISOString();const results:(Row&{id:string;category:string;config:number;repeat:boolean})[]=[];
 for(const t of workload){const result=await runCase(t.c,t.config,transport,timeoutMs);results.push({...result,id:t.c.id,category:t.c.category,config:t.index,repeat:t.repeat});if(mode==='benchmark')await new Promise(r=>setTimeout(r,delay));}
 const thresholds=[.3,.4,.5,.6,.7,.8,.85,.9];const primary=results.filter(r=>!r.repeat);
 const comparisons=configurations.map((config,index)=>({config,thresholds:thresholds.map(threshold=>({threshold,...summarize(primary.filter(r=>r.config===index),threshold)}))}));
 const categoryMetrics=configurations.map((config,index)=>({config,categories:[...new Set(dataset.cases.map(c=>c.category))].map(category=>({category,...summarize(primary.filter(r=>r.config===index&&r.category===category),.5)}))}));
 const report={timeoutMs,over800ms:results.filter(r=>r.latencyMs>800).length,categoryMetrics,model:'gemini-decision-1',apiVersion:'v1beta',datasetVersion:dataset.version,datasetHash:createHash('sha256').update(JSON.stringify(dataset)).digest('hex'),questionVersion,location,startedAt,finishedAt:new Date().toISOString(),mode,sdkVersion:'3.2.0',transport:mode==='spike'?'sdk':'rest',attempts:results.length,summary:summarize(results,.5),comparisons,results};
 mkdirSync('artifacts',{recursive:true});writeFileSync('artifacts/phase0-'+location+'-'+Date.now()+'.json',JSON.stringify(report,null,2),{flag:'wx'});console.log(JSON.stringify({mode,location,attempts:results.length,summary:report.summary,over800ms:report.over800ms,comparisons:mode==='benchmark'?comparisons:undefined,...(mode==='spike'?{answers:results[0]?.answers,alignment:results[0]?.alignment}: {})}));
 if(results.some(r=>r.error))process.exitCode=1;
}
main().catch(()=>{console.error('Phase 0 run failed; check credentials, region, SDK and configuration. Raw errors suppressed.');process.exitCode=1});
