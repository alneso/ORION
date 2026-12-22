/**
 * Backend for the Portal Escolar prototype.
 * Spreadsheet is read/written in place. No tabs or columns are added.
 * Configure Script Properties before deployment; see README.md.
 */
const TAB = { students: 'Bancodados', fo: 'FO POSITIVO', leave: 'DISPENSAS' };
const YEAR_TABS = { '1º ANO':'1º ANO', '2º ANO':'2º ANO', '3º ANO':'3º ANO' };
const HEADER_SCAN_ROWS = 8;
const SENSITIVE = /CPF|CELULAR|TELEF|E-?MAIL|PAI|MÃE|RESP\.|NASCIMENTO|NATURALIDADE|COR\/RAÇA/i;

function doGet() {
  const user = requireRole_(['admin','monitor','sargenteante','comandante']);
  audit_('portal_open', { role:user.role });
  return HtmlService.createTemplateFromFile('IndexTemplate').evaluate().setTitle('Portal Escolar').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}
function include(file){return HtmlService.createHtmlOutputFromFile(file).getContent();}
function getStudents() {
  requireRole_(['admin','monitor','sargenteante','comandante']);
  const sh = sheet_(TAB.students), map = headerMap_(sh, ['NR']);
  const rows = sh.getDataRange().getDisplayValues();
  const list=[];
  for(let i=map.row;i<rows.length;i++) { const r=rows[i], nr=cell_(r,map,'NR'); if(!nr) continue; list.push({nr,nome:cell_(r,map,'NOME COMPLETO ALUNO'),guerra:cell_(r,map,'NOME DE GUERRA'),ano:normalizeYear_(cell_(r,map,'Ano EM CURSO')),turma:cell_(r,map,'TURMA'),situacao:cell_(r,map,'SITUAÇÃO')}); }
  const records=[TAB.fo,TAB.leave,...Object.values(YEAR_TABS)].reduce((n,name)=>n+countRecords_(name),0);
  return {total:list.length,records,students:list};
}
function getStudentRecord(nr) {
  requireRole_(['admin','monitor','sargenteante','comandante']);
  const student=findStudent_(nr); if(!student) throw new Error('Aluno não localizado.');
  const fo=recordsFor_(TAB.fo,nr,['NR']);
  const dispensas=recordsFor_(TAB.leave,nr,['ALUNO','NR']);
  const occurrences=recordsFor_(YEAR_TABS[student.ano]||student.ano,nr,['ALUNO','NR']);
  audit_('student_record_view',{nr:String(nr)});
  return {student,fo,dispensas,ocorrencias:occurrences};
}
function appendRecord(type,nr,record) {
  const user=requireRole_(readRoleList_('WRITE_ROLES_JSON',[]));
  if(!['fo','dispensa','ocorrencia'].includes(type)) throw new Error('Tipo de registro inválido.');
  const student=findStudent_(nr); if(!student) throw new Error('Aluno não localizado.');
  validateRecord_(type,record);
  const target=type==='fo'?TAB.fo:type==='dispensa'?TAB.leave:(YEAR_TABS[student.ano]||student.ano);
  const sh=sheet_(target), required=type==='fo'?['NR','DATA DO FATO','DESCRIÇÃO']:type==='dispensa'?['ALUNO','DATA DA DISPENSA','TIPO']:['ALUNO','DATA DA OCORRÊNCIA','OBSERVAÇÕES HISTÓRICO'];
  const map=headerMap_(sh,required); const output=new Array(sh.getLastColumn()).fill('');
  const set=(aliases,value)=>{const ix=column_(map,aliases);if(ix>=0)output[ix]=value;};
  if(type==='fo') {set(['NR'],String(nr));set(['NOME COMPLETO','NOME COMPLETO ALUNO'],student.nome);set(['TURMA'],student.turma);set(['DATA DO FATO'],record.data);set(['OBSERVADOR'],record.observador);set(['DESCRIÇÃO'],record.descricao);}
  if(type==='dispensa') {set(['ALUNO'],`${nr} - ${student.nome}`);set(['TURMA'],student.turma);set(['DATA DA DISPENSA'],record.inicio);set(['DATA DE INICIO','DATA DE INÍCIO'],record.inicio);set(['DATA TÉRMINO','DATA DE TÉRMINO'],record.termino);set(['TIPO'],record.tipo);set(['QTD DIAS','QUANTIDADE DE DIAS'],record.dias);set(['STATUS'],'PENDENTE');}
  if(type==='ocorrencia') {set(['ALUNO'],`${nr} - ${student.nome}`);set(['TURMA'],student.turma);set(['DATA DA OCORRÊNCIA','DATA DA OCORRENCIA'],record.data);set(['OBSERVAÇÕES HISTÓRICO','OBSERVAÇÕES','HISTÓRICO'],record.descricao);set(['CLASSIFICAÇÃO','CLASSIFICAÇAO'],record.classificacao);set(['STATUS'],'PENDENTE');}
  if(!output.some(Boolean)) throw new Error('Nenhuma coluna reconhecida; nada foi gravado.');
  const lock=LockService.getScriptLock(); lock.waitLock(20000);
  try { sh.appendRow(output); SpreadsheetApp.flush(); audit_('record_appended',{type,tab:target,nr:String(nr),user:user.email}); }
  finally { lock.releaseLock(); }
  return {ok:true};
}

