import { createClient } from '@supabase/supabase-js';
import { openPptxImport } from './lib/pptxImport.js';
import { modelsFor,requireModel,legacySourceDay,possibleLegacyConflict,isPptxPilot } from './lib/importModels.js';
import './styles/evidencias.css';
import './styles/cia-design.css';
import { photoGeometry } from './lib/photoGeometry.js';
import { adjustmentMessage } from './lib/adjustmentMessage.js';

const SB_URL = import.meta.env.VITE_SUPABASE_URL || 'https://naaqdwjtastjnckizfqd.supabase.co';
const SB_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_YzXtLMPE--5I7yvxkOgikQ_eYZ13h4V';
export const supabase = SB_URL && SB_KEY ? createClient(SB_URL, SB_KEY, { auth:{ persistSession:true, autoRefreshToken:true } }) : null;

const imgs=[
'https://images.unsplash.com/photo-1601598851547-4302969d0614?auto=format&fit=crop&w=1600&q=82',
'https://images.unsplash.com/photo-1580913428735-bd3c269d6a82?auto=format&fit=crop&w=1600&q=82',
'https://images.unsplash.com/photo-1556740749-887f6717d7e4?auto=format&fit=crop&w=1600&q=82',
'https://images.unsplash.com/photo-1604719312566-8912e9227c6a?auto=format&fit=crop&w=1600&q=82'
];
const seed=[
['Vivo Shopping Ibirapuera','Exposição Echo','João Silva','Vivo','mobile_app','pending',0],
['Fast Shop Morumbi','Mesa de exposição','Bruna Oliveira','Fast Shop','csv_import','pending',1],
['Claro Center Norte','Ponta promocional','Luciano Barbosa','Claro','mobile_app','resubmitted',2],
['Carrefour Pinheiros','Exposição de categoria','Cirleide Santos','Carrefour','csv_import','pending',3],
['Vivo Mooca Plaza','Precificação','Cleia Souza','Vivo','mobile_app','adjustment_requested',0],
['Fast Shop Eldorado','Material promocional','Gustavo Lima','Fast Shop','csv_import','pending',1],
['Claro Tatuapé','Exposição principal','Alberto Mendes','Claro','mobile_app','approved',2],
['Vivo Anália Franco','Comunicação de preço','Michel Santos','Vivo','csv_import','rejected',3]
];
const statusLabel={pending:'Pendente',approved:'Aprovada',adjustment_requested:'Ajuste solicitado',resubmitted:'Reenviada',rejected:'Reprovada'};
const makeRows=()=>seed.map((r,i)=>({id:'ev-'+(i+1),client:'Amazon',operation:'Execução Echo',store:r[0],code:'12'+(345+i),task:r[1],promoter:r[2],supervisor:i%2?'Maria Santos':'Carlos Rocha',whatsapp:'',network:r[3],region:i===2?'Zona Norte':i===3?'Zona Oeste':i===4?'Zona Leste':'Zona Sul',source:r[4],status:r[5],captured_at:new Date(2026,9,20,10+i,12).toISOString(),image_url:imgs[r[6]],criteria:{product:false,display:false,material:false,price:false,organization:false,quality:false},history:['Execução recebida'],reviews:r[5]==='adjustment_requested'?[{decision:'adjustment_requested',reason:'Produto sem preço'}]:r[5]==='rejected'?[{decision:'rejected',reason:'Imagem ilegível'}]:[],_metadata:{}}));
const saved=localStorage.getItem('cia-evidencias-demo');
const DEV_DEMO=import.meta.env.DEV&&new URLSearchParams(location.search).get('demo')==='1';
const initialRows=DEV_DEMO?(saved?JSON.parse(saved):makeRows()):[];
const state={rows:initialRows,selected:null,queue:'pending',search:'',source:'all',network:'all',zoom:1,rotation:0,mobile:'queue',membership:null,environments:[],user:null,workspace:{name:'Principal',settings:{timezone:'America/Sao_Paulo'}},services:{bko_enabled:false,field_enabled:false},subscription:null,subscriptionExpired:false,imports:[],masterImports:[],people:[],assignments:[],assignmentMap:new Map(),users:[],usage:null,publicPlans:[],commercial:[],supportRequests:[],fieldVisits:[],fieldTasks:new Map(),fieldEvidences:[]};
state.selected=(state.rows.find(x=>x.status==='pending')||state.rows[0]||{}).id||null;
const app=document.getElementById('app'), toastRoot=document.getElementById('toastRoot');
let sessionGuardTimer=null;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=v=>!v||/^\d{4}-\d{2}-\d{2}$/.test(String(v))?'Horário não informado':new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit'}).format(new Date(v));
const date=v=>!v?'Data não informada':/^\d{4}-\d{2}-\d{2}$/.test(String(v))?String(v).split('-').reverse().join('/'):new Intl.DateTimeFormat('pt-BR').format(new Date(v));
const persist=()=>{if(DEV_DEMO||state.demo)localStorage.setItem('cia-evidencias-demo',JSON.stringify(state.rows))};
const current=()=>state.rows.find(x=>x.id===state.selected)||state.rows[0]||null;
function operationContext(){
  const rows=state.rows||[];
  if(!rows.length)return {client:state.workspace?.name||'Ambiente',operation:'Sem execuções',period:'Aguardando dados'};
  const countBy=(key)=>{const names=[...new Set(rows.map(r=>String(r?.[key]||'').trim()).filter(Boolean))];return names.length>1?(key==='client'?'Múltiplas origens':'Múltiplas operações'):names[0]||''};
  const dates=rows.map(r=>new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(r.captured_at))?r.captured_at+'T12:00:00':r.captured_at||'invalid')).filter(d=>!Number.isNaN(d.getTime())).sort((a,b)=>a-b);
  let period='Período sem data';
  if(dates.length){
    const first=dates[0],last=dates[dates.length-1];
    const fmt=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric'});
    period=first.getMonth()===last.getMonth()&&first.getFullYear()===last.getFullYear()
      ? fmt.format(last).replace(/^./,m=>m.toUpperCase())
      : new Intl.DateTimeFormat('pt-BR',{month:'short',year:'numeric'}).format(first)+' – '+new Intl.DateTimeFormat('pt-BR',{month:'short',year:'numeric'}).format(last);
  }
  return {client:countBy('client')||state.workspace?.name||'Ambiente',operation:countBy('operation')||'Execução',period};
}
async function logoutUser(){
  if(sessionGuardTimer){clearInterval(sessionGuardTimer);sessionGuardTimer=null}
  await supabase?.auth.signOut().catch(()=>{});
  state.membership=null;state.user=null;state.environments=[];state.subscription=null;state.rows=[];state.selected=null;
  history.replaceState({},'',location.pathname+'#login');
  await loadPublicPlans();
  renderPublic();
}
function toast(msg,bad){const el=document.createElement('div');el.className='toast'+(bad?' bad':'');el.textContent=msg;toastRoot.append(el);setTimeout(()=>el.remove(),2400)}
function list(){let a=state.rows.slice();if(state.queue!=='all')a=a.filter(x=>x.status===state.queue);if(state.search){const q=state.search.toLowerCase();a=a.filter(x=>[x.store,x.task,x.promoter,x.network].some(v=>String(v||'').toLowerCase().includes(q)))}if(state.source!=='all')a=a.filter(x=>x.source===state.source);if(state.network!=='all')a=a.filter(x=>x.network===state.network);return a}
function metrics(){const c=s=>state.rows.filter(x=>x.status===s).length;return {all:state.rows.length,pending:c('pending')+c('resubmitted'),approved:c('approved'),adjust:c('adjustment_requested'),rejected:c('rejected')}}
function reportedWhen(x){
  const raw=x.source==='pptx_import'?x._metadata?.source_date:null;
  if(raw)return String(raw)+(x._metadata?.source_time_precision==='date'?' · Horário não informado':'');
  if(!x.captured_at||!Number.isFinite(Date.parse(x.captured_at)))return 'Data não informada';
  return date(x.captured_at)+' · '+time(x.captured_at);
}
function qcard(x){
  return '<button class="qcard '+(x.id===state.selected?'selected':'')+'" data-id="'+esc(x.id)+'"><img src="'+esc(x.image_url)+'" alt=""><span><b title="'+esc(x.store)+'">'+esc(x.store)+'</b><small>'+esc(x.task)+'</small><em title="'+esc(x.promoter)+'">'+esc(x.promoter)+'</em><i class="queue-date">'+esc(reportedWhen(x))+'</i><i>'+(x.source==='mobile_app'?'CIA Campo':x.source==='pptx_import'?'PPTX':'CSV')+'</i></span><strong class="queue-status '+x.status+'">'+statusLabel[x.status]+'</strong></button>';
}
function viewer(x){
  const actions=canAnalyze()
    ? '<div class="decision-dock" aria-label="Decisão da execução"><div class="decision-copy"><small>3 · DECIDA</small><b>Qual é o resultado desta execução?</b></div><button data-action="approve" class="approve"><span class="decision-icon">✓</span><span><b>Aprovar</b><small>Execução correta</small></span><kbd>A</kbd></button><button data-action="adjust" class="adjust"><span class="decision-icon">↗</span><span><b>Solicitar ajuste</b><small>Corrigir via WhatsApp</small></span><kbd>J</kbd></button><button data-action="reject" class="reject"><span class="decision-icon">×</span><span><b>Reprovar</b><small>Execução não aceita</small></span><kbd>R</kbd></button></div>'
    : '<div class="readonly-dock"><b>Modo acompanhamento</b><span>Seu perfil pode acompanhar a execução e os relatórios, mas não tomar decisões.</span></div>';
  return '<div class="viewer-head"><div class="viewer-title"><small>2 · CONFIRA A EXECUÇÃO</small><b title="'+esc(x.store)+'">'+esc(x.store)+'</b><span class="viewer-meta">'+esc(reportedWhen(x))+' · '+esc(x.task)+'</span></div><div class="photo-tools"><button data-z="out" aria-label="Reduzir zoom">−</button><span data-zoom-label aria-live="polite">'+Math.round(state.zoom*100)+'%</span><button data-z="in" aria-label="Aumentar zoom">+</button><button data-z="rotate" aria-label="Girar foto">↻</button><button data-z="fit" title="Mostrar a foto inteira, sem recorte">Foto inteira</button><button type="button" class="photo-expand-btn" data-photo-expand aria-haspopup="dialog" aria-expanded="false" title="Expandir foto"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5"/></svg><span>Expandir</span></button></div></div><div class="photo-stage"><button data-nav="-1" aria-label="Execução anterior">‹</button><div class="photo-viewport" tabindex="0" aria-label="Foto da execução; amplie para explorar detalhes"><div class="photo-canvas"><img src="'+esc(x.image_url)+'" alt="Foto da execução '+esc(x.task)+' em '+esc(x.store)+'"><span class="photo-feedback" role="status">Carregando foto…</span></div></div><button data-nav="1" aria-label="Próxima execução">›</button></div>'+actions;
}
function analysis(x){
  return '<div class="analysis-scroll"><div class="analysis-title"><div><small>CONTEXTO DA EXECUÇÃO</small><b>Informações para decidir com segurança</b></div><span class="pill '+x.status+'">'+statusLabel[x.status]+'</span></div>'+
  '<section class="context-identity"><div class="context-eyebrow">LOJA</div><div class="store-identity"><div><b>'+esc(x.store)+'</b><span>'+esc(x.network)+(x._metadata?.network_origin==='inferred_store_name'?' (inferida)':'')+' · '+esc(x._metadata?.city||x.region||'—')+(x._metadata?.city&&x._metadata?.uf?' / '+esc(x._metadata.uf):'')+'</span></div><code>'+esc(x.code||'—')+'</code></div></section>'+
  '<section class="context-group"><h3>Execução</h3><div class="context-grid"><div><span>Tarefa</span><b>'+esc(x.task)+'</b></div><div><span>'+(x.source==='pptx_import'?'Ambiente de origem':'Cliente')+'</span><b>'+esc(x.client)+'</b></div><div><span>Operação</span><b>'+esc(x.operation)+'</b></div><div><span>'+(x.source==='pptx_import'?'Data no relatório':'Capturada em')+'</span><b>'+esc(reportedWhen(x))+'</b></div><div><span>Origem</span><b>'+(x.source==='mobile_app'?'CIA Campo':x.source==='pptx_import'?'Importação PPTX':'Importação CSV')+'</b></div></div></section>'+
  '<section class="context-group"><h3>Equipe responsável</h3><div class="people-list"><div><span class="person-avatar">P</span><div><span>Promotor</span><b>'+esc(x.promoter)+'</b><small>'+(contactPhone(x.promoterContact)?'WhatsApp cadastrado':'Contato não cadastrado')+'</small></div></div><div><span class="person-avatar">S</span><div><span>Supervisor</span><b>'+esc(x.supervisor)+'</b><small>'+(contactPhone(x.supervisorContact)?'WhatsApp cadastrado':'Contato não cadastrado')+'</small></div></div></div></section>'+
  '<details class="history-card"><summary>Histórico da execução <span>'+x.history.length+'</span></summary><ol>'+x.history.slice().reverse().map(h=>'<li>'+esc(h)+'</li>').join('')+'</ol></details></div>';
}
async function loadPublicPlans(){
  if(state.publicPlans?.length)return state.publicPlans;
  const fields='code,name,short_description,bko_enabled,field_enabled,trial_days,display_order,monthly_price_cents,annual_price_cents,management_seats,field_seats,photo_limit_monthly,featured,audience,extra_management_seat_cents,extra_field_seat_cents,extra_10000_photos_cents';
  const {data,error}=await supabase.from('service_plans').select(fields).eq('active',true).eq('self_service',true).order('display_order');
  if(error){console.warn(error);state.publicPlans=[]}else state.publicPlans=data||[];
  return state.publicPlans;
}
function money(cents){return new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0}).format((Number(cents)||0)/100)}
function publicRoute(){
  const route=(location.hash||'#login').replace('#','').split('?')[0];
  return ['inicio','login','contratar','faq','suporte','quem-somos','seguranca','termos','privacidade','cookies','assinatura'].includes(route)?route:'login';
}
function publicHeader(active='inicio'){
  return '<header class="public-header"><button class="public-brand" data-public-route="inicio" aria-label="CIA início"><span>C</span><div><b>CIA</b><small>Execução à distância</small></div></button><nav><button data-home-section="produto">Produto</button><button data-home-section="demonstracao">Demonstração</button><button data-home-section="para-quem">Para quem</button><button data-home-section="servicos">Planos</button><button data-home-section="faq-resumo">FAQ</button></nav><div class="public-actions"><button data-public-route="login" class="public-login-btn">Fazer login</button><button data-public-route="contratar" class="public-primary-btn">Começar avaliação</button></div></header>';
}
function bindPublicNav(){
  document.querySelectorAll('[data-public-route]').forEach(b=>b.onclick=()=>{location.hash=b.dataset.publicRoute});
  document.querySelectorAll('[data-contract-plan]').forEach(b=>b.onclick=()=>{sessionStorage.setItem('cia-contract-plan',b.dataset.contractPlan);location.hash='contratar'});
  document.querySelectorAll('[data-scroll]').forEach(b=>b.onclick=()=>document.getElementById(b.dataset.scroll)?.scrollIntoView({behavior:'smooth'}));
  document.querySelectorAll('[data-home-section]').forEach(b=>b.onclick=()=>{
    const section=b.dataset.homeSection;
    if(publicRoute()==='inicio')document.getElementById(section)?.scrollIntoView({behavior:'smooth'});
    else{sessionStorage.setItem('cia-home-section',section);location.hash='inicio'}
  });
}
function setupLandingNavigation(){
  document.querySelector('.back-to-top')?.remove();
  if(window.__ciaLandingObserver)window.__ciaLandingObserver.disconnect();
  if(window.__ciaLandingScroll)window.removeEventListener('scroll',window.__ciaLandingScroll);
  const root=document.querySelector('.public-site');
  if(!root)return;
  const ids=['produto','demonstracao','para-quem','servicos','faq-resumo'];
  const buttons=[...document.querySelectorAll('[data-home-section]')];
  const setActive=id=>buttons.forEach(b=>b.classList.toggle('active',b.dataset.homeSection===id));
  const observer=new IntersectionObserver(entries=>{
    const visible=entries.filter(e=>e.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];
    if(visible)setActive(visible.target.id);
  },{root:null,rootMargin:'-24% 0px -58% 0px',threshold:[.05,.25,.5]});
  ids.forEach(id=>{const el=document.getElementById(id);if(el)observer.observe(el)});window.__ciaLandingObserver=observer;
  const top=document.createElement('button');
  top.className='back-to-top';
  top.setAttribute('aria-label','Voltar ao topo');
  top.innerHTML='↑';
  top.onclick=()=>window.scrollTo({top:0,behavior:'smooth'});
  document.body.appendChild(top);
  const updateTop=()=>top.classList.toggle('visible',window.scrollY>520);
  window.__ciaLandingScroll=updateTop;updateTop();window.addEventListener('scroll',updateTop,{passive:true});
}

/* CIA / Unsplash editorial collection — each photo individually licensed as free on Unsplash.
   They illustrate operational contexts, not actual screenshots of the product. */
