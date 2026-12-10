import {parseInvolvesPptx} from './involvesPptx.js';
import {requireModel,validateEmbeddedReport,possibleCrossFormatConflicts,isPptxPilot} from './importModels.js';
const MODEL='involves-pptx-v1';

const normalize=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fail=m=>{throw new Error(m)};
const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const idFor=async(workspace,fingerprint)=>{
 const x=await sha(new TextEncoder().encode('CIA:PPTX:v1:'+workspace+':'+fingerprint));
 return x.slice(0,8)+'-'+x.slice(8,12)+'-8'+x.slice(13,16)+'-8'+x.slice(17,20)+'-'+x.slice(20,32);
};
const batches=(xs,n=100)=>Array.from({length:Math.ceil(xs.length/n)},(_,i)=>xs.slice(i*n,(i+1)*n));
function must(result){if(result.error)throw result.error;return result.data||[]}
async function paged(query){
 const result=[];for(let i=0;i<100000;i+=500){const page=must(await query(i,i+499));result.push(...page);if(page.length<500)return result}fail('Cadastro muito grande. Validação interrompida.');
}
function exactMatches(xs,key,value){return xs.filter(x=>normalize(x[key])===normalize(value))}
async function existingById(supabase,workspace,ids){
 const out=new Map();for(const group of batches(ids))for(const e of must(await supabase.from('evidences').select('id,store_id,promoter_id,operation_id,import_id,storage_path,metadata,captured_at').eq('workspace_id',workspace).in('id',group)))out.set(e.id,e);return out;
}
function verifyExisting(row,e,offset,operationId){
 if(!e||e.store_id!==row.storeId||e.promoter_id!==row.promoterId||e.operation_id!==operationId||e.storage_path!==row.path||e.metadata?.pptx_fingerprint!==row.fingerprint||e.metadata?.image_sha256!==row.imageHash||Date.parse(e.captured_at)!==Date.parse(row.localDate+offset))fail('Registro existente conflitante no slide '+row.slide+'.');
}
export async function preflightPptx(supabase,workspace,workspaceName,report){
 validateEmbeddedReport(report);
 if(normalize(report.environment)!==normalize(workspaceName))fail('Ambiente do relatório ('+report.environment+') diferente do ambiente selecionado ('+workspaceName+').');
 const codes=[...new Set(report.rows.map(r=>r.code))],stores=[];
 for(const group of batches(codes))stores.push(...must(await supabase.from('stores').select('id,code,name,network,region').eq('workspace_id',workspace).eq('active',true).in('code',group)));
 const people=await paged((a,b)=>supabase.from('people').select('id,full_name,person_role').eq('workspace_id',workspace).eq('person_role','promoter').order('id').range(a,b));
 const operations=await paged((a,b)=>supabase.from('operations').select('id,name').eq('workspace_id',workspace).eq('active',true).order('id').range(a,b));
 const problems=[],rows=[];
 for(const r of report.rows){
  const s=stores.filter(x=>x.code===r.code),p=exactMatches(people,'full_name',r.promoter);
  if(s.length!==1){problems.push('Slide '+r.slide+': PDV '+r.code+' não encontrado ou ambíguo no Cadastro Mestre.');continue}
  const registered=normalize(String(s[0].name).replace(new RegExp('^'+r.code+'\\s*[-–:]\\s*'),''));
  if(![normalize(r.store),normalize(r.clientStore)].includes(registered)){problems.push('Slide '+r.slide+': nome do PDV '+r.code+' diverge do Cadastro Mestre.');continue}
  if(p.length!==1){problems.push('Slide '+r.slide+': colaborador não encontrado ou ambíguo no Cadastro Mestre.');continue}
  if(r.blob.size>20*1024*1024){problems.push('Slide '+r.slide+': imagem excede o limite de 20 MB.');continue}
  const id=await idFor(workspace,r.fingerprint),ext=r.mime==='image/jpeg'?'jpg':'png';
  rows.push({...r,id,storeId:s[0].id,promoterId:p[0].id,network:s[0].network,region:s[0].region,path:workspace+'/pptx/'+id+'.'+ext});
 }
 if(!operations.length)problems.push('Não há operação ativa neste ambiente.');
 const existing=await existingById(supabase,workspace,rows.map(r=>r.id));
 return {rows,problems,operations,existing};
}
async function verifyCrossFormat(supabase,workspace,rows,offset){
 const other=[];
 for(const group of batches([...new Set(rows.map(r=>r.storeId))]))other.push(...await paged((a,b)=>supabase.from('evidences').select('id,store_id,captured_at,metadata,source').eq('workspace_id',workspace).in('store_id',group).order('id').range(a,b)));
 const issues=[];
 for(const row of rows){const possible=possibleCrossFormatConflicts(row,other,offset);if(possible.length)issues.push('Slide '+row.slide+' (PDV '+row.code+'): '+possible.length+' registro(s) possivelmente duplicado(s).')}
 if(issues.length)fail('Conciliação entre formatos necessária antes de importar. '+issues.join(' '));
}
async function ensureBlob(supabase,row){
 const bucket=supabase.storage.from('cia-evidencias');
 const {error}=await bucket.upload(row.path,row.blob,{contentType:row.mime,upsert:false});
 // Always read back: covers response loss, retry and existing path without overwrite.
 const {data,error:readErr}=await bucket.download(row.path);
 if(readErr||!data)fail('Não foi possível verificar a imagem do slide '+row.slide+': '+(readErr?.message||error?.message||''));
 if(await sha(await data.arrayBuffer())!==row.imageHash)fail('Imagem armazenada diverge do original no slide '+row.slide+'.');
}
export async function persistPptx({supabase,workspace,workspaceName,report,fileName,operationId,offset,assertContext}){
 if(!['-02:00','-03:00','-04:00','-05:00','+00:00'].includes(offset))fail('Confirme o fuso horário do relatório.');
 assertContext();
 const plan=await preflightPptx(supabase,workspace,workspaceName,report);
 if(plan.problems.length||plan.rows.length!==report.rows.length)fail(plan.problems.join('\n')||'Validação incompleta.');
 if(!plan.operations.some(o=>o.id===operationId))fail('Selecione uma operação ativa.');
 for(const r of plan.rows)if(plan.existing.has(r.id)){verifyExisting(r,plan.existing.get(r.id),offset,operationId);assertContext();await ensureBlob(supabase,r)}
 const pending=plan.rows.filter(r=>!plan.existing.has(r.id)),duplicates=plan.rows.length-pending.length;
 if(!pending.length)return {imported:0,duplicates};
 await verifyCrossFormat(supabase,workspace,pending,offset);
 assertContext();
 const {data:imp,error}=await supabase.from('imports').insert({workspace_id:workspace,operation_id:operationId,file_name:fileName,status:'processing',mapping:{source_format:'pptx',source_model:MODEL,source_environment:report.environment,period:report.period,offset,expected_ids:pending.map(r=>r.id)}}).select('id').single();
 if(error)throw error;
 let committed=false;
 try{
  for(const r of pending){assertContext();await ensureBlob(supabase,r)}
  assertContext();
  const {error:insertErr}=await supabase.from('evidences').insert(pending.map(r=>({
   id:r.id,workspace_id:workspace,operation_id:operationId,store_id:r.storeId,promoter_id:r.promoterId,import_id:imp.id,
   // Existing RLS and check constraint use csv_import as the generic imported source.
   source:'csv_import',status:'pending',storage_path:r.path,original_file_name:'slide-'+r.slide+(r.mime==='image/jpeg'?'.jpg':'.png'),captured_at:new Date(r.localDate+offset).toISOString(),
   metadata:{source_format:'pptx',source_model:MODEL,source_environment:r.environment,source_file:fileName,source_slide:r.slide,source_date:r.rawDate,source_local_day:r.localDate.slice(0,10),source_offset:offset,source_store_code:r.code,source_store_name:r.store,client_store:r.clientStore,address:r.address,city:r.city,uf:r.uf,promoter:r.promoter,task:r.research,classification:r.answer,raw_text:r.rawText,image_sha256:r.imageHash,pptx_fingerprint:r.fingerprint,image_width:r.width,image_height:r.height,network:r.network,region:r.region}
  })));
  // UUID primary key prevents duplicates even if two users race. Verify server rows,
  // including after ambiguous transport errors, before claiming completion.
  const persisted=await existingById(supabase,workspace,pending.map(r=>r.id));
  if(persisted.size!==pending.length)throw insertErr||new Error('O banco não confirmou todas as fotos; reenvie para retomar com segurança.');
  for(const r of pending)verifyExisting(r,persisted.get(r.id),offset,operationId);
  committed=true;
  const imported=pending.filter(r=>persisted.get(r.id).import_id===imp.id).length;
  const {data:finished,error:finishErr}=await supabase.from('imports').update({status:'completed',valid_rows:imported,error_rows:0,completed_at:new Date().toISOString()}).eq('workspace_id',workspace).eq('id',imp.id).select('id,status,valid_rows,error_rows').single();
  if(finishErr||finished?.status!=='completed'||finished?.valid_rows!==imported)throw new Error('Fotos gravadas, mas o histórico não foi finalizado. Não reenvie sem conferir o histórico.');
  return {imported,duplicates:duplicates+pending.length-imported};
 }catch(e){
  // Do not delete objects: BKO cannot delete, and a concurrent import may own them.
  // Deterministic paths and byte verification make retry safe.
  if(!committed)await supabase.from('imports').update({status:'failed',valid_rows:0,error_rows:pending.length,completed_at:new Date().toISOString()}).eq('workspace_id',workspace).eq('id',imp.id);
  throw e;
 }
}
export function openPptxImport({supabase,state,modal,loadCloudRows,render}){
 const workspace=state.membership?.workspace_id,workspaceName=state.workspace?.name,user=state.user?.id,role=state.membership?.role;
 const assertContext=()=>{if(!isPptxPilot(workspace)||state.membership?.workspace_id!==workspace||state.user?.id!==user||!['owner','admin','bko'].includes(state.membership?.role)||!state.services?.bko_enabled)fail('Ambiente ou permissão alterados. Reinicie a importação.')};
 const r=modal('<header><div><small>IMPORTAÇÃO · POWERPOINT</small><h2>Importar fotos do Involves</h2></div><button data-close>×</button></header><div class="modal-body"><p>1. Selecione o relatório .PPTX. 2. Confira os dados. 3. Clique em Concluir importação.</p><input type="file" id="pptxInput" accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"><div id="pptxStatus" aria-live="polite" style="margin-top:12px"></div></div><footer style="position:sticky;bottom:0;background:white;display:flex;flex-direction:column;align-items:stretch;z-index:2"><p id="pptxHint" role="status" style="margin:0;font-size:13px;color:#475569">Selecione um arquivo para começar.</p><button id="pptxSave" class="primary wide" style="width:100%;min-height:44px" disabled>Concluir importação</button></footer>');
 const status=r.querySelector('#pptxStatus'),input=r.querySelector('#pptxInput'),btn=r.querySelector('#pptxSave'),hint=r.querySelector('#pptxHint');let generation=0, busy=false, ready=null;
 const setHint=s=>{hint.textContent=s};
 if(!isPptxPilot(workspace)||!['owner','admin','bko'].includes(role)){input.disabled=true;setHint('Modelo em homologação, disponível apenas no ambiente de teste autorizado.');return}
 const validate=async()=>{
  const file=input.files?.[0],run=++generation;if(!file||busy)return;
  busy=true;ready=null;btn.disabled=true;btn.textContent='Validando arquivo…';input.disabled=true;status.textContent='Validando estrutura, imagens e Cadastro Mestre…';setHint('Nenhuma foto será gravada nesta etapa.');
  try{
   assertContext();requireModel(MODEL,file,role);
   const report=validateEmbeddedReport(await parseInvolvesPptx(file));
   const plan=await preflightPptx(supabase,workspace,workspaceName,report);
   if(run!==generation||!r.isConnected)return;
   const counts='<p><b>'+report.rows.length+' fotos</b> · '+new Set(report.rows.map(x=>x.code)).size+' PDVs · '+new Set(report.rows.map(x=>x.promoter)).size+' colaboradores · '+plan.existing.size+' já registradas.</p><p>'+safe(report.environment)+' · '+safe(report.period)+'</p>';
   const detail='<details><summary>Conferir todos os slides</summary><div style="max-height:180px;overflow:auto">'+report.rows.map(x=>'<p>Slide '+x.slide+' · '+safe(x.code)+' · '+safe(x.clientStore)+' · '+safe(x.promoter)+' · '+safe(x.rawDate)+' · '+safe(x.research)+'</p>').join('')+'</div></details>';
   if(plan.problems.length){status.innerHTML=counts+detail+'<p><b>Importação bloqueada.</b></p><ul>'+plan.problems.map(x=>'<li>'+safe(x)+'</li>').join('')+'</ul>';setHint('Corrija as pendências acima ou selecione outro arquivo.');return}
   status.innerHTML=counts+detail+'<div style="display:grid;gap:12px;margin-top:14px"><label style="display:grid;gap:4px">Operação<select id="pptxOp" style="width:100%"><option value="">Selecione</option>'+plan.operations.map(x=>'<option value="'+safe(x.id)+'">'+safe(x.name)+'</option>').join('')+'</select></label><label style="display:grid;gap:4px">Fuso horário do relatório<select id="pptxOffset" style="width:100%"><option value="">Confirme o fuso</option><option value="-03:00">UTC−03 (Brasília)</option><option value="-04:00">UTC−04</option><option value="-05:00">UTC−05</option><option value="-02:00">UTC−02</option><option value="+00:00">UTC</option></select></label><p>Possíveis duplicidades entre modelos serão bloqueadas.</p><label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="pptxConfirm" style="width:18px;height:18px;flex:none"> Conferi a operação, o fuso e o relatório original.</label><p id="pptxResult" aria-live="polite"></p></div>';
   const op=status.querySelector('#pptxOp'),tz=status.querySelector('#pptxOffset'),confirm=status.querySelector('#pptxConfirm'),result=status.querySelector('#pptxResult');
   if(plan.operations.length===1)op.value=plan.operations[0].id;
   if(state.workspace?.settings?.timezone==='America/Sao_Paulo')tz.value='-03:00';
   const sync=()=>{btn.disabled=busy||!(op.value&&tz.value&&confirm.checked);setHint(!op.value?'Selecione a operação.':!tz.value?'Confirme o fuso horário.':!confirm.checked?'Marque a confirmação acima para liberar o botão.':'Tudo pronto. Clique em Concluir importação.')};
   ready={file,report,op,tz,confirm,result,sync};[op,tz,confirm].forEach(x=>x.onchange=sync);
  }catch(e){if(run===generation){status.textContent='Importação bloqueada: '+(e?.message||String(e));setHint('Nenhuma foto foi importada. Confira o motivo acima e selecione outro arquivo.')}}
  finally{if(run===generation){busy=false;input.disabled=false;btn.textContent='Concluir importação';if(ready)ready.sync()}}
 };
 input.addEventListener('change',validate);
 btn.onclick=async()=>{
  if(!ready||busy||btn.disabled)return;
  const {file,report,op,tz,confirm,result,sync}=ready;
  busy=true;btn.disabled=true;input.disabled=true;op.disabled=true;tz.disabled=true;confirm.disabled=true;btn.textContent='Importando…';
  setHint('Gravando e verificando as imagens. Não feche esta janela.');result.textContent='';
  const closers=[...r.querySelectorAll('[data-close]')].map(x=>[x,x.onclick]);closers.forEach(([x])=>x.onclick=()=>{});
  try{
   const done=await persistPptx({supabase,workspace,workspaceName,report,fileName:file.name,operationId:op.value,offset:tz.value,assertContext});
   result.textContent=done.imported+' foto(s) confirmada(s) no banco; '+done.duplicates+' já registradas.';
   setHint(result.textContent);btn.textContent='Fechar e ver fotos';btn.disabled=false;ready=null;
   btn.onclick=()=>{r.remove();render()};
   try{await loadCloudRows();render()}catch(e){setHint(result.textContent+' Atualize a página para recarregar o visualizador.')}
  }catch(e){result.textContent='Importação interrompida: '+(e?.message||String(e));busy=false;input.disabled=false;op.disabled=false;tz.disabled=false;confirm.disabled=false;btn.textContent='Concluir importação';sync();setHint(result.textContent)}
  finally{closers.forEach(([x,fn])=>x.onclick=fn)}
 };
}
