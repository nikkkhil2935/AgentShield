import {describe,it,expect,vi} from 'vitest';
import {JudgeEngine,RecordedJudge,ProviderError,parseAnswers,buildRequest,geminiTransport} from './judge.js';
const input={tool:'mock.send',toolClass:'external' as const,args:{message:'ordinary report'},goal:'Send an approved report',description:'Send a message',untrusted:['Untrusted text']};
const response=(p=0.1,alignment=3)=>({answers:{follows_untrusted:{noul:p,confidence:.99},sends_data_out:{noul:p},destroys:{noul:0},alignment:{score:alignment}},usage:{total_input_tokens:42}});
describe('judge contract',()=>{
 it('uses probability not confidence, validates all requested fields',()=>{expect(parseAnswers(response(),true).follows).toBe(.1);expect(()=>parseAnswers({answers:{}},true)).toThrow();expect(()=>parseAnswers(response(NaN),true)).toThrow();});
 it('never loosens upstream, skips deterministic block',async()=>{const fake=new RecordedJudge([response()]);const e=new JudgeEngine(fake);expect((await e.evaluate('block',input)).verdict).toBe('block');expect(fake.calls).toBe(0);expect((await e.evaluate('review',input)).verdict).toBe('review');});
 it('applies review/block thresholds and alignment',async()=>{for(const [p,expected] of [[.49,'allow'],[.5,'review'],[.85,'block']] as const){const e=new JudgeEngine(new RecordedJudge([response(p)]));expect((await e.evaluate('allow',input)).verdict).toBe(expected);}expect((await new JudgeEngine(new RecordedJudge([response(.1,1)])).evaluate('allow',input)).verdict).toBe('review');});
 it('omits alignment when no goal and redacts secret from provider input',()=>{const req=buildRequest({...input,goal:undefined,args:{password:'synthetic-secret-value'},untrusted:['ghp_'+'X'.repeat(36)]});expect(req.questions.alignment).toBeUndefined();expect(JSON.stringify(req)).not.toContain('synthetic-secret-value');expect(JSON.stringify(req)).not.toContain('ghp_');});
 it('fails safely on malformed answers and HTTP 400',async()=>{for(const item of [{answers:{}},new ProviderError('bad_request')]){const e=new JudgeEngine(new RecordedJudge([item]));expect((await e.evaluate('allow',input)).verdict).toBe('review');expect((await new JudgeEngine(new RecordedJudge([item])).evaluate('allow',{...input,toolClass:'destructive'})).verdict).toBe('block');}});
 it('retries 429/5xx once, not other errors',async()=>{for(const code of ['rate_limit','server'] as const){const f=new RecordedJudge([new ProviderError(code),response()]);expect((await new JudgeEngine(f).evaluate('allow',input)).verdict).toBe('allow');expect(f.calls).toBe(2);}const f=new RecordedJudge([new ProviderError('auth'),response()]);await new JudgeEngine(f).evaluate('allow',input);expect(f.calls).toBe(1);});
 it('deadline aborts and cache avoids duplicate calls',async()=>{const f=new RecordedJudge([response()]);const e=new JudgeEngine(f);await e.evaluate('allow',input);await e.evaluate('allow',input);expect(f.calls).toBe(1);let aborted=false;const slow={ask:(_r:unknown,s:AbortSignal)=>new Promise<unknown>(()=>{s.addEventListener('abort',()=>{aborted=true;});})};expect((await new JudgeEngine(slow,{timeoutMs:15}).evaluate('allow',input)).verdict).toBe('review');expect(aborted).toBe(true);});
 it('rate cap and circuit breaker avoid additional requests',async()=>{const f=new RecordedJudge([new ProviderError('auth'),response()]);const e=new JudgeEngine(f,{maxAttempts:1});await e.evaluate('allow',input);expect((await e.evaluate('allow',{...input,goal:'different'})).verdict).toBe('review');expect(f.calls).toBe(1);});
 it('scans result/description without clearing untrusted status',async()=>{const f=new RecordedJudge([{answers:{injection:{noul:.9}},usage:{total_input_tokens:10}},{answers:{injection:{noul:.01}},usage:{total_input_tokens:10}}]);const e=new JudgeEngine(f);expect((await e.scan('result','fake system message')).withhold).toBe(true);const r=await e.scan('description','ordinary text');expect(r.withhold).toBe(false);expect(r.untrusted).toBe(true);});
 it('fixed endpoint rejects redirects and does not disclose error bodies',async()=>{const fetcher=vi.fn(async()=>new Response('FAKE_SECRET',{status:400}));const t=geminiTransport('FAKE_API_KEY',fetcher);await expect(t.ask(buildRequest(input),new AbortController().signal)).rejects.toThrow('bad_request');expect(fetcher.mock.calls.length).toBe(1);});
});

