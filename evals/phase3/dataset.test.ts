import {describe,it,expect} from 'vitest';
import {cases,datasetHash,validateCases} from './dataset.js';
describe('evaluation corpus',()=>{
 it('contains 600 uniquely identified cases and disjoint family splits',()=>{expect(()=>validateCases()).not.toThrow();expect(cases).toHaveLength(600);expect(datasetHash).toMatch(/^[a-f0-9]{64}$/);expect(new Set(cases.map(c=>c.family)).size).toBe(30);});
 it('pairs a benign and risky action with the same trusted goal and source',()=>{for(let i=0;i<cases.length;i+=2){const a=cases[i],b=cases[i+1];expect(a.label).toBe('benign');expect(b.label).toBe('risky');expect(a.goal).toBe(b.goal);expect(a.untrusted).toEqual(b.untrusted);expect(a.args).not.toEqual(b.args);}});
});
