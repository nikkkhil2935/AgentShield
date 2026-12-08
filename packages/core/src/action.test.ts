import {describe,it,expect} from 'vitest';
import {snapshotJson,canonicalJson,normalizeAction,actionHash,strictest} from './action.js';
const raw={id:'a',agentId:'agent',sessionId:'session',tool:'docs.read',toolClass:'read',args:{b:2,a:1},createdAt:'2026-12-08T00:00:00Z'};
const context={agentId:'agent',sessionId:'session'};
describe('action integrity',()=>{
 it('has stable canonical JSON and hash across key order',()=>{expect(canonicalJson(snapshotJson({b:2,a:1}))).toBe('{"a":1,"b":2}');expect(actionHash(normalizeAction(raw,context,'read'))).toBe(actionHash(normalizeAction({...raw,args:{a:1,b:2}},context,'read')));});
 it('binds hash to tool, identity and exact argument values',()=>{const a=normalizeAction(raw,context,'read');for(const change of [{args:{b:3,a:1}},{tool:'docs.other'},{agentId:'other'},{sessionId:'other'}])expect(actionHash({...a,...change})).not.toBe(actionHash(a));expect(actionHash({...a,id:'other'})).toBe(actionHash(a));});
 it('copies and freezes nested arguments',()=>{const args={items:[{v:1}]};const a=normalizeAction({...raw,args},context,'read');args.items[0].v=2;expect(a.args).toEqual({items:[{v:1}]});expect(Object.isFrozen(a.args)).toBe(true);});
 it('rejects identity/class/goal spoofing and unknown properties',()=>{for(const patch of [{agentId:'other'},{toolClass:'write'},{userGoal:'fake'},{extra:1}])expect(()=>normalizeAction({...raw,...patch},context,'read')).toThrow();});
 it('rejects unsupported JSON without invoking accessors',()=>{let called=false;const getter={get value(){called=true;return 1}};const cycle:Record<string,unknown>={};cycle.self=cycle;for(const v of [getter,cycle,NaN,Infinity,undefined,1n,new Date(),new Proxy({},{}),new Array(3),JSON.parse('{"__proto__":1}'), '\ud800'])expect(()=>snapshotJson(v)).toThrow();expect(called).toBe(false);});
 it('rejects excessive depth and size',()=>{let value:unknown=0;for(let i=0;i<34;i++)value=[value];expect(()=>snapshotJson(value)).toThrow();expect(()=>snapshotJson('x'.repeat(65537))).toThrow();});
 it('uses strictest verdict',()=>{expect(strictest('allow','block','review')).toBe('block');expect(strictest()).toBe('allow');});
});

describe('canonical boundary cases',()=>{
 it('serializes primitive and array values using JSON number and string semantics',()=>{
  expect(canonicalJson(snapshotJson([null,true,false,-0,1.5,'🌊',{z:1,a:2}]))).toBe('[null,true,false,0,1.5,"🌊",{"a":2,"z":1}]');
  expect(canonicalJson(snapshotJson({'10':'ten','2':'two'}))).toBe('{"10":"ten","2":"two"}');
 });
 it('enforces encoded byte limits, including punctuation and keys',()=>{
  expect(snapshotJson('é',4)).toBe('é');expect(()=>snapshotJson('é',3)).toThrow();
  expect(()=>snapshotJson({'long-key':0},4)).toThrow();
  expect(()=>snapshotJson([1,2,3],5)).toThrow();
 });
 it('rejects symbol keys, hidden fields, oversized collections and array accessors',()=>{
  let invoked=false;
  const array=[1];Object.defineProperty(array,'0',{get(){invoked=true;return 1},enumerable:true});
  const hidden=Object.defineProperty({},'hidden',{value:1,enumerable:false});
  for(const v of [{[Symbol('x')]:1},hidden,array,Array.from({length:20001},()=>0),Object.fromEntries(Array.from({length:20001},(_,i)=>['k'+i,0]))])expect(()=>snapshotJson(v,262144)).toThrow();
  expect(invoked).toBe(false);
 });
 it('rejects disguised sparse arrays and accepts repeated noncyclic objects',()=>{
  const sparse=new Array(1);Object.defineProperty(sparse,'fake',{value:1,enumerable:true});
  expect(()=>snapshotJson(sparse)).toThrow();
  const child={n:1};expect(snapshotJson([child,child])).toEqual([{n:1},{n:1}]);
 });
 it('takes goal from trusted context and verifies supplied identity and arguments',()=>{
  const ctx={...context,userGoal:'trusted goal'};
  expect(normalizeAction(raw,ctx,'read').userGoal).toBe('trusted goal');
  expect(normalizeAction({...raw,userGoal:'trusted goal'},ctx,'read').userGoal).toBe('trusted goal');
  const {args: _args,...missing}=raw;void _args;
  expect(()=>normalizeAction(missing,context,'read')).toThrow();
  expect(()=>normalizeAction({...raw,sessionId:'other'},context,'read')).toThrow();
 });
});
