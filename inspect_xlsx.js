const fs = require('fs');
const zlib = require('zlib');
const file = process.argv[2];
const b = fs.readFileSync(file);
function entries() {
  let eocd = -1;
  for (let i=b.length-22; i>=Math.max(0,b.length-65558); i--) if (b.readUInt32LE(i)===0x06054b50) { eocd=i; break; }
  if(eocd<0) throw new Error('ZIP directory missing');
  const n=b.readUInt16LE(eocd+10), start=b.readUInt32LE(eocd+16), out={}; let p=start;
  for(let j=0;j<n;j++) { if(b.readUInt32LE(p)!==0x02014b50) throw new Error('Bad ZIP entry'); const method=b.readUInt16LE(p+10), size=b.readUInt32LE(p+20), nl=b.readUInt16LE(p+28), el=b.readUInt16LE(p+30), cl=b.readUInt16LE(p+32), off=b.readUInt32LE(p+42), name=b.toString('utf8',p+46,p+46+nl); const lnl=b.readUInt16LE(off+26), lel=b.readUInt16LE(off+28), data=off+30+lnl+lel, raw=b.subarray(data,data+size); out[name]=method===8?zlib.inflateRawSync(raw).toString('utf8'):raw.toString('utf8'); p+=46+nl+el+cl; }
  return out;
}
const z=entries();
const unesc=s=>s.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'");
const shared=(z['xl/sharedStrings.xml']||'').match(/<si[\s\S]*?<\/si>/g)||[];
const strings=shared.map(si=>[...si.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m=>unesc(m[1])).join(''));
const wb=z['xl/workbook.xml']; const rel=z['xl/_rels/workbook.xml.rels'];
const rels={}; for(const m of rel.matchAll(/<Relationship\b([^>]*)\/?\s*>/g)){const a=Object.fromEntries([...m[1].matchAll(/([\w:]+)="([^"]*)"/g)].map(x=>[x[1],x[2]]));rels[a.Id]=a.Target;}
const sheets=[];
for(const m of wb.matchAll(/<sheet\b([^>]*)\/?\s*>/g)){const a=Object.fromEntries([...m[1].matchAll(/([\w:]+)="([^"]*)"/g)].map(x=>[x[1],x[2]]));const target=rels[a['r:id']].replace(/^\//,'').replace(/^xl\//,'');const xml=z['xl/'+target]; const rows=[...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)]; let headers=[]; const types={};
 const decodeRow=(r)=>{const vals=[];for(const cm of (r||'').matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)){const attrs=Object.fromEntries([...cm[1].matchAll(/([\w:]+)="([^"]*)"/g)].map(x=>[x[1],x[2]]));const col=(attrs.r.match(/[A-Z]+/)||[''])[0];const idx=[...col].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;const v=cm[2].match(/<v>([\s\S]*?)<\/v>/)?.[1];let val=attrs.t==='s'?strings[Number(v)]:cm[2].match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1]??v;vals[idx]=unesc(val||'');}return vals;};
 const keys=/\bNR\b|NOME|TURMA|ANO|DATA|FATO|OBSERV|OCORR|DISPEN|MOTIVO|MEDIDA|DIAS|CPF|TELEF|E-MAIL|SITUA|COMPANHIA|POSTO|GRADUA|JULGAMENTO|LANÇAMENTO|HORA/i; let headerIndex=0,best=-1;
 for(let i=0;i<Math.min(rows.length,12);i++){const vals=decodeRow(rows[i][1]);const score=vals.filter(v=>v&&keys.test(v)).length;if(score>best){best=score;headerIndex=i;}}
 headers=decodeRow(rows[headerIndex][1]);
 const compact=headers.map((h,i)=>({i,header:h||''})).filter(x=>x.header); for(const x of compact)types[x.header]=new Set();
 for(const row of rows.slice(headerIndex+1)){for(const cm of row[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)){const at=Object.fromEntries([...cm[1].matchAll(/([\w:]+)="([^"]*)"/g)].map(x=>[x[1],x[2]]));const col=(at.r.match(/[A-Z]+/)||[''])[0];const idx=[...col].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;const h=headers[idx];if(!h)continue;const v=cm[2].match(/<v>([\s\S]*?)<\/v>/)?.[1];if(v!==undefined)types[h].add(at.t==='s'?'text':at.t==='b'?'boolean':at.t==='str'?'text':'number_or_date');else if(/<t/.test(cm[2]))types[h].add('text');}}
 sheets.push({name:unesc(a.name),headerRow:headerIndex+1,rows:Math.max(0,rows.length-headerIndex-1),headers:compact.map(x=>x.header),types:Object.fromEntries(Object.entries(types).map(([k,v])=>[k,[...v]])),nrCandidates:compact.filter(x=>/\bNR\b|n[úu]mero/i.test(x.header)).map(x=>x.header)});
}
console.log(JSON.stringify({sheets},null,2));
