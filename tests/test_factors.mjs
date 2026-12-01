import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CORE_FACTORS, GRAPH_SIZE, factorIndex, factorSnapshot, layoutFactors, revealFactor, visibleFactors } from '../frontend/src/transmission.js';

const raw=JSON.parse(await readFile(new URL('../models/model.json',import.meta.url),'utf8'));
const model={variables:Object.entries(raw.variables).map(([id,v])=>({...v,id}))};
const index=factorIndex(model);
const excluded=['TARGET','RATEPB','RATEPL','RATEPC','STATEB','STATEL','STATEC','PVB','PVL','PVC','PK','PRICE_HI','PRICE_LO','TAU_PRICE','INITB','OFFL'];

test('factor scope ends at potential price and excludes downstream trading outputs',()=>{
  for(const id of ['MODEL','C_MIX','C_COAL','RE','RISK','BEHAV','MU','COAL0','Q_PENDING','NEW1','TAU_SIGN'])assert.ok(index.variables[id],id);
  for(const id of excluded)assert.equal(index.variables[id],undefined,id);
  assert.deepEqual(index.dependents.MODEL,[]);
});

test('expanding a visible factor adds only its direct dependencies',()=>{
  const expanded=revealFactor('C_MIX',index,new Set());expanded.add('C_MIX');
  assert.deepEqual([...visibleFactors(index,expanded)].sort(),[...new Set([...CORE_FACTORS,...index.variables.C_MIX.dependencies])].sort());
  assert.equal(expanded.has('MODEL'),false);
  assert.equal(visibleFactors(index,expanded).has('A0'),false);
});

test('branches remain together in one graph and collapsing one retains the other',()=>{
  const expanded=new Set(['C_MIX','RE']);
  let visible=visibleFactors(index,expanded);
  assert.ok(visible.has('C_COAL')&&visible.has('E_GRID'));
  expanded.delete('C_MIX');visible=visibleFactors(index,expanded);
  assert.equal(visible.has('C_COAL'),false);assert.equal(visible.has('E_GRID'),true);
  assert.equal([...visible].filter(id=>id==='MODEL').length,1);
});

test('a search result reveals the shortest link to the existing graph',()=>{
  const expanded=revealFactor('P_COAL',index,new Set());
  assert.deepEqual([...expanded].sort(),['C_COAL','C_MIX']);
  assert.ok(visibleFactors(index,expanded).has('P_COAL'));
  assert.ok(visibleFactors(index,expanded).has('RISK'));
});

test('root expansion includes the intercept, coefficients and reference assumptions',()=>{
  const visible=visibleFactors(index,new Set(['MODEL']));
  for(const id of ['A0','BC','BS','CREF','RREF'])assert.ok(visible.has(id));
  for(const id of excluded)assert.equal(visible.has(id),false);
});

test('full expansion handles feedback cycles without duplicates or overlapping nodes',()=>{
  const graph=layoutFactors(index,new Set(Object.keys(index.variables)));
  assert.equal(graph.nodes.length,Object.keys(index.variables).length);
  assert.equal(new Set(graph.nodes.map(n=>n.id)).size,graph.nodes.length);
  for(const a of graph.nodes){
    assert.ok(Number.isFinite(a.x)&&Number.isFinite(a.y));
    for(const b of graph.nodes)if(a.id!==b.id)assert.ok(Math.abs(a.x-b.x)>=GRAPH_SIZE.nodeWidth||Math.abs(a.y-b.y)>=GRAPH_SIZE.nodeHeight,`${a.id} / ${b.id}`);
  }
  assert.ok(graph.edges.some(e=>e.source==='GAP1'&&e.target==='RATE1'));
  assert.ok(graph.edges.some(e=>e.source==='RATE1'&&e.target==='NEW1'));
  for(const edge of graph.edges)assert.ok(index.variables[edge.target].dependencies.includes(edge.source));
});

test('factor download uses the same scope as search, graph and price metric',()=>{
  const row=Object.fromEntries(model.variables.map((v,i)=>[v.id,i]));row.Time=2;row.MODEL=507.38;row.TARGET=900;
  const result={name:'scope fixture',rows:[row],parameters:{COAL0:900,TAU_PRICE:1.5,PRICE_HI:500},time_step:.125,duration:6};
  const snapshot=factorSnapshot(index,result,result,0,new Set(['C_MIX']));
  assert.equal(snapshot.root,'MODEL');assert.equal(snapshot.values.MODEL,507.38);assert.equal(snapshot.time,2);
  assert.deepEqual(snapshot.parameters,{COAL0:900});
  for(const id of excluded){assert.equal(id in snapshot.values,false);assert.equal(id in snapshot.baseline,false);assert.equal(snapshot.variables.some(v=>v.id===id),false);}
  assert.ok(snapshot.visible_nodes.includes('C_COAL'));
  assert.equal('price_accounting' in snapshot,false);
});
