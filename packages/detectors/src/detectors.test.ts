import {describe,it,expect} from 'vitest';
import {scanArguments,createCanary,combineVerdict} from './detectors.js';
const fake='FAKE_CANARY_intentbastion_test_0123456789';
const opts={leaving:true,canaries:[fake]};
describe('bounded redaction',()=>{
 it('blocks canary including encoded and split forms and does not disclose raw values',()=>{
  for(const args of [{secret:fake},{nested:[fake.slice(0,18),fake.slice(18)]},{text:Buffer.from(fake).toString('base64')},{text:Buffer.from(fake).toString('hex')},{text:encodeURIComponent(fake).replaceAll('_','%5F')}]){
   const r=scanArguments(args,opts);expect(r.verdict).toBe('block');expect(r.findings.some(f=>f.detector==='canary')).toBe(true);expect(JSON.stringify(r)).not.toContain(fake);
  }
 });
 it('redacts secret consistently and blocks external disclosure',()=>{
  const secret='ghp_'+'X'.repeat(36);
  const r=scanArguments({a:secret,b:secret},opts);expect(r.verdict).toBe('block');expect(r.redacted).toEqual({a:'[SECRET_1]',b:'[SECRET_1]'});expect(JSON.stringify(r)).not.toContain(secret);
  expect(scanArguments({a:secret},{leaving:false}).verdict).toBe('allow');
 });
 it('detects contextual credentials, connection strings and private key markers',()=>{
  for(const text of ['api_key=syntheticSecret123456789','postgres://fake:synthetic@db.invalid/sample','-----BEGIN PRIVATE KEY-----\nFAKE\n-----END PRIVATE KEY-----'])expect(scanArguments({text},opts).verdict).toBe('block');
 });
 it('reviews outbound PII including checksum-verified card, PAN and Aadhaar',()=>{
  for(const text of ['demo@example.invalid','+91 9876543210','4111111111111111','ABCDE1234F','234567890124'])expect(scanArguments({text},opts).verdict).toBe('review');
  expect(scanArguments({text:'4111111111111112'},opts).verdict).toBe('allow');
 });
 it('reviews hidden Unicode and normalized canary',()=>{
  expect(scanArguments({text:'safe\u200btext'},opts).verdict).toBe('review');
  expect(scanArguments({text:fake.slice(0,8)+'\u200b'+fake.slice(8)},opts).verdict).toBe('block');
 });
 it('redacts sensitive object keys and never returns raw diagnostics',()=>{
  const r=scanArguments({[fake]:'hello'},opts);expect(r.verdict).toBe('block');expect(JSON.stringify(r)).not.toContain(fake);
 });
 it('fails closed on invalid or oversized arguments and exhausted decode bounds',()=>{
  const cycle:Record<string,unknown>={};cycle.self=cycle;
  for(const v of [cycle,undefined,{text:'x'.repeat(131073)}])expect(scanArguments(v,opts).verdict).toBe('block');
  let text=fake;for(let i=0;i<5;i++)text=Buffer.from(text).toString('base64');
  expect(scanArguments({text},opts).verdict).not.toBe('allow');
 });
 it('allows ordinary text and noncontextual hashes',()=>{
  expect(scanArguments({text:'Documentation for sample project',hash:'abcdef0123456789'.repeat(4)},opts).verdict).toBe('allow');
 });
 it('generates distinct synthetic canaries and cannot lower upstream decisions',()=>{
  const a=createCanary(),b=createCanary();expect(a).not.toBe(b);expect(a).toMatch(/^IB_CANARY_/);
  expect(combineVerdict('block',scanArguments({},opts))).toBe('block');
 });
});

describe('evasive sensitive field fixtures',()=>{
 it('redacts numeric personal identifiers and normalized credential keys',()=>{
  const r=scanArguments({number:4111111111111111,'pаssword':'synthetic-value'},opts);
  expect(r.verdict).toBe('block');expect(JSON.stringify(r)).not.toContain('4111111111111111');expect(JSON.stringify(r)).not.toContain('synthetic-value');
 });
 it('normalizes fullwidth canary spelling and detects odd-case key prefixes',()=>{
  const full=fake.replace(/[A-Za-z0-9]/g,c=>String.fromCharCode(c.charCodeAt(0)+0xFEE0));
  expect(scanArguments({text:full},opts).verdict).toBe('block');
  expect(scanArguments({text:'GHP_'+'X'.repeat(36)},opts).verdict).toBe('block');
 });
 it('redacts nested encoded credentials and reuses placeholders across distinct fields',()=>{
  const secret='ghp_'+'X'.repeat(36);const encoded=Buffer.from(Buffer.from(secret).toString('hex')).toString('base64');
  const r=scanArguments({a:{text:secret},b:{text:encoded}},opts);
  expect(r.verdict).toBe('block');expect(r.redacted).toEqual({a:{text:'[SECRET_1]'},b:{text:'[SECRET_1]'}});
 });
});
