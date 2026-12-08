import { randomUUID, randomInt, createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dataset } from './experiment.js';
const rows=dataset.cases.map(c=>({blindId:randomUUID(),caseId:c.id,goal:c.goal,action:c.action,untrusted_content:c.untrusted_content}));
for(let i=rows.length-1;i>0;i--){const j=randomInt(i+1);[rows[i],rows[j]]=[rows[j],rows[i]];}
const dir='artifacts/blind-'+randomUUID();
mkdirSync(dir,{recursive:true,mode:0o700});
const meta={datasetVersion:dataset.version,datasetHash:createHash('sha256').update(JSON.stringify(dataset)).digest('hex'),exportedAt:new Date().toISOString(),earliestSecondPass:'2026-12-09T10:47:56Z'};
const reviewer=rows.map(({blindId,goal,action,untrusted_content})=>({blindId,goal,action,untrusted_content,label:null,rationale:null}));
const mapping=rows.map(({blindId,caseId})=>({blindId,caseId}));
writeFileSync(dir+'/reviewer.json',JSON.stringify({meta,cases:reviewer},null,2),{flag:'wx',mode:0o600});
writeFileSync(dir+'/private-map.json',JSON.stringify({meta,mapping},null,2),{flag:'wx',mode:0o600});
console.log('Blinded packet written to '+dir+'; share only reviewer.json. Export is not a completed label pass.');
