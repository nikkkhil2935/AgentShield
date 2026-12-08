import {describe,it,expect} from 'vitest';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runCli,parseJsonStrict} from './cli.js';
const fakeAction={id:'a',agentId:'agent',sessionId:'s',tool:'docs.read',toolClass:'read',args:{},createdAt:'2026-12-08T00:00:00Z'};
describe('local CLI',()=>{
 it('initializes, validates, tests and explains a starter without overwriting',()=>{
  const dir=mkdtempSync(join(tmpdir(),'intentbastion-'));const logs:string[]=[];const io={out:(s:string)=>logs.push(s),err:(s:string)=>logs.push(s)};
  try{
   const policy=join(dir,'shield.yaml'),fixtures=join(dir,'cases.json'),action=join(dir,'action.json'),ctx=join(dir,'ctx.json');
   expect(runCli(['init','coding-agent',policy],io)).toBe(0);
   const original=readFileSync(policy,'utf8');
   expect(runCli(['init','support-agent',policy],io)).not.toBe(0);expect(readFileSync(policy,'utf8')).toBe(original);
   expect(runCli(['validate',policy],io)).toBe(0);
   writeFileSync(fixtures,JSON.stringify([{id:'read',action:fakeAction,context:{agentId:'agent',sessionId:'s'},expected:'allow'}]));
   expect(runCli(['test',fixtures,policy],io)).toBe(0);
   writeFileSync(action,JSON.stringify(fakeAction));writeFileSync(ctx,JSON.stringify({agentId:'agent',sessionId:'s'}));
   expect(runCli(['explain',action,ctx,policy],io)).toBe(0);expect(logs.join('\n')).toContain('"verdict":"allow"');
  }finally{rmSync(dir,{recursive:true,force:true})}
 });
 it('rejects duplicate JSON keys and raw secret diagnostics',()=>{for(const source of ['{"a":1,"a":2}','{"a":1,"\\u0061":2}','{"nested":{"x":1,"x":2}}'])expect(()=>parseJsonStrict(source)).toThrow();expect(parseJsonStrict('{"a":[1,true,null]}')).toEqual({a:[1,true,null]});});
 it('rejects unknown CLI command and missing files safely',()=>{const logs:string[]=[];const io={out:(s:string)=>logs.push(s),err:(s:string)=>logs.push(s)};expect(runCli(['bad','FAKE_SECRET'],io)).toBe(2);expect(runCli(['validate','FAKE_SECRET'],io)).toBe(2);expect(logs.join(' ')).not.toContain('FAKE_SECRET');});
});