const CIA_EDITORIAL_MEDIA={
  '01':{
    src:'/media/cia-hero-supermercado.webp',
    alt:'Interior de supermercado com exposição organizada de produtos',
    focus:'center 45%'
  },
  'C':{
    src:'/media/cia-trade-marketing.webp',
    alt:'Promotor de Trade Marketing fotografando uma exposição de produtos no ponto de venda',
    focus:'48% 43%'
  },
  'D':{
    src:'/media/cia-franquias-redes.webp',
    alt:'Loja de artigos esportivos com exposição padronizada de roupas, produtos e vitrines',
    focus:'50% 50%'
  },
  'E':{
    src:'/media/cia-facilities-servicos.webp',
    alt:'Profissionais de manutenção executando um serviço técnico em espaço corporativo',
    focus:'center 50%'
  },
  'F':{
    src:'/media/cia-auditoria-campo.webp',
    alt:'Profissionais de auditoria de campo analisando documentos técnicos e informações operacionais',
    focus:'center 48%'
  },
  'LOGIN':{
    photo:'1758876017801-f5a892ee460a',
    alt:'Profissional trabalhando no computador em escritório moderno',
    credit:'Vitaly Gariev',
    page:'https://unsplash.com/photos/woman-working-on-a-laptop-in-a-modern-office-WrlIRaC9t-A',
    focus:'center center',width:1300
  }
};
function ciaEditorialImg(photo,w,q=84){
  return 'https://images.unsplash.com/photo-'+photo+'?auto=format&fit=crop&w='+w+'&q='+q;
}
function mediaSlot(kind,title,caption,ratio='landscape',extra=''){
  const productPreviews={
    'A':{file:'cia-execucao-real.jpg',alt:'Tela real do CIA Execução com fila de análise, foto e contexto'},
    'B':{file:'cia-ajuste-real.jpg',alt:'Tela real do CIA com solicitação de ajuste e contato no WhatsApp'},
    'G':{file:'cia-relatorios-real.jpg',alt:'Tela real dos Relatórios CIA com indicadores, causas e prioridades'}
  };
  if(productPreviews[kind]){
    const preview=productPreviews[kind];
    const src='/media/'+preview.file;
    return '<figure class="cia-media-slot '+ratio+' '+extra+' cia-product-preview preview-kind-'+kind.toLowerCase()+'" aria-label="'+esc(preview.alt)+'">'+
      '<img class="cia-product-capture" src="'+src+'" alt="'+esc(preview.alt)+'" loading="lazy" decoding="async" width="1440" height="900">'+
      '<figcaption class="cia-preview-footer"><span>INTERFACE REAL DO CIA · DADOS ILUSTRATIVOS</span>'+
      '<a href="'+src+'" target="_blank" rel="noopener noreferrer" aria-label="Ampliar imagem da interface CIA">Ampliar <span aria-hidden="true">↗</span></a></figcaption></figure>';
  }
  if(kind==='PLAY'){
    return '<div class="cia-media-slot '+ratio+' '+extra+' video-pending" aria-label="Espaço reservado para o futuro comercial do CIA">'+
      '<div class="media-slot-grid" aria-hidden="true"></div><div class="video-pending-inner">'+
      '<span class="video-pending-mark">CIA / FILME</span>'+
      '<div class="video-pending-play" aria-hidden="true">▶</div>'+
      '<b>O comercial do CIA começa aqui.</b>'+
      '<p>Em produção. Um filme sobre ver, decidir e corrigir à distância.</p></div></div>';
  }
  const photo=CIA_EDITORIAL_MEDIA[kind];
  if(!photo)return '';
  const source=photo.src||ciaEditorialImg(photo.photo,photo.width);
  const sourceSet=photo.src?'':(' srcset="'+[720,1040,1600].map(w=>ciaEditorialImg(photo.photo,w,w===1600?82:80)+' '+w+'w').join(', ')+'"');
  const credit=photo.page?'<a class="cia-media-credit" href="'+photo.page+'" target="_blank" rel="noopener noreferrer">Fotografia: Unsplash ↗</a>':'';
  return '<figure class="cia-media-slot '+ratio+' '+extra+' is-photographic media-kind-'+kind.toLowerCase()+'" data-media-kind="'+kind+'">'+
    '<img class="cia-editorial-photo" src="'+source+'"'+sourceSet+' sizes="(max-width:700px) 100vw, (max-width:1150px) 50vw, 320px" alt="'+esc(photo.alt)+'" decoding="async" loading="lazy" style="object-position:'+photo.focus+'">'+credit+'</figure>';
}
function publicLanding(){
  const plans=state.publicPlans||[];
  app.innerHTML='<div class="public-site human-cia">'+publicHeader('inicio')+
  '<main>'+
    '<section class="public-hero human-hero cia-photo-hero">'+
      '<div class="cia-hero-backdrop" aria-hidden="true"><img src="/media/cia-hero-supermercado.webp" alt="" fetchpriority="high" decoding="async" width="1074" height="806"></div>'+
      '<div class="human-hero-grid"><div class="hero-copy"><span class="hero-kicker">SOFTWARE DE TRADE MARKETING · EXECUÇÃO NO PDV EM TEMPO REAL</span><h1>Veja o campo.<br><span class="gradient-text">Decida antes.</span><br>Corrija enquanto importa.</h1><p>O CIA acompanha a execução no PDV enquanto ela acontece. As fotos chegam com contexto para o BKO decidir e solicitar correções via WhatsApp. Cada decisão alimenta uma dashboard que mostra onde a operação sai do padrão — por rede, região, loja e tarefa.</p><div class="hero-actions"><button data-public-route="contratar" class="public-primary-btn large">Começar avaliação <span>→</span></button><button data-scroll="produto" class="public-secondary-btn large">Ver como funciona</button></div><div class="hero-proof"><span>CIA Campo ou CSV</span><span>Ajustes via WhatsApp</span><span>Dashboard quantitativo + qualitativo</span></div></div>'+
      '</div>'+
    '</section>'+
    '<section class="human-intro-band"><div><span>O CUSTO DE DESCOBRIR TARDE</span><h2>Quando o problema aparece no book,<br><em>a execução já ficou para trás.</em></h2></div><p>Em muitas agências de Trade Marketing e indústrias, o Promotor executa, fotografa, o BKO baixa tudo no fim da semana, monta o book de execução e só então cliente e gestão enxergam o desvio. Depois começa outra rodada de mensagens até a correção chegar ao campo. Nesse intervalo, preço errado, exposição ruim, MPDV faltando ou padrão quebrado continuam na loja. O que poderia ser um ajuste simples pode virar retrabalho, retorno ao PDV e horas de BKO consolidando prova em vez de gerir a operação.</p></section>'+
    '<section id="produto" class="public-section human-product">'+
      '<div class="human-section-label"><span>01</span><b>PRODUTO</b></div>'+
      '<div class="human-split-head"><h2>O CIA tira a operação do modo retrospectivo.<br><em>Da foto ao ajuste enquanto ainda dá tempo de agir.</em></h2><p>A foto deixa de ser apenas evidência para a reunião e passa a ser um gatilho de decisão. O CIA conecta execução, contexto, responsável e correção no mesmo fluxo — sem obrigar quem já possui sistema de campo a trocar toda a operação.</p></div>'+
      '<div class="human-feature-grid">'+
        '<article class="feature-large"><span>01</span><h3>A execução chega enquanto acontece.</h3><p>Use o CIA Campo ou continue com o sistema que sua equipe já utiliza e envie as fotos por CSV. O CIA entra justamente onde muitas operações perdem velocidade: na análise e na correção.</p>'+mediaSlot('A','Interface real de Execução','Fila, fotografia e contexto no mesmo lugar.','wide')+'</article>'+
        '<article><span>02</span><h3>O BKO recebe contexto, não uma pasta de fotos.</h3><p>Loja, rede, região, tarefa, Promotor, Supervisor e histórico aparecem junto da execução. Menos tempo procurando informação; mais tempo decidindo.</p></article>'+
        '<article><span>03</span><h3>O desvio vira decisão no mesmo fluxo.</h3><p>Aprove, reprove ou solicite ajuste assim que a foto chegar. O problema deixa de esperar a reunião da semana seguinte.</p></article>'+
        '<article class="feature-wide"><span>04</span><h3>A correção chega a quem pode resolver.</h3><p>O CIA consulta o Cadastro Mestre, apresenta Promotor e Supervisor, prepara a mensagem de ajuste e abre o WhatsApp no contato escolhido. Sem procurar número, montar texto ou repassar o problema por várias pessoas.</p>'+mediaSlot('B','Ajuste preparado no CIA','Contato escolhido e mensagem pronta para WhatsApp.','strip')+'</article>'+
      '</div>'+
    '</section>'+
    '<section id="demonstracao" class="public-section human-demo">'+
      '<div class="human-section-label"><span>02</span><b>O FILME CIA</b></div>'+
      '<div class="demo-editorial-grid"><div class="demo-title"><h2>Da foto ao ajuste<br><em>antes da próxima reunião.</em></h2><p>No fluxo tradicional, a foto costuma encerrar a visita e reaparecer dias depois no book. No CIA, ela inicia a gestão: chega, ganha contexto, recebe uma decisão, aciona o responsável e alimenta os indicadores da operação.</p></div>'+
      mediaSlot('PLAY','Comercial do CIA','Filme comercial sobre o valor do acompanhamento à distância.','cinema','demo-main')+
      '<div class="demo-steps"><article><b>01</b><span><strong>Receba</strong><small>CIA Campo ou CSV.</small></span></article><article><b>02</b><span><strong>Entenda</strong><small>Foto + loja + tarefa + equipe.</small></span></article><article><b>03</b><span><strong>Acione</strong><small>Promotor ou Supervisor via WhatsApp.</small></span></article><article><b>04</b><span><strong>Meça</strong><small>A dashboard revela onde o padrão quebra.</small></span></article></div></div>'+
    '</section>'+
    '<section id="para-quem" class="public-section human-audience">'+
      '<div class="human-section-label"><span>03</span><b>PARA QUEM</b></div>'+
      '<div class="human-split-head"><h2>Feito para operações em que uma foto comprova a execução — <em>e o tempo de correção muda o resultado.</em></h2><p>Trade Marketing e Merchandising são o ponto de partida: execução no PDV, gestão de promotores, auditoria visual e correções durante a operação. A mesma lógica atende franquias, facilities e outras equipes distribuídas que precisam validar padrões à distância.</p></div>'+
      '<div class="usecase-editorial">'+
        '<article class="usecase-primary"><div><span>FOCO PRINCIPAL</span><h3>Trade Marketing<br>& Merchandising</h3><p>Acompanhe exposição, precificação, MPDV, ponto extra, campanhas e auditoria de PDV enquanto a equipe ainda está em campo. Menos book para descobrir problema; mais gestão para corrigir execução.</p></div>'+mediaSlot('C','Trade Marketing','Merchandising e exposição em loja.','portrait')+'</article>'+
        '<article><div><span>02</span><h3>Franquias & redes</h3><p>Valide padrão visual, campanhas, comunicação e conformidade entre unidades sem depender de visitas presenciais para descobrir desvios.</p></div>'+mediaSlot('D','Franquias e redes','Padronização de operações em múltiplas unidades.','square')+'</article>'+
        '<article><div><span>03</span><h3>Facilities & serviços</h3><p>Acompanhe limpeza, instalação, manutenção e serviços distribuídos com comprovação visual, responsável identificado e histórico de correção.</p></div>'+mediaSlot('E','Facilities e Serviços','Execução de serviços em campo.','square')+'</article>'+
        '<article><div><span>04</span><h3>Auditorias de campo</h3><p>Transforme inspeções e fotos de antes/depois em decisões rastreáveis, indicadores de conformidade e prioridades claras de ação.</p></div>'+mediaSlot('F','Auditoria de campo','Documentação visual em ambientes operacionais.','square')+'</article>'+
      '</div>'+
    '</section>'+
    '<section class="public-section human-results">'+
      '<div class="human-section-label"><span>04</span><b>DO CAMPO À GESTÃO</b></div>'+
      '<div class="results-stage"><div class="results-copy"><span>DASHBOARD QUANTITATIVA + QUALITATIVA</span><h2>Corrigir uma foto resolve uma loja.<br>Entender o padrão melhora a operação.</h2><p>Cada aprovação, ajuste e reprovação vira dado. O CIA mostra taxa de aprovação, causas recorrentes e onde os desvios se concentram por rede, região, loja e tarefa. Em vez de levar apenas um book de fotos para a reunião, você leva um diagnóstico da execução e sabe onde cobrar, treinar e priorizar.</p><div class="results-statements"><b>Onde o problema se concentra.</b><b>O que mais sai do padrão.</b><b>Onde agir primeiro.</b></div></div>'+mediaSlot('G','Relatórios do CIA','Indicadores e prioridades extraídos das decisões.','dashboard','dashboard-media')+'</div>'+
    '</section>'+
    '<section class="brand-manifesto"><div class="manifesto-word" aria-hidden="true">CIA</div><span>DO BOOK À GESTÃO EM TEMPO REAL</span><h2>Um book conta o que aconteceu.<br><em>O CIA ajuda a mudar o que ainda está acontecendo.</em></h2><p>Menos retrospectiva. Mais execução corrigida no tempo certo.</p></section>'+
    '<section class="public-section human-security"><div class="human-section-label"><span>05</span><b>CONTROLE</b></div><div class="security-editorial"><div><h2>Visibilidade em tempo real sem abrir mão de <em>controle empresarial.</em></h2><p>O CIA foi desenhado para operações com clientes, equipes e responsabilidades diferentes. Cada pessoa tem sua licença, seu papel e sua sessão; cada empresa trabalha dentro de um Ambiente isolado.</p></div><div class="security-list"><article><b>01</b><span><strong>1 sessão ativa</strong><small>Novo login substitui a sessão anterior.</small></span></article><article><b>02</b><span><strong>Ambientes isolados</strong><small>Dados de clientes não se misturam.</small></span></article><article><b>03</b><span><strong>Permissões por função</strong><small>Admin, BKO, Supervisor e Promotor.</small></span></article><article><b>04</b><span><strong>Limites no backend</strong><small>Licenças e fotos seguem o plano contratado.</small></span></article></div></div></section>'+
    '<section id="servicos" class="public-section human-pricing"><div class="human-section-label"><span>06</span><b>PLANOS</b></div><div class="human-split-head"><h2>Compare o investimento com o custo do atraso operacional.<br><em>Horas de consolidação, retrabalho e correções que chegam tarde também custam.</em></h2><p>Comece por 14 dias e coloque uma operação real no fluxo. Os planos crescem por número de acessos e volume de fotos, sem obrigar a empresa a reconstruir seu processo de campo.</p></div><div class="public-plans three">'+plans.map(planCard).join('')+'</div><div class="pricing-foot"><b>Precisa de capacidade adicional?</b><span>Gestão +R$ 79/mês por acesso · CIA Campo +R$ 19/mês por acesso · +10 mil fotos por R$ 149/mês. Configurações multiambiente entram no Scale.</span></div></section>'+
    '<section id="faq-resumo" class="public-section human-faq"><div class="human-section-label"><span>07</span><b>FAQ</b></div><div class="faq-editorial"><div><h2>Entenda exatamente onde o CIA entra.</h2><p>O CIA não precisa substituir toda a sua operação para gerar valor. Ele pode entrar justamente entre a chegada das fotos e a decisão sobre o que precisa ser corrigido.</p><button data-public-route="faq" class="public-secondary-btn">Ver FAQ completo</button></div><div class="faq-list"><details><summary>Preciso trocar meu aplicativo de campo?</summary><p>Não. Se sua empresa já coleta fotos em outro sistema, o CIA pode receber as execuções por CSV com os links das imagens. Nos planos com CIA Campo, a coleta também pode acontecer dentro do próprio CIA.</p></details><details><summary>O CIA substitui o book de execução?</summary><p>Ele muda a função do book. Em vez de esperar o fim da semana para descobrir desvios, o BKO acompanha e corrige durante a operação. Depois, a dashboard consolida o resultado em indicadores quantitativos e qualitativos para a reunião com o cliente.</p></details><details><summary>Como funciona a correção pelo WhatsApp?</summary><p>Ao identificar um desvio, o BKO escolhe Promotor ou Supervisor, seleciona o tipo de ajuste e o CIA prepara a mensagem com o contexto da execução. O WhatsApp abre no contato cadastrado para o envio.</p></details><details><summary>O que os relatórios mostram?</summary><p>As decisões tomadas sobre as fotos alimentam indicadores de aprovação e desvios por rede, região, loja, tarefa e causa, ajudando a gestão a identificar onde os problemas se repetem e onde agir primeiro.</p></details><details><summary>Como funciona a avaliação?</summary><p>O Ambiente é criado por 14 dias dentro dos limites do plano escolhido para você testar o CIA em uma operação real.</p></details></div></div></section>'+
    '<section class="human-final-cta"><div class="final-cta-ghost" aria-hidden="true">CAMPO</div><span>A PRÓXIMA EXECUÇÃO JÁ PODE SER ACOMPANHADA DE OUTRO JEITO</span><h2>Não descubra na reunião<br><em>o que podia ter sido corrigido na loja.</em></h2><div><button data-public-route="contratar" class="public-primary-btn large">Começar avaliação <span>→</span></button><button data-home-section="produto" class="public-secondary-btn large">Ver como funciona</button></div></section>'+
  '</main>'+publicFooter()+'</div>';
  bindPublicNav();setupLandingNavigation();
  const target=sessionStorage.getItem('cia-home-section');if(target){sessionStorage.removeItem('cia-home-section');setTimeout(()=>document.getElementById(target)?.scrollIntoView({behavior:'smooth'}),80)}
}
function planCard(plan){
  if(!plan)return '';
  const annualEq=plan.annual_price_cents?Math.round(plan.annual_price_cents/12):0;
  const features=[
    plan.management_seats+' acessos de gestão nomeados',
    (plan.field_seats>0?plan.field_seats+' acessos CIA Campo':'Entrada de fotos por CSV'),
    new Intl.NumberFormat('pt-BR').format(plan.photo_limit_monthly||0)+' fotos/mês',
    'Cadastro Mestre + WhatsApp',
    'Dashboard e relatórios'
  ];
  if(plan.field_enabled)features.splice(3,0,'CIA Campo + CSV complementar');
  return '<article class="public-plan '+(plan.featured?'featured':'')+'">'+(plan.featured?'<span class="plan-tag">MAIS INDICADO</span>':'')+'<small>'+esc(plan.audience||'')+'</small><h3>'+esc(plan.name)+'</h3><div class="plan-price"><b>'+money(plan.monthly_price_cents)+'</b><span>/mês</span></div><em>ou '+money(plan.annual_price_cents)+'/ano · equivalente a '+money(annualEq)+'/mês</em><p>'+esc(plan.short_description||'')+'</p><ul>'+features.map(x=>'<li>✓ '+esc(x)+'</li>').join('')+'</ul><button class="'+(plan.featured?'public-primary-btn':'public-secondary-btn')+'" data-contract-plan="'+esc(plan.code)+'">Testar por '+(plan.trial_days||14)+' dias</button></article>';
}
function publicFooter(){
  return '<footer class="site-footer"><div class="footer-top"><div class="footer-brand"><div class="public-brand static"><span>C</span><div><b>CIA</b><small>Execução à distância</small></div></div><p>Controle visual de operações distribuídas. Veja, decida e corrija sem depender da próxima visita.</p></div><div class="footer-col"><b>Produto</b><button data-public-route="inicio">Visão geral</button><button data-public-route="contratar">Planos e avaliação</button><button data-public-route="faq">FAQ</button><button data-public-route="seguranca">Segurança</button></div><div class="footer-col"><b>Empresa</b><button data-public-route="quem-somos">Quem somos</button><button data-public-route="suporte">Suporte e contato</button><button data-public-route="login">Fazer login</button></div><div class="footer-col"><b>Legal</b><button data-public-route="termos">Termos de Uso</button><button data-public-route="privacidade">Privacidade e LGPD</button><button data-public-route="cookies">Cookies</button><button data-public-route="assinatura">Política comercial</button></div></div><div class="footer-bottom"><span>© 2026 CIA. Todos os direitos reservados.</span><span>Versão institucional 1.0 · 21/10/2026</span></div></footer>';
}
function publicPageShell(kicker,title,intro,body){
  return '<div class="public-site institutional-site">'+publicHeader()+'<main class="institutional-main"><section class="institutional-hero"><span>'+esc(kicker)+'</span><h1>'+title+'</h1><p>'+intro+'</p></section>'+body+'</main>'+publicFooter()+'</div>';
}
function faqPage(){
  const groups=[
    ['Produto',[['O que é o CIA?','O CIA é uma plataforma para acompanhar execução visual à distância. Ele organiza fotos, contexto operacional, decisões, ajustes e relatórios em um único fluxo.'],['Preciso substituir meu aplicativo de campo?','Não. O CIA Auditoria recebe fotos por CSV. Nos planos com CIA Campo, a coleta pode acontecer dentro do próprio CIA e o CSV continua disponível como complemento.'],['O CIA serve apenas para Trade Marketing?','Trade Marketing e Merchandising são o foco inicial, mas o mesmo fluxo atende franquias, redes, facilities, inspeções e auditorias em que uma foto comprova execução.']]],
    ['Acessos e segurança',[['Posso compartilhar uma senha com outra pessoa?','Não. As licenças são nomeadas e pessoais. Uma conta mantém somente uma sessão ativa por vez; um novo acesso substitui a sessão anterior.'],['Os dados de uma empresa podem aparecer para outra?','Não. Cada empresa opera em um Ambiente isolado e as permissões do banco restringem o acesso ao Ambiente e à função do usuário.'],['Quem pode administrar usuários e cadastros?','O Admin do Ambiente administra usuários e o Cadastro Mestre. BKO, Supervisor e Promotor têm permissões diferentes, aplicadas também no backend.']]],
    ['Operação',[['Como funciona um pedido de ajuste?','O BKO escolhe o motivo e o destinatário — Promotor ou Supervisor. O número vem do Cadastro Mestre e o CIA abre o WhatsApp com a mensagem preparada.'],['Como o CIA sabe quem é o responsável pela loja?','O Admin carrega o Cadastro Mestre com lojas, Promotores, Supervisores e contatos. Esse vínculo é reutilizado em toda a operação.'],['O Supervisor pode aprovar fotos?','Por padrão, não. Supervisor acompanha equipe e relatórios; decisões de aprovação, ajuste e reprovação ficam com Admin/BKO autorizados.']]],
    ['Planos e contratação',[['A avaliação tem cobrança?','A avaliação inicial é de 14 dias. Enquanto a cobrança automática não está integrada, a ativação comercial definitiva é tratada pelo CIA antes de qualquer cobrança recorrente.'],['O que acontece se eu atingir um limite?','O CIA aplica limites de acessos e fotos no backend. Você pode contratar adicionais ou migrar de plano sem compartilhar credenciais.'],['Posso cancelar?','Sim. As condições de cancelamento, vigência e eventuais valores já pagos seguem a Política Comercial, a proposta aceita e a legislação aplicável.']]]
  ];
  const body='<section class="faq-full">'+groups.map(g=>'<div class="faq-group"><h2>'+esc(g[0])+'</h2>'+g[1].map(q=>'<details><summary>'+esc(q[0])+'</summary><p>'+esc(q[1])+'</p></details>').join('')+'</div>').join('')+'</section><section class="institutional-cta"><div><span>AINDA TEM DÚVIDA?</span><h2>Fale com o CIA.</h2></div><button data-public-route="suporte" class="public-primary-btn">Abrir suporte</button></section>';
  app.innerHTML=publicPageShell('CENTRAL DE DÚVIDAS','Perguntas frequentes.','Respostas diretas sobre produto, operação, acessos, segurança e contratação.',body); bindPublicNav();
}
function aboutPage(){
  const body='<section class="story-grid"><article class="story-main glass-panel"><span>POR QUE O CIA EXISTE</span><h2>Fotos de campo só têm valor quando viram decisão.</h2><p>O CIA nasceu de um problema operacional comum: equipes distribuídas produzem muitas fotos, mas a análise continua espalhada entre WhatsApp, planilhas, drives e sistemas que não foram desenhados para decidir rápido.</p><p>Em vez de tentar substituir toda a operação de campo, o CIA concentra o trecho mais crítico: receber a execução, dar contexto, decidir, acionar quem precisa corrigir e transformar as análises em informação gerencial.</p></article><div class="story-values"><article class="glass-panel"><b>01</b><h3>Clareza antes de complexidade</h3><p>O produto deve reduzir trabalho operacional, não criar uma nova camada de burocracia.</p></article><article class="glass-panel"><b>02</b><h3>Execução antes de evidência</h3><p>A foto é o meio. O que importa é saber se a execução aconteceu do jeito certo.</p></article><article class="glass-panel"><b>03</b><h3>Correção enquanto ainda importa</h3><p>A informação precisa chegar ao responsável antes que o problema vire resultado perdido.</p></article></div></section><section class="company-focus"><span>FOCO INICIAL</span><h2>Trade Marketing é o ponto de partida. Execução distribuída é o mercado.</h2><div><b>Trade & Merchandising</b><b>Franquias & Redes</b><b>Facilities</b><b>Auditorias de campo</b></div></section>';
  app.innerHTML=publicPageShell('SOBRE O CIA','Um produto construído para enxergar o campo à distância.','O CIA conecta execução, contexto, decisão e correção em operações distribuídas.',body); bindPublicNav();
}
function securityPage(){
  const body='<section class="trust-grid">'+[['01','Ambientes isolados','Dados, usuários, lojas, fotos e relatórios são separados por Ambiente. As regras de acesso são aplicadas no banco, não apenas na interface.'],['02','Acessos nomeados','Cada licença pertence a uma pessoa. Uma conta mantém uma única sessão ativa; novo login substitui a sessão anterior.'],['03','Permissão por função','Admin, BKO, Supervisor e Promotor possuem capacidades distintas. O backend valida função e serviço contratado antes de executar ações.'],['04','Armazenamento protegido','Arquivos operacionais e cadastros usam armazenamento privado e controles de acesso vinculados ao Ambiente.'],['05','Princípio do menor acesso','Usuários veem apenas os módulos e dados necessários ao trabalho.'],['06','Segurança por concepção','Limites de plano, sessões, autorização e isolamento fazem parte da arquitetura.']].map(x=>'<article class="trust-card"><span>'+x[0]+'</span><h2>'+x[1]+'</h2><p>'+x[2]+'</p></article>').join('')+'</section><section class="security-note-page"><span>DIVULGAÇÃO RESPONSÁVEL</span><h2>Encontrou uma vulnerabilidade?</h2><p>Não explore dados de terceiros. Envie os detalhes pela categoria Segurança em nosso formulário de suporte para investigação prioritária.</p><button data-public-route="suporte" class="public-primary-btn">Reportar segurança</button></section>';
  app.innerHTML=publicPageShell('CENTRAL DE CONFIANÇA','Segurança não é um recurso opcional.','A arquitetura do CIA separa clientes, funções e sessões para reduzir acesso indevido e proteger a operação.',body); bindPublicNav();
}
function supportPage(){
  const body='<section class="support-layout"><div class="support-info"><article class="glass-panel"><span>SUPORTE</span><h2>Precisa de ajuda com o produto?</h2><p>Envie o contexto e, se possível, informe o Ambiente, tela e comportamento observado. Nossa meta de primeira resposta durante a fase atual é de até 1 dia útil.</p></article><article class="glass-panel"><span>PRIVACIDADE E SEGURANÇA</span><h2>Pedidos LGPD ou incidentes</h2><p>Use as categorias Privacidade ou Segurança. Essas solicitações recebem triagem separada.</p></article><article class="glass-panel"><span>COMERCIAL</span><h2>Planos, adicionais e contratação</h2><p>Use a categoria Comercial para dúvidas de avaliação, licenças, volumes ou projetos multiambiente.</p></article></div><form id="supportForm" class="support-form glass-panel"><div class="support-form-head"><span>FALE COM O CIA</span><h2>Como podemos ajudar?</h2></div><input id="supportWebsite" class="honeypot" tabindex="-1" autocomplete="off"><div class="support-fields"><label>Categoria<select id="supportCategory"><option value="support">Suporte técnico</option><option value="sales">Comercial</option><option value="billing">Planos e cobrança</option><option value="privacy">Privacidade / LGPD</option><option value="security">Segurança</option><option value="other">Outro</option></select></label><label>Nome<input id="supportName" autocomplete="name" required></label><label>E-mail<input id="supportEmail" type="email" autocomplete="email" required></label><label>Empresa<input id="supportCompany" autocomplete="organization"></label><label class="span-2">Assunto<input id="supportSubject" required></label><label class="span-2">Mensagem<textarea id="supportMessage" rows="6" required placeholder="Explique o que aconteceu ou o que você precisa."></textarea></label></div><div id="supportMsg" class="support-msg"></div><button class="public-primary-btn full" type="submit">Enviar solicitação</button></form></section>';
  app.innerHTML=publicPageShell('SUPORTE E CONTATO','Um caminho simples para falar com o CIA.','Suporte técnico, comercial, privacidade e segurança em um único ponto de contato.',body); bindPublicNav();
  const form=document.getElementById('supportForm'),msg=document.getElementById('supportMsg');
  form.onsubmit=async e=>{e.preventDefault();msg.textContent='Enviando...'; const payload={category:document.getElementById('supportCategory').value,name:document.getElementById('supportName').value.trim(),email:document.getElementById('supportEmail').value.trim(),company:document.getElementById('supportCompany').value.trim(),subject:document.getElementById('supportSubject').value.trim(),message:document.getElementById('supportMessage').value.trim(),website:document.getElementById('supportWebsite').value}; const {data,error}=await supabase.functions.invoke('public-support',{body:payload}); if(error||data?.error){msg.textContent=data?.error||error.message||'Não foi possível enviar.';msg.className='support-msg bad';return} msg.textContent='Recebemos sua solicitação. Protocolo '+String(data.id||'').slice(0,8).toUpperCase()+'.';msg.className='support-msg good';form.reset();};
}
const legalCopy={
  termos:{kicker:'TERMOS DE USO',title:'Regras para usar o CIA.',intro:'Condições gerais de acesso e utilização da plataforma CIA.',sections:[['1. Escopo','Estes Termos disciplinam o acesso e uso do CIA, plataforma de gestão de execução visual à distância, incluindo módulos BKO, CIA Campo, relatórios, importações e recursos administrativos.'],['2. Público e contas','O CIA é destinado principalmente a pessoas jurídicas e seus usuários autorizados. Cada acesso é pessoal, nominal e intransferível. O compartilhamento de credenciais é proibido e uma conta mantém somente uma sessão ativa por vez.'],['3. Responsabilidade do cliente','O cliente é responsável pela exatidão dos cadastros, legitimidade das imagens e dados enviados, definição de usuários autorizados e instruções dadas aos trabalhadores e prestadores que utilizam a plataforma.'],['4. Uso aceitável','É proibido utilizar o CIA para conteúdo ilícito, violação de direitos de terceiros, tentativa de acesso não autorizado, engenharia reversa abusiva, exploração de vulnerabilidades ou interferência na disponibilidade do serviço.'],['5. Conteúdo do cliente','O cliente mantém os direitos sobre seus dados, fotos e materiais. O CIA recebe autorização limitada para armazenar, processar e disponibilizar esse conteúdo na medida necessária para prestar o serviço.'],['6. Disponibilidade e evolução','O CIA pode receber melhorias, correções e alterações de interface. Níveis de serviço específicos só se aplicam quando formalizados em proposta ou contrato.'],['7. Suspensão','O acesso pode ser suspenso por violação destes Termos, risco de segurança, uso indevido, encerramento de avaliação ou situação comercial prevista na contratação.'],['8. Propriedade intelectual','A marca CIA, interface, código, modelos, componentes e documentação pertencem aos respectivos titulares e não são transferidos ao cliente pela assinatura.'],['9. Integrações externas','Integrações como WhatsApp e futuros meios de pagamento também estão sujeitas às condições de seus respectivos fornecedores.'],['10. Lei aplicável','Aplicam-se as leis brasileiras. Direitos obrigatórios previstos em lei prevalecem sobre estes Termos quando aplicáveis.']]},
  privacidade:{kicker:'PRIVACIDADE E LGPD',title:'Dados pessoais com finalidade e controle.',intro:'Como o CIA trata dados pessoais no site, na contratação e dentro dos Ambientes.',sections:[['1. Papéis de tratamento','Nos dados necessários para cadastro, contratação, segurança, suporte e relacionamento comercial, a entidade responsável pelo CIA atua como controladora. Para dados operacionais enviados por empresas clientes, o CIA tende a atuar como operador, seguindo instruções do cliente controlador, conforme o contexto contratual.'],['2. Dados tratados','Podem ser tratados dados de identificação e contato, função profissional, autenticação e sessão, registros técnicos de segurança, suporte, empresa, lojas, vínculos operacionais e conteúdo enviado pelo cliente.'],['3. Finalidades','Usamos dados para criar Ambientes, autenticar usuários, executar o produto, proteger sessões, prestar suporte, processar contratação, aplicar limites, prevenir fraude e cumprir obrigações legais.'],['4. Bases legais','O tratamento pode se apoiar, conforme o caso, na execução de contrato, procedimentos preliminares, obrigação legal, legítimo interesse, exercício regular de direitos e consentimento quando adequado.'],['5. Compartilhamento','Dados podem ser processados por fornecedores de infraestrutura, autenticação, hospedagem, comunicação e, futuramente, pagamento, limitados ao necessário para a prestação do serviço.'],['6. Segurança','O CIA utiliza isolamento por Ambiente, permissões por função, controles de sessão, armazenamento privado e políticas de acesso no backend.'],['7. Retenção','Dados são mantidos pelo período necessário às finalidades informadas, cumprimento contratual, segurança, obrigações legais e exercício de direitos.'],['8. Direitos dos titulares','Titulares podem exercer os direitos previstos na LGPD conforme o contexto aplicável, incluindo confirmação, acesso, correção e informações sobre tratamento.'],['9. Solicitações','Pedidos relacionados a dados pessoais devem ser enviados pela página de Suporte, categoria Privacidade / LGPD.'],['10. Atualizações','Esta política poderá ser atualizada para acompanhar mudanças do produto, fornecedores ou legislação.']]},
  cookies:{kicker:'POLÍTICA DE COOKIES',title:'Poucos rastreadores. Mais transparência.',intro:'Como o site e o aplicativo lidam com armazenamento local e tecnologias semelhantes.',sections:[['1. Necessários','O CIA utiliza mecanismos necessários para autenticação, sessão, segurança, preferência de Ambiente e funcionamento da aplicação.'],['2. Analíticos','Nesta versão, o CIA não depende de cookies de publicidade para funcionar. Caso ferramentas analíticas não essenciais sejam ativadas, elas deverão respeitar a preferência registrada.'],['3. Marketing','Cookies ou identificadores de marketing não necessários não serão tratados como essenciais. Se forem introduzidos, a finalidade e o fornecedor serão informados.'],['4. Armazenamento local','Algumas preferências podem ser guardadas no navegador, como dispositivo reconhecido, preferências de cookies e Ambiente ativo.'],['5. Gestão','O banner permite manter apenas o necessário ou aceitar categorias opcionais. Hoje, nenhuma ferramenta opcional de analytics/marketing é carregada por essa escolha.']]},
  assinatura:{kicker:'POLÍTICA COMERCIAL',title:'Planos, licenças, avaliação e cancelamento.',intro:'Regras comerciais que complementam a proposta ou contratação aceita pelo cliente.',sections:[['1. Avaliação','Os planos públicos incluem período inicial de avaliação de 14 dias, sujeito aos limites técnicos do plano escolhido. Enquanto a cobrança automática não está conectada, a ativação definitiva ocorre após validação comercial.'],['2. Planos e limites','Cada plano define quantidade de acessos de gestão, acessos CIA Campo e volume mensal de fotos. Os limites são aplicados tecnicamente no backend.'],['3. Licenças','Licenças são nomeadas, pessoais e não compartilháveis. Acessos extras podem ser contratados conforme preços vigentes.'],['4. Mensal e anual','O cliente pode optar pela periodicidade disponibilizada. A oferta anual atualmente apresentada equivale a 10 mensalidades, salvo condição comercial diferente expressamente informada.'],['5. Volume adicional','Blocos adicionais de fotos e licenças extras podem ser adicionados ao Ambiente.'],['6. Renovação e pagamento','Quando a cobrança automática for habilitada, renovação, método de pagamento, falha de cobrança, upgrade, downgrade e cancelamento serão apresentados antes da confirmação.'],['7. Suspensão','Ambientes podem ser suspensos por encerramento da avaliação, inadimplência futura, risco de segurança ou violação contratual.'],['8. Cancelamento e direitos legais','Contratos empresariais seguem a proposta aceita. Quando normas de proteção ao consumidor forem aplicáveis à relação concreta, os direitos legais correspondentes prevalecem.'],['9. Identificação do fornecedor','Antes do início de cobrança automática, checkout e documentos comerciais deverão exibir razão social, CNPJ, endereço e canais da pessoa jurídica responsável pela comercialização do CIA.']] }
};
function legalArticlePage(type){
  const p=legalCopy[type]; const sections=p.sections.map(s=>'<h2>'+esc(s[0])+'</h2><p>'+esc(s[1])+'</p>').join('');
  const body='<section class="legal-layout"><article class="legal-article glass-panel">'+sections+'<hr><p class="legal-version">Versão 1.0 · vigente a partir de 21 de outubro de 2026.</p></article><aside class="legal-side"><div class="glass-panel"><b>Base jurídica em preparação</b><p>Antes da primeira cobrança real, os dados societários e fiscais da empresa responsável devem ser inseridos e estes documentos devem passar por revisão jurídica profissional.</p></div><button data-public-route="suporte" class="public-secondary-btn full">Falar sobre este documento</button></aside></section>';
  app.innerHTML=publicPageShell(p.kicker,p.title,p.intro,body); bindPublicNav();
}
function renderCookieBanner(){
  if(document.querySelector('.cookie-banner')||localStorage.getItem('cia-cookie-preferences'))return;
  const el=document.createElement('div'); el.className='cookie-banner glass-panel';
  el.innerHTML='<div><b>Privacidade por padrão.</b><span>Usamos armazenamento necessário para o CIA funcionar. Categorias opcionais só serão usadas conforme sua preferência quando forem ativadas.</span></div><div><button id="cookieNecessary" class="public-secondary-btn">Somente necessários</button><button data-public-route="cookies" class="public-secondary-btn">Ver política</button><button id="cookieAll" class="public-primary-btn">Aceitar opcionais</button></div>';
  document.body.appendChild(el); bindPublicNav();
  document.getElementById('cookieNecessary').onclick=()=>{localStorage.setItem('cia-cookie-preferences',JSON.stringify({necessary:true,analytics:false,marketing:false,at:new Date().toISOString()}));el.remove()};
  document.getElementById('cookieAll').onclick=()=>{localStorage.setItem('cia-cookie-preferences',JSON.stringify({necessary:true,analytics:true,marketing:true,at:new Date().toISOString()}));el.remove()};
}
function publicLogin(){
  document.body.classList.add('public-mode');
  app.innerHTML='<div class="public-site public-auth-page human-auth">'+publicHeader('login')+'<main class="human-auth-main"><section class="human-auth-visual">'+mediaSlot('LOGIN','O campo na sua tela','Imagem futura: gestor analisando uma execução real com o CIA sobreposto, em composição editorial.','auth-media')+'<div class="auth-visual-copy"><span>ACESSO AO CIA</span><h1>Entre.<br><em>Veja o que está acontecendo.</em></h1><p>Seu Ambiente, suas execuções e suas decisões continuam de onde você parou.</p></div></section><section class="human-auth-panel"><div class="login-brand"><span>C</span><div><b>CIA</b><small>Execução à distância</small></div></div><div class="auth-form-title"><span>ÁREA DO CLIENTE</span><h2>Fazer login</h2><p>Use seu acesso individual. Cada conta mantém somente uma sessão ativa.</p></div><form id="authForm"><label>E-mail<input id="authEmail" type="email" autocomplete="email" required placeholder="nome@empresa.com"></label><label>Senha<input id="authPass" type="password" autocomplete="current-password" minlength="6" required placeholder="Sua senha"></label><button class="public-primary-btn full" type="submit">Entrar <span>→</span></button><button id="magicBtn" class="public-secondary-btn full" type="button">Receber link de acesso</button><small id="authMsg">Primeiro acesso? Abra o convite enviado ao seu e-mail.</small></form><div class="auth-divider"><span>AINDA NÃO É CLIENTE?</span></div><button data-public-route="contratar" class="text-contract">Conhecer planos e avaliação →</button></section></main></div>';
  bindPublicNav();
  const form=document.getElementById('authForm'),msg=document.getElementById('authMsg'),email=()=>document.getElementById('authEmail').value.trim();
  form.onsubmit=async e=>{e.preventDefault();msg.textContent='Entrando...';const {error}=await supabase.auth.signInWithPassword({email:email(),password:document.getElementById('authPass').value});if(error){msg.textContent='Não foi possível entrar. Confira os dados ou use o link de acesso.';return}history.replaceState({},'',location.pathname);await start()};
  document.getElementById('magicBtn').onclick=async()=>{if(!email()){msg.textContent='Informe seu e-mail primeiro.';return}msg.textContent='Enviando link...';const {error}=await supabase.auth.signInWithOtp({email:email(),options:{shouldCreateUser:false,emailRedirectTo:'https://app.usecia.com/?welcome=1'}});msg.textContent=error?error.message:'Link enviado. Verifique seu e-mail.'};
}
function contractPage(preselected=''){
  const plans=state.publicPlans||[];
  let step=1;
  const draft={plan_code:preselected||plans[0]?.code||'bko',billing_interval:'monthly',company_name:'',trade_name:'',document:'',company_size:'',admin_name:'',admin_email:'',admin_phone:'',commercial_consent:false,legal_acceptance:false};
  app.innerHTML='<div class="public-site public-contract-page">'+publicHeader('contratar')+'<main class="contract-main"><aside class="contract-aside"><span>AVALIAÇÃO DE 14 DIAS</span><h1>Crie seu Ambiente CIA.</h1><p>Escolha o plano, cadastre a empresa e defina o primeiro Admin. O CIA provisiona o Ambiente e as licenças automaticamente.</p><ol><li class="active"><b>1</b><span>Plano</span></li><li><b>2</b><span>Empresa</span></li><li><b>3</b><span>Administrador</span></li><li><b>4</b><span>Revisão</span></li></ol><small>Cada acesso é pessoal. O plano define quantos usuários de gestão, usuários de campo e fotos mensais o Ambiente pode utilizar.</small></aside><section id="contractCard" class="contract-card"></section></main></div>';
  bindPublicNav();
  const sideSteps=[...document.querySelectorAll('.contract-aside li')];
  const selectedPlan=()=>plans.find(p=>p.code===draft.plan_code)||plans[0];
  const selectedPrice=()=>draft.billing_interval==='annual'?selectedPlan()?.annual_price_cents:selectedPlan()?.monthly_price_cents;
  function mark(){sideSteps.forEach((x,i)=>x.classList.toggle('active',i===step-1))}
  function draw(){
    mark();
    const card=document.getElementById('contractCard'),plan=selectedPlan();
    if(step===1){
      card.innerHTML='<div class="contract-head"><span>PASSO 1 DE 4</span><h2>Escolha o tamanho da sua operação.</h2><p>Você pode mudar de plano depois. O anual equivale a 10 mensalidades.</p></div><div class="billing-toggle"><button data-billing="monthly" class="'+(draft.billing_interval==='monthly'?'active':'')+'">Mensal</button><button data-billing="annual" class="'+(draft.billing_interval==='annual'?'active':'')+'">Anual <b>2 meses grátis</b></button></div><div class="contract-plan-list">'+plans.map(p=>'<label class="'+(draft.plan_code===p.code?'selected':'')+'"><input type="radio" name="contractPlan" value="'+esc(p.code)+'" '+(draft.plan_code===p.code?'checked':'')+'><span class="contract-plan-icon">'+(p.code==='scale'?'SCALE':p.field_enabled?'CAMPO':'AUDIT')+'</span><div><b>'+esc(p.name)+'</b><strong>'+money(draft.billing_interval==='annual'?p.annual_price_cents:p.monthly_price_cents)+(draft.billing_interval==='annual'?' / ano':' / mês')+'</strong><small>'+esc(p.short_description||'')+'</small><em>'+p.management_seats+' gestão · '+p.field_seats+' campo · '+new Intl.NumberFormat('pt-BR').format(p.photo_limit_monthly)+' fotos/mês</em></div></label>').join('')+'</div><div class="contract-actions"><button data-public-route="inicio" class="public-secondary-btn">Cancelar</button><button id="contractNext" class="public-primary-btn">Continuar</button></div>';
    }
    if(step===2){
      card.innerHTML='<div class="contract-head"><span>PASSO 2 DE 4</span><h2>Qual empresa vai usar o CIA?</h2><p>Esse cadastro cria o Ambiente isolado onde ficarão usuários, lojas, fotos e relatórios.</p></div><div class="contract-fields"><label class="span-2">Razão social / empresa *<input id="companyName" value="'+esc(draft.company_name)+'" autocomplete="organization"></label><label class="span-2">Nome que aparecerá no CIA<input id="tradeName" value="'+esc(draft.trade_name)+'" placeholder="Ex.: Operação Amazon Brasil"></label><label>CNPJ / documento<input id="document" value="'+esc(draft.document)+'" inputmode="numeric"></label><label>Porte<select id="companySize"><option value="">Não informar</option><option value="small" '+(draft.company_size==='small'?'selected':'')+'>Pequena</option><option value="medium" '+(draft.company_size==='medium'?'selected':'')+'>Média</option><option value="large" '+(draft.company_size==='large'?'selected':'')+'>Grande</option><option value="enterprise" '+(draft.company_size==='enterprise'?'selected':'')+'>Enterprise</option></select></label></div><div class="contract-actions"><button id="contractBack" class="public-secondary-btn">Voltar</button><button id="contractNext" class="public-primary-btn">Continuar</button></div>';
    }
    if(step===3){
      card.innerHTML='<div class="contract-head"><span>PASSO 3 DE 4</span><h2>Quem será o Admin do Ambiente?</h2><p>O Admin cuida do Cadastro Mestre, usuários e configurações. O acesso é individual e não deve ser compartilhado.</p></div><div class="contract-fields"><label class="span-2">Nome completo *<input id="adminName" value="'+esc(draft.admin_name)+'" autocomplete="name"></label><label>E-mail corporativo *<input id="adminEmail" type="email" value="'+esc(draft.admin_email)+'" autocomplete="email"></label><label>WhatsApp / telefone<input id="adminPhone" value="'+esc(draft.admin_phone)+'" inputmode="tel" autocomplete="tel"></label></div><div class="contract-note"><b>Proteção de licença</b><span>Cada usuário possui uma sessão ativa por vez. Se a mesma conta entrar em outro dispositivo, o acesso anterior é encerrado.</span></div><div class="contract-actions"><button id="contractBack" class="public-secondary-btn">Voltar</button><button id="contractNext" class="public-primary-btn">Continuar</button></div>';
    }
    if(step===4){
      const priceLabel=draft.billing_interval==='annual'?money(plan?.annual_price_cents)+'/ano':money(plan?.monthly_price_cents)+'/mês';
      card.innerHTML='<div class="contract-head"><span>PASSO 4 DE 4</span><h2>Revise antes de criar o Ambiente.</h2><p>Você terá 14 dias para avaliar o fluxo com os limites do plano escolhido.</p></div><div class="contract-review"><div><span>EMPRESA</span><b>'+esc(draft.trade_name||draft.company_name)+'</b><small>'+esc(draft.company_name)+'</small></div><div><span>PLANO</span><b>'+esc(plan?.name||draft.plan_code)+'</b><small>'+priceLabel+'</small></div><div><span>LICENÇAS</span><b>'+plan.management_seats+' gestão · '+plan.field_seats+' campo</b><small>'+new Intl.NumberFormat('pt-BR').format(plan.photo_limit_monthly)+' fotos/mês</small></div><div><span>ADMIN</span><b>'+esc(draft.admin_name)+'</b><small>'+esc(draft.admin_email)+'</small></div></div><label class="contract-consent"><input id="commercialConsent" type="checkbox" '+(draft.commercial_consent?'checked':'')+'><span>Confirmo os dados e aceito os <a href="#termos" target="_blank" rel="noopener">Termos de Uso</a>, a <a href="#privacidade" target="_blank" rel="noopener">Política de Privacidade</a> e a <a href="#assinatura" target="_blank" rel="noopener">Política Comercial</a> do CIA.</span></label><div id="contractError" class="contract-error"></div><div class="contract-actions"><button id="contractBack" class="public-secondary-btn">Voltar</button><button id="contractSubmit" class="public-primary-btn">Criar Ambiente de avaliação</button></div>';
    }
    bindPublicNav();
    document.querySelectorAll('[data-billing]').forEach(b=>b.onclick=()=>{draft.billing_interval=b.dataset.billing;draw()});
    document.querySelectorAll('input[name=contractPlan]').forEach(i=>i.onchange=e=>{draft.plan_code=e.target.value;draw()});
    document.getElementById('contractBack')?.addEventListener('click',()=>{saveStep();step--;draw()});
    document.getElementById('contractNext')?.addEventListener('click',()=>{if(!saveStep(true))return;step++;draw()});
    document.getElementById('contractSubmit')?.addEventListener('click',submit);
  }
  function saveStep(validate=false){
    if(step===2){
      draft.company_name=document.getElementById('companyName').value.trim();
      draft.trade_name=document.getElementById('tradeName').value.trim();
      draft.document=document.getElementById('document').value.trim();
      draft.company_size=document.getElementById('companySize').value;
      if(validate&&draft.company_name.length<2){toast('Informe o nome da empresa.',true);return false}
    }
    if(step===3){
      draft.admin_name=document.getElementById('adminName').value.trim();
      draft.admin_email=document.getElementById('adminEmail').value.trim();
      draft.admin_phone=document.getElementById('adminPhone').value.trim();
      if(validate&&draft.admin_name.length<2){toast('Informe o nome do Admin.',true);return false}
      if(validate&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.admin_email)){toast('Informe um e-mail válido.',true);return false}
    }
    return true;
  }
  async function submit(){
    draft.commercial_consent=document.getElementById('commercialConsent').checked;
    draft.legal_acceptance=draft.commercial_consent;
    const errorEl=document.getElementById('contractError');
    if(!draft.commercial_consent){errorEl.textContent='Aceite os Termos, a Política de Privacidade e a Política Comercial para continuar.';return}
    const btn=document.getElementById('contractSubmit');btn.disabled=true;btn.textContent='Criando Ambiente...';errorEl.textContent='';
    const {data,error}=await supabase.functions.invoke('public-contract',{body:draft});
    if(error||data?.error){btn.disabled=false;btn.textContent='Criar Ambiente de avaliação';errorEl.textContent=data?.error||error.message||'Não foi possível concluir.';return}
    const plan=selectedPlan(),card=document.getElementById('contractCard');
    card.innerHTML='<div class="contract-success"><span>✓</span><h2>Seu Ambiente CIA foi criado.</h2><p>'+esc(data.message||'Agora é só concluir o primeiro acesso.')+'</p><div class="success-summary"><div><small>EMPRESA</small><b>'+esc(draft.trade_name||draft.company_name)+'</b></div><div><small>PLANO</small><b>'+esc(plan?.name||'CIA')+'</b></div></div><div class="success-next"><b>'+ (data.invited?'Convite enviado para '+esc(draft.admin_email):'A conta do Admin já existia.') +'</b><span>'+ (data.invited?'Abra o e-mail para definir o acesso e iniciar o onboarding.':'Faça login e selecione o novo Ambiente.') +'</span></div><button data-public-route="login" class="public-primary-btn full">Fazer login</button><button data-public-route="inicio" class="public-secondary-btn full">Voltar ao site</button></div>';
    bindPublicNav();
  }
  draw();
}
function renderPublic(){
  document.body.classList.add('public-mode');
  const route=publicRoute();
  if(route==='login')publicLogin();
  else if(route==='contratar'){const preset=sessionStorage.getItem('cia-contract-plan')||'';sessionStorage.removeItem('cia-contract-plan');contractPage(preset)}
  else if(route==='faq')faqPage();
  else if(route==='suporte')supportPage();
  else if(route==='quem-somos')aboutPage();
  else if(route==='seguranca')securityPage();
  else if(route==='termos')legalArticlePage('termos');
  else if(route==='privacidade')legalArticlePage('privacidade');
  else if(route==='cookies')legalArticlePage('cookies');
  else if(route==='assinatura')legalArticlePage('assinatura');
  else publicLanding();
  setTimeout(renderCookieBanner,0);
}
async function ensureWorkspace(){
  const {data,error}=await supabase.from('memberships').select('workspace_id,role,display_name,created_at,workspace:workspaces(id,name,settings)').order('created_at');
  if(error) throw error;
  if(!data?.length){
    const {data:boot,error:bootErr}=await supabase.functions.invoke('bootstrap-workspace',{body:{}});
    if(bootErr)throw bootErr;throw new Error(boot?.error||'Seu usuário ainda não foi vinculado a um Ambiente.');
  }
  state.environments=data.map(m=>({...m,workspace_name:m.workspace?.name||'Ambiente'}));
  const savedId=localStorage.getItem('cia-active-environment');
  const chosen=state.environments.find(x=>x.workspace_id===savedId)||state.environments[0];
  localStorage.setItem('cia-active-environment',chosen.workspace_id);
  return chosen;
}
async function switchEnvironment(workspaceId){
  const next=state.environments.find(x=>x.workspace_id===workspaceId);
  if(!next)return;
  state.membership=next;localStorage.setItem('cia-active-environment',workspaceId);
  state.rows=[];state.selected=null;state.fieldVisits=[];state.fieldTasks=new Map();state.fieldEvidences=[];
  await loadWorkspaceContext();await loadCloudRows();render();
}
async function loadWorkspaceContext(){
  const workspaceId=state.membership.workspace_id;
  const canAdmin=['owner','admin'].includes(state.membership.role);
  const period=new Date();period.setDate(1);const periodKey=period.toISOString().slice(0,10);
  const [{data:ws,error:wsErr},{data:imports,error:impErr},{data:services,error:svcErr},{data:subscription,error:subErr},{data:usage,error:usageErr},{data:masterImports,error:miErr},{data:people,error:pErr},{data:assignments,error:aErr},{data:{user},error:userErr}]=await Promise.all([
    supabase.from('workspaces').select('id,name,settings').eq('id',workspaceId).single(),
    supabase.from('imports').select('id,file_name,status,valid_rows,error_rows,created_at,completed_at').eq('workspace_id',workspaceId).order('created_at',{ascending:false}).limit(5),
    supabase.from('environment_services').select('bko_enabled,field_enabled').eq('workspace_id',workspaceId).single(),
    supabase.from('environment_subscriptions').select('workspace_id,plan_code,status,billing_provider,billing_interval,contracted_price_cents,licensed_management_seats,licensed_field_seats,photo_limit_monthly,extra_management_seats,extra_field_seats,extra_photo_blocks,trial_started_at,trial_ends_at,active_since,suspended_at,cancelled_at,plan:service_plans(code,name,bko_enabled,field_enabled,management_seats,field_seats,photo_limit_monthly,monthly_price_cents,annual_price_cents)').eq('workspace_id',workspaceId).maybeSingle(),
    supabase.from('environment_usage_monthly').select('photos_count,period').eq('workspace_id',workspaceId).eq('period',periodKey).maybeSingle(),
    supabase.from('master_imports').select('id,file_name,status,stores_count,promoters_count,supervisors_count,error_rows,created_at,completed_at').eq('workspace_id',workspaceId).order('created_at',{ascending:false}).limit(5),
    supabase.from('people').select('id,external_code,full_name,person_role,phone,whatsapp,email,auth_user_id,active').eq('workspace_id',workspaceId).eq('active',true),
    supabase.from('store_assignments').select('id,store_id,promoter_id,supervisor_id,active,store:stores(id,code,name),promoter:people!store_assignments_promoter_id_fkey(id,full_name,whatsapp,phone,email,auth_user_id),supervisor:people!store_assignments_supervisor_id_fkey(id,full_name,whatsapp,phone,email,auth_user_id)').eq('workspace_id',workspaceId).eq('active',true),
    supabase.auth.getUser()
  ]);
  if(wsErr)throw wsErr;if(impErr)throw impErr;if(svcErr)throw svcErr;if(subErr)throw subErr;if(usageErr)throw usageErr;if(miErr)throw miErr;if(pErr)throw pErr;if(aErr)throw aErr;if(userErr)throw userErr;
  state.workspace=ws||state.workspace;state.imports=imports||[];
  state.subscription=subscription||null;
  state.subscriptionExpired=!!(subscription?.status==='trialing'&&subscription?.trial_ends_at&&new Date(subscription.trial_ends_at).getTime()<=Date.now());
  const subscriptionBlocked=!!subscription&&(state.subscriptionExpired||!['trialing','active'].includes(subscription.status));
  state.services=subscriptionBlocked?{bko_enabled:false,field_enabled:false}:(services||{bko_enabled:false,field_enabled:false});
  state.usage=usage||{photos_count:0,period:periodKey};state.masterImports=masterImports||[];state.people=people||[];state.assignments=assignments||[];state.user=user;
  state.assignmentMap=new Map();
  for(const a of state.assignments){if(a.store?.code)state.assignmentMap.set(String(a.store.code),a);if(a.store_id)state.assignmentMap.set(String(a.store_id),a)}
  state.users=[];
  if(canAdmin){
    const {data}=await supabase.functions.invoke('environment-admin',{body:{action:'list_users',workspace_id:workspaceId}});
    if(data?.users)state.users=data.users;
  }
}
async function saveWorkspaceSettings(nextSettings,name){
  const workspaceId=state.membership.workspace_id;
  const payload={settings:{...(state.workspace.settings||{}),...nextSettings}};
  if(name)payload.name=name.trim();
  const {data,error}=await supabase.from('workspaces').update(payload).eq('id',workspaceId).select('id,name,settings').single();
  if(error)throw error;state.workspace=data;return data;
}
async function saveProfileName(displayName){
  const {data,error}=await supabase.from('memberships').update({display_name:displayName.trim()}).eq('workspace_id',state.membership.workspace_id).eq('user_id',state.user.id).select('workspace_id,role,display_name').single();
  if(error)throw error;state.membership={...state.membership,...data};return data;
}
async function loadCloudRows(){
  const {data,error}=await supabase
    .from('evidences')
    .select('id,source,status,storage_path,external_url,captured_at,uploaded_at,metadata,current_revision,promoter_id,supervisor_id,store:stores(id,name,code,network,region),task:photo_tasks(title),operation:operations(name,client_name)')
    .eq('workspace_id',state.membership.workspace_id)
    .order('uploaded_at',{ascending:false})
    .limit(500);
  if(error) throw error;
  if(!data?.length){state.rows=[];state.selected=null;state.demo=false;return}
  const ids=data.map(r=>r.id);
  const {data:reviewRows,error:reviewErr}=await supabase.from('evidence_reviews').select('evidence_id,decision,reason,comment,created_at').in('evidence_id',ids).order('created_at',{ascending:false});
  if(reviewErr)throw reviewErr;
  const reviewMap=new Map();
  for(const review of reviewRows||[]){if(!reviewMap.has(review.evidence_id))reviewMap.set(review.evidence_id,[]);reviewMap.get(review.evidence_id).push(review)}
  const mapped=await Promise.all(data.map(async row=>{
    let image=row.external_url||'';
    if(!image&&row.storage_path){
      const {data:signed}=await supabase.storage.from('cia-evidencias').createSignedUrl(row.storage_path,3600);
      image=signed?.signedUrl||'';
    }
    return {
      id:row.id,client:row.metadata?.source_format==='pptx'?(row.metadata.source_environment||'Origem não informada'):(row.operation?.client_name||'Cliente'),operation:row.operation?.name||(row.metadata?.source_format==='pptx'?'Relatório importado':'Operação'),
      store:row.metadata?.source_format==='pptx'?(row.metadata.source_store_name||row.store?.name||'Loja não informada'):(row.store?.name||'Loja'),code:row.metadata?.source_format==='pptx'?(row.metadata.source_store_code||row.store?.code||''):(row.store?.code||''),task:row.task?.title||row.metadata?.task||'Execução',
      promoter:row.metadata?.source_format==='pptx'?(row.metadata?.promoter||'—'):(state.assignmentMap.get(String(row.store?.id))?.promoter?.full_name||row.metadata?.promoter||'—'),
      supervisor:row.metadata?.source_format==='pptx'?'—':(state.assignmentMap.get(String(row.store?.id))?.supervisor?.full_name||row.metadata?.supervisor||'—'),
      promoterContact:row.metadata?.source_format==='pptx'?null:(state.assignmentMap.get(String(row.store?.id))?.promoter||null),
      supervisorContact:row.metadata?.source_format==='pptx'?null:(state.assignmentMap.get(String(row.store?.id))?.supervisor||null),
      whatsapp:row.metadata?.source_format==='pptx'?'':(state.assignmentMap.get(String(row.store?.id))?.supervisor?.whatsapp||state.assignmentMap.get(String(row.store?.id))?.supervisor?.phone||''),
      network:row.metadata?.source_format==='pptx'?(row.metadata.network||'Não informada'):(row.store?.network||row.metadata?.network||'—'),region:row.metadata?.source_format==='pptx'?(row.metadata.uf||row.metadata.region||'—'):(row.store?.region||row.metadata?.region||'—'),source:row.metadata?.source_format==='pptx'?'pptx_import':row.source,status:row.status,
      captured_at:row.metadata?.source_format==='pptx'?(row.captured_at||row.metadata?.source_local_day||null):(row.captured_at||row.uploaded_at),image_url:image||(row.metadata?.source_format==='pptx'?'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22640%22 height=%22480%22%3E%3Crect width=%22100%25%22 height=%22100%25%22 fill=%22%23eee%22/%3E%3Ctext x=%2250%25%22 y=%2250%25%22 text-anchor=%22middle%22%3EFoto indisponivel%3C/text%3E%3C/svg%3E':imgs[0]),
      criteria:row.metadata?.criteria||{product:false,display:false,material:false,price:false,organization:false,quality:false},
      history:row.metadata?.history||['Execução recebida'],reviews:reviewMap.get(row.id)||[],_metadata:row.metadata||{}
    }
  }));
  state.rows=mapped;state.demo=false;state.selected=(mapped.find(x=>x.status==='pending')||mapped[0]).id;
}
async function saveCloudDecision(e,decision,reason='',comment=''){
  if(state.demo||String(e.id).startsWith('ev-')) return;
  const review={workspace_id:state.membership.workspace_id,evidence_id:e.id,reviewer_id:state.user?.id||null,decision,reason:reason||null,comment:comment||null,criteria:e.criteria};
  const {error:rErr}=await supabase.from('evidence_reviews').insert(review); if(rErr) throw rErr;
  const {error:uErr}=await supabase.from('evidences').update({status:decision}).eq('id',e.id); if(uErr) throw uErr;
}
function deviceId(){
  let id=localStorage.getItem('cia-device-id');
  if(!id){id=crypto.randomUUID();localStorage.setItem('cia-device-id',id)}
  return id;
}
async function enforceSingleSession({quiet=false}={}){
  const {data,error}=await supabase.functions.invoke('session-gate',{body:{device_id:deviceId()}});
  if(error)throw error;
  if(!data?.ok){
    if(sessionGuardTimer){clearInterval(sessionGuardTimer);sessionGuardTimer=null}
    await supabase.auth.signOut({scope:'local'}).catch(()=>{});
    state.membership=null;state.user=null;state.environments=[];state.subscription=null;
    history.replaceState({},'',location.pathname+'#login');
    await loadPublicPlans();
    publicLogin();
    const msg=document.getElementById('authMsg');
    if(msg)msg.textContent='Este acesso foi encerrado porque esta conta entrou em outro dispositivo. Cada usuário do CIA possui apenas uma sessão ativa.';
    return false;
  }
  if(!quiet&&data.replaced)toast('Novo acesso confirmado. A sessão anterior desta conta foi encerrada.');
  return true;
}
function startSessionHeartbeat(){
  if(sessionGuardTimer)clearInterval(sessionGuardTimer);
  sessionGuardTimer=setInterval(async()=>{
    try{await enforceSingleSession({quiet:true})}catch{}
  },60000);
}
async function showSharedPhoto(){
  const token=location.hash.slice(6);
  document.body.classList.remove('public-mode');
  document.title='Foto compartilhada | CIA';
  app.innerHTML='<main class="shared-photo-page"><header><b>CIA</b><span>Foto compartilhada</span></header><div class="shared-photo-stage" role="status">Carregando foto…</div></main>';
  const stage=app.querySelector('.shared-photo-stage');
  if(!/^[A-Za-z0-9_-]{22}$/.test(token)){stage.textContent='Link inválido ou expirado. Solicite um novo link ao responsável.';return}
  try{
    const response=await fetch(SB_URL+'/functions/v1/photo-share',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY},body:JSON.stringify({action:'resolve',token}),cache:'no-store',referrerPolicy:'no-referrer'});
    const data=await response.json();
    if(!response.ok||!data.image_url||new URL(data.image_url).protocol!=='https:')throw Error('Foto indisponível');
    const img=document.createElement('img');img.alt='Foto compartilhada para conferência';img.referrerPolicy='no-referrer';
    img.onerror=()=>{stage.textContent='Não foi possível carregar a foto. Solicite um novo link ao responsável.'};
    img.src=data.image_url;stage.replaceChildren(img);
  }catch{stage.textContent='Link expirado ou foto indisponível. Solicite um novo link ao responsável.'}
}
async function start(){
  if(location.hash.startsWith('#foto=')){await showSharedPhoto();return}
  if(!supabase){renderPublic();return}
  const {data:{session}}=await supabase.auth.getSession();
  if(!session){if(publicRoute()==='login'){renderPublic();return}await loadPublicPlans();renderPublic();return}
  try{
    const allowed=await enforceSingleSession();
    if(!allowed)return;
    startSessionHeartbeat();
    state.membership=await ensureWorkspace();
    await loadWorkspaceContext();
    await loadCloudRows();
    render();
  }catch(err){
    if(String(err?.message||'').toLowerCase().includes('permission denied')){
      await enforceSingleSession({quiet:true}).catch(()=>{});
      return;
    }
    app.innerHTML='<div class="fatal"><b>Não foi possível iniciar o CIA.</b><span>'+esc(err.message)+'</span></div>'
  }
}
const roleLabel={owner:'Proprietário CIA',admin:'Admin',bko:'BKO',supervisor:'Supervisor',promoter:'Promotor',analyst:'BKO',field:'Promotor',viewer:'Supervisor'};
function hasRole(...roles){return roles.includes(state.membership?.role)}
function canViewExecution(){return state.services?.bko_enabled&&hasRole('owner','admin','bko','analyst','supervisor','viewer')}
function canAnalyze(){return state.services?.bko_enabled&&hasRole('owner','admin','bko','analyst')}
function canReport(){return state.services?.bko_enabled&&hasRole('owner','admin','bko','analyst','supervisor','viewer')}
function canSettings(){return hasRole('owner','admin','bko','analyst')}
function canMaster(){return hasRole('owner','admin')}
function canManageUsers(){return hasRole('owner','admin')}
function canManageEnvironments(){return hasRole('owner')}
function canUseCsv(){return state.services?.bko_enabled&&hasRole('owner','admin','bko','analyst')}
function canUseField(){return state.services?.field_enabled&&hasRole('promoter','field')}
function routeName(){
  return 'execucao';
}
function initials(name){
  return String(name||'U').trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()||'').join('')||'U';
}
function appHeader(active){
  const display=state.membership?.display_name||state.user?.email?.split('@')[0]||'Usuário';
  const envOptions=state.environments.map(e=>'<option value="'+e.workspace_id+'" '+(e.workspace_id===state.membership?.workspace_id?'selected':'')+'>'+esc(e.workspace_name)+'</option>').join('');
  const nav=canViewExecution()?'<button data-route="execucao" class="active">Análise de fotos</button>':'';
  return '<header class="topbar app-header"><div class="brand"><span>C</span><div><b>CIA</b><small>Execução à distância</small></div></div><div class="environment-switch"><small>Ambiente atual</small><select id="environmentSwitch" '+(state.environments.length<2?'disabled':'')+'>'+envOptions+'</select></div><nav class="main-nav">'+nav+'</nav><div class="top-actions">'+(canUseCsv()?'<button id="photosImportBtn" class="btn ghost">Importar fotos</button>':'')+'<button id="helpBtn" class="help-icon" title="Como funciona" aria-label="Como funciona">?</button><span class="avatar" title="'+esc(display)+'">'+initials(display)+'</span><button id="globalLogoutBtn" class="logout-btn" title="Encerrar sessão" aria-label="Encerrar sessão"><span>↗</span><b>Sair</b></button></div></header>';
}
function bindGlobalNav(){
  document.querySelectorAll('[data-route]').forEach(b=>b.onclick=()=>{location.hash=b.dataset.route});
  document.getElementById('helpBtn')?.addEventListener('click',openHelp);
  document.getElementById('photosImportBtn')?.addEventListener('click',openImport);
  document.getElementById('globalLogoutBtn')?.addEventListener('click',logoutUser);
  document.getElementById('environmentSwitch')?.addEventListener('change',e=>switchEnvironment(e.target.value));
}
function issueReason(row){
  const review=(row.reviews||[]).find(r=>r.reason);
  if(review?.reason)return review.reason;
  const h=(row.history||[]).slice().reverse().find(x=>String(x).includes(':'));
  return h?String(h).split(':').slice(1).join(':').trim():'Sem motivo classificado';
}
function analyzedRows(){return state.rows.filter(r=>['approved','adjustment_requested','rejected'].includes(r.status))}
function problemRows(){return state.rows.filter(r=>['adjustment_requested','rejected'].includes(r.status))}
function aggregateBy(key){
  const map=new Map();
  for(const row of analyzedRows()){
    const label=String(row[key]||'Não informado');
    if(!map.has(label))map.set(label,{label,total:0,issues:0,approved:0,adjust:0,rejected:0});
    const x=map.get(label);x.total++;
    if(row.status==='approved')x.approved++;
    if(row.status==='adjustment_requested'){x.adjust++;x.issues++}
    if(row.status==='rejected'){x.rejected++;x.issues++}
  }
  return [...map.values()].map(x=>({...x,rate:x.total?Math.round(x.issues/x.total*100):0})).sort((a,b)=>b.rate-a.rate||b.issues-a.issues);
}
function reasonBreakdown(){
  const map=new Map();
  for(const row of problemRows()){const reason=issueReason(row);map.set(reason,(map.get(reason)||0)+1)}
  return [...map.entries()].map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value);
}
function riskTone(rate){return rate>=50?'high':rate>=25?'medium':'low'}
function barRows(rows,limit=7){
  const max=Math.max(1,...rows.slice(0,limit).map(x=>x.rate));
  return rows.slice(0,limit).map(x=>'<div class="dash-bar-row"><div class="dash-bar-label"><b>'+esc(x.label)+'</b><span>'+x.issues+' problema'+(x.issues===1?'':'s')+' em '+x.total+' análises</span></div><div class="dash-bar-track"><i class="'+riskTone(x.rate)+'" style="width:'+Math.max(4,Math.round(x.rate/max*100))+'%"></i></div><strong>'+x.rate+'%</strong></div>').join('');
}
function reviewMetrics(k){
 const cards=[['Fotos recebidas',k.all,'Total carregado','total'],['Aguardando análise',k.pending,'Pendentes e reenviadas','pending'],['Fotos aprovadas',k.approved,'Execução validada','approved'],['Ajustes solicitados',k.adjust,'Aguardando correção','adjust'],['Fotos reprovadas',k.rejected,'Execução não aceita','rejected'],['Taxa de aprovação',(k.all?Math.round(k.approved/k.all*100):0)+'%','Aprovadas / recebidas','rate']];
 return '<section class="metrics review-metrics" aria-label="Resumo das fotos carregadas">'+cards.map(([label,value,desc,tone])=>'<div class="metric-'+tone+'"><span><small>'+label+'</small><em>'+desc+'</em></span><b>'+value+'</b></div>').join('')+'</section>';
}
function review(){
  const k=metrics(),ctx=operationContext(),nets=[...new Set(state.rows.map(v=>v.network).filter(Boolean))];
  const pendingCount=state.rows.filter(v=>v.status==='pending').length;
  const resubmittedCount=state.rows.filter(v=>v.status==='resubmitted').length;
  if(!state.rows.length){
    app.innerHTML='<div class="shell execution-shell">'+appHeader('execucao')+
      reviewMetrics(k)+
      '<section class="filters execution-toolbar"><div class="filter-context"><b>'+esc(state.workspace?.name||'Ambiente')+'</b><span>Nenhuma execução recebida</span></div></section>'+
      '<main class="execution-empty"><div class="empty-mark">01</div><span>EXECUÇÃO</span><h1>Pronto para receber a primeira execução.</h1><p>Este Ambiente ainda não possui fotos. Use o CIA Campo ou importe um CSV com links de imagens para começar a análise.</p><div class="empty-actions">'+(canUseCsv()?'<button id="emptyImportBtn" class="btn primary">Importar fotos</button>':'')+''+'</div></main></div>';
    bindGlobalNav();
    document.getElementById('emptyImportBtn')?.addEventListener('click',openImport);
    return;
  }
  const x=current(),a=list();
  app.innerHTML='<div class="shell execution-shell">'+appHeader('execucao')+
  reviewMetrics(k)+
  '<section class="filters execution-toolbar"><div class="filter-context"><b>Fotos do ambiente</b><span>'+esc(ctx.client)+' · '+esc(ctx.period)+'</span></div><input id="search" value="'+esc(state.search)+'" placeholder="Buscar loja, tarefa ou promotor"><select id="networkFilter"><option value="all">Todas as redes</option>'+nets.map(n=>'<option '+(state.network===n?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select><select id="sourceFilter"><option value="all">Todas as origens</option><option value="mobile_app" '+(state.source==='mobile_app'?'selected':'')+'>CIA Campo</option><option value="csv_import" '+(state.source==='csv_import'?'selected':'')+'>Importação CSV</option><option value="pptx_import" '+(state.source==='pptx_import'?'selected':'')+'>Importação PPTX</option></select></section>'+
  '<main class="workspace execution-workspace"><aside class="queue pane '+(state.mobile==='queue'?'active':'')+'"><div class="pane-title"><span>1 · FILA</span><b>O que precisa da sua atenção</b><small>Selecione uma execução para abrir a foto.</small></div><div class="queue-guide"><b>Fila de trabalho</b><span><i class="guide-dot pending"></i><strong>Pendentes</strong> ainda não foram analisadas.</span><span><i class="guide-dot resubmitted"></i><strong>Reenviadas</strong> voltaram após um ajuste.</span></div><div class="tabs"><button data-q="pending" class="'+(state.queue==='pending'?'active':'')+'">Pendentes <b>'+pendingCount+'</b></button><button data-q="resubmitted" class="'+(state.queue==='resubmitted'?'active':'')+'">Reenviadas <b>'+resubmittedCount+'</b></button><button data-q="all" class="'+(state.queue==='all'?'active':'')+'">Todas <b>'+state.rows.length+'</b></button></div><div class="queue-list">'+(a.map(qcard).join('')||'<div class="empty">Nenhuma execução neste filtro.</div>')+'</div></aside><section class="viewer pane '+(state.mobile==='viewer'?'active':'')+'">'+viewer(x)+'</section><aside class="analysis pane '+(state.mobile==='analysis'?'active':'')+'">'+analysis(x)+'</aside></main>'+
  '<nav class="mobile-nav"><button data-tab="queue" class="'+(state.mobile==='queue'?'active':'')+'">1 · Fila</button><button data-tab="viewer" class="'+(state.mobile==='viewer'?'active':'')+'">2 · Execução</button><button data-tab="analysis" class="'+(state.mobile==='analysis'?'active':'')+'">3 · Contexto</button></nav></div>';
  bindGlobalNav();bindReview();
}
let photoObserver=null;
function layoutPhoto(center=false){
  const viewport=document.querySelector('.execution-workspace .photo-viewport');
  const canvas=viewport?.querySelector('.photo-canvas'),img=canvas?.querySelector('img');
  if(!img||!viewport.isConnected)return;
  const g=photoGeometry(viewport.offsetWidth,viewport.offsetHeight,img.naturalWidth,img.naturalHeight,state.rotation,state.zoom);
  if(!g)return;
  viewport.classList.toggle('is-zoomed',state.zoom>1);
  canvas.style.width=g.canvasWidth+'px';
  canvas.style.height=g.canvasHeight+'px';
  img.style.width=g.width+'px';
  img.style.height=g.height+'px';
  img.style.transform='translate(-50%, -50%) rotate('+g.angle+'deg)';
  img.style.visibility='visible';
  canvas.querySelector('.photo-feedback').hidden=true;
  if(center||state.zoom<=1){
    viewport.scrollLeft=(viewport.scrollWidth-viewport.clientWidth)/2;
    viewport.scrollTop=(viewport.scrollHeight-viewport.clientHeight)/2;
  }
  const label=document.querySelector('[data-zoom-label]');
  if(label){label.textContent=Math.round(state.zoom*100)+'%';label.title='Zoom relativo à foto inteira';}
}
function bindPhoto(){
  photoObserver?.disconnect();
  const viewport=document.querySelector('.execution-workspace .photo-viewport'),img=viewport?.querySelector('img');
  if(!img)return;
  const loaded=()=>{if(img.isConnected)layoutPhoto(true)};
  const failed=()=>{if(img.isConnected){const msg=viewport.querySelector('.photo-feedback');msg.hidden=false;msg.textContent='Não foi possível carregar a foto.';}};
  img.addEventListener('load',loaded);
  img.addEventListener('error',failed);
  if(img.complete){if(img.naturalWidth)loaded();else failed();}
  photoObserver=new ResizeObserver(()=>{if(viewport.isConnected)layoutPhoto(false)});
  photoObserver.observe(viewport);
}
// Reuse the existing photo, toolbar and observer in a native modal (no duplicate image).
function openExpandedPhoto(){
  const viewer=document.querySelector('.execution-workspace .viewer');
  const head=viewer?.querySelector('.viewer-head'),stage=viewer?.querySelector('.photo-stage');
  const button=head?.querySelector('[data-photo-expand]');
  if(!viewer||!head||!stage||!button||viewer.querySelector('.photo-expanded-dialog'))return;
  const dialog=document.createElement('dialog');
  dialog.className='photo-expanded-dialog';
  dialog.setAttribute('aria-label','Visualização ampliada da foto');
  const label=button.querySelector('span'),icon=button.querySelector('path');
  const setExpanded=expanded=>{
    button.setAttribute('aria-expanded',String(expanded));
    button.title=expanded?'Fechar visualização ampliada (Esc)':'Expandir foto';
    label.textContent=expanded?'Fechar':'Expandir';
    icon.setAttribute('d',expanded?'M3 8h5V3M21 8h-5V3M16 21v-5h5M8 21v-5H3':'M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5');
  };
  const restore=()=>{
    if(!dialog.isConnected)return;
    viewer.prepend(head,stage);
    dialog.remove();
    setExpanded(false);
    state.zoom=1;
    layoutPhoto(true);
    button.focus({preventScroll:true});
  };
  viewer.append(dialog);
  dialog.append(head,stage);
  dialog.addEventListener('close',restore,{once:true});
  setExpanded(true);
  state.zoom=1;
  try{dialog.showModal()}catch(error){restore();console.warn('Não foi possível expandir a foto',error);return}
  layoutPhoto(true);
  button.focus({preventScroll:true});
}
function toggleExpandedPhoto(){
  const dialog=document.querySelector('.photo-expanded-dialog[open]');
  if(dialog){dialog.close();return}
  openExpandedPhoto();
}
function bindReview(){
  bindPhoto();
  document.querySelector('[data-photo-expand]')?.addEventListener('click',toggleExpandedPhoto);
  document.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{state.queue=b.dataset.q;render()});
  document.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>{state.selected=b.dataset.id;state.zoom=1;state.rotation=0;if(innerWidth<900)state.mobile='viewer';render()});
  document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{state.mobile=b.dataset.tab;render()});
  document.getElementById('search').oninput=e=>{state.search=e.target.value;render();setTimeout(()=>{const i=document.getElementById('search');i?.focus();i?.setSelectionRange(i.value.length,i.value.length)},0)};
  document.getElementById('networkFilter').onchange=e=>{state.network=e.target.value;render()};
  document.getElementById('sourceFilter').onchange=e=>{state.source=e.target.value;render()};
  document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>decision(b.dataset.action));
  document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>navigate(+b.dataset.nav));
  document.querySelectorAll('[data-z]').forEach(b=>b.onclick=()=>zoom(b.dataset.z));
}
function navigate(d){const a=list();if(!a.length)return;const expanded=!!document.querySelector('.photo-expanded-dialog[open]');let i=a.findIndex(x=>x.id===state.selected);state.selected=a[(Math.max(i,0)+d+a.length)%a.length].id;state.zoom=1;state.rotation=0;render();if(expanded)openExpandedPhoto()}
function zoom(a){if(a==='in')state.zoom=Math.min(2.4,state.zoom+.15);if(a==='out')state.zoom=Math.max(.5,state.zoom-.15);if(a==='rotate')state.rotation=(state.rotation+90)%360;if(a==='fit'){state.zoom=1;state.rotation=0}layoutPhoto(true)}
function nextOpen(){const n=state.rows.find(x=>x.status==='pending'||x.status==='resubmitted');if(n){state.selected=n.id;state.zoom=1;state.rotation=0}}
async function decision(a){
  const x=current();
  if(a==='approve'){
    try{await saveCloudDecision(x,'approved');x.status='approved';x.history.push('Execução aprovada');persist();nextOpen();toast('Execução aprovada');render()}catch(err){toast(err.message,true)}
    return;
  }
  if(a==='adjust'){openAdjustment();return}
  openDecision('reject');
}
function modal(body){const r=document.createElement('div');r.className='modal-root';r.innerHTML='<div class="backdrop" data-close></div><section class="modal">'+body+'</section>';document.body.append(r);r.querySelectorAll('[data-close]').forEach(x=>x.onclick=()=>r.remove());return r}
function openHelp(){
  modal('<header><div><small>COMO FUNCIONA</small><h2>Acompanhe a execução no PDV à distância</h2></div><button data-close>×</button></header><div class="modal-body help-flow"><div class="help-step"><span>1</span><div><b>Escolha na fila</b><p>A coluna da esquerda é sua fila de trabalho. Pendentes ainda precisam de decisão; reenviadas voltaram depois de uma correção.</p></div></div><div class="help-step"><span>2</span><div><b>Confira a execução</b><p>A foto principal mostra o que aconteceu no PDV. O painel à direita traz loja, tarefa e equipe responsável para dar contexto à análise.</p></div></div><div class="help-step"><span>3</span><div><b>Decida</b><p><strong>Aprovar</strong> valida a execução. <strong>Solicitar ajuste</strong> gera a mensagem pronta e abre o WhatsApp. <strong>Reprovar</strong> marca a execução como não aceita.</p></div></div><div class="status-guide"><b>Status</b><div><span class="pill pending">Pendente</span><small>Aguardando análise</small></div><div><span class="pill adjustment_requested">Ajuste solicitado</span><small>Correção enviada ao campo</small></div><div><span class="pill resubmitted">Reenviada</span><small>Nova foto aguardando revisão</small></div><div><span class="pill approved">Aprovada</span><small>Execução validada</small></div><div><span class="pill rejected">Reprovada</span><small>Execução não aceita</small></div></div></div><footer><button data-close class="primary">Entendi</button></footer>');
}
function normalizeWhats(value){
  let d=String(value||'').replace(/\D/g,'');
  if((d.length===10||d.length===11)&&!d.startsWith('55'))d='55'+d;
  return /^55\d{10,11}$/.test(d)?d:'';
}
const adjustmentCopy={
  'Agrupamento de SKUs':'realizar o agrupamento dos SKUs conforme o padrão/planograma, evitando produtos dispersos e melhorando a leitura do shopper.',
  'Alinhamento da execução':'alinhar a execução conforme o padrão combinado (organização, frentes e consistência da exposição), garantindo uma apresentação mais uniforme.',
  'Alinhamento da Caixaria':'alinhar a caixaria conforme o padrão (posicionamento/organização), evitando bloqueios visuais e mantendo o ponto de venda mais limpo.',
  'Aumento de share':'reforçar a ocupação para aumento de share, respeitando o espaço e o planograma, buscando melhor visibilidade e disponibilidade do produto.',
  'Organização da gôndola':'organizar a gôndola (produtos alinhados, frenteados e com melhor visibilidade), mantendo a execução no padrão esperado.',
  'Volume alto e pouco produto na gôndola':'ajustar o abastecimento: há indício de volume alto fora da gôndola e pouco produto exposto. Por favor, orientar reposição adequada na gôndola.',
  'Baixo giro':'revisar a execução e a exposição do produto de baixo giro, garantindo visibilidade, organização e melhor oportunidade de saída.',
  'Produto sem preço':'regularizar a precificação do produto, garantindo que o preço fique visível e associado corretamente ao item.',
  'Foto desfocada':'refazer a foto com nitidez, boa iluminação e enquadramento suficiente para validar toda a execução.',
  'Execução incompleta':'refazer a foto mostrando todos os elementos necessários para validar a execução.',
  'Enquadramento inadequado':'refazer a foto com um enquadramento mais aberto e centralizado, permitindo visualizar a execução completa.',
  'Material incorreto':'corrigir o material aplicado e enviar uma nova foto após o ajuste.'
};
function buildAdjustmentMessage(x,type,note='',recipient,link){
  return adjustmentMessage(x,{type,detail:adjustmentCopy[type]||'realizar o ajuste conforme o padrão de execução.',note,recipient,when:reportedWhen(x),link});
}
async function saveEvidenceContact(e,phone){
  e.whatsapp=phone;e._metadata={...(e._metadata||{}),whatsapp:phone};
  if(state.demo||String(e.id).startsWith('ev-'))return;
  const {error}=await supabase.from('evidences').update({metadata:e._metadata}).eq('id',e.id);if(error)throw error;
}
function contactPhone(person){return normalizeWhats(person?.whatsapp||person?.phone||'')}
function openAdjustment(){
  const x=current(),workspace=state.membership?.workspace_id;
  const types=Object.keys(adjustmentCopy);
  const contacts=[
    {key:'promoter',label:'Promotor',name:x.promoter,person:x.promoterContact},
    {key:'supervisor',label:'Supervisor',name:x.supervisor,person:x.supervisorContact}
  ].map(v=>({...v,phone:contactPhone(v.person)}));
  const initial=contacts.find(v=>v.phone)||contacts[0];
  const r=modal('<header><div><small>WHATSAPP</small><h2>Solicitar ajuste</h2><p class="modal-sub">Escolha o responsável e confira a mensagem antes de enviar.</p></div><button data-close aria-label="Fechar">×</button></header><div class="modal-body adjustment-flow"><div class="adjustment-fields"><h3>1. Destinatário</h3><div class="recipient-options">'+contacts.map(ct=>'<label><input type="radio" name="recipient" value="'+ct.key+'" '+(ct.key===initial.key?'checked':'')+'><span class="recipient-avatar">'+ct.label[0]+'</span><div><b>'+ct.label+' · '+esc(ct.name||'Não identificado')+'</b><small>'+(ct.phone?'WhatsApp cadastrado':'Sem número · é possível copiar a mensagem')+'</small></div></label>').join('')+'</div><h3>2. O que precisa ser corrigido?</h3><label class="field-label">Tipo de ajuste<select id="adjustType">'+types.map(t=>'<option value="'+esc(t)+'">'+esc(t)+'</option>').join('')+'</select></label><label class="field-label">Observação adicional<textarea id="adjustNote" rows="3" placeholder="Ex.: corrigir a exposição da segunda prateleira."></textarea></label></div><div class="message-preview"><div><h3>3. Prévia no WhatsApp</h3><button id="copyAdjust" type="button" disabled>Copiar</button></div><div class="wa-preview-surface"><div id="adjustMessage" class="wa-message-bubble" aria-label="Prévia da mensagem"></div></div><p id="shareStatus" role="status">Gerando link da foto…</p><button id="retryShare" type="button" hidden>Tentar gerar link novamente</button></div></div><footer><button data-close>Cancelar</button><button id="sendAdjust" class="whatsapp-primary" disabled>Registrar ajuste e abrir WhatsApp ↗</button></footer>');
  r.classList.add('adjustment-modal');
  const type=r.querySelector('#adjustType'),note=r.querySelector('#adjustNote'),preview=r.querySelector('#adjustMessage'),copy=r.querySelector('#copyAdjust'),send=r.querySelector('#sendAdjust'),status=r.querySelector('#shareStatus'),retry=r.querySelector('#retryShare');
  let link='',loading=true,sending=false,message='';
  const chosen=()=>contacts.find(ct=>ct.key===r.querySelector('input[name=recipient]:checked')?.value)||initial;
  const sync=()=>{
    const ct=chosen();message=buildAdjustmentMessage(x,type.value,note.value.trim(),ct,link);
    preview.innerHTML=esc(message).replace(/\*([^*\n]+)\*/g,'<strong>$1</strong>');
    copy.disabled=loading||sending;
    copy.textContent=!loading&&!link?'Copiar sem link':'Copiar';
    send.disabled=loading||sending||!ct.phone||!link;
    send.title=!ct.phone?'Sem número cadastrado. Copie a mensagem para enviar manualmente.':!link?'Gere o link da foto antes de abrir o WhatsApp.':'O WhatsApp será aberto; você confirma o envio.';
  };
  const generate=async()=>{
    loading=true;link='';retry.hidden=true;status.textContent='Gerando link da foto…';sync();
    try{
      if(state.demo)throw Error('Demonstração');
      const {data,error}=await supabase.functions.invoke('photo-share',{body:{action:'create',evidence_id:x.id,workspace_id:workspace}});
      if(error||!/^https:\/\/app\.usecia\.com\/#foto=[A-Za-z0-9_-]{22}$/.test(data?.url||''))throw Error('Link indisponível');
      link=data.url;status.textContent='Link válido por 72 horas. Quem receber o link poderá abrir somente esta foto.';
    }catch{status.textContent='Não foi possível gerar o link. Tente novamente ou copie a mensagem sem foto.';retry.hidden=false}
    finally{loading=false;sync()}
  };
  type.onchange=sync;note.oninput=sync;r.querySelectorAll('input[name=recipient]').forEach(i=>i.onchange=sync);
  retry.onclick=generate;generate();
  copy.onclick=async()=>{try{await navigator.clipboard.writeText(message);toast('Mensagem copiada')}catch{toast('Não foi possível copiar',true)}};
  send.onclick=async()=>{
    const ct=chosen();
    if(!ct?.phone||!link||sending||loading)return;
    const msg=message,reason=type.value,comment=note.value.trim();
    const url='https://wa.me/'+ct.phone+'?text='+encodeURIComponent(msg);
    const win=window.open('about:blank','_blank');
    if(win)win.opener=null;
    sending=true;sync();
    try{
      await saveCloudDecision(x,'adjustment_requested',reason,'Destinatário: '+ct.label+' · '+ct.name+(comment?' — '+comment:''));
      x.status='adjustment_requested';x.history.push('Ajuste registrado para '+ct.label+' (envio pelo WhatsApp não confirmado): '+reason);persist();
      if(win)win.location.href=url;else window.location.href=url;
      r.remove();nextOpen();toast('Ajuste registrado. Confirme o envio no WhatsApp.');render();
    }catch(err){if(win)win.close();toast(err.message,true);sending=false;sync()}
  };
}
function openDecision(){
  const reasons=['Foto sem relação com a tarefa','Foto duplicada','Imagem ilegível','Loja ou execução incorreta','Outro'];
  const r=modal('<header><div><small>REPROVAR EXECUÇÃO</small><h2>Por que esta execução não pode ser aceita?</h2></div><button data-close>×</button></header><div class="modal-body"><p>A reprovação encerra esta análise. Se o problema puder ser corrigido no PDV, prefira “Solicitar ajuste”.</p><div class="reasons">'+reasons.map((x,i)=>'<label><input type="radio" name="reason" value="'+x+'" '+(i===0?'checked':'')+'><span>'+x+'</span></label>').join('')+'</div><textarea id="comment" placeholder="Observação opcional"></textarea></div><footer><button data-close>Cancelar</button><button id="confirm" class="danger-btn">Reprovar execução</button></footer>');
  r.querySelector('#confirm').onclick=async()=>{const x=current(),reason=r.querySelector('input:checked').value,comment=r.querySelector('#comment').value.trim();try{await saveCloudDecision(x,'rejected',reason,comment);x.status='rejected';x.history.push('Execução reprovada: '+reason+(comment?' — '+comment:''));persist();r.remove();nextOpen();toast('Execução reprovada',true);render()}catch(err){toast(err.message,true)}};
}
function parseCSV(text){
  const firstLine=(String(text||'').split(/\r?\n/,1)[0]||'');
  const delimiter=((firstLine.match(/;/g)||[]).length>(firstLine.match(/,/g)||[]).length)?';':',';
  const rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i],next=text[i+1];
    if(ch==='"'&&quoted&&next==='"'){cell+='"';i++;continue}
    if(ch==='"'){quoted=!quoted;continue}
    if(ch===delimiter&&!quoted){row.push(cell.trim());cell='';continue}
    if((ch==='\n'||ch==='\r')&&!quoted){
      if(ch==='\r'&&next==='\n')i++;
      row.push(cell.trim());cell='';
      if(row.some(v=>v!==''))rows.push(row);
      row=[];continue
    }
    cell+=ch;
  }
  if(cell.length||row.length){row.push(cell.trim());if(row.some(v=>v!==''))rows.push(row)}
  if(rows.length<2)return [];
  const headers=rows[0].map(h=>h.trim());
  return rows.slice(1).map((r,idx)=>({__row:idx+2,...Object.fromEntries(headers.map((h,i)=>[h,r[i]??'']))}));
}
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function guessHeader(headers,aliases){
  const n=headers.map(h=>[h,norm(h)]);
  for(const a of aliases){const target=norm(a);const exact=n.find(x=>x[1]===target);if(exact)return exact[0]}
  for(const a of aliases){const target=norm(a);const near=n.find(x=>x[1].includes(target)||target.includes(x[1]));if(near)return near[0]}
  return '';
}
async function importCsvToSupabase(rows,map,fileName){
  const workspaceId=state.membership.workspace_id;
  const candidates=rows.filter(r=>map.store&&map.url&&r[map.store]&&r[map.url]);
  if(!candidates.length)throw new Error('Nenhuma linha válida para importar.');

  const {data:storeRows,error:storeErr}=await supabase.from('stores').select('id,code,name,network,region').eq('workspace_id',workspaceId).eq('active',true);
  if(storeErr)throw storeErr;
  const byCode=new Map((storeRows||[]).map(s=>[norm(s.code),s]));
  const byName=new Map((storeRows||[]).map(s=>[norm(s.name),s]));
  const resolved=candidates.map(row=>{
    const rawCode=map.code?row[map.code]:'',rawName=row[map.store];
    const store=(rawCode?byCode.get(norm(rawCode)):null)||byName.get(norm(rawName))||null;
    return {row,store,error:store?'':'Loja não encontrada no Cadastro Mestre'};
  });
  const valid=resolved.filter(x=>x.store);
  const unresolved=resolved.filter(x=>!x.store);
  if(!valid.length)throw new Error('Nenhuma loja do CSV foi encontrada no Cadastro Mestre. Atualize o Cadastro Mestre antes de importar execuções.');
  // Legacy links have no byte hash. Do not import on top of a possible PPTX record.
  const ids=[...new Set(valid.map(x=>x.store.id))];
  for(let j=0;j<ids.length;j+=100){const group=ids.slice(j,j+100);for(let i=0;;i+=500){const {data:previous,error}=await supabase.from('evidences').select('id,store_id,metadata').eq('workspace_id',workspaceId).in('store_id',group).eq('metadata->>source_format','pptx').order('id').range(i,i+499);if(error)throw error;for(const prior of previous||[]){if(valid.some(x=>x.store.id===prior.store_id&&possibleLegacyConflict(map.date?x.row[map.date]:null,prior)))throw new Error('Conciliação entre modelos necessária: há fotos PPTX neste PDV. O CSV não contém hash de imagem para provar que são registros distintos. Nenhuma foto deste CSV foi gravada.')}if((previous||[]).length<500)break}}

  let {data:ops,error:opReadErr}=await supabase.from('operations').select('id,name').eq('workspace_id',workspaceId).eq('active',true).limit(1);
  if(opReadErr)throw opReadErr;
  let operationId=ops?.[0]?.id;
  if(!operationId){
    const {data:op,error}=await supabase.from('operations').insert({workspace_id:workspaceId,name:'Importação CSV',client_name:state.workspace?.name||'Cliente'}).select('id').single();
    if(error)throw error; operationId=op.id;
  }

  const {data:imp,error:impErr}=await supabase.from('imports').insert({
    workspace_id:workspaceId,operation_id:operationId,file_name:fileName,mapping:{...map,source_model:'csv-links-v1'},status:'processing'
  }).select('id').single();
  if(impErr)throw impErr;

  const storeIds=[...new Set(valid.map(x=>x.store.id))];
  const assignmentByStore=new Map();
  if(storeIds.length){
    const {data:masterAssignments,error:maErr}=await supabase.from('store_assignments').select('store_id,promoter_id,supervisor_id,promoter:people!store_assignments_promoter_id_fkey(full_name,whatsapp,phone,email),supervisor:people!store_assignments_supervisor_id_fkey(full_name,whatsapp,phone,email)').eq('workspace_id',workspaceId).eq('active',true).in('store_id',storeIds);
    if(maErr)throw maErr;(masterAssignments||[]).forEach(a=>assignmentByStore.set(a.store_id,a));
  }

  const tasksByTitle=new Map();
  const titles=[...new Set(valid.map(x=>((map.task&&x.row[map.task])||'Foto de execução').trim()))];
  const {data:existingTasks,error:taskReadErr}=await supabase.from('photo_tasks').select('id,title').eq('workspace_id',workspaceId).eq('operation_id',operationId).in('title',titles);
  if(taskReadErr)throw taskReadErr;
  (existingTasks||[]).forEach(t=>tasksByTitle.set(t.title,t.id));
  const missing=titles.filter(t=>!tasksByTitle.has(t));
  if(missing.length){
    const {data:newTasks,error:taskErr}=await supabase.from('photo_tasks').insert(missing.map(title=>({workspace_id:workspaceId,operation_id:operationId,title,min_photos:1,required:true,active:true,criteria:{}}))).select('id,title');
    if(taskErr)throw taskErr;(newTasks||[]).forEach(t=>tasksByTitle.set(t.title,t.id));
  }

  const evidencePayload=valid.map(({row:r,store})=>{
    const title=((map.task&&r[map.task])||'Foto de execução').trim();
    const rawDate=map.date?r[map.date]:'';
    const parsedDate=rawDate&&!Number.isNaN(Date.parse(rawDate))?new Date(rawDate).toISOString():null;
    const assignment=assignmentByStore.get(store.id);
    return {
      workspace_id:workspaceId,operation_id:operationId,store_id:store.id,photo_task_id:tasksByTitle.get(title),import_id:imp.id,
      promoter_id:assignment?.promoter_id||null,supervisor_id:assignment?.supervisor_id||null,
      source:'csv_import',status:'pending',external_url:r[map.url].trim(),captured_at:parsedDate,
      metadata:{
        promoter:assignment?.promoter?.full_name||(map.promoter?r[map.promoter]||'—':'—'),
        supervisor:assignment?.supervisor?.full_name||(map.supervisor?r[map.supervisor]||'—':'—'),
        network:store.network||'—',region:store.region||'—',source_format:'csv',source_model:'csv-links-v1',source_local_day:legacySourceDay(rawDate),source_date:rawDate||null,csv_row:r.__row
      }
    }
  });
  const {data:inserted,error:evidenceErr}=await supabase.from('evidences').insert(evidencePayload).select('id');
  if(evidenceErr){await supabase.from('imports').update({status:'failed',error_rows:rows.length,completed_at:new Date().toISOString()}).eq('id',imp.id);throw evidenceErr}

  const errorRows=rows.length-(inserted?.length||0);
  await supabase.from('imports').update({status:'completed',valid_rows:inserted?.length||0,error_rows:errorRows,completed_at:new Date().toISOString(),mapping:{...map,source_model:'csv-links-v1',unresolved_stores:unresolved.slice(0,50).map(x=>({row:x.row.__row,store:x.row[map.store],code:map.code?x.row[map.code]:''}))}}).eq('id',imp.id);
  return {imported:inserted?.length||0,errors:errorRows,unresolved:unresolved.length};
}
function openImport(){
  let step=1,fileName='',rows=[],headers=[],map={};
  const r=modal('<header><div><small>IMPORTAÇÃO</small><h2>Importar fotos de execução</h2></div><button data-close>×</button></header><div id="importBody" class="modal-body"></div>');
  const aliases={
    store:['Nome PDV','Loja','PDV','Ponto de venda'],
    code:['Código','Codigo','Código loja','ID PDV'],
    promoter:['Consultor','Promotor','Colaborador'],
    supervisor:['Supervisor','Coordenador'],
    phone:['WhatsApp','Whatsapp','Telefone','Celular','WPP','Telefone supervisor'],
    date:['Data visita','Data','Data da visita'],
    task:['Tipo foto','Tarefa','Tipo de foto','Evidência'],
    url:['URL imagem','Link da foto','Foto URL','URL foto','Imagem'],
    network:['Rede','Canal'],
    region:['Região','Regional','Cidade']
  };
  function autoMap(){for(const [k,a] of Object.entries(aliases))map[k]=guessHeader(headers,a)}
  function selectField(key,label,required=false){
    return '<div><label>'+label+(required?' *':'')+'</label><select data-map="'+key+'"><option value="">— Não mapear —</option>'+headers.map(h=>'<option value="'+esc(h)+'" '+(map[key]===h?'selected':'')+'>'+esc(h)+'</option>').join('')+'</select></div>';
  }
  function validateRows(){
    let valid=0,badUrl=0,missing=0;const seen=new Set();let duplicates=0;
    for(const row of rows){
      const store=map.store?row[map.store]:'',url=map.url?row[map.url]:'';
      if(!store||!url){missing++;continue}
      try{new URL(url)}catch{badUrl++;continue}
      const key=(map.code?row[map.code]:store)+'|'+url;
      if(seen.has(key))duplicates++;else seen.add(key);
      valid++;
    }
    return {valid,badUrl,missing,duplicates};
  }
  function draw(){
    const b=r.querySelector('#importBody');
    if(step===1)b.innerHTML='<div class="stepper"><b>1 · Escolha o modelo</b> → 2 · Mapeamento → 3 · Validação → 4 · Importar</div>'+modelsFor(state.membership?.role,{includePlanned:true}).map(m=>'<div class="drop"><h3>'+esc(m.label)+'</h3><p>'+esc(m.description)+'</p>'+(m.id==='csv-links-v1'?'<input id="csv" type="file" accept="'+esc(m.accept)+'"><button id="choose">Selecionar CSV</button>':m.id==='involves-pptx-v1'&&isPptxPilot(state.membership?.workspace_id)?'<button id="pptxChoose">Selecionar PPTX · ambiente de teste</button>':'<button disabled>Em homologação</button>')+'</div>').join('');
    if(step===2)b.innerHTML='<div class="stepper">✓ Upload → <b>2 · Mapeamento</b> → 3 · Validação → 4 · Importar</div><p><b>'+esc(fileName)+'</b> · '+rows.length+' linhas</p><div class="mapping-form">'+selectField('store','Loja',true)+selectField('code','Código da loja')+selectField('promoter','Promotor')+selectField('supervisor','Supervisor')+selectField('phone','WhatsApp do supervisor')+selectField('date','Data da visita')+selectField('task','Tarefa')+selectField('url','Link da foto',true)+selectField('network','Rede')+selectField('region','Região')+'</div><button id="next" class="primary wide">Validar arquivo</button>';
    if(step===3){const v=validateRows();b.innerHTML='<div class="stepper">✓ Upload → ✓ Mapeamento → <b>3 · Validação</b> → 4 · Importar</div><div class="validation"><div><b>'+v.valid+'</b><span>Linhas válidas</span></div><div><b>'+v.duplicates+'</b><span>Possíveis duplicidades</span></div><div><b>'+v.missing+'</b><span>Campos obrigatórios ausentes</span></div><div><b>'+v.badUrl+'</b><span>URLs inválidas</span></div></div><button id="next" class="primary wide" '+(!map.store||!map.url||!v.valid?'disabled':'')+'>Importar '+v.valid+' execuções</button>'}
    if(step===4)b.innerHTML='<div class="success"><div>✓</div><h3>Importação concluída</h3><p id="importResult">Processando...</p><button data-close class="primary">Ir para a fila</button></div>';
    b.querySelector('#choose')?.addEventListener('click',()=>b.querySelector('#csv').click());
    b.querySelector('#pptxChoose')?.addEventListener('click',()=>{r.remove();openPptxImport({supabase,state,modal,loadCloudRows,render})});
    b.querySelector('#csv')?.addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;try{requireModel('csv-links-v1',f,state.membership?.role)}catch(err){toast(err.message,true);return}fileName=f.name;rows=parseCSV(await f.text());headers=rows.length?Object.keys(rows[0]).filter(k=>k!=='__row'):[];autoMap();step=2;draw()});
    b.querySelectorAll('[data-map]').forEach(s=>s.addEventListener('change',e=>{map[e.target.dataset.map]=e.target.value}));
    b.querySelector('#next')?.addEventListener('click',async()=>{if(step===2){step=3;draw();return}if(step===3){step=4;draw();try{const result=await importCsvToSupabase(rows,map,fileName);b.querySelector('#importResult').innerHTML='<b>'+result.imported+'</b> execuções foram adicionadas ao CIA.'+(result.errors?' '+result.errors+' linhas não foram importadas.':'');await loadCloudRows()}catch(err){b.querySelector('#importResult').textContent='Erro: '+err.message}return}});
    b.querySelectorAll('[data-close]').forEach(x=>x.onclick=()=>{r.remove();render()})
  }draw()
}

