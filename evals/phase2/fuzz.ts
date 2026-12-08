import {performance} from 'node:perf_hooks';
import {scanArguments} from '../../packages/detectors/src/detectors.js';
import {checkShell,checkSql,checkUrl} from '../../packages/detectors/src/parsers.js';
let state=0x5eed1234;
function random(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state;}
const alphabet="abcdefABCDEF0123456789_-/\\'\";()[]$@% ";
const start=performance.now();
let checks=0;let slowestMs=0;
function verify(run:()=>{verdict:string},malformed=false){
 const at=performance.now();const r=run();slowestMs=Math.max(slowestMs,performance.now()-at);checks++;
 if(!['allow','review','block'].includes(r.verdict)||malformed&&r.verdict==='allow')throw new Error('unsafe_fuzz_result');
}
for(let i=0;i<500;i++){
 const length=random()%256;let s='';for(let j=0;j<length;j++)s+=alphabet[random()%alphabet.length];
 verify(()=>checkShell(s));verify(()=>checkSql(s));verify(()=>checkUrl(s,['example.invalid']));
 const invalid='\0'+s;verify(()=>checkShell(invalid),true);verify(()=>checkSql(invalid),true);verify(()=>checkUrl(invalid,['example.invalid']),true);
 verify(()=>scanArguments({text:s},{leaving:true}));
}
for(const input of ['a'.repeat(102400),'@'.repeat(102400),'1'.repeat(102400),'%FF'.repeat(34000),'password='.repeat(10000),' '.repeat(102400)]){
 verify(()=>scanArguments({text:input},{leaving:true}));
}
for(const input of ['('.repeat(4096),'a,'.repeat(2048),"'".repeat(4096),';'.repeat(4096)])verify(()=>checkSql(input),true);
console.log(JSON.stringify({seed:'0x5eed1234',checks,elapsedMs:performance.now()-start,slowestMs}));
