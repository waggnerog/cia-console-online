// A model describes a verified layout, not just an extension.
// Keep parsers independent. New models must pass fixtures and persistence QA.
export const IMPORT_MODELS=Object.freeze([
 Object.freeze({id:'csv-links-v1',format:'csv',extension:'.csv',label:'CSV com links',description:'Loja e link da foto; mapeamento de colunas e Cadastro Mestre.',status:'legacy',roles:['owner','admin','bko','analyst'],accept:'.csv,text/csv'}),
 Object.freeze({id:'involves-pptx-v1',format:'pptx',extension:'.pptx',label:'Involves — PowerPoint',description:'Relatório original de fotos, uma imagem por slide.',status:'candidate',roles:['owner','admin','bko'],accept:'.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation'}),
 Object.freeze({id:'excel-links-v1',format:'xlsx',extension:'.xlsx',label:'Excel com links',description:'Aguardando homologação com relatório real de fotos.',status:'planned',roles:[],accept:'.xlsx'})
]);
// Pilot only: no customer environment can activate candidate models until live acceptance.
export const PPTX_PILOT_WORKSPACE='7c1d838f-39dd-4a19-bc87-69d8a086e178';
export const isPptxPilot=workspace=>workspace===PPTX_PILOT_WORKSPACE;
export function modelsFor(role,{includePlanned=false}={}){
 return IMPORT_MODELS.filter(m=>m.roles.includes(role)||(includePlanned&&m.status==='planned'));
}
export function requireModel(id,file,role){
 const m=IMPORT_MODELS.find(x=>x.id===id);
 if(!m||m.status==='planned'||!m.roles.includes(role))throw new Error('Modelo não homologado ou sem permissão.');
 if(!file||!String(file.name||'').toLowerCase().endsWith(m.extension))throw new Error('Formato não corresponde ao modelo '+m.label+'.');
 return m;
}
// Shared evidence contract for new embedded-image models. No inferred values.
export function validateEmbeddedReport(report){
 if(!report||typeof report.environment!=='string'||!report.environment.trim()||!Array.isArray(report.rows)||!report.rows.length)throw new Error('Relatório sem ambiente ou fotos.');
 const seen=new Set();
 for(const row of report.rows){
  for(const field of ['code','store','promoter','research','rawDate','localDate','fingerprint','imageHash']){
   if(typeof row[field]!=='string'||!row[field].trim())throw new Error('Campo obrigatório ausente: '+field+' (registro '+row.slide+').');
  }
  if(!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(row.code)||!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2})?$/.test(row.localDate)||!Number.isFinite(Date.parse(row.localDate.length===10?row.localDate:row.localDate+'Z'))||!(/^[a-f0-9]{64}$/.test(row.imageHash)&&/^[a-f0-9]{64}$/.test(row.fingerprint)))throw new Error('Identificação inválida no registro '+row.slide+'.');
  if(!(row.blob instanceof Blob)||row.blob.size===0||row.blob.type!==row.mime||!['image/jpeg','image/png'].includes(row.mime)||!Number.isInteger(row.width)||!Number.isInteger(row.height)||row.width<1||row.height<1||row.environment!==report.environment)throw new Error('Imagem ou ambiente inválido no registro '+row.slide+'.');
  if(seen.has(row.fingerprint))throw new Error('Registro duplicado: '+row.slide+'.');
  seen.add(row.fingerprint);
 }
 return report;
}
// Conservative inter-format screening. An external URL without a known content
// hash cannot establish image equality. Never silently drop or approve it.
export function possibleCrossFormatConflicts(row,existing,offset){
 const day=row.localDate.slice(0,10);
 return existing.filter(e=>{
  if(e.id===row.id||e.store_id!==row.storeId)return false;
  const hash=e.metadata?.image_sha256;
  if(hash===row.imageHash)return true;
  if(typeof hash==='string'&&/^[a-f0-9]{64}$/.test(hash))return false;
  if(e.source==='csv_import'&&e.metadata?.source_format!=='pptx'){const priorDay=e.metadata?.source_local_day;return !priorDay||priorDay===day;}
  if(!e.captured_at)return true;
  const t=Date.parse(e.captured_at),sign=offset[0]==='-'?-1:1,minutes=sign*(Number(offset.slice(1,3))*60+Number(offset.slice(4,6)));
  if(!Number.isFinite(t)||!Number.isFinite(minutes))return true;
  const otherDay=new Date(t+minutes*60000).toISOString().slice(0,10);
  return otherDay===day;
 });
}

// Date-only identity for conservative cross-model matching, not timestamp parsing.
// Only explicit Brazilian or ISO calendar dates are accepted.
export function legacySourceDay(value){
 const s=String(value??'').trim();
 const iso=/^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(s),br=/^(\d{2})\/(\d{2})\/(\d{4})(?:$| )/.exec(s);
 if(!iso&&!br)return null;
 const [y,m,d]=iso?iso.slice(1):[br[3],br[2],br[1]];
 const day=y+'-'+m+'-'+d,t=new Date(day+'T00:00:00Z');
 return Number.isFinite(t.getTime())&&t.toISOString().slice(0,10)===day?day:null;
}
export function possibleLegacyConflict(rawDate,existing){
 const day=legacySourceDay(rawDate),original=existing.metadata?.source_date,prior=legacySourceDay(original);
 // Missing or untrustworthy date requires reconciliation; no date is invented.
 return !day||!prior||day===prior;
}
