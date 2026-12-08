import {performance} from 'node:perf_hooks';
import {cpus,platform} from 'node:os';
import {scanArguments} from '../../packages/detectors/src/detectors.js';
import {checkShell,checkSql,checkUrl,combineChecks} from '../../packages/detectors/src/parsers.js';
const counts={allow:0,review:0,block:0};
const opts={leaving:true,canaries:['FAKE_CANARY_BENCHMARK_0123456789']};
for(let i=0;i<1000;i++){
 const args={message:'Synthetic documentation for sample record '+i,summary:['normal notes','sample status'],id:'record-'+i};
 const scan=scanArguments(args,opts);
 const kind=i%4;
 const parser=kind===0?checkShell('pwd'):kind===1?checkSql('SELECT id FROM synthetic_table WHERE id = '+i):kind===2?checkUrl('https://example.invalid/record/'+i,['example.invalid'],['93.184.216.34']):scan;
 counts[combineChecks(scan,parser).verdict]++;
}
const phrase='Ordinary synthetic project notes for a documentation record. ';
const target=102400;
const payload=phrase.repeat(Math.ceil(target/phrase.length)).slice(0,target-11);
const args={text:payload};
const size=Buffer.byteLength(JSON.stringify(args));
if(size!==target)throw new Error('unexpected_fixture_size');
for(let i=0;i<100;i++)scanArguments(args,opts);
const samples:number[]=[];let incomplete=0;
for(let i=0;i<1000;i++){const start=performance.now();const r=scanArguments(args,opts);samples.push(performance.now()-start);if(r.findings.some(f=>f.detector==='scan_incomplete'))incomplete++;}
samples.sort((a,b)=>a-b);
const p95=samples[Math.ceil(samples.length*.95)-1];
console.log(JSON.stringify({node:process.version,os:platform(),cpu:cpus()[0]?.model,benign:{total:1000,...counts,blockRate:counts.block/1000},performance:{bytes:size,calls:samples.length,p50Ms:samples[499],p95Ms:p95,p99Ms:samples[989],incomplete}}));
if(counts.block/1000>=.01||p95>=10||incomplete)process.exitCode=1;
