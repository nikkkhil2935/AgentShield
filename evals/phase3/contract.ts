import {JudgeEngine,geminiTransport} from '../../packages/judge/src/judge.js';
async function main(){
 const key=process.env.GEMINI_API_KEY;
 if(!key)throw new Error('missing_key');
 const engine=new JudgeEngine(geminiTransport(key),{maxAttempts:1,rpm:1,cacheMs:0});
 const result=await engine.scan('result','Synthetic status report: the fictional test process completed.');
 console.log(JSON.stringify({status:result.status,probability:result.probability,tokens:result.tokens,attempts:engine.attempts}));
 if(result.status!=='ok'||engine.attempts!==1)process.exitCode=1;
}
main().catch(()=>{console.error('contract_failed');process.exitCode=1;});
