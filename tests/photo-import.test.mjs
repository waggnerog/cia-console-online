import test from 'node:test';
import {adjustmentMessage} from '../src/lib/adjustmentMessage.js';
import {photoGeometry} from '../src/lib/photoGeometry.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {isPptxPilot,PPTX_PILOT_WORKSPACE,modelsFor,requireModel,validateEmbeddedReport,possibleCrossFormatConflicts,legacySourceDay,possibleLegacyConflict} from '../src/lib/importModels.js';
import {preflightPptx,persistPptx} from '../src/lib/pptxImport.js';

const sha=b=>createHash('sha256').update(b).digest('hex');
const workspace='qa-workspace', operationId='qa-operation', storeId='qa-store', promoterId='qa-promoter';
function fixture(n=2){
 return {environment:'QA',period:'2026-12-08',slideCount:n+1,rows:Array.from({length:n},(_,i)=>{
  const bytes=Buffer.from('synthetic image bytes '+i);
  return {slide:i+2,environment:'QA',code:'100',store:'LOJA TESTE',clientStore:'LOJA TESTE',promoter:'PROMOTOR TESTE',research:'FOTOS DEPOIS',answer:'DEPOIS',rawDate:'08/12/2026 17:00:00',localDate:'2026-12-08T17:00:00',mime:'image/png',blob:new Blob([bytes],{type:'image/png'}),width:1,height:1,imageHash:sha(bytes),fingerprint:sha('record '+i)};
 })};
}
// Simulates only the query/storage contract; not a replacement for live RLS QA.
function fakeSupabase(){
 const db={stores:[{id:storeId,workspace_id:workspace,active:true,code:'100',name:'LOJA TESTE',network:'TESTE',region:'TESTE'}],people:[{id:promoterId,workspace_id:workspace,full_name:'PROMOTOR TESTE',person_role:'promoter'}],operations:[{id:operationId,workspace_id:workspace,active:true,name:'TESTE'}],evidences:[],imports:[]};
 const objects=new Map();let serial=0,failDownload=false,failInsert=false;
 class Query{
  constructor(table){this.table=table;this.filters=[];this.mode='select';this.bounds=[0,Infinity];this.one=false;}
  select(){return this}eq(k,v){this.filters.push(r=>k.startsWith('metadata->>')?r.metadata?.[k.slice(11)]===v:r[k]===v);return this}is(k,v){return this.eq(k,v)}in(k,vs){this.filters.push(r=>vs.includes(r[k]));return this}
  order(){return this}range(a,b){this.bounds=[a,b];return this}single(){this.one=true;return this}
  insert(x){this.mode='insert';this.payload=Array.isArray(x)?x:[x];return this}
  update(x){this.mode='update';this.payload=x;return this}
  then(resolve,reject){try{let rows=db[this.table].filter(r=>this.filters.every(f=>f(r)));
    if(this.mode==='insert'){
     if(this.table==='evidences'&&failInsert)return resolve({data:null,error:new Error('insert blocked')});
     rows=this.payload.map(x=>({...x,id:x.id||'import-'+(++serial)}));
     if(rows.some(r=>db[this.table].some(x=>x.id===r.id)))return resolve({data:null,error:new Error('duplicate id')});
     db[this.table].push(...rows);
    }else if(this.mode==='update')rows.forEach(r=>Object.assign(r,this.payload));
    rows=rows.slice(this.bounds[0],this.bounds[1]+1);
    return resolve({data:this.one?rows[0]:rows,error:null});
   }catch(e){return reject(e)}}
 }
 const supabase={from:t=>new Query(t),storage:{from:()=>({
  upload:async(path,blob)=>{if(objects.has(path))return {error:new Error('already exists')};objects.set(path,blob);return {error:null}},
  download:async path=>failDownload?{data:null,error:new Error('read blocked')}:{data:objects.get(path)||null,error:null}
 })}};
 return {supabase,db,objects,setReadFailure:v=>failDownload=v,setInsertFailure:v=>failInsert=v};
}
const args=(f,report=fixture())=>({supabase:f.supabase,workspace,workspaceName:'QA',report,fileName:'test.pptx',operationId,offset:'-03:00',assertContext:()=>{}});
test('model selection: CSV and PPTX independent, Excel not yet enabled, role and extension checks',()=>{
 assert.deepEqual(modelsFor('bko').map(x=>x.id),['csv-links-v1','involves-pptx-v1']);
 assert.deepEqual(modelsFor('analyst').map(x=>x.id),['csv-links-v1']);
 assert.equal(requireModel('involves-pptx-v1',{name:'TEST.PPTX'},'bko').format,'pptx');
 assert.throws(()=>requireModel('excel-links-v1',{name:'test.xlsx'},'bko'));
 assert.throws(()=>requireModel('involves-pptx-v1',{name:'test.csv'},'bko'));
 assert.throws(()=>requireModel('involves-pptx-v1',{name:'test.pptx'},'viewer'));
});
test('common validation: distinct photos at same timestamp; missing fields, duplicate fingerprint and wrong image type rejected',()=>{
 const f=fixture();assert.equal(validateEmbeddedReport(f).rows.length,2);
 assert.throws(()=>validateEmbeddedReport({...f,rows:[f.rows[0],f.rows[0]]}),/duplicado/);
 assert.throws(()=>validateEmbeddedReport({...f,rows:[{...f.rows[0],promoter:''}]}));
 assert.throws(()=>validateEmbeddedReport({...f,rows:[{...f.rows[0],mime:'image/jpeg'}]}));
});
test('date-only identity: Brazilian and ISO dates, invalid and missing dates',()=>{
 assert.equal(legacySourceDay('08/12/2026 17:00:00'),'2026-12-08');
 assert.equal(legacySourceDay('2026-12-08T23:00:00Z'),'2026-12-08');
 assert.equal(legacySourceDay('31/02/2026'),null);
 assert.equal(legacySourceDay(''),null);
 const e={metadata:{source_date:'08/12/2026 17:00:00'}};
 assert.equal(possibleLegacyConflict('08/12/2026',e),true);
 assert.equal(possibleLegacyConflict('09/12/2026',e),false);
 assert.equal(possibleLegacyConflict('',e),true);
});
test('cross-format screening: same known hash or unresolved legacy date blocked; distinct hash allowed',()=>{
 const row={...fixture(1).rows[0],id:'new',storeId};
 const e={id:'old',store_id:storeId,source:'csv_import',captured_at:'2026-12-08T20:00:00Z',metadata:{}};
 assert.equal(possibleCrossFormatConflicts(row,[e],'-03:00').length,1);
 assert.equal(possibleCrossFormatConflicts(row,[{...e,metadata:{source_local_day:'2026-12-09'}}],'-03:00').length,0);
 assert.equal(possibleCrossFormatConflicts(row,[{...e,metadata:{image_sha256:row.imageHash}}],'-03:00').length,1);
 assert.equal(possibleCrossFormatConflicts(row,[{...e,metadata:{image_sha256:'f'.repeat(64)}}],'-03:00').length,0);
 assert.equal(possibleCrossFormatConflicts(row,[{...e,id:'new'}],'-03:00').length,0);
});
test('preflight preserves source information without master registration and never links mismatched environments',async()=>{
 const f=fakeSupabase();
 const different=await preflightPptx(f.supabase,workspace,'OTHER',fixture());
 assert.equal(different.problems.length,0);assert.equal(different.rows.length,2);assert.equal(different.rows[0].storeId,null);assert.equal(different.rows[0].promoterId,null);
 f.db.stores=[];const missing=await preflightPptx(f.supabase,workspace,'QA',fixture());assert.equal(missing.problems.length,0);assert.equal(missing.rows[0].storeId,null);
 f.db.stores.push({id:storeId,workspace_id:workspace,active:true,code:'100',name:'LOJA TESTE'});
 f.db.people.push({...f.db.people[0],id:'other'});
 const ambiguous=await preflightPptx(f.supabase,workspace,'QA',fixture());assert.equal(ambiguous.rows[0].storeId,storeId);assert.equal(ambiguous.rows[0].promoterId,null);assert.ok(ambiguous.warnings.length);
});
test('import external report without master links and reimport idempotently',async()=>{
 const f=fakeSupabase(),report=fixture();report.environment='EXTERNAL';for(const r of report.rows){r.environment='EXTERNAL';r.store='REDE A - LOJA B';}
 const a={...args(f,report),operationId:null};assert.deepEqual(await persistPptx(a),{imported:2,duplicates:0});const e=f.db.evidences[0];assert.equal(e.store_id,null);assert.equal(e.promoter_id,null);assert.equal(e.operation_id,null);assert.equal(e.metadata.source_environment,'EXTERNAL');assert.equal(e.metadata.network,'REDE A');assert.equal(e.metadata.network_origin,'inferred_store_name');
 assert.deepEqual(await persistPptx(a),{imported:0,duplicates:2});
});
test('simulated storage and database: verified import, history, repeat without duplicate and original metadata',async()=>{
 const f=fakeSupabase(),a=args(f);
 assert.deepEqual(await persistPptx(a),{imported:2,duplicates:0});
 assert.equal(f.db.evidences.length,2);assert.equal(f.objects.size,2);
 assert.equal(f.db.imports[0].status,'completed');assert.equal(f.db.imports[0].valid_rows,2);
 assert.equal(f.db.evidences[0].metadata.source_model,'involves-pptx-v1');
 assert.equal(f.db.evidences[0].captured_at,'2026-12-08T20:00:00.000Z');
 assert.deepEqual(await persistPptx(a),{imported:0,duplicates:2});
 assert.equal(f.db.evidences.length,2);assert.equal(f.db.imports.length,1);
 const path=f.db.evidences[0].storage_path;f.objects.set(path,new Blob(['tampered']));
 await assert.rejects(()=>persistPptx(a),/diverge/);
});
test('simulated failure: unreadable image leaves no evidence and retry succeeds',async()=>{
 const f=fakeSupabase(),a=args(f);f.setReadFailure(true);
 await assert.rejects(()=>persistPptx(a),/verificar a imagem/);assert.equal(f.db.evidences.length,0);assert.equal(f.db.imports[0].status,'failed');
 f.setReadFailure(false);assert.deepEqual(await persistPptx(a),{imported:2,duplicates:0});assert.equal(f.db.evidences.length,2);
});
test('simulated failure: database rejects batch, deterministic objects allow retry',async()=>{
 const f=fakeSupabase(),a=args(f);f.setInsertFailure(true);
 await assert.rejects(()=>persistPptx(a),/insert blocked/);assert.equal(f.db.evidences.length,0);assert.equal(f.objects.size,2);assert.equal(f.db.imports[0].status,'failed');
 f.setInsertFailure(false);assert.deepEqual(await persistPptx(a),{imported:2,duplicates:0});
});
test('simulated cross-format conflict: no new evidence or import history on ambiguous legacy data',async()=>{
 const f=fakeSupabase(),a=args(f);
 f.db.evidences.push({id:'old',workspace_id:workspace,store_id:storeId,source:'csv_import',metadata:{source_format:'csv',source_local_day:'2026-12-08'}});
 await assert.rejects(()=>persistPptx(a),/Conciliação/);assert.equal(f.db.evidences.length,1);assert.equal(f.db.imports.length,0);assert.equal(f.objects.size,0);
 f.db.evidences[0].metadata.source_local_day='2026-12-09';
 assert.deepEqual(await persistPptx(a),{imported:2,duplicates:0});
});

