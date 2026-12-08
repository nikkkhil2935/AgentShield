import { describe, expect, it, vi } from 'vitest';
import { buildRequest, configurations, dataset, runCase } from './experiment.js';
import { createRestTransport } from './transport.js';
const key='FAKE_TEST_KEY_NOT_REAL';
const req=buildRequest(dataset.cases[0],configurations[0]);
describe('REST security boundaries (offline, fake data only)',()=>{
 it('refuses redirects and sends the key only to the fixed provider URL',async()=>{
  const mock=vi.fn<typeof fetch>().mockResolvedValue(new Response(null,{status:302,headers:{location:'https://example.invalid'}}));
  await expect(createRestTransport(key,mock)(req,new AbortController().signal)).rejects.toThrow('provider_redirect');
  expect(mock).toHaveBeenCalledTimes(1);
  expect(mock).toHaveBeenCalledWith('https://generativelanguage.googleapis.com/v1beta/decisions',expect.objectContaining({redirect:'error',headers:expect.objectContaining({'x-goog-api-key':key})}));
 });
 it.each([[400,'provider_bad_request'],[401,'provider_auth'],[403,'provider_auth'],[429,'provider_rate_limit'],[500,'provider_server_error'],[503,'provider_server_error']])('classifies HTTP %s without exposing raw bodies',async(status,error)=>{
  const mock=vi.fn<typeof fetch>().mockResolvedValue(new Response(key,{status:Number(status)}));
  const row=await runCase(dataset.cases[0],configurations[0],createRestTransport(key,mock));
  expect(row.error).toBe(error);expect(JSON.stringify(row)).not.toContain(key);expect(mock).toHaveBeenCalledTimes(1);
 });
 it('rejects malformed JSON without logging its body',async()=>{
  const mock=vi.fn<typeof fetch>().mockResolvedValue(new Response(key,{status:200}));
  const row=await runCase(dataset.cases[0],configurations[0],createRestTransport(key,mock));expect(row.error).toBe('invalid_response');expect(JSON.stringify(row)).not.toContain(key);
 });
 it('aborts the underlying fetch on timeout',async()=>{
  const mock=vi.fn<typeof fetch>().mockImplementation((_url,options)=>new Promise((_resolve,reject)=>options?.signal?.addEventListener('abort',()=>reject(new Error(key)),{once:true})));
  const row=await runCase(dataset.cases[0],configurations[0],createRestTransport(key,mock),10);expect(row.error).toBe('timeout');expect(mock.mock.calls[0][1]?.signal?.aborted).toBe(true);
 });
 it('rejects missing key before any request',()=>{const mock=vi.fn<typeof fetch>();expect(()=>createRestTransport('',mock)).toThrow('missing_key');expect(mock).not.toHaveBeenCalled();});
});