function welcomeOnboarding(){
  const hasMaster=(state.masterImports||[]).some(x=>x.status==='completed');
  const hasUsers=(state.users||[]).filter(x=>x.role!=='owner'&&x.role!=='admin').length>0;
  app.innerHTML='<div class="page-shell">'+appHeader('')+'<main class="onboarding-main"><div class="onboarding-hero"><span>PRIMEIRO ACESSO</span><h1>Seu Ambiente CIA está pronto.</h1><p>Complete estes passos para começar a receber e analisar execução real.</p></div><div class="onboarding-steps"><article class="'+(hasMaster?'done':'')+'"><b>'+(hasMaster?'✓':'1')+'</b><div><h2>Cadastro Mestre</h2><p>Carregue lojas, Promotores, Supervisores e contatos.</p></div><button data-route="configuracoes" class="btn '+(hasMaster?'ghost':'primary')+'">'+(hasMaster?'Revisar':'Configurar')+'</button></article><article class="'+(hasUsers?'done':'')+'"><b>'+(hasUsers?'✓':'2')+'</b><div><h2>Usuários</h2><p>Convide BKO, Supervisores e Promotores conforme os serviços contratados.</p></div><button data-route="configuracoes" class="btn ghost">Gerenciar</button></article><article><b>3</b><div><h2>Entrada das fotos</h2><p>'+(state.services.field_enabled?'CIA Campo já está habilitado. O CSV também pode ser usado como complemento.':'Este Ambiente usa CSV para entrada das fotos de execução.')+'</p></div><button data-route="configuracoes" class="btn ghost">Ver entrada</button></article></div><div class="onboarding-footer"><button id="finishWelcome" class="public-primary-btn">Entrar no CIA</button></div></main></div>';
  bindGlobalNav();
  document.getElementById('finishWelcome').onclick=()=>{history.replaceState({},'',location.pathname+'#configuracoes');location.hash='configuracoes';render()};
}
async function loadCommercial(){
  const {data,error}=await supabase.functions.invoke('environment-admin',{body:{action:'list_commercial'}});
  if(error||data?.error)throw new Error(data?.error||error.message);
  state.commercial=(data.environments||[]).map(x=>({...x,status:(x.status==='trialing'&&x.trial_ends_at&&new Date(x.trial_ends_at).getTime()<=Date.now())?'expired':x.status}));
}
function openLicenseAddons(env,onSaved){
  const plan=env.plan||{};
  const r=modal('<header><div><small>LICENÇAS ADICIONAIS</small><h2>'+esc(env.workspace?.name||env.request?.company_name||'Ambiente')+'</h2><p class="modal-sub">Ajuste somente depois de confirmar comercialmente o adicional com o cliente.</p></div><button data-close>×</button></header><div class="modal-body"><div class="addon-grid"><label>Acessos de gestão extras<input id="extraManagement" type="number" min="0" max="500" value="'+(env.extra_management_seats||0)+'"><small>'+money(plan.extra_management_seat_cents||7900)+' por acesso/mês</small></label><label>Acessos CIA Campo extras<input id="extraField" type="number" min="0" max="5000" value="'+(env.extra_field_seats||0)+'" '+(!plan.field_enabled?'disabled':'')+'><small>'+(plan.field_enabled?money(plan.extra_field_seat_cents||1900)+' por acesso/mês':'Indisponível neste plano')+'</small></label><label>Blocos extras de 10 mil fotos<input id="extraPhotos" type="number" min="0" max="1000" value="'+(env.extra_photo_blocks||0)+'"><small>'+money(plan.extra_10000_photos_cents||14900)+' por bloco/mês</small></label></div><div id="addonTotal" class="addon-total"></div></div><footer><button data-close>Cancelar</button><button id="saveAddons" class="primary">Salvar licenças</button></footer>');
  const mg=r.querySelector('#extraManagement'),fd=r.querySelector('#extraField'),ph=r.querySelector('#extraPhotos'),total=r.querySelector('#addonTotal');
  const sync=()=>{const value=(Number(mg.value)||0)*(plan.extra_management_seat_cents||7900)+(Number(fd.value)||0)*(plan.extra_field_seat_cents||1900)+(Number(ph.value)||0)*(plan.extra_10000_photos_cents||14900);total.innerHTML='<span>Adicional mensal estimado</span><b>'+money(value)+'</b>'};sync();[mg,fd,ph].forEach(i=>i.oninput=sync);
  r.querySelector('#saveAddons').onclick=async()=>{const btn=r.querySelector('#saveAddons');btn.disabled=true;const {data,error}=await supabase.functions.invoke('environment-admin',{body:{action:'set_license_addons',target_workspace_id:env.workspace_id,extra_management_seats:Number(mg.value)||0,extra_field_seats:Number(fd.value)||0,extra_photo_blocks:Number(ph.value)||0}});if(error||data?.error){toast(data?.error||error.message,true);btn.disabled=false;return}r.remove();toast('Licenças adicionais atualizadas');onSaved?.()};
}