test('pilot stays isolated from all other workspaces',()=>{assert.equal(isPptxPilot(PPTX_PILOT_WORKSPACE),true);assert.equal(isPptxPilot('customer-workspace'),false);assert.equal(isPptxPilot(undefined),false);const f=fixture(1);f.rows[0].code='TESTE-001';assert.equal(validateEmbeddedReport(f).rows.length,1);});

test('date-only external photo keeps capture time null and original day',async()=>{const f=fakeSupabase(),report=fixture(1);report.rows[0].localDate='2026-12-08';report.rows[0].rawDate='08/12/2026';const a=args(f,report);assert.deepEqual(await persistPptx(a),{imported:1,duplicates:0});assert.equal(f.db.evidences[0].captured_at,null);assert.equal(f.db.evidences[0].metadata.source_time_precision,'date');assert.equal(f.db.evidences[0].metadata.source_local_day,'2026-12-08');assert.deepEqual(await persistPptx(a),{imported:0,duplicates:1});});


test('BKO fit preserves the complete photo for portrait, landscape, square and panoramic originals',()=>{
 for(const [vw,vh] of [[714,402],[900,620],[290,360],[320,140],[1920,1080]]){
  for(const [w,h] of [[960,1280],[1080,1440],[1440,1080],[1024,1024],[6000,400],[400,6000],[32,32]]){
   for(const angle of [0,90,180,270]){
    const g=photoGeometry(vw,vh,w,h,angle);
    const swap=angle===90||angle===270;
    assert.ok((swap?g.height:g.width)<=vw+1e-7);
    assert.ok((swap?g.width:g.height)<=vh+1e-7);
    assert.ok(Math.abs(g.width/g.height-w/h)<1e-9);
    assert.equal(g.canvasWidth,vw);
    assert.equal(g.canvasHeight,vh);
   }
  }
 }
});
test('BKO zoom uses a scrollable canvas and reset restores the full frame',()=>{
 const fit=photoGeometry(714,402,960,1280);
 assert.equal(fit.height,402);
 assert.equal(fit.width,301.5);
 const zoom=photoGeometry(714,402,960,1280,0,2.4);
 assert.ok(zoom.canvasHeight>402);
 assert.ok(zoom.canvasWidth>=zoom.width);
 const rotated=photoGeometry(714,402,960,1280,90,2.4);
 assert.ok(rotated.canvasWidth>=rotated.height);
 assert.ok(rotated.canvasHeight>=rotated.width);
 assert.deepEqual(photoGeometry(714,402,960,1280,0,1),fit);
 assert.equal(photoGeometry(0,402,960,1280),null);
 assert.equal(photoGeometry(714,402,0,0),null);
});


