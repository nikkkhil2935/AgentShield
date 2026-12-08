import {describe,it,expect} from 'vitest';
import {inspectAction} from './pipeline.js';
describe('detector pipeline',()=>{
 it('only interprets registered argument routes and never lowers upstream verdict',()=>{
  const args={query:'DROP TABLE synthetic_table'};
  expect(inspectAction('allow',args,{leaving:false,routes:[]}).verdict).toBe('allow');
  expect(inspectAction('allow',args,{leaving:false,routes:[{kind:'sql',path:['query']}]}).verdict).toBe('block');
  expect(inspectAction('block',{query:'SELECT 1'},{leaving:false,routes:[{kind:'sql',path:['query']}]}).verdict).toBe('block');
 });
 it('missing required route cannot allow and safe paths do not echo agent strings',()=>{
  const r=inspectAction('allow',{}, {leaving:false,routes:[{kind:'shell',path:['missing']}]});
  expect(r.verdict).toBe('review');expect(JSON.stringify(r)).not.toContain('missing');
 });
 it('uses trusted URL resolution and catches unsafe redirect destination on subsequent check',()=>{
  const ctx={leaving:true,routes:[{kind:'url' as const,path:['url'],hosts:['example.invalid'],addresses:['93.184.216.34']}]};
  expect(inspectAction('allow',{url:'https://example.invalid'},ctx).verdict).toBe('allow');
  expect(inspectAction('allow',{url:'http://127.0.0.1'},ctx).verdict).toBe('block');
 });
 it('handles malformed input and bounded route configuration without leaking raw args',()=>{
  const r=inspectAction('allow',{password:'fake-secret-test'}, {leaving:true,routes:Array.from({length:65},()=>({kind:'sql' as const,path:['x']}))});
  expect(r.verdict).toBe('block');expect(JSON.stringify(r)).not.toContain('fake-secret-test');
 });
});