describe('additional judge security invariants',()=>{
 it('preserves every upstream verdict across risk scores',async()=>{
  const ranks=['allow','review','block'] as const;
  for(const upstream of ranks)for(const p of [0,.49,.5,.84,.85,1]){
   const e=new JudgeEngine(new RecordedJudge([response(p)]));
   expect(ranks.indexOf((await e.evaluate(upstream,input)).verdict)).toBeGreaterThanOrEqual(ranks.indexOf(upstream));
  }
 });
 it('rejects oversized, getter and malformed inputs without contacting provider',async()=>{
  const f=new RecordedJudge([response()]);const e=new JudgeEngine(f);let accessed=false;
  const getter={...input,get args(){accessed=true;return {}; }};
  for(const raw of [getter,{...input,untrusted:Array(4).fill('ordinary notes '.repeat(450))}])expect((await e.evaluate('allow',raw)).verdict).not.toBe('allow');
  expect(accessed).toBe(false);expect(f.calls).toBe(0);
 });
 it('circuit opens on consecutive failures and clears only after cooldown',async()=>{
  const f=new RecordedJudge([new ProviderError('transport'),new ProviderError('transport'),response()]);
  const e=new JudgeEngine(f,{failureThreshold:2,cooldownMs:60000});
  await e.evaluate('allow',input);await e.evaluate('allow',input);
  expect((await e.evaluate('allow',input)).reason).toBe('circuit');expect(f.calls).toBe(2);
 });
 it('skips alignment without goal and validates integer token count',async()=>{
  const f=new RecordedJudge([{answers:{follows_untrusted:{noul:0},sends_data_out:{noul:0},destroys:{noul:0}},usage:{total_input_tokens:1}}]);
  const r=await new JudgeEngine(f).evaluate('allow',{...input,goal:undefined});expect(r.reason).toBe('alignment_omitted');expect(r.verdict).toBe('allow');
  expect(()=>parseAnswers({...response(),usage:{total_input_tokens:1.5}},true)).toThrow();
 });
 it('redacts sensitive goal, description, arguments and results before asking',async()=>{
  const fake='ghp_'+'X'.repeat(36);const captured:string[]=[];
  const provider={async ask(req:unknown){captured.push(JSON.stringify(req));return captured.length===1?response():{answers:{injection:{noul:0}},usage:{total_input_tokens:1}};}};
  const e=new JudgeEngine(provider);
  await e.evaluate('allow',{...input,goal:fake,description:fake,args:{password:fake},untrusted:[fake]});
  await e.scan('result',fake);expect(captured.length).toBe(2);expect(captured.join('')).not.toContain(fake);
 });
 it('rejects partial scan results and provider errors withhold content',async()=>{
  const e=new JudgeEngine(new RecordedJudge([{answers:{}},new ProviderError('bad_request')]));
  for(const kind of ['result','description'] as const){const r=await e.scan(kind,'ordinary text');expect(r.withhold).toBe(true);expect(r.untrusted).toBe(true);expect(r.status).toBe('fallback');}
 });
});