function findStudent_(nr) {
  const sh=sheet_(TAB.students), map=headerMap_(sh,['NR']), rows=sh.getDataRange().getDisplayValues();
  for(let i=map.row;i<rows.length;i++) if(String(cell_(rows[i],map,'NR')).trim()===String(nr).trim()) return {nr:String(nr),nome:cell_(rows[i],map,'NOME COMPLETO ALUNO'),guerra:cell_(rows[i],map,'NOME DE GUERRA'),ano:normalizeYear_(cell_(rows[i],map,'Ano EM CURSO')),turma:cell_(rows[i],map,'TURMA'),situacao:cell_(rows[i],map,'SITUAÇÃO')};
  return null;
}
function recordsFor_(tab,nr,matchHeaders) {
  const sh=sheet_(tab), map=headerMap_(sh,[matchHeaders[0]]), rows=sh.getDataRange().getDisplayValues(), found=[];
  for(let i=map.row;i<rows.length;i++) {const row=rows[i]; if(!row.some(Boolean))continue; const joined=matchHeaders.map(h=>cell_(row,map,h)).join(' '); if(!new RegExp('(^|\\D)'+escapeRe_(String(nr))+'(\\D|$)').test(joined))continue; const item={};map.headers.forEach((h,j)=>{if(h&&!SENSITIVE.test(h)&&row[j])item[h]=row[j];});if(Object.keys(item).length)found.push(item);}
  return found;
}
function validateRecord_(type,r) {
  const required=type==='fo'?['data','observador','descricao']:type==='dispensa'?['inicio','termino','tipo','dias']:['data','descricao','classificacao'];
  required.forEach(k=>{if(!r||!String(r[k]||'').trim())throw new Error('Preencha todos os campos obrigatórios.');});
  const dateKeys=type==='dispensa'?['inicio','termino']:[type==='fo'||type==='ocorrencia'?'data':''];
  dateKeys.filter(Boolean).forEach(k=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(r[k])||isNaN(new Date(r[k]+'T12:00:00').getTime()))throw new Error('Informe uma data válida.');});
  if(type==='dispensa'&&r.termino<r.inicio)throw new Error('A data de término deve ser igual ou posterior à data de início.');
}
function headerMap_(sh,required) {
  const data=sh.getRange(1,1,Math.min(HEADER_SCAN_ROWS,Math.max(1,sh.getLastRow())),sh.getLastColumn()).getDisplayValues(); let best=-1,bestScore=-1,headers=[];
  for(let i=0;i<data.length;i++){const candidate=data[i].map(norm_);const score=required.reduce((n,key)=>n+(candidate.some(h=>h.includes(norm_(key))||norm_(key).includes(h)&&h.length>2)?1:0),0);if(score>bestScore){bestScore=score;best=i;headers=data[i];}}
  const normalized=headers.map(norm_);const map={row:best+1,headers,normalized}; const matched=required.filter(k=>column_(map,[k])>=0);if(matched.length<Math.min(required.length,2))throw new Error(`Cabeçalho não reconhecido na aba “${sh.getName()}”. Nenhuma alteração foi feita.`);return map;
}
function column_(map,aliases){for(const alias of aliases){const a=norm_(alias);const i=map.normalized.findIndex(h=>h===a||h.includes(a)||a.includes(h)&&h.length>2);if(i>=0)return i;}return -1;}
function cell_(row,map,alias){const i=column_(map,[alias]);return i>=0?String(row[i]||'').trim():'';}
function sheet_(name){const id=PropertiesService.getScriptProperties().getProperty('SHEET_ID');if(!id||id==='PREENCHER_ID_DA_PLANILHA')throw new Error('Configure SHEET_ID nas propriedades do script.');const sh=SpreadsheetApp.openById(id).getSheetByName(name);if(!sh)throw new Error(`A aba “${name}” não existe na planilha configurada.`);return sh;}
function countRecords_(name){const sh=sheet_(name);const req=name===TAB.fo?['NR','DATA DO FATO']:name===TAB.leave?['ALUNO','DATA DA DISPENSA']:['ALUNO','DATA DA OCORRÊNCIA'];const map=headerMap_(sh,req),rows=sh.getDataRange().getDisplayValues();return rows.slice(map.row).filter(r=>r.some(Boolean)).length;}
function requireRole_(allowed){const email=Session.getActiveUser().getEmail().toLowerCase();if(!email)throw new Error('Não foi possível identificar a conta Google. Restrinja a implantação à organização.');const roles=JSON.parse(PropertiesService.getScriptProperties().getProperty('USER_ROLES_JSON')||'{}');const role=roles[email];if(!role)throw new Error('Conta sem perfil autorizado.');if(allowed&&!allowed.includes(role))throw new Error('Seu perfil não pode realizar esta ação.');return {email,role};}
function readRoleList_(key,fallback){return JSON.parse(PropertiesService.getScriptProperties().getProperty(key)||JSON.stringify(fallback));}
function audit_(event,data){console.info(JSON.stringify({event,at:new Date().toISOString(),...data}));}
function norm_(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();}
function normalizeYear_(s){const n=norm_(s);return n.includes('1')?'1º ANO':n.includes('2')?'2º ANO':n.includes('3')?'3º ANO':String(s||'').trim();}
function escapeRe_(s){return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
