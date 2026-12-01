import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyVisit, visitMinutes, visitMetrics } from '../src/modules/visitas.js';
const today='2026-12-01';
const base={scheduled_for:'2026-11-30',status:'planned',check_in_at:null,check_out_at:null};
const completed={...base,status:'completed',check_in_at:'2026-11-30T11:00:00Z',check_out_at:'2026-11-30T12:00:00Z'};
const enrich=v=>({...v,kind:classifyVisit(v,today),minutes:classifyVisit(v,today)==='completed'?visitMinutes(v):null});
test('separa falta de visita programada de hoje ou futura',()=>{
  assert.equal(classifyVisit(base,today),'missed');
  assert.equal(classifyVisit({...base,scheduled_for:today},today),'planned');
  assert.equal(classifyVisit({...base,scheduled_for:'2026-12-02'},today),'planned');
});
test('não contabiliza registro incompleto como conclusão',()=>{
  assert.equal(classifyVisit({...base,status:'completed'},today),'inconsistent');
  assert.equal(classifyVisit({...completed,check_out_at:'2026-11-30T10:00:00Z'},today),'inconsistent');
  assert.equal(visitMinutes({...completed,check_out_at:'inválido'}),null);
});
test('duração e corte D-1 excluem cancelamentos e hoje',()=>{
  const rows=[completed,base,{...base,status:'cancelled'},{...completed,scheduled_for:today},{...base,scheduled_for:today}].map(enrich);
  const m=visitMetrics(rows,today);
  assert.equal(m.due,2);assert.equal(m.effect,50);assert.equal(m.completed,2);assert.equal(m.mean,60);
});
test('dia sem visitas não produz percentual artificial',()=>{
  const m=visitMetrics([{...base,scheduled_for:today}].map(enrich),today);
  assert.equal(m.effect,null);assert.equal(m.mean,null);
});