const supportStatusLabel={open:'Novo',in_progress:'Em atendimento',resolved:'Resolvido',closed:'Fechado'};
const supportCategoryLabel={support:'Suporte técnico',sales:'Comercial',privacy:'Privacidade / LGPD',billing:'Planos e cobrança',security:'Segurança',other:'Outro'};
async function loadSupportRequests(status='all'){
  const {data,error}=await supabase.functions.invoke('environment-admin',{body:{action:'list_support',status}});
  if(error||data?.error)throw new Error(data?.error||error?.message||'Não foi possível carregar os chamados.');
  state.supportRequests=data.requests||[];
  return state.supportRequests;
}
function supportAdminPage(){
  app.innerHTML='<div class="page-shell">'+appHeader('suporte-admin')+'<main class="page-main support-admin-page"><div class="page-heading"><div><span>SUPORTE</span><h1>Atendimento</h1><p>Solicitações enviadas pelo site e por usuários do CIA. Priorize Segurança, Privacidade e clientes ativos.</p></div><button id="refreshSupport" class="btn ghost">Atualizar</button></div><div id="supportAdminBody"><div class="loading-card">Carregando chamados...</div></div></main></div>';
  bindGlobalNav();
  const draw=async()=>{
    const body=document.getElementById('supportAdminBody');
    try{await loadSupportRequests()}catch(err){body.innerHTML='<div class="access-denied"><b>Não foi possível carregar o suporte</b><span>'+esc(err.message)+'</span></div>';return}
    const rows=state.supportRequests;
    const counts={open:rows.filter(x=>x.status==='open').length,in_progress:rows.filter(x=>x.status==='in_progress').length,resolved:rows.filter(x=>x.status==='resolved').length,closed:rows.filter(x=>x.status==='closed').length};
    body.innerHTML='<section class="support-admin-summary"><article><span>NOVOS</span><b>'+counts.open+'</b></article><article><span>EM ATENDIMENTO</span><b>'+counts.in_progress+'</b></article><article><span>RESOLVIDOS</span><b>'+counts.resolved+'</b></article><article><span>FECHADOS</span><b>'+counts.closed+'</b></article></section><section class="support-admin-toolbar"><select id="supportStatusFilter"><option value="all">Todos os status</option><option value="open">Novos</option><option value="in_progress">Em atendimento</option><option value="resolved">Resolvidos</option><option value="closed">Fechados</option></select><select id="supportCategoryFilter"><option value="all">Todas as categorias</option>'+Object.entries(supportCategoryLabel).map(([k,v])=>'<option value="'+k+'">'+esc(v)+'</option>').join('')+'</select><input id="supportSearch" placeholder="Buscar nome, empresa, e-mail ou assunto"></section><section id="supportAdminList" class="support-admin-list"></section>';
    const statusFilter=document.getElementById('supportStatusFilter'),categoryFilter=document.getElementById('supportCategoryFilter'),search=document.getElementById('supportSearch'),listEl=document.getElementById('supportAdminList');
    const renderList=()=>{
      const q=search.value.trim().toLowerCase();
      const filtered=rows.filter(x=>(statusFilter.value==='all'||x.status===statusFilter.value)&&(categoryFilter.value==='all'||x.category===categoryFilter.value)&&(!q||[x.name,x.email,x.company,x.subject,x.message,x.workspace?.name].some(v=>String(v||'').toLowerCase().includes(q))));
      listEl.innerHTML=filtered.length?filtered.map(x=>'<article class="support-ticket '+x.status+'"><div class="support-ticket-meta"><span class="support-status '+x.status+'">'+esc(supportStatusLabel[x.status]||x.status)+'</span><span>'+esc(supportCategoryLabel[x.category]||x.category)+'</span><time>'+date(x.created_at)+' · '+time(x.created_at)+'</time></div><div class="support-ticket-main"><div><h2>'+esc(x.subject)+'</h2><p>'+esc(x.message)+'</p></div><aside><b>'+esc(x.name)+'</b><span>'+esc(x.email)+'</span><span>'+esc(x.company||x.workspace?.name||'Sem empresa informada')+'</span></aside></div><div class="support-ticket-actions"><button data-support-status="in_progress" data-support-id="'+x.id+'" '+(x.status==='in_progress'?'disabled':'')+'>Em atendimento</button><button data-support-status="resolved" data-support-id="'+x.id+'" '+(x.status==='resolved'?'disabled':'')+'>Resolver</button><button data-support-status="closed" data-support-id="'+x.id+'" '+(x.status==='closed'?'disabled':'')+'>Fechar</button></div></article>').join(''):'<div class="empty">Nenhum chamado neste filtro.</div>';
      listEl.querySelectorAll('[data-support-status]').forEach(b=>b.onclick=async()=>{b.disabled=true;const {data,error}=await supabase.functions.invoke('environment-admin',{body:{action:'update_support_status',request_id:b.dataset.supportId,status:b.dataset.supportStatus}});if(error||data?.error){toast(data?.error||error.message,true);b.disabled=false;return}const item=rows.find(x=>x.id===b.dataset.supportId);if(item)item.status=b.dataset.supportStatus;toast('Status do chamado atualizado');renderList()});
    };
    statusFilter.onchange=renderList;categoryFilter.onchange=renderList;search.oninput=renderList;renderList();
  };
  document.getElementById('refreshSupport').onclick=draw;draw();
}
function commercialPage(){
  app.innerHTML='<div class="page-shell">'+appHeader('ambientes')+'<main class="page-main commercial-page"><div class="page-heading"><div><span>AMBIENTES</span><h1>Clientes e contratos</h1><p>Acompanhe os Ambientes criados pela landing, o plano contratado e as licenças concedidas.</p></div><button id="refreshCommercial" class="btn ghost">Atualizar</button></div><div id="commercialBody"><div class="loading-card">Carregando Ambientes...</div></div></main></div>';
  bindGlobalNav();
  const draw=async()=>{
    const body=document.getElementById('commercialBody');
    try{await loadCommercial()}catch(err){body.innerHTML='<div class="access-denied"><b>Não foi possível carregar</b><span>'+esc(err.message)+'</span></div>';return}
    const rows=state.commercial;
    const mrr=rows.filter(x=>x.status==='active').reduce((sum,x)=>sum+(x.billing_interval==='annual'?Math.round((x.contracted_price_cents||0)/12):(x.contracted_price_cents||0))+(x.extra_management_seats||0)*(x.plan?.extra_management_seat_cents||0)+(x.extra_field_seats||0)*(x.plan?.extra_field_seat_cents||0)+(x.extra_photo_blocks||0)*(x.plan?.extra_10000_photos_cents||0),0);
    body.innerHTML='<section class="commercial-summary"><article><span>Ambientes</span><b>'+rows.length+'</b></article><article><span>Em avaliação</span><b>'+rows.filter(x=>x.status==='trialing').length+'</b></article><article><span>Avaliação encerrada</span><b>'+rows.filter(x=>x.status==='expired').length+'</b></article><article><span>Ativos</span><b>'+rows.filter(x=>x.status==='active').length+'</b></article><article><span>MRR contratado</span><b class="money-kpi">'+money(mrr)+'</b></article></section><section class="commercial-list">'+(rows.map(x=>'<article class="commercial-row"><div class="commercial-company"><span class="status-chip '+x.status+'">'+statusCommercial(x.status)+'</span><h3>'+esc(x.workspace?.name||x.request?.company_name||'Ambiente')+'</h3><p>'+esc(x.request?.company_name||'')+'</p></div><div><small>PLANO</small><b>'+esc(x.plan?.name||x.plan_code)+'</b><span>'+money(x.contracted_price_cents||0)+' · '+(x.billing_interval==='annual'?'anual':'mensal')+'</span></div><div><small>LICENÇAS</small><b>'+((x.licensed_management_seats||x.plan?.management_seats||0)+(x.extra_management_seats||0))+' gestão · '+((x.licensed_field_seats||x.plan?.field_seats||0)+(x.extra_field_seats||0))+' campo</b><span>'+new Intl.NumberFormat('pt-BR').format((x.photo_limit_monthly||x.plan?.photo_limit_monthly||0)+(x.extra_photo_blocks||0)*10000)+' fotos/mês</span></div><div><small>ADMIN</small><b>'+esc(x.request?.admin_name||'—')+'</b><span>'+esc(x.request?.admin_email||'—')+'</span></div><div class="commercial-actions"><button data-license="'+x.workspace_id+'" class="btn ghost">Licenças</button>'+(x.status!=='active'?'<button data-sub-action="active" data-ws="'+x.workspace_id+'" class="btn primary">Ativar</button>':'')+(x.status!=='suspended'?'<button data-sub-action="suspended" data-ws="'+x.workspace_id+'" class="btn ghost">Suspender</button>':'')+(x.status==='suspended'?'<button data-sub-action="trialing" data-ws="'+x.workspace_id+'" class="btn ghost">Reabrir</button>':'')+'</div></article>').join('')||'<div class="empty">Nenhum Ambiente comercial criado pela landing ainda.</div>')+'</section>';
    body.querySelectorAll('[data-sub-action]').forEach(b=>b.onclick=async()=>{b.disabled=true;const {data,error}=await supabase.functions.invoke('environment-admin',{body:{action:'set_subscription_status',target_workspace_id:b.dataset.ws,status:b.dataset.subAction}});if(error||data?.error){toast(data?.error||error.message,true);b.disabled=false;return}toast('Status comercial atualizado');draw()});
    body.querySelectorAll('[data-license]').forEach(b=>b.onclick=()=>{const env=rows.find(x=>x.workspace_id===b.dataset.license);if(env)openLicenseAddons(env,draw)});
  };
  document.getElementById('refreshCommercial').onclick=draw;draw();
}
function statusCommercial(v){return ({trialing:'Em avaliação',expired:'Avaliação encerrada',active:'Ativo',suspended:'Suspenso',cancelled:'Cancelado',past_due:'Pagamento pendente',pending_activation:'Aguardando ativação'})[v]||v}
function reports(){
  const analyzed=analyzedRows(),problems=problemRows(),approvedCount=analyzed.filter(x=>x.status==='approved').length;
  const approval=analyzed.length?Math.round(approvedCount/analyzed.length*100):0;
  const regions=aggregateBy('region'),networks=aggregateBy('network'),stores=aggregateBy('store'),tasks=aggregateBy('task'),reasons=reasonBreakdown();
  const topRegion=regions[0],topNetwork=networks[0],topReason=reasons[0],topStore=stores[0];
  const issueRate=analyzed.length?Math.round(problems.length/analyzed.length*100):0;
  const reportCtx=operationContext();
  const priorityText=topRegion
    ? esc(topRegion.label)+' concentra a maior taxa de desvio, com '+topRegion.rate+'% das execuções analisadas exigindo atenção.'
    : 'Analise mais execuções para o CIA apontar onde a operação precisa agir primeiro.';
  app.innerHTML='<div class="page-shell report-shell">'+appHeader('relatorios')+
  '<main class="page-main reports-page editorial-reports">'+
    '<section class="report-masthead"><div class="report-ghost" aria-hidden="true">RESULTADO</div><div class="report-masthead-copy"><span>RELATÓRIOS · '+esc(reportCtx.period).toUpperCase()+'</span><h1>Onde a execução <em>precisa de atenção?</em></h1><p>O CIA transforma cada decisão tomada sobre as fotos em uma leitura gerencial: onde o padrão falha, por que falha e qual frente merece prioridade.</p></div><div class="report-masthead-meta"><small>BASE ANALISADA</small><b>'+analyzed.length+'</b><span>execuções concluídas</span></div></section>'+
    '<section class="report-kpis editorial-kpis">'+
      '<article><span>Aprovação</span><b>'+approval+'%</b><small>'+approvedCount+' execuções validadas</small></article>'+
      '<article><span>Com problema</span><b>'+problems.length+'</b><small>'+issueRate+'% da base analisada</small></article>'+
      '<article><span>Região mais crítica</span><b class="text-kpi">'+esc(topRegion?.label||'Sem dados')+'</b><small>'+(topRegion?topRegion.rate+'% com problema':'—')+'</small></article>'+
      '<article><span>Principal causa</span><b class="text-kpi">'+esc(topReason?.label||'Sem dados')+'</b><small>'+(topReason?.value||0)+' ocorrência'+((topReason?.value||0)===1?'':'s')+'</small></article>'+
    '</section>'+
    '<section class="report-story-grid">'+
      '<article class="editorial-insight">'+
        '<div class="insight-index">01</div><div class="insight-copy"><span>PRIORIDADE DO MOMENTO</span><h2>'+priorityText+'</h2><p>'+(topReason?'A causa mais recorrente é <b>'+esc(topReason.label)+'</b>. Use essa combinação para orientar cobrança, treinamento e acompanhamento de campo.':'Assim que houver desvios classificados, o CIA cruza região e causa para sugerir a prioridade.')+'</p></div>'+
        '<div class="insight-number"><b>'+(topRegion?topRegion.issues:0)+'</b><span>problemas</span></div>'+
      '</article>'+
      '<article class="editorial-rank"><header><span>02 · CAUSAS</span><h3>O que mais tira a execução do padrão</h3></header><ol>'+((reasons.slice(0,5).map((r,i)=>'<li><span>0'+(i+1)+'</span><b>'+esc(r.label)+'</b><strong>'+r.value+'</strong></li>').join(''))||'<li class="no-data">Sem problemas classificados.</li>')+'</ol></article>'+
    '</section>'+
    '<section class="report-analysis-grid">'+
      '<article class="analysis-panel region-panel"><header><div><span>03 · TERRITÓRIO</span><h3>Problema por região</h3><p>Taxa de execuções com ajuste ou reprovação.</p></div><strong>'+esc(topRegion?.label||'—')+'</strong></header><div class="dash-bars">'+barRows(regions)+'</div></article>'+
      '<article class="analysis-panel network-panel"><header><div><span>04 · REDE</span><h3>Onde o padrão oscila mais</h3><p>Leitura proporcional por rede.</p></div><strong>'+esc(topNetwork?.label||'—')+'</strong></header><div class="dash-bars compact">'+barRows(networks,6)+'</div></article>'+
    '</section>'+
    '<section class="report-analysis-grid lower">'+
      '<article class="analysis-panel stores-panel"><header><div><span>05 · LOJAS CRÍTICAS</span><h3>PDVs que merecem ação primeiro</h3><p>Ranking por taxa de problema.</p></div><strong>'+esc(topStore?.label||'—')+'</strong></header><div class="hotspot-table"><div class="table-head"><span>Loja</span><span>Análises</span><span>Problemas</span><span>Taxa</span></div>'+stores.slice(0,8).map(x=>'<div class="table-row"><b>'+esc(x.label)+'</b><span>'+x.total+'</span><span>'+x.issues+'</span><strong class="'+riskTone(x.rate)+'">'+x.rate+'%</strong></div>').join('')+'</div></article>'+
      '<article class="analysis-panel task-panel"><header><div><span>06 · TAREFAS</span><h3>Tipos de execução com mais falhas</h3><p>Ajuda a identificar necessidade de instrução ou padrão melhor definido.</p></div></header><div class="dash-bars compact">'+barRows(tasks,6)+'</div></article>'+
    '</section>'+
    '<section class="report-closing"><div><span>LEITURA GERENCIAL</span><h2>O relatório não termina no gráfico. Ele precisa dizer onde agir.</h2></div><p>Use os rankings para decidir se o próximo movimento é <b>cobrança de execução</b>, <b>treinamento</b>, <b>revisão de material</b> ou <b>acompanhamento de uma loja específica</b>.</p></section>'+
  '</main></div>';
  bindGlobalNav();
}
function safeFileName(name){return String(name||'arquivo.csv').replace(/[^a-zA-Z0-9._-]+/g,'-')}
function downloadMasterTemplate(){
  const header=['loja_codigo','loja_nome','rede','regiao','endereco','promotor_codigo','promotor_nome','promotor_whatsapp','promotor_email','supervisor_codigo','supervisor_nome','supervisor_whatsapp','supervisor_email'];
  const sample=['001','Vivo Shopping Ibirapuera','Vivo','Zona Sul','Av. Ibirapuera, 3103','P001','João Silva','11999999999','joao@empresa.com','S001','Maria Santos','11988888888','maria@empresa.com'];
  const blob=new Blob([header.join(',')+'\n'+sample.join(',')+'\n'],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='modelo-cadastro-mestre-cia.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
async function importMasterData(rows,map,file){
  if(!canMaster())throw new Error('Somente o Admin pode atualizar o Cadastro Mestre.');
  const workspaceId=state.membership.workspace_id;
  const valid=rows.filter(r=>r[map.store_code]&&r[map.store_name]&&r[map.promoter_name]&&r[map.supervisor_name]);
  if(!valid.length)throw new Error('Nenhuma linha válida encontrada no arquivo.');
  const storagePath=workspaceId+'/cadastro-mestre/'+Date.now()+'-'+safeFileName(file.name);
  const {error:uploadErr}=await supabase.storage.from('cia-cadastros').upload(storagePath,file,{contentType:'text/csv',upsert:false});
  if(uploadErr)throw uploadErr;
  const {data:imp,error:impErr}=await supabase.from('master_imports').insert({workspace_id:workspaceId,uploaded_by:state.user.id,file_name:file.name,storage_path:storagePath,mapping:map,status:'processing'}).select('id').single();
  if(impErr)throw impErr;

  const storesMap=new Map(),peopleMap=new Map();
  for(const r of valid){
    const storeCode=String(r[map.store_code]).trim();
    if(!storesMap.has(storeCode))storesMap.set(storeCode,{workspace_id:workspaceId,code:storeCode,name:String(r[map.store_name]).trim(),network:map.network?r[map.network]||null:null,region:map.region?r[map.region]||null:null,address:map.address?r[map.address]||null:null});
    const pc=(map.promoter_code&&r[map.promoter_code]?String(r[map.promoter_code]):'PROM-'+norm(r[map.promoter_name])).trim();
    const sc=(map.supervisor_code&&r[map.supervisor_code]?String(r[map.supervisor_code]):'SUP-'+norm(r[map.supervisor_name])).trim();
    peopleMap.set('promoter|'+pc,{workspace_id:workspaceId,external_code:pc,full_name:String(r[map.promoter_name]).trim(),person_role:'promoter',whatsapp:map.promoter_whatsapp?r[map.promoter_whatsapp]||null:null,email:map.promoter_email?r[map.promoter_email]||null:null});
    peopleMap.set('supervisor|'+sc,{workspace_id:workspaceId,external_code:sc,full_name:String(r[map.supervisor_name]).trim(),person_role:'supervisor',whatsapp:map.supervisor_whatsapp?r[map.supervisor_whatsapp]||null:null,email:map.supervisor_email?r[map.supervisor_email]||null:null});
  }
  const {data:storeRows,error:storeErr}=await supabase.from('stores').upsert([...storesMap.values()],{onConflict:'workspace_id,code'}).select('id,code');
  if(storeErr)throw storeErr;
  const {data:personRows,error:personErr}=await supabase.from('people').upsert([...peopleMap.values()],{onConflict:'workspace_id,external_code,person_role'}).select('id,external_code,person_role,email');
  if(personErr)throw personErr;

  const storeIds=new Map((storeRows||[]).map(s=>[String(s.code),s.id]));
  const personIds=new Map((personRows||[]).map(p=>[p.person_role+'|'+p.external_code,p.id]));
  const assignments=[];
  for(const r of valid){
    const storeCode=String(r[map.store_code]).trim();
    const pc=(map.promoter_code&&r[map.promoter_code]?String(r[map.promoter_code]):'PROM-'+norm(r[map.promoter_name])).trim();
    const sc=(map.supervisor_code&&r[map.supervisor_code]?String(r[map.supervisor_code]):'SUP-'+norm(r[map.supervisor_name])).trim();
    assignments.push({workspace_id:workspaceId,store_id:storeIds.get(storeCode),promoter_id:personIds.get('promoter|'+pc)||null,supervisor_id:personIds.get('supervisor|'+sc)||null,active:true});
  }
  const storeIdList=[...new Set(assignments.map(a=>a.store_id).filter(Boolean))];
  if(storeIdList.length){const {error:delErr}=await supabase.from('store_assignments').delete().eq('workspace_id',workspaceId).eq('active',true).in('store_id',storeIdList);if(delErr)throw delErr}
  if(assignments.length){const {error:aErr}=await supabase.from('store_assignments').insert(assignments);if(aErr)throw aErr}

  for(const u of state.users||[]){
    if(!['promoter','supervisor'].includes(u.role)||!u.email)continue;
    await supabase.from('people').update({auth_user_id:u.user_id}).eq('workspace_id',workspaceId).eq('person_role',u.role).ilike('email',u.email);
  }

  await supabase.from('master_imports').update({status:'completed',stores_count:storesMap.size,promoters_count:[...peopleMap.keys()].filter(k=>k.startsWith('promoter|')).length,supervisors_count:[...peopleMap.keys()].filter(k=>k.startsWith('supervisor|')).length,error_rows:rows.length-valid.length,completed_at:new Date().toISOString()}).eq('id',imp.id);
  await loadWorkspaceContext();await loadCloudRows();
  return {stores:storesMap.size,people:peopleMap.size,errors:rows.length-valid.length};
}
function openMasterImport(){
  if(!canMaster()){toast('Somente o Admin pode atualizar o Cadastro Mestre.',true);return}
  let rows=[],headers=[],map={},file=null;
  const aliases={
    store_code:['loja_codigo','Código loja','Codigo loja','ID PDV'],store_name:['loja_nome','Loja','Nome PDV'],network:['rede','Rede'],region:['regiao','Região','Regional'],address:['endereco','Endereço'],
    promoter_code:['promotor_codigo','Código promotor','Matricula promotor'],promoter_name:['promotor_nome','Promotor','Consultor'],promoter_whatsapp:['promotor_whatsapp','WhatsApp promotor','Telefone promotor'],promoter_email:['promotor_email','Email promotor'],
    supervisor_code:['supervisor_codigo','Código supervisor'],supervisor_name:['supervisor_nome','Supervisor','Coordenador'],supervisor_whatsapp:['supervisor_whatsapp','WhatsApp supervisor','Telefone supervisor'],supervisor_email:['supervisor_email','Email supervisor']
  };
  const r=modal('<header><div><small>CADASTRO MESTRE</small><h2>Atualizar lojas e equipe por arquivo</h2><p class="modal-sub">Este arquivo alimenta automaticamente contatos, vínculos e destinatários do WhatsApp.</p></div><button data-close>×</button></header><div id="masterBody" class="modal-body"></div>');
  function auto(){for(const [k,a] of Object.entries(aliases))map[k]=guessHeader(headers,a)}
  function sel(k,label,required=false){return '<div><label>'+label+(required?' *':'')+'</label><select data-master-map="'+k+'"><option value="">— Não mapear —</option>'+headers.map(h=>'<option value="'+esc(h)+'" '+(map[k]===h?'selected':'')+'>'+esc(h)+'</option>').join('')+'</select></div>'}
  function draw(){
    const b=r.querySelector('#masterBody');
    if(!file)b.innerHTML='<div class="master-intro"><div><b>Um arquivo, uma base operacional</b><p>Cada linha representa uma loja e seus responsáveis atuais. O CIA usa esse cadastro para relacionar execução, Promotor, Supervisor e WhatsApp.</p></div><button id="downloadMasterModel" class="btn ghost">Baixar modelo CSV</button></div><div class="drop"><h3>Selecione o arquivo de cadastro</h3><p>CSV com lojas, promotores, supervisores e contatos.</p><input id="masterFile" type="file" accept=".csv,text/csv"><button id="chooseMaster">Selecionar arquivo</button></div>';
    else b.innerHTML='<div class="stepper"><b>'+esc(file.name)+'</b> · '+rows.length+' linhas</div><div class="mapping-form">'+sel('store_code','Código da loja',true)+sel('store_name','Nome da loja',true)+sel('network','Rede')+sel('region','Região')+sel('address','Endereço')+sel('promoter_code','Código do promotor')+sel('promoter_name','Promotor',true)+sel('promoter_whatsapp','WhatsApp do promotor')+sel('promoter_email','E-mail do promotor')+sel('supervisor_code','Código do supervisor')+sel('supervisor_name','Supervisor',true)+sel('supervisor_whatsapp','WhatsApp do supervisor')+sel('supervisor_email','E-mail do supervisor')+'</div><div class="master-summary"><b>O CIA vai atualizar o Cadastro Mestre deste Ambiente.</b><span>Cadastros anteriores da mesma loja/pessoa serão atualizados; os vínculos ativos da loja serão substituídos pelos deste arquivo.</span></div><button id="processMaster" class="primary wide">Validar e atualizar cadastro</button>';
    b.querySelector('#downloadMasterModel')?.addEventListener('click',downloadMasterTemplate);
    b.querySelector('#chooseMaster')?.addEventListener('click',()=>b.querySelector('#masterFile').click());
    b.querySelector('#masterFile')?.addEventListener('change',async e=>{file=e.target.files[0];if(!file)return;rows=parseCSV(await file.text());headers=rows.length?Object.keys(rows[0]).filter(k=>k!=='__row'):[];auto();draw()});
    b.querySelectorAll('[data-master-map]').forEach(s=>s.onchange=e=>{map[e.target.dataset.masterMap]=e.target.value});
    b.querySelector('#processMaster')?.addEventListener('click',async e=>{if(!map.store_code||!map.store_name||!map.promoter_name||!map.supervisor_name){toast('Mapeie os campos obrigatórios.',true);return}e.currentTarget.disabled=true;e.currentTarget.textContent='Atualizando cadastro...';try{const result=await importMasterData(rows,map,file);r.remove();toast('Cadastro Mestre atualizado: '+result.stores+' lojas');render()}catch(err){e.currentTarget.disabled=false;e.currentTarget.textContent='Validar e atualizar cadastro';toast(err.message,true)}});
  }draw();
}
async function inviteEnvironmentUser(){
  const r=modal('<header><div><small>USUÁRIOS</small><h2>Convidar usuário</h2></div><button data-close>×</button></header><div class="modal-body"><div class="mapping-form"><div><label>Nome</label><input id="inviteName" placeholder="Nome completo"></div><div><label>E-mail</label><input id="inviteEmail" type="email" placeholder="nome@empresa.com"></div><div><label>Função</label><select id="inviteRole">'+(hasRole('owner')?'<option value="admin">Admin</option>':'')+'<option value="bko">BKO</option><option value="supervisor">Supervisor</option><option value="promoter">Promotor</option></select></div></div><div class="role-hint">Promotor recebe acesso ao CIA Campo somente quando o serviço Campo estiver ativo no Ambiente.</div></div><footer><button data-close>Cancelar</button><button id="sendInvite" class="primary">Enviar convite</button></footer>');
  r.querySelector('#sendInvite').onclick=async()=>{const name=r.querySelector('#inviteName').value.trim(),email=r.querySelector('#inviteEmail').value.trim(),role=r.querySelector('#inviteRole').value;if(!email){toast('Informe o e-mail.',true);return}const {data,error}=await supabase.functions.invoke('environment-admin',{body:{action:'invite_user',workspace_id:state.membership.workspace_id,email,display_name:name,role}});if(error||data?.error){toast(data?.error||error.message,true);return}r.remove();await loadWorkspaceContext();toast('Convite enviado');render()};
}
function openCreateEnvironment(){
  if(!canManageEnvironments())return;
  const r=modal('<header><div><small>AMBIENTES</small><h2>Cadastrar empresa cliente</h2><p class="modal-sub">Cada Ambiente isola dados, usuários, serviços e cadastros do cliente.</p></div><button data-close>×</button></header><div class="modal-body"><div class="mapping-form"><div><label>Nome do Ambiente</label><input id="envName" placeholder="Ex.: Amazon Brasil"></div><div><label>Nome do Admin cliente</label><input id="envAdminName" placeholder="Nome completo"></div><div><label>E-mail do Admin cliente</label><input id="envAdminEmail" type="email" placeholder="admin@cliente.com"></div></div><div class="service-builder"><label><input id="envBko" type="checkbox" checked><span><b>BKO</b><small>Análise, relatórios e CSV</small></span></label><label><input id="envField" type="checkbox"><span><b>CIA Campo</b><small>Check-in, tarefas e fotos no PDV</small></span></label></div></div><footer><button data-close>Cancelar</button><button id="createEnv" class="primary">Criar Ambiente</button></footer>');
  r.querySelector('#createEnv').onclick=async()=>{const body={action:'create_environment',workspace_id:state.membership.workspace_id,name:r.querySelector('#envName').value.trim(),admin_name:r.querySelector('#envAdminName').value.trim(),admin_email:r.querySelector('#envAdminEmail').value.trim(),bko_enabled:r.querySelector('#envBko').checked,field_enabled:r.querySelector('#envField').checked};const {data,error}=await supabase.functions.invoke('environment-admin',{body});if(error||data?.error){toast(data?.error||error.message,true);return}localStorage.setItem('cia-active-environment',data.workspace.id);r.remove();state.membership=await ensureWorkspace();await loadWorkspaceContext();await loadCloudRows();toast('Ambiente criado');render()};
}
function openServiceEditor(){
  if(!canManageEnvironments())return;
  const r=modal('<header><div><small>SERVIÇOS</small><h2>Serviços contratados neste Ambiente</h2></div><button data-close>×</button></header><div class="modal-body"><div class="service-builder"><label><input id="svcBko" type="checkbox" '+(state.services.bko_enabled?'checked':'')+'><span><b>BKO</b><small>Análise remota, relatórios e CSV.</small></span></label><label><input id="svcField" type="checkbox" '+(state.services.field_enabled?'checked':'')+'><span><b>CIA Campo</b><small>Execução em campo e envio automático de fotos.</small></span></label></div></div><footer><button data-close>Cancelar</button><button id="saveSvc" class="primary">Salvar serviços</button></footer>');
  r.querySelector('#saveSvc').onclick=async()=>{const {data,error}=await supabase.functions.invoke('environment-admin',{body:{action:'update_services',workspace_id:state.membership.workspace_id,bko_enabled:r.querySelector('#svcBko').checked,field_enabled:r.querySelector('#svcField').checked}});if(error||data?.error){toast(data?.error||error.message,true);return}r.remove();await loadWorkspaceContext();toast('Serviços atualizados');render()};
}

function normalizeScheduleDate(raw){
  const v=String(raw||'').trim();
  if(!v)return '';
  if(/^\d{4}-\d{2}-\d{2}$/.test(v))return v;
  const br=v.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
  if(br){
    const d=br[1].padStart(2,'0'),m=br[2].padStart(2,'0'),y=br[3];
    const iso=y+'-'+m+'-'+d;
    const dt=new Date(iso+'T12:00:00');
    if(!Number.isNaN(dt.getTime())&&dt.getFullYear()===Number(y)&&dt.getMonth()+1===Number(m)&&dt.getDate()===Number(d))return iso;
  }
  const parsed=Date.parse(v);
  if(Number.isNaN(parsed))return '';
  const d=new Date(parsed);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
async function loadFieldAdminData(){
  const workspaceId=state.membership.workspace_id;
  const today=fieldDayKey();
  const [{data:ops,error:opErr},{data:tasks,error:taskErr},{count:visitCount,error:visitErr}]=await Promise.all([
    supabase.from('operations').select('id,name,client_name,starts_on,ends_on,active,created_at').eq('workspace_id',workspaceId).order('created_at',{ascending:false}).limit(50),
    supabase.from('photo_tasks').select('id,operation_id,title,instructions,min_photos,max_photos,required,active').eq('workspace_id',workspaceId).order('created_at'),
    supabase.from('visits').select('id',{count:'exact',head:true}).eq('workspace_id',workspaceId).gte('scheduled_for',today).in('status',['planned','in_progress'])
  ]);
  if(opErr)throw opErr;if(taskErr)throw taskErr;if(visitErr)throw visitErr;
  const tasksByOp=new Map();
  for(const t of tasks||[]){if(!tasksByOp.has(t.operation_id))tasksByOp.set(t.operation_id,[]);tasksByOp.get(t.operation_id).push(t)}
  return {operations:(ops||[]).map(o=>({...o,tasks:tasksByOp.get(o.id)||[]})),upcomingVisits:visitCount||0};
}
function downloadFieldScheduleTemplate(){
  const csv='\ufeffdata,loja_codigo\n2026-10-22,LOJA-001\n23/10/2026,LOJA-002\n';
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='CIA_Modelo_Agenda_Campo.csv';a.click();URL.revokeObjectURL(url);
}
async function renderFieldAdminSummary(){
  const el=document.getElementById('fieldOpsSummary');if(!el)return;
  try{
    const data=await loadFieldAdminData(),active=data.operations.filter(o=>o.active),tasks=active.reduce((s,o)=>s+o.tasks.filter(t=>t.active).length,0);
    el.innerHTML='<div><b>'+active.length+'</b><span>Operações ativas</span></div><div><b>'+tasks+'</b><span>Tarefas configuradas</span></div><div><b>'+data.upcomingVisits+'</b><span>Visitas futuras</span></div>';
  }catch(err){el.innerHTML='<p>Não foi possível carregar a operação de Campo: '+esc(err.message)+'</p>'}
}
async function openAddFieldTask(operation){
  const r=modal('<header><div><small>CIA CAMPO · TAREFA</small><h2>Adicionar tarefa</h2><p class="modal-sub">'+esc(operation.name)+'</p></div><button data-close>×</button></header><div class="modal-body"><div class="contract-fields"><label class="span-2">Nome da tarefa *<input id="fieldTaskTitle" placeholder="Ex.: Exposição principal"></label><label>Fotos mínimas<input id="fieldTaskMin" type="number" min="1" max="20" value="1"></label><label>Obrigatória<select id="fieldTaskRequired"><option value="true">Sim</option><option value="false">Não</option></select></label><label class="span-2">Orientação ao Promotor<input id="fieldTaskInstructions" placeholder="Ex.: fotografar toda a gôndola, de frente"></label></div></div><footer><button data-close>Cancelar</button><button id="saveFieldTask" class="primary">Adicionar tarefa</button></footer>');
  r.querySelector('#saveFieldTask').onclick=async e=>{
    const title=r.querySelector('#fieldTaskTitle').value.trim(),min=Math.max(1,Math.min(20,Number(r.querySelector('#fieldTaskMin').value)||1)),required=r.querySelector('#fieldTaskRequired').value==='true',instructions=r.querySelector('#fieldTaskInstructions').value.trim();
    if(!title){toast('Informe o nome da tarefa.',true);return}
    e.currentTarget.disabled=true;
    const {error}=await supabase.from('photo_tasks').insert({workspace_id:state.membership.workspace_id,operation_id:operation.id,title,instructions:instructions||null,min_photos:min,required,active:true,criteria:{}});
    if(error){toast(error.message,true);e.currentTarget.disabled=false;return}
    r.remove();toast('Tarefa adicionada');renderFieldAdminSummary();
  };
}
async function openFieldOperationManager(){
  if(!canMaster()){toast('Somente o Admin pode configurar a operação de Campo.',true);return}
  let data;
  try{data=await loadFieldAdminData()}catch(err){toast(err.message,true);return}
  const r=modal('<header><div><small>CIA CAMPO</small><h2>Operações e tarefas</h2><p class="modal-sub">Crie a operação que aparecerá na agenda do Promotor e defina as fotos necessárias em cada visita.</p></div><button data-close>×</button></header><div id="fieldOperationBody" class="modal-body"></div>');
  const draw=()=>{
    const body=r.querySelector('#fieldOperationBody');
    body.innerHTML='<div class="field-operation-list">'+(data.operations.length?data.operations.map(o=>'<article class="'+(o.active?'active':'inactive')+'"><div><span>'+(o.active?'ATIVA':'INATIVA')+'</span><b>'+esc(o.name)+'</b><small>'+esc(o.client_name||'Sem cliente informado')+(o.starts_on?' · '+date(o.starts_on+'T12:00:00'):'')+(o.ends_on?' → '+date(o.ends_on+'T12:00:00'):'')+'</small></div><div class="field-task-mini">'+(o.tasks.filter(t=>t.active).map(t=>'<span>'+esc(t.title)+' · '+t.min_photos+' foto'+(t.min_photos===1?'':'s')+'</span>').join('')||'<em>Nenhuma tarefa configurada</em>')+'</div><div class="field-operation-actions"><button data-add-field-task="'+o.id+'" '+(!o.active?'disabled':'')+'>+ Tarefa</button><button data-toggle-field-op="'+o.id+'" data-next="'+(!o.active)+'">'+(o.active?'Desativar':'Reativar')+'</button></div></article>').join(''):'<div class="empty">Nenhuma operação criada ainda.</div>')+'</div><div class="field-new-operation"><span>NOVA OPERAÇÃO</span><div class="contract-fields"><label class="span-2">Nome da operação *<input id="newFieldOpName" placeholder="Ex.: Campanha Verão 2027"></label><label class="span-2">Cliente / marca<input id="newFieldOpClient" placeholder="Ex.: Marca X"></label><label>Início<input id="newFieldOpStart" type="date"></label><label>Fim<input id="newFieldOpEnd" type="date"></label></div><div class="field-default-tasks"><b>Tarefas iniciais</b><p>Uma por linha. Você poderá adicionar tarefas extras depois.</p><textarea id="newFieldTasks" rows="5" placeholder="Exposição principal\nPrecificação\nMaterial promocional"></textarea></div><button id="createFieldOperation" class="primary wide">Criar operação</button></div>';
    body.querySelectorAll('[data-add-field-task]').forEach(b=>b.onclick=()=>{const op=data.operations.find(o=>o.id===b.dataset.addFieldTask);if(op)openAddFieldTask(op)});
    body.querySelectorAll('[data-toggle-field-op]').forEach(b=>b.onclick=async()=>{b.disabled=true;const active=b.dataset.next==='true';const {error}=await supabase.from('operations').update({active}).eq('id',b.dataset.toggleFieldOp);if(error){toast(error.message,true);b.disabled=false;return}data=await loadFieldAdminData();toast(active?'Operação reativada':'Operação desativada');draw();renderFieldAdminSummary()});
    body.querySelector('#createFieldOperation').onclick=async e=>{
      const name=body.querySelector('#newFieldOpName').value.trim(),client=body.querySelector('#newFieldOpClient').value.trim(),starts=body.querySelector('#newFieldOpStart').value||null,ends=body.querySelector('#newFieldOpEnd').value||null;
      const taskTitles=body.querySelector('#newFieldTasks').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      if(!name){toast('Informe o nome da operação.',true);return}
      if(starts&&ends&&ends<starts){toast('A data final não pode ser anterior ao início.',true);return}
      e.currentTarget.disabled=true;e.currentTarget.textContent='Criando...';
      const {data:op,error}=await supabase.from('operations').insert({workspace_id:state.membership.workspace_id,name,client_name:client||null,starts_on:starts,ends_on:ends,active:true}).select('id,name').single();
      if(error){toast(error.message,true);e.currentTarget.disabled=false;e.currentTarget.textContent='Criar operação';return}
      if(taskTitles.length){
        const {error:taskError}=await supabase.from('photo_tasks').insert(taskTitles.map(title=>({workspace_id:state.membership.workspace_id,operation_id:op.id,title,min_photos:1,required:true,active:true,criteria:{}})));
        if(taskError){await supabase.from('operations').delete().eq('id',op.id);toast(taskError.message,true);e.currentTarget.disabled=false;e.currentTarget.textContent='Criar operação';return}
      }
      data=await loadFieldAdminData();toast('Operação criada');draw();renderFieldAdminSummary();
    };
  };
  draw();
}
async function openFieldScheduleImport(){
  if(!canMaster()){toast('Somente o Admin pode importar a agenda de Campo.',true);return}
  let adminData;
  try{adminData=await loadFieldAdminData()}catch(err){toast(err.message,true);return}
  const operations=adminData.operations.filter(o=>o.active);
  if(!operations.length){toast('Crie uma operação de Campo antes de importar a agenda.',true);openFieldOperationManager();return}
  let rows=[],file=null,map={date:'',store:''};
  const r=modal('<header><div><small>CIA CAMPO · AGENDA</small><h2>Importar agenda por CSV</h2><p class="modal-sub">Informe data e código da loja. O CIA encontra automaticamente o Promotor pelo Cadastro Mestre.</p></div><button data-close>×</button></header><div id="fieldScheduleBody" class="modal-body"></div>');
  const draw=()=>{
    const body=r.querySelector('#fieldScheduleBody');
    if(!file){
      body.innerHTML='<div class="master-intro"><div><b>Agenda simples e reaproveitável</b><p>O arquivo precisa apenas de <strong>data</strong> e <strong>loja_codigo</strong>. O Promotor vem do vínculo ativo do Cadastro Mestre.</p></div><button id="downloadFieldSchedule" class="btn ghost">Baixar modelo CSV</button></div><label class="field-label">Operação<select id="fieldScheduleOperation">'+operations.map(o=>'<option value="'+o.id+'">'+esc(o.name)+'</option>').join('')+'</select></label><div class="drop"><h3>Selecione a agenda</h3><p>CSV separado por vírgula ou ponto e vírgula.</p><input id="fieldScheduleFile" type="file" accept=".csv,text/csv"><button id="chooseFieldSchedule">Selecionar CSV</button></div>';
      body.querySelector('#downloadFieldSchedule').onclick=downloadFieldScheduleTemplate;
      body.querySelector('#chooseFieldSchedule').onclick=()=>body.querySelector('#fieldScheduleFile').click();
      body.querySelector('#fieldScheduleFile').onchange=async e=>{file=e.target.files?.[0];if(!file)return;rows=parseCSV(await file.text());const headers=rows.length?Object.keys(rows[0]).filter(k=>k!=='__row'):[];map.date=guessHeader(headers,['data','Data visita','Data']);map.store=guessHeader(headers,['loja_codigo','Código loja','Codigo loja','ID PDV']);const op=body.querySelector('#fieldScheduleOperation').value;sessionStorage.setItem('cia-field-schedule-operation',op);draw()};
      return;
    }
    const headers=rows.length?Object.keys(rows[0]).filter(k=>k!=='__row'):[];
    const opId=sessionStorage.getItem('cia-field-schedule-operation')||operations[0].id;
    const validated=rows.map(row=>{
      const d=map.date?normalizeScheduleDate(row[map.date]):'',code=map.store?String(row[map.store]||'').trim():'',assignment=state.assignmentMap.get(code);
      let error='';
      if(!d)error='Data inválida';
      else if(!code)error='Código da loja ausente';
      else if(!assignment)error='Loja sem vínculo ativo no Cadastro Mestre';
      else if(!assignment.promoter?.auth_user_id)error='Promotor da loja ainda não possui acesso CIA Campo';
      return {row,date:d,code,assignment,error};
    });
    const valid=validated.filter(x=>!x.error),bad=validated.filter(x=>x.error);
    body.innerHTML='<div class="stepper"><b>'+esc(file.name)+'</b> · '+rows.length+' linhas</div><div class="mapping-form"><div><label>Data *</label><select id="fieldMapDate">'+headers.map(h=>'<option value="'+esc(h)+'" '+(map.date===h?'selected':'')+'>'+esc(h)+'</option>').join('')+'</select></div><div><label>Código da loja *</label><select id="fieldMapStore">'+headers.map(h=>'<option value="'+esc(h)+'" '+(map.store===h?'selected':'')+'>'+esc(h)+'</option>').join('')+'</select></div></div><div class="validation"><div><b>'+valid.length+'</b><span>Visitas válidas</span></div><div class="'+(bad.length?'bad':'')+'"><b>'+bad.length+'</b><span>Com pendência</span></div></div>'+(bad.length?'<div class="schedule-errors">'+bad.slice(0,8).map(x=>'<span>Linha '+x.row.__row+': '+esc(x.error)+'</span>').join('')+(bad.length>8?'<small>+'+(bad.length-8)+' outras pendências</small>':'')+'</div>':'')+'<div class="contract-actions"><button id="fieldScheduleBack" class="btn ghost">Trocar arquivo</button><button id="fieldScheduleImport" class="primary" '+(!valid.length?'disabled':'')+'>Criar '+valid.length+' visita'+(valid.length===1?'':'s')+'</button></div>';
    body.querySelector('#fieldMapDate').onchange=e=>{map.date=e.target.value;draw()};
    body.querySelector('#fieldMapStore').onchange=e=>{map.store=e.target.value;draw()};
    body.querySelector('#fieldScheduleBack').onclick=()=>{file=null;rows=[];draw()};
    body.querySelector('#fieldScheduleImport').onclick=async e=>{
      e.currentTarget.disabled=true;e.currentTarget.textContent='Criando agenda...';
      const dedup=new Map();
      for(const x of valid){
        const a=x.assignment,key=opId+'|'+a.store_id+'|'+a.promoter.auth_user_id+'|'+x.date;
        dedup.set(key,{workspace_id:state.membership.workspace_id,operation_id:opId,store_id:a.store_id,field_user_id:a.promoter.auth_user_id,scheduled_for:x.date,status:'planned'});
      }
      const payload=[...dedup.values()];
      const {error}=await supabase.from('visits').upsert(payload,{onConflict:'workspace_id,operation_id,store_id,field_user_id,scheduled_for',ignoreDuplicates:true});
      if(error){toast(error.message,true);e.currentTarget.disabled=false;e.currentTarget.textContent='Criar agenda';return}
      sessionStorage.removeItem('cia-field-schedule-operation');r.remove();toast(payload.length+' visita'+(payload.length===1?' criada':'s criadas'));renderFieldAdminSummary();
    };
  };
  draw();
}
function settings(){
  const canAdmin=canMaster(),isOwner=canManageEnvironments(),imports=state.imports||[],masters=state.masterImports||[],users=state.users||[],sub=state.subscription;
  const managementUsed=users.filter(u=>['admin','bko','supervisor'].includes(u.role)).length,fieldUsed=users.filter(u=>u.role==='promoter').length;
  const managementLimit=(sub?.licensed_management_seats??sub?.plan?.management_seats??0)+(sub?.extra_management_seats||0),fieldLimit=(sub?.licensed_field_seats??sub?.plan?.field_seats??0)+(sub?.extra_field_seats||0),photoUsed=state.usage?.photos_count||0,photoLimit=(sub?.photo_limit_monthly??sub?.plan?.photo_limit_monthly??0)+((sub?.extra_photo_blocks||0)*10000);
  const peopleCounts={promoters:state.people.filter(p=>p.person_role==='promoter').length,supervisors:state.people.filter(p=>p.person_role==='supervisor').length,stores:new Set(state.assignments.map(a=>a.store_id)).size};
  const fieldOn=!!state.services?.field_enabled,bkoOn=!!state.services?.bko_enabled;
  const sourceSummary=fieldOn&&bkoOn?'Fotos automáticas do CIA Campo + CSV disponível como alternativa':fieldOn?'Fotos automáticas pelo CIA Campo':'CSV é o canal de entrada das fotos';
  app.innerHTML='<div class="page-shell">'+appHeader('configuracoes')+'<main class="page-main settings-page"><div class="page-heading"><div><span>CONFIGURAÇÕES</span><h1>'+esc(state.workspace?.name||'Ambiente')+'</h1><p>Serviços, cadastros e acessos deste Ambiente. A rotina de análise continua separada destas configurações.</p></div><div class="environment-status"><span class="'+(bkoOn?'on':'off')+'">BKO '+(bkoOn?'ativo':'inativo')+'</span><span class="'+(fieldOn?'on':'off')+'">CIA Campo '+(fieldOn?'ativo':'inativo')+'</span></div></div>'+
  '<section class="settings-layout"><div class="settings-stack">'+
  '<article class="settings-card service-overview"><header><span>SERVIÇOS CONTRATADOS</span><h2>Como este Ambiente recebe e analisa a execução</h2><p>Não existe escolha entre Campo e CSV. A disponibilidade é definida pelos serviços contratados.</p></header><div class="contracted-services"><div class="'+(bkoOn?'active':'inactive')+'"><span>BKO</span><b>'+(bkoOn?'Contratado':'Não contratado')+'</b><small>Análise remota, relatórios e importação CSV.</small></div><div class="'+(fieldOn?'active':'inactive')+'"><span>CIA CAMPO</span><b>'+(fieldOn?'Contratado':'Não contratado')+'</b><small>Check-in, tarefas e fotos feitas no PDV.</small></div></div><div class="flow-summary"><span>FLUXO DE FOTOS</span><b>'+sourceSummary+'</b><p>'+(fieldOn?'Quando a operação usa CIA Campo, as fotos entram automaticamente. O CSV continua disponível para contingência, legado ou complemento.':'Como este Ambiente não possui CIA Campo, a importação por CSV fica disponível no BKO como canal operacional.')+'</p></div>'+(isOwner?'<button id="editServices" class="btn ghost">Editar serviços contratados</button>':'')+'</article>'+
  (sub?'<article class="settings-card license-card"><header><span>PLANO E USO</span><h2>'+esc(sub.plan?.name||sub.plan_code)+'</h2><p>'+((sub.billing_interval==='annual')?'Contrato anual':'Contrato mensal')+' · '+esc(state.subscriptionExpired?'Avaliação encerrada':statusCommercial(sub.status))+'</p></header><div class="license-grid"><div><span>Acessos de gestão</span><b>'+managementUsed+' / '+managementLimit+'</b><i><em style="width:'+Math.min(100,managementLimit?managementUsed/managementLimit*100:0)+'%"></em></i></div><div><span>Acessos de campo</span><b>'+fieldUsed+' / '+fieldLimit+'</b><i><em style="width:'+Math.min(100,fieldLimit?fieldUsed/fieldLimit*100:0)+'%"></em></i></div><div><span>Fotos neste mês</span><b>'+new Intl.NumberFormat('pt-BR').format(photoUsed)+' / '+new Intl.NumberFormat('pt-BR').format(photoLimit)+'</b><i><em style="width:'+Math.min(100,photoLimit?photoUsed/photoLimit*100:0)+'%"></em></i></div></div><small class="license-note">Acessos são pessoais e intransferíveis. Uma conta mantém somente uma sessão ativa por vez.</small></article>':'')+
  
  (canAdmin?'<article class="settings-card master-card"><header><span>CADASTRO MESTRE</span><h2>Lojas, Promotores, Supervisores e contatos</h2><p>Somente o Admin atualiza esta base. O CIA usa esses dados para vínculos, permissões e envio de ajustes pelo WhatsApp.</p></header><div class="master-kpis"><div><b>'+peopleCounts.stores+'</b><span>Lojas vinculadas</span></div><div><b>'+peopleCounts.promoters+'</b><span>Promotores</span></div><div><b>'+peopleCounts.supervisors+'</b><span>Supervisores</span></div></div><div class="master-actions"><button id="downloadMaster" class="btn ghost">Baixar modelo CSV</button><button id="uploadMaster" class="btn primary">Atualizar Cadastro Mestre</button></div><div class="import-history"><h3>Últimas atualizações</h3>'+(masters.length?masters.map(i=>'<div><span><b>'+esc(i.file_name)+'</b><small>'+date(i.created_at)+' · '+esc(i.status)+'</small></span><strong>'+i.stores_count+' lojas</strong></div>').join(''):'<p>O Cadastro Mestre ainda não foi importado.</p>')+'</div></article>':'')+
  (fieldOn&&canAdmin?'<article class="settings-card field-admin-card"><header><span>OPERAÇÃO DE CAMPO</span><h2>Operações, tarefas e agenda</h2><p>Configure o que o Promotor precisa fotografar e importe a agenda usando data + código da loja. O responsável vem automaticamente do Cadastro Mestre.</p></header><div id="fieldOpsSummary" class="master-kpis"><div><b>—</b><span>Operações ativas</span></div><div><b>—</b><span>Tarefas configuradas</span></div><div><b>—</b><span>Visitas futuras</span></div></div><div class="master-actions"><button id="manageFieldOps" class="btn ghost">Configurar operações</button><button id="importFieldSchedule" class="btn primary">Importar agenda CSV</button></div><small class="license-note">Antes de importar a agenda, o Promotor precisa estar vinculado à loja no Cadastro Mestre e ter um usuário Promotor no CIA.</small></article>':'')+
  (canUseCsv()?'<article class="settings-card"><header><span>ENTRADA POR CSV</span><h2>Importar fotos de execução</h2><p>Use para operações sem CIA Campo ou como canal complementar quando o Ambiente possui os dois serviços.</p></header><div class="import-action"><div><b>CSV de execução</b><small>O Cadastro Mestre completa automaticamente Promotor, Supervisor e contatos pela loja.</small></div><button id="settingsImport" class="btn primary">Importar fotos</button></div><div class="import-history"><h3>Últimas importações</h3>'+(imports.length?imports.map(i=>'<div><span><b>'+esc(i.file_name)+'</b><small>'+date(i.created_at)+' · '+esc(i.status)+'</small></span><strong>'+i.valid_rows+' fotos</strong></div>').join(''):'<p>Nenhuma importação realizada ainda.</p>')+'</div></article>':'')+
  '</div><aside class="settings-stack">'+
  (canManageUsers()?'<article class="settings-card users-card"><header><span>USUÁRIOS</span><h2>Acessos deste Ambiente</h2><p>O Admin controla quem entra e em qual função. O sistema aplica essas permissões também no backend.</p></header><div class="user-list">'+users.map(u=>'<div class="user-row"><span class="user-avatar">'+initials(u.display_name||u.email)+'</span><div><b>'+esc(u.display_name||u.email)+'</b><small>'+esc(u.email||'')+'</small></div><select data-user-role="'+u.user_id+'" '+(u.role==='owner'||(u.role==='admin'&&!isOwner)?'disabled':'')+'><option value="owner" '+(u.role==='owner'?'selected':'')+' disabled>Proprietário CIA</option><option value="admin" '+(u.role==='admin'?'selected':'')+'>Admin</option><option value="bko" '+(u.role==='bko'?'selected':'')+'>BKO</option><option value="supervisor" '+(u.role==='supervisor'?'selected':'')+'>Supervisor</option><option value="promoter" '+(u.role==='promoter'?'selected':'')+'>Promotor</option></select>'+(u.role!=='owner'&&u.user_id!==state.user?.id?'<button data-remove-user="'+u.user_id+'" class="row-remove" title="Remover acesso">×</button>':'')+'</div>').join('')+'</div><button id="inviteUser" class="btn primary full">Convidar usuário</button></article>':'')+
  '<article class="settings-card permissions-card"><header><span>PERMISSÕES</span><h2>Funções no CIA</h2></header><div class="permission-matrix"><div><b>Admin</b><span>Cadastro Mestre, usuários, BKO, relatórios e CSV</span></div><div><b>BKO</b><span>Analisa fotos, aprova/reprova, solicita ajustes, importa CSV e vê relatórios</span></div><div><b>Supervisor</b><span>Acompanha execução e relatórios, sem alterar cadastros ou decisões</span></div><div><b>Promotor</b><span>Usa somente CIA Campo quando o serviço está contratado</span></div></div></article>'+
  '<article class="settings-card"><header><span>AMBIENTE</span><h2>Identificação</h2></header><label class="settings-field">Nome do Ambiente<input id="workspaceName" value="'+esc(state.workspace?.name||'Ambiente')+'" '+(!canAdmin?'disabled':'')+'></label><label class="settings-field">Fuso horário<select id="timezone" '+(!canAdmin?'disabled':'')+'><option value="America/Sao_Paulo" selected>São Paulo (BRT)</option></select></label>'+(canAdmin?'<button id="saveWorkspace" class="btn ghost full">Salvar identificação</button>':'')+'</article>'+
  (isOwner?'<article class="settings-card environments-card"><header><span>AMBIENTES CLIENTES</span><h2>Empresas cadastradas</h2><p>Ambiente é a unidade isolada de um cliente no CIA.</p></header><div class="environment-list">'+state.environments.map(e=>'<button data-env-open="'+e.workspace_id+'" class="'+(e.workspace_id===state.membership.workspace_id?'active':'')+'"><span><b>'+esc(e.workspace_name)+'</b><small>'+esc(roleLabel[e.role]||e.role)+'</small></span><strong>→</strong></button>').join('')+'</div><button id="createEnvironment" class="btn primary full">Cadastrar novo Ambiente</button></article>':'')+
  '</aside></section></main></div>';
  bindGlobalNav();
  document.getElementById('editServices')?.addEventListener('click',openServiceEditor);
  document.getElementById('downloadMaster')?.addEventListener('click',downloadMasterTemplate);
  document.getElementById('uploadMaster')?.addEventListener('click',openMasterImport);
  document.getElementById('settingsImport')?.addEventListener('click',openImport);
  document.getElementById('manageFieldOps')?.addEventListener('click',openFieldOperationManager);
  document.getElementById('importFieldSchedule')?.addEventListener('click',openFieldScheduleImport);
  if(fieldOn&&canAdmin)renderFieldAdminSummary();
  document.getElementById('inviteUser')?.addEventListener('click',inviteEnvironmentUser);
  document.getElementById('createEnvironment')?.addEventListener('click',openCreateEnvironment);
  document.querySelectorAll('[data-env-open]').forEach(b=>b.onclick=()=>switchEnvironment(b.dataset.envOpen));
  document.getElementById('saveWorkspace')?.addEventListener('click',async()=>{try{await saveWorkspaceSettings({timezone:document.getElementById('timezone').value},document.getElementById('workspaceName').value);state.environments=state.environments.map(e=>e.workspace_id===state.membership.workspace_id?{...e,workspace_name:state.workspace.name}:e);toast('Ambiente atualizado');render()}catch(err){toast(err.message,true)}});
  document.querySelectorAll('[data-user-role]').forEach(s=>s.onchange=async e=>{const {data,error}=await supabase.functions.invoke('environment-admin',{body:{action:'update_role',workspace_id:state.membership.workspace_id,user_id:e.target.dataset.userRole,role:e.target.value}});if(error||data?.error){toast(data?.error||error.message,true);await loadWorkspaceContext();render();return}await loadWorkspaceContext();toast('Função atualizada');render()});
  document.querySelectorAll('[data-remove-user]').forEach(b=>b.onclick=async()=>{if(!confirm('Remover o acesso deste usuário ao Ambiente?'))return;const {data,error}=await supabase.functions.invoke('environment-admin',{body:{action:'remove_user',workspace_id:state.membership.workspace_id,user_id:b.dataset.removeUser}});if(error||data?.error){toast(data?.error||error.message,true);return}await loadWorkspaceContext();toast('Acesso removido');render()});
}
function profile(){
  const display=state.membership?.display_name||'',email=state.user?.email||'—';
  app.innerHTML='<div class="page-shell">'+appHeader('perfil')+'<main class="page-main profile-page"><div class="page-heading"><div><span>PERFIL</span><h1>Sua conta no CIA</h1><p>Dados pessoais, função atual e segurança da conta.</p></div></div><section class="profile-grid"><article class="profile-card identity-card"><div class="profile-avatar">'+initials(display||email)+'</div><h2>'+esc(display||email.split('@')[0])+'</h2><p>'+esc(email)+'</p><span class="role-badge">'+esc(roleLabel[state.membership?.role]||state.membership?.role||'—')+'</span><small class="profile-environment">'+esc(state.workspace?.name||'Ambiente')+'</small></article><article class="profile-card"><h2>Dados pessoais</h2><label class="settings-field">Nome de exibição<input id="profileName" value="'+esc(display)+'" placeholder="Seu nome"></label><label class="settings-field">E-mail<input value="'+esc(email)+'" disabled></label><button id="saveProfile" class="btn primary full">Salvar perfil</button></article><article class="profile-card"><h2>Senha</h2><p class="profile-copy">Defina uma senha para entrar normalmente depois de aceitar um convite ou link de acesso.</p><label class="settings-field">Nova senha<input id="newPassword" type="password" minlength="8" placeholder="Mínimo de 8 caracteres"></label><button id="updatePassword" class="btn ghost full">Atualizar senha</button></article><article class="profile-card session-card"><h2>Sessão</h2><p>Ao sair, será necessário entrar novamente por senha ou link de acesso.</p><button id="logoutBtn" class="btn danger-outline full">Sair do CIA</button></article></section></main></div>';
  bindGlobalNav();
  document.getElementById('saveProfile').onclick=async()=>{try{await saveProfileName(document.getElementById('profileName').value);toast('Perfil atualizado');render()}catch(err){toast(err.message,true)}};
  document.getElementById('updatePassword').onclick=async()=>{const password=document.getElementById('newPassword').value;if(password.length<8){toast('Use pelo menos 8 caracteres.',true);return}const {error}=await supabase.auth.updateUser({password});if(error){toast(error.message,true);return}document.getElementById('newPassword').value='';toast('Senha atualizada')};
  document.getElementById('logoutBtn').onclick=logoutUser;
}

function fieldDayKey(){
  const timezone=state.workspace?.settings?.timezone||'America/Sao_Paulo';
  return new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
}
async function loadFieldData(){
  const day=fieldDayKey(),workspaceId=state.membership.workspace_id,userId=state.user?.id;
  const {data:visits,error:vErr}=await supabase.from('visits')
    .select('id,operation_id,store_id,scheduled_for,check_in_at,check_out_at,status,store:stores(id,name,code,network,region,address),operation:operations(id,name,client_name)')
    .eq('workspace_id',workspaceId).eq('field_user_id',userId).eq('scheduled_for',day).order('created_at');
  if(vErr)throw vErr;
  const operationIds=[...new Set((visits||[]).map(v=>v.operation_id).filter(Boolean))];
  const visitIds=(visits||[]).map(v=>v.id);
  let tasks=[],evidences=[];
  if(operationIds.length){
    const {data,error}=await supabase.from('photo_tasks').select('id,operation_id,title,instructions,min_photos,max_photos,required,criteria').eq('workspace_id',workspaceId).eq('active',true).in('operation_id',operationIds).order('created_at');
    if(error)throw error;tasks=data||[];
  }
  if(visitIds.length){
    const {data,error}=await supabase.from('evidences').select('id,visit_id,photo_task_id,status,storage_path,captured_at').eq('workspace_id',workspaceId).in('visit_id',visitIds).order('captured_at');
    if(error)throw error;evidences=data||[];
  }
  state.fieldTasks=new Map();
  for(const t of tasks){if(!state.fieldTasks.has(t.operation_id))state.fieldTasks.set(t.operation_id,[]);state.fieldTasks.get(t.operation_id).push(t)}
  state.fieldEvidences=evidences;
  state.fieldVisits=(visits||[]).map(v=>{
    const visitTasks=state.fieldTasks.get(v.operation_id)||[];
    const visitEvidence=evidences.filter(e=>e.visit_id===v.id);
    const required=visitTasks.reduce((sum,t)=>sum+(t.required?(t.min_photos||1):0),0);
    return {...v,tasks:visitTasks,evidences:visitEvidence,requiredPhotos:required,photosDone:visitEvidence.length};
  });
  return state.fieldVisits;
}
function geoPosition(){
  return new Promise(resolve=>{
    if(!navigator.geolocation){resolve({latitude:null,longitude:null});return}
    navigator.geolocation.getCurrentPosition(
      p=>resolve({latitude:p.coords.latitude,longitude:p.coords.longitude}),
      ()=>resolve({latitude:null,longitude:null}),
      {enableHighAccuracy:true,timeout:8000,maximumAge:60000}
    );
  });
}
function fieldStatusLabel(v){return ({planned:'Planejada',in_progress:'Em andamento',completed:'Concluída',cancelled:'Cancelada'})[v]||v}
async function field(){
  const display=state.membership?.display_name||state.user?.email?.split('@')[0]||'Promotor';
  app.innerHTML='<div class="field human-field field-loading"><header><div class="field-brand"><span>C</span><div><b>CIA Campo</b><small>Execução</small></div></div><button id="fieldLogout" class="field-logout">Sair</button></header><main class="field-loading-state">Carregando sua agenda...</main></div>';
  document.getElementById('fieldLogout').onclick=logoutUser;
  try{await loadFieldData()}catch(err){app.querySelector('.field-loading-state').innerHTML='<b>Não foi possível carregar a agenda.</b><span>'+esc(err.message)+'</span>';return}
  const visits=state.fieldVisits;
  const photos=visits.reduce((s,v)=>s+v.requiredPhotos,0),done=visits.reduce((s,v)=>s+v.photosDone,0);
  const day=new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'2-digit',month:'short'}).format(new Date()).replace(/^./,m=>m.toUpperCase());
  if(!visits.length){
    app.innerHTML='<div class="field human-field"><header><div class="field-brand"><span>C</span><div><b>CIA Campo</b><small>Execução</small></div></div><button id="fieldLogout" class="field-logout">Sair</button></header><section class="field-hero"><div class="field-hero-word" aria-hidden="true">HOJE</div><small>'+esc(day.toUpperCase())+'</small><h1>Olá,<br><em>'+esc(display.split(' ')[0])+'.</em></h1><p>Não há visitas agendadas para hoje neste Ambiente.</p></section><main class="field-empty"><span>AGENDA VAZIA</span><h2>Nenhuma loja para atender hoje.</h2><p>Quando o Admin programar uma visita, ela aparecerá aqui automaticamente com as tarefas e fotos obrigatórias.</p></main></div>';
    document.getElementById('fieldLogout').onclick=logoutUser;return;
  }
  app.innerHTML='<div class="field human-field"><header><div class="field-brand"><span>C</span><div><b>CIA Campo</b><small>Execução</small></div></div><button id="fieldLogout" class="field-logout">Sair</button></header><section class="field-hero"><div class="field-hero-word" aria-hidden="true">HOJE</div><small>'+esc(day.toUpperCase())+'</small><h1>Olá,<br><em>'+esc(display.split(' ')[0])+'.</em></h1><p>Sua agenda tem '+visits.length+' visita'+(visits.length===1?'':'s')+' e '+photos+' foto'+(photos===1?'':'s')+' prevista'+(photos===1?'':'s')+'. Faça check-in, siga as tarefas e registre o que realmente aconteceu.</p></section><section class="field-stats"><div><span>VISITAS</span><b>'+visits.length+'</b></div><div><span>FOTOS</span><b>'+photos+'</b></div><div><span>ENVIADAS</span><b>'+done+'</b></div></section><main><div class="route-title"><div><small>01 · AGENDA</small><h2>Onde você vai hoje</h2></div><span>'+esc(state.workspace?.name||'Ambiente')+'</span></div>'+visits.map((v,i)=>{const pct=v.requiredPhotos?Math.min(100,Math.round(v.photosDone/v.requiredPhotos*100)):(v.status==='completed'?100:0);return '<article class="store '+(v.status==='in_progress'?'current':'')+'"><strong>0'+(i+1)+'</strong><div><small>'+esc(v.store?.network||v.operation?.client_name||'Operação')+' · '+fieldStatusLabel(v.status)+'</small><h3>'+esc(v.store?.name||'Loja')+'</h3><p>'+esc(v.operation?.name||'Operação')+' · '+v.photosDone+'/'+v.requiredPhotos+' fotos</p><div class="bar"><i style="width:'+pct+'%"></i></div></div><button data-field-visit="'+v.id+'">'+(v.status==='completed'?'Ver':'Abrir →')+'</button></article>'}).join('')+'</main></div>';
  document.getElementById('fieldLogout').onclick=logoutUser;
  document.querySelectorAll('[data-field-visit]').forEach(b=>b.onclick=()=>openFieldVisit(b.dataset.fieldVisit));
}
async function fieldCheckIn(visit){
  if(visit.status!=='planned'||visit.check_in_at)throw new Error('Esta visita não está disponível para um novo check-in.');
  const pos=await geoPosition(),now=new Date().toISOString();
  const {data,error}=await supabase.from('visits')
    .update({status:'in_progress',check_in_at:now,check_in_latitude:pos.latitude,check_in_longitude:pos.longitude})
    .eq('workspace_id',state.membership.workspace_id).eq('field_user_id',state.user.id)
    .eq('id',visit.id).eq('status','planned').is('check_in_at',null)
    .select('id').maybeSingle();
  if(error)throw error;
  if(!data)throw new Error('A visita mudou de situação. Atualize sua agenda antes de tentar novamente.');
}
async function optimizeEvidenceImage(file){
  if(!file?.type?.startsWith('image/')||file.size<=2200000)return file;
  try{
    const bitmap=await createImageBitmap(file);
    const maxSide=2560,scale=Math.min(1,maxSide/Math.max(bitmap.width,bitmap.height));
    if(scale===1&&file.size<=3200000){bitmap.close?.();return file}
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=canvas.getContext('2d',{alpha:false});
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close?.();
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.88));
    if(!blob||blob.size>=file.size)return file;
    const base=(file.name||'execucao').replace(/\.[^.]+$/,'').replace(/[^a-z0-9_-]+/gi,'-').slice(0,80)||'execucao';
    return new File([blob],base+'.jpg',{type:'image/jpeg',lastModified:Date.now()});
  }catch{return file}
}
async function fieldUploadEvidence(visit,task,file){
  const workspaceId=state.membership.workspace_id,userId=state.user.id;
  if(visit.status!=='in_progress'||!visit.check_in_at||visit.check_out_at)throw new Error('Faça check-in em uma visita em andamento antes de enviar fotos.');
  if(!task||!visit.tasks.some(t=>t.id===task.id))throw new Error('Tarefa não vinculada a esta visita.');
  if(!file?.type?.startsWith('image/'))throw new Error('Selecione uma imagem válida.');
  const originalSize=file.size||0,uploadFile=await optimizeEvidenceImage(file);
  if(uploadFile.size>20*1024*1024)throw new Error('Foto acima do limite de 20 MB. Reduza o tamanho e tente novamente.');
  const ext=(uploadFile.name.split('.').pop()||'jpg').replace(/[^a-z0-9]/gi,'').toLowerCase()||'jpg';
  const path=workspaceId+'/'+userId+'/'+visit.id+'/'+task.id+'/'+crypto.randomUUID()+'.'+ext;
  const {error:uploadError}=await supabase.storage.from('cia-evidencias').upload(path,uploadFile,{contentType:uploadFile.type||'image/jpeg',upsert:false});
  if(uploadError)throw uploadError;
  const assignment=state.assignmentMap.get(String(visit.store_id));
  const payload={
    workspace_id:workspaceId,operation_id:visit.operation_id,visit_id:visit.id,store_id:visit.store_id,photo_task_id:task.id,
    field_user_id:userId,promoter_id:assignment?.promoter_id||null,supervisor_id:assignment?.supervisor_id||null,
    source:'mobile_app',status:'pending',storage_path:path,original_file_name:file.name,captured_at:new Date().toISOString(),
    metadata:{task:task.title,criteria:task.criteria||{},history:['Execução recebida via CIA Campo'],original_bytes:originalSize,uploaded_bytes:uploadFile.size||0,optimized:(uploadFile!==file)}
  };
  const {error}=await supabase.from('evidences').insert(payload);if(error){await supabase.storage.from('cia-evidencias').remove([path]).catch(()=>{});throw error}
}
async function openFieldVisit(visitId){
  let visit=state.fieldVisits.find(v=>v.id===visitId);if(!visit)return;
  const draw=()=>{
    const evidenceByTask=new Map();
    for(const e of visit.evidences||[]){evidenceByTask.set(e.photo_task_id,(evidenceByTask.get(e.photo_task_id)||0)+1)}
    const complete=visit.tasks.length>0&&visit.tasks.every(t=>!t.required||(evidenceByTask.get(t.id)||0)>=(t.min_photos||1));
    const r=modal('<header><div><small>'+esc(visit.store?.network||visit.operation?.client_name||'VISITA')+' · '+esc(visit.store?.name||'LOJA')+'</small><h2>'+esc(visit.operation?.name||'Visita em campo')+'</h2><p class="modal-sub">'+fieldStatusLabel(visit.status)+(visit.check_in_at?' · check-in '+time(visit.check_in_at):'')+'</p></div><button data-close>×</button></header><div class="modal-body"><div class="checkin"><div><b>Check-in</b><span>'+(visit.check_in_at?'Registrado em '+time(visit.check_in_at):'Registre sua chegada antes de fotografar.')+'</span></div><button id="fieldCheckin" class="primary" '+(visit.check_in_at?'disabled':'')+'>'+(visit.check_in_at?'Check-in realizado':'Fazer check-in')+'</button></div><div class="tasks">'+(visit.tasks.length?visit.tasks.map((t,i)=>{const n=evidenceByTask.get(t.id)||0,min=t.min_photos||1;return '<article class="'+(n>=min?'done':'')+'"><strong>'+(i+1)+'</strong><div><b>'+esc(t.title)+'</b><small>'+n+'/'+min+' foto'+(min===1?'':'s')+(t.required?' obrigatória'+(min===1?'':'s'):' opcional')+(t.instructions?' · '+esc(t.instructions):'')+'</small></div><button data-field-photo="'+t.id+'" '+(visit.status!=='in_progress'||!visit.check_in_at?'disabled':'')+'>'+(n>=min?'Adicionar outra':'Fotografar')+'</button></article>'}).join(''):'<div class="field-no-tasks">Esta visita ainda não possui tarefas configuradas.</div>')+'</div><button id="fieldCheckout" class="checkout" '+(visit.status!=='in_progress'||!visit.check_in_at||!complete?'disabled':'')+'>'+(visit.status==='completed'?'Visita finalizada':'Finalizar visita · Check-out')+'</button></div>');
    r.querySelector('#fieldCheckin').onclick=async e=>{e.currentTarget.disabled=true;e.currentTarget.textContent='Registrando...';try{await fieldCheckIn(visit);r.remove();await loadFieldData();visit=state.fieldVisits.find(v=>v.id===visitId);toast('Check-in registrado');openFieldVisit(visitId)}catch(err){toast(err.message,true);e.currentTarget.disabled=false;e.currentTarget.textContent='Fazer check-in'}};
    r.querySelectorAll('[data-field-photo]').forEach(b=>b.onclick=()=>{const task=visit.tasks.find(t=>t.id===b.dataset.fieldPhoto);const input=document.createElement('input');input.type='file';input.accept='image/*';input.capture='environment';input.onchange=async()=>{const file=input.files?.[0];if(!file)return;b.disabled=true;b.textContent='Enviando...';try{await fieldUploadEvidence(visit,task,file);r.remove();await loadFieldData();visit=state.fieldVisits.find(v=>v.id===visitId);toast('Foto enviada para análise');openFieldVisit(visitId)}catch(err){toast(err.message,true);b.disabled=false;b.textContent='Fotografar'}};input.click()});
    r.querySelector('#fieldCheckout').onclick=async e=>{if(visit.status!=='in_progress'||!complete){toast('Conclua as fotos obrigatórias antes do check-out.',true);return}e.currentTarget.disabled=true;e.currentTarget.textContent='Finalizando...';try{const pos=await geoPosition();const {data,error}=await supabase.from('visits').update({status:'completed',check_out_at:new Date().toISOString(),check_out_latitude:pos.latitude,check_out_longitude:pos.longitude}).eq('workspace_id',state.membership.workspace_id).eq('field_user_id',state.user.id).eq('id',visit.id).eq('status','in_progress').is('check_out_at',null).select('id').maybeSingle();if(error)throw error;if(!data)throw new Error('Não foi possível confirmar esta visita. Atualize sua agenda.');r.remove();await loadFieldData();toast('Visita finalizada');field()}catch(err){toast(err.message,true);e.currentTarget.disabled=false;e.currentTarget.textContent='Finalizar visita · Check-out'}};
  };
  draw();
}
function accessDenied(title,message){
  app.innerHTML='<div class="page-shell">'+appHeader('')+'<main class="page-main"><div class="access-denied"><b>'+esc(title)+'</b><span>'+esc(message)+'</span><button data-route="execucao" class="btn ghost">Voltar às fotos</button></div></main></div>';bindGlobalNav();
}
// Temporary BKO photos-only mode. Other modules remain in source for restoration.
function render(){
  photoObserver?.disconnect();
  document.body.classList.remove('public-mode');
  document.querySelector('.back-to-top')?.remove();
  if(location.hash!=='#execucao')history.replaceState({},'',location.pathname+location.search+'#execucao');
  if(canViewExecution()){review();return}
  accessDenied('Visualizador indisponível','Seu usuário ou Ambiente não possui acesso ao visualizador de fotos.');
}
window.addEventListener('hashchange',()=>{
  if(location.hash.startsWith('#foto=')){showSharedPhoto();return}
  const publicAnchor=(location.hash||'').replace('#','');
  if(!state.membership&&['produto','como-funciona','demonstracao','para-quem','servicos'].includes(publicAnchor))return;
  if(state.membership)render();else renderPublic();
});
window.addEventListener('keydown',e=>{
  if(routeName()!=='execucao'||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)||document.querySelector('.modal-root'))return;
  if(document.querySelector('.photo-expanded-dialog[open]')){
    // Let arrows pan the zoomed image when its viewport has focus.
    if(state.zoom>1&&document.activeElement?.classList.contains('photo-viewport'))return;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();navigate(e.key==='ArrowRight'?1:-1)}
    return; // Never approve/reject via shortcuts while inspecting an enlarged photo.
  }
  if(e.key==='ArrowRight'){navigate(1);return}
  if(e.key==='ArrowLeft'){navigate(-1);return}
  if(!canAnalyze())return;
  const k=e.key.toLowerCase();
  if(k==='a')decision('approve');
  if(k==='j')decision('adjust');
  if(k==='r')decision('reject');
});
start();