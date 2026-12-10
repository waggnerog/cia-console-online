// Strict parser for the one-photo-per-slide Involves report. No network or OCR.
const P='http://schemas.openxmlformats.org/presentationml/2006/main';
const A='http://schemas.openxmlformats.org/drawingml/2006/main';
const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PR='http://schemas.openxmlformats.org/package/2006/relationships';
const MAX=100*1024*1024, ITEM=24*1024*1024;
const fail=m=>{throw new Error(m)};
const all=(n,ns,name)=>Array.from(n.getElementsByTagNameNS(ns,name));
const text=n=>all(n,A,'p').map(p=>Array.from(p.children).map(c=>c.namespaceURI===A&&c.localName==='br'?'\n':all(c,A,'t').map(t=>t.textContent).join('')).join('')).join('\n');
const normalize=s=>String(s).normalize('NFC').trim().replace(/\s+/g,' ');
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let k=0;k<8;k++)i=i&1?0xedb88320^(i>>>1):i>>>1;return i>>>0});
function crc(b){let n=0xffffffff;for(const x of b)n=crcTable[(n^x)&255]^(n>>>8);return (n^0xffffffff)>>>0}
async function unzip(file){
 if(!file.size||file.size>MAX)fail('PPTX vazio ou acima de 100 MB.');
 const bytes=new Uint8Array(await file.arrayBuffer()),v=new DataView(bytes.buffer),u16=o=>v.getUint16(o,true),u32=o=>v.getUint32(o,true),dec=new TextDecoder('utf-8',{fatal:true});
 let end=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){end=i;break}
 if(end<0||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))fail('ZIP inválido ou dividido.');
 const count=u16(end+10),offset=u32(end+16),size=u32(end+12),entries=new Map();
 if(!count||count>10000||offset+size!==end)fail('Diretório ZIP incompatível.');
 let pos=offset,total=0;
 for(let i=0;i<count;i++){
  if(pos+46>end||u32(pos)!==0x02014b50)fail('Diretório ZIP corrompido.');
  const flags=u16(pos+8),method=u16(pos+10),checksum=u32(pos+16),packed=u32(pos+20),length=u32(pos+24),nl=u16(pos+28),xl=u16(pos+30),cl=u16(pos+32),local=u32(pos+42),next=pos+46+nl+xl+cl;
  if(next>end||flags&1||![0,8].includes(method)||length>ITEM||(total+=length)>MAX*3)fail('Entrada ZIP incompatível ou acima do limite.');
  const name=dec.decode(bytes.subarray(pos+46,pos+46+nl));
  if(!name||entries.has(name)||name.includes('\\')||name.startsWith('/')||name.split('/').includes('..'))fail('Caminho ZIP inválido.');
  if(local+30>offset||u32(local)!==0x04034b50||u16(local+8)!==method)fail('Cabeçalho ZIP inválido.');
  const lnl=u16(local+26),lxl=u16(local+28),start=local+30+lnl+lxl;
  if(start+packed>offset||dec.decode(bytes.subarray(local+30,local+30+lnl))!==name)fail('Entrada ZIP corrompida.');
  entries.set(name,{method,checksum,packed,length,start});pos=next;
 }
 if(pos!==end)fail('Diretório ZIP incompleto.');
 return async name=>{
  const e=entries.get(name);if(!e)fail('Parte do PPTX ausente: '+name);
  let data=bytes.slice(e.start,e.start+e.packed);
  if(e.method===8){const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();const chunks=[];let n=0;try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>e.length)fail('Tamanho descompactado inválido.');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}data=new Uint8Array(n);let p=0;for(const c of chunks){data.set(c,p);p+=c.length}}
  if(data.length!==e.length||crc(data)!==e.checksum)fail('Parte do PPTX corrompida: '+name);return data;
 };
}
function xml(b){const s=new TextDecoder('utf-8',{fatal:true}).decode(b);if(/<!DOCTYPE|<!ENTITY/i.test(s))fail('XML não permitido.');const d=new DOMParser().parseFromString(s,'application/xml');if(d.getElementsByTagName('parsererror').length)fail('XML inválido.');return d}
function relPath(p){const i=p.lastIndexOf('/');return p.slice(0,i+1)+'_rels/'+p.slice(i+1)+'.rels'}
function target(part,t){if(!t||t.includes('\\')||/[?#%:]/.test(t))fail('Referência externa ou inválida.');const stack=t.startsWith('/')?[]:part.split('/').slice(0,-1);for(const x of t.split('/')){if(!x||x==='.')continue;if(x==='..'){if(!stack.length)fail('Referência fora do PPTX.');stack.pop()}else stack.push(x)}return stack.join('/')}
function resolve(doc,part,id,type){const matches=all(doc,PR,'Relationship').filter(r=>r.getAttribute('Id')===id);if(matches.length!==1||matches[0].getAttribute('TargetMode')==='External'||matches[0].getAttribute('Type')!==R+'/'+type)fail('Referência '+type+' inválida.');return target(part,matches[0].getAttribute('Target'))}
function timestamp(s){const m=/^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);if(!m)fail('Data inválida: '+s);const [d,mo,y,h,mi,se]=m.slice(1).map(x=>Number(x??0)),t=new Date(Date.UTC(y,mo-1,d,h,mi,se));if(t.getUTCFullYear()!==y||t.getUTCMonth()!==mo-1||t.getUTCDate()!==d||t.getUTCHours()!==h||t.getUTCMinutes()!==mi||t.getUTCSeconds()!==se)fail('Data inexistente: '+s);return t.toISOString().slice(0,m[4]===undefined?10:19)}
function fields(lines){const get=(re,required=true)=>{const hits=lines.map(l=>l.match(re)).filter(Boolean);if(hits.length>1||(required&&!hits.length))fail('Campo ausente ou ambíguo: '+re.source);return hits.length?normalize(hits[0][1]):''};const title=get(/^([A-Za-z0-9][A-Za-z0-9._-]*\s+-\s+.+)$/),m=/^([A-Za-z0-9][A-Za-z0-9._-]*)\s+-\s+(.+)$/.exec(title),city=get(/^(.+\/[A-Z]{2})$/),cityMatch=/^(.+)\/([A-Z]{2})$/.exec(city),rawDate=get(/^Data:\s*(.+)$/i),research=get(/^Nome da Pesquisa:\s*(.+)$/i),answer=get(/^A FOTO QUE SERÁ ENVIADA É DO ANTES OU DEPOIS\?:\s*(.+)$/i,false);if(/^FOTOS?\s+(ANTES|DEPOIS)$/i.test(research)&&answer.toUpperCase()!==research.split(/\s+/).pop().toUpperCase())fail('Classificação contraditória ou ausente.');return {code:m[1],store:m[2],clientStore:get(/^PDV CLIENTE:\s*(.+)$/i),address:get(/^Endereço:\s*(.+)$/i),city:cityMatch[1],uf:cityMatch[2],rawDate,localDate:timestamp(rawDate),promoter:get(/^Colaborador:\s*(.+)$/i),research,answer:answer||null,rawText:lines.join('\n')}}
export async function parseInvolvesPptx(file){
 const read=await unzip(file),part='ppt/presentation.xml',pres=xml(await read(part)),rels=xml(await read(relPath(part))),ids=all(pres,P,'sldId');if(ids.length<2||ids.length>2000)fail('Quantidade de slides incompatível.');
 const rows=[],seen=new Set();let environment='',period='';
 for(const [i,id] of ids.entries()){
  try{
   const path=resolve(rels,part,id.getAttributeNS(R,'id'),'slide'),doc=xml(await read(path)),lines=all(doc,P,'sp').flatMap(s=>text(s).split('\n')).map(normalize).filter(Boolean),pics=all(doc,P,'pic');
   if(i===0){const env=lines.filter(l=>/^Ambiente:\s*\S/i.test(l)),per=lines.filter(l=>/^De \d{2}\/\d{2}\/\d{4},? .* até /i.test(l));if(pics.length||!lines.includes('Relatório de Fotos')||env.length!==1||per.length!==1)fail('Capa do relatório Involves não reconhecida.');environment=env[0].replace(/^Ambiente:\s*/i,'');period=per[0];continue}
   if(pics.length!==1)fail('Esperada exatamente uma foto por slide.');
   const f=fields(lines),blips=all(pics[0],A,'blip');if(blips.length!==1||blips[0].hasAttributeNS(R,'link'))fail('Foto externa ou ambígua.');
   const media=resolve(xml(await read(relPath(path))),path,blips[0].getAttributeNS(R,'embed'),'image');if(!media.startsWith('ppt/media/'))fail('Imagem fora da pasta de mídia.');
   const data=await read(media),jpg=data[0]===255&&data[1]===216&&data[2]===255,png=[137,80,78,71,13,10,26,10].every((x,j)=>data[j]===x);if(!jpg&&!png)fail('Imagem não é JPEG ou PNG.');
   const mime=jpg?'image/jpeg':'image/png',blob=new Blob([data],{type:mime}),bitmap=await createImageBitmap(blob),width=bitmap.width,height=bitmap.height;bitmap.close();if(!width||!height)fail('Imagem inválida.');
   const imageHash=await hash(data),fingerprint=await hash(new TextEncoder().encode(JSON.stringify([environment,f.code,f.localDate,f.promoter,f.research,f.answer,imageHash])));
   if(seen.has(fingerprint))fail('Foto e metadados repetidos no mesmo relatório.');seen.add(fingerprint);
   rows.push({...f,slide:i+1,environment,blob,mime,width,height,imageHash,fingerprint});
  }catch(e){fail('Slide '+(i+1)+': '+e.message)}
 }
 return {environment,period,slideCount:ids.length,rows};
}