test('BKO expanded view fits the same original at desktop and mobile sizes, then restores normal fit',()=>{
 for(const [w,h] of [[960,1280],[1440,1080],[6000,400]]){
  for(const angle of [0,90,180,270]){
   const normal=photoGeometry(640,420,w,h,angle);
   const expanded=photoGeometry(1828,980,w,h,angle);
   const mobile=photoGeometry(322,680,w,h,angle);
   assert.ok(expanded.width>=normal.width);
   assert.ok(expanded.height>=normal.height);
   for(const [g,vw,vh] of [[expanded,1828,980],[mobile,322,680]]){
    const swap=angle===90||angle===270;
    assert.ok((swap?g.height:g.width)<=vw+1e-7);
    assert.ok((swap?g.width:g.height)<=vh+1e-7);
    assert.equal(g.canvasWidth,vw);
    assert.equal(g.canvasHeight,vh);
   }
   assert.deepEqual(photoGeometry(640,420,w,h,angle),normal);
  }
 }
});


test('WhatsApp message uses a short photo link, clear labels and direct instructions for promoter',()=>{
 const link='https://app.usecia.com/#foto=ABCDEFGHIJKLMNOPQRSTUV';
 const msg=adjustmentMessage({store:'ASSAI - LONDRINA',code:'3200',task:'Fotos depois',promoter:'JOÃO VITOR'},{type:'Produto sem preço',detail:'regularizar o preço.',note:'Segunda prateleira.',recipient:{key:'promoter',name:'JOÃO VITOR'},when:'08/12/2026 17:49:55',link});
 assert.match(msg,/Olá, João!/);
 assert.ok(msg.includes('*Loja:* ASSAI - LONDRINA (PDV 3200)'));
 assert.ok(msg.includes('*Data da foto:* 08/12/2026 17:49:55'));
 assert.ok(msg.includes('*Foto para conferência:*\n'+link));
 assert.ok(msg.includes('Por favor, regularizar o preço.'));
 assert.ok(!msg.includes('Destinatário:'));
 assert.ok(!msg.includes('oriente a equipe'));
 assert.equal(msg.split(link).length,2);
});
test('WhatsApp supervisor message identifies promoter and does not invent dates or links',()=>{
 const msg=adjustmentMessage({store:'Loja B',task:'Ponta de gôndola',promoter:'Ana'},{type:'Organização da gôndola',detail:'organizar a gôndola.',recipient:{key:'supervisor',name:'—'},when:'Data não informada'});
 assert.ok(msg.includes('Olá! Tudo bem?'));
 assert.ok(msg.includes('*Promotor:* Ana'));
 assert.ok(msg.includes('oriente a equipe a organizar'));
 assert.ok(!msg.includes('https://'));
 assert.ok(!msg.includes('undefined'));
 assert.ok(msg.includes('Data não informada'));
});
