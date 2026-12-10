// WhatsApp-compatible plain text; no HTML, no fake dates or recipient metadata.
const clean=v=>String(v??'').trim().replace(/[\r\n]+/g,' ').replace(/[*_`~]/g,'');
const known=v=>{const s=clean(v);return s&&!['—','-','Não informado','Não informada','Não identificado'].includes(s)?s:''};
export function adjustmentMessage(x,{type,detail,note='',recipient,when,link}){
 const first=known(recipient?.name).split(/\s+/)[0];
 const name=first===first.toLocaleUpperCase('pt-BR')?first.charAt(0)+first.slice(1).toLocaleLowerCase('pt-BR'):first;
 const supervisor=recipient?.key==='supervisor';
 const store=known(x.store)||'Loja não informada';
 const code=known(x.code);
 const lines=['*Ajuste de execução | CIA*','',name?'Olá, '+name+'! Tudo bem?':'Olá! Tudo bem?','',
 '*Loja:* '+store+(code?' (PDV '+code+')':''),
 '*Data da foto:* '+(known(when)||'Não informada'),
 '*Tarefa:* '+(known(x.task)||'Não informada')];
 if(supervisor&&known(x.promoter))lines.push('*Promotor:* '+known(x.promoter));
 lines.push('','*Ajuste necessário:* '+clean(type),'Por favor, '+(supervisor?'oriente a equipe a ':'')+clean(detail));
 if(String(note).trim())lines.push('','*Observação:* '+String(note).trim());
 if(link)lines.push('','*Foto para conferência:*',link);
 lines.push('',supervisor?'Após a correção, por favor, confirme o retorno da equipe.':'Após a correção, por favor, envie uma nova foto para conferência.','Obrigado pelo apoio!');
 return lines.join('\n');
}
