// Hiresetby AI — client-side, free. No Google/LinkedIn. Email account in localStorage only.
const API_URL = "https://hiresetby-api.onrender.com";
const STOP = new Set("de da do das dos em para com por um uma uns umas e ou se que ao aos a o os as no na nos nas seu sua seus suas como mais sem ao que pra junior pleno senior estagio remoto presencial hibrido requisitos desejavel obrigatorio vaga empresa salario beneficios jornada candidato candidata".split(" "));
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => s.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

// ---- navigation ----
const VIEWS = ["home","verificador","assistente","vagas","organizador","carta","previsao","conta"];
function show(view){
  VIEWS.forEach(v=>{
    const el=document.getElementById("view-"+v);
    if(el) el.classList.toggle("active", v===view);
  });
  $$(".nav button").forEach(b=>b.classList.toggle("active", b.dataset.view===view));
  window.scrollTo({top:0,behavior:"smooth"});
  if(view==="organizador") renderKanban();
}
$$(".nav button").forEach(b=>b.addEventListener("click",()=>show(b.dataset.view)));
$$("[data-go]").forEach(b=>b.addEventListener("click",()=>show(b.dataset.go)));
window.show = show;

// ---- keywords / match ----
// Corrige 3 defeitos encontrados no teste com o curriculo real da Raphaella:
// 1) "Power BI" quebrava em "power" e "bi" (o "bi" sumia por ter 2 letras).
// 2) plural/singular nao batiam: "dados" no curriculo vs "dado" na vaga, e vice-versa.
// 3) palavra presente no curriculo aparecia como faltando por variacao de forma.
const PHRASES=[
  ["power bi","power_bi"],["powerbi","power_bi"],["machine learning","machine_learning"],
  ["ciencia de dados","ciencia_de_dados"],["ciencia da computacao","ciencia_da_computacao"],
  ["google cloud","google_cloud"],["amazon web services","amazon_web_services"],
  ["data science","data_science"],["business intelligence","business_intelligence"],
  ["banco de dados","banco_de_dados"],["excel avancado","excel_avancado"]
];
function normText(text){
  let t=(text||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  PHRASES.forEach(([p,r])=>{ t=t.split(p).join(" "+r+" "); });
  return t;
}
function stem(w){
  // "dados" -> "dado", "analises" -> "analise", "ferramentas" -> "ferramenta"
  if(w.length>4 && w.endsWith("es")) return w.slice(0,-2);
  if(w.length>3 && w.endsWith("s")) return w.slice(0,-1);
  return w;
}
function keywords(text){
  const words=normText(text).match(/[a-z0-9_+#.]+/g)||[];
  const out=[];
  words.forEach(w=>{
    w=w.replace(/[.]+$/,"");
    if(w.length>=3 && !STOP.has(w) && !out.includes(w)) out.push(w);
  });
  return out;
}
function matchScore(cv, job){
  const cvNorm=normText(cv);
  const cvWords=keywords(cv);
  const cvSet=new Set(cvWords);
  // inclui a forma singular/plural de cada palavra do curriculo
  cvWords.forEach(w=>{ cvSet.add(stem(w)); if(!w.endsWith("s")) cvSet.add(w+"s"); });
  const jobWords=keywords(job);
  const found=[], missing=[];
  jobWords.forEach(w=>{
    const hit=cvSet.has(w) || cvSet.has(stem(w)) || cvNorm.includes(w.replace(/_/g," "));
    (hit?found:missing).push(w);
  });
  const score=jobWords.length?Math.round(100*found.length/jobWords.length):0;
  // mostra "power bi" legivel, nao "power_bi"
  const pretty=a=>a.map(w=>w.replace(/_/g," "));
  return {score,found:pretty(found),missing:pretty(missing)};
}
function ring(el, score){
  const c=2*Math.PI*62;
  el.innerHTML=`<svg width="150" height="150" viewBox="0 0 150 150"><circle cx="75" cy="75" r="62" fill="none" stroke="#F1E7D8" stroke-width="12"/><circle cx="75" cy="75" r="62" fill="none" stroke="#F97316" stroke-width="12" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c*(1-score/100)}"/></svg><b>${score}</b>`;
}
function verdict(score){
  if(score>=80) return ["Excelente match! Seu currículo já fala a língua da vaga.","ok"];
  if(score>=50) return ["Bom match, mas dá pra melhorar com alguns ajustes.","warn"];
  return ["Match baixo. Vale adaptar o currículo com as palavras da vaga.","warn"];
}

// ---- PDF text (browser, pdf.js CDN) ----
async function readPdf(file){
  if(!window.pdfjsLib){ return "Não consegui carregar o leitor de PDF. Cole o texto do currículo no campo abaixo."; }
  const buf=await file.arrayBuffer();
  const pdf=await pdfjsLib.getDocument({data:buf}).promise;
  let text="";
  for(let i=1;i<=pdf.numPages;i++){ const p=await pdf.getPage(i); const c=await p.getTextContent(); text+=c.items.map(x=>x.str).join(" ")+"\n"; }
  return text;
}
const pdfInput=$("#pdfFile");
if(pdfInput) pdfInput.addEventListener("change", async e=>{
  const f=e.target.files[0]; if(!f) return;
  $("#cvText").value="Lendo PDF, aguarde...";
  try{ $("#cvText").value=await readPdf(f); }catch(err){ $("#cvText").value="Não consegui ler esse PDF. Cole o texto do currículo no campo abaixo."; }
});

// ---- Verificador ATS ----
$("#btnMatch")?.addEventListener("click", ()=>{
  const cv=$("#cvText").value.trim(), job=$("#jobText").value.trim();
  const out=$("#matchResult");
  if(!cv||!job){ out.innerHTML=`<div class="note">Cole o currículo e a vaga para analisar.</div>`; return; }
  const {score,found,missing}=matchScore(cv,job);
  const [msg,cls]=verdict(score);
  // sub-scores: abrangência = cobertura, estrutura = presença de seções, clareza = tamanho/limpeza
  const abrang=score;
  const estrutura=/experi|formac|habilid|resumo|objetivo/i.test(cv)?88:55;
  const clareza=cv.length>200&&cv.length<6000?82:64;
  out.innerHTML=`
    <div class="ring-wrap"><div class="ring" id="ring1"></div>
      <div style="flex:1;min-width:220px"><div class="result ${cls}">${msg}</div>
      <p>Nota ${score} de 100. Candidate-se com confiança a partir de 80.</p></div></div>
    <div style="margin-top:16px">
      <b>Abrangência ${abrang}%</b><div class="bar"><i style="width:${abrang}%"></i></div>
      <b>Estrutura ${estrutura}%</b><div class="bar"><i style="width:${estrutura}%"></i></div>
      <b>Clareza ${clareza}%</b><div class="bar"><i style="width:${clareza}%"></i></div>
    </div>
    <h3>✅ Já combina</h3><p>${found.slice(0,30).map(w=>`<span class="chip">${esc(w)}</span>`).join("")||"Nada encontrado."}</p>
    <h3>❌ Falta no currículo</h3><p>${missing.slice(0,30).map(w=>`<span class="chip miss">${esc(w)}</span>`).join("")||"Nada faltando."}</p>`;
  ring($("#ring1"),score);
  $("#btnDownloadMatch").classList.remove("hidden");
  $("#btnAdaptMatch").classList.remove("hidden");
  $("#adaptResult").innerHTML="";
  $("#btnAdaptMatch").onclick=()=>{
    const name=($("#cvName")?.value||"").trim()
      || extractNameFromCv(cv)
      || (localStorage.getItem("hiresetby_session")||"").trim();
    const jobTitle=job.split("\n")[0].trim().slice(0,80);
    const adaptedCV=buildAdaptedCV(cv,job,found,missing,name);
    const adapted=adaptedCV.summary;
    // recalcula o match com o NOVO currículo, com a mesma lógica de
    // antes, sem inventar nada: o número é honesto, vem do texto novo.
    const newMatch=matchScore(adaptedCVText(adaptedCV),job);
    const out=$("#adaptResult");
    const prevSection=(label,val)=>val?`<h3>${esc(label)}</h3><p>${esc(val).replace(/\n/g,"<br>")}</p>`:"";
    out.innerHTML=`
      <h3>✨ Novo currículo pra vaga</h3>
      <p class="micro">Currículo completo, gerado só com o que já está no seu currículo. Nada foi inventado, leia antes de baixar.</p>
      <div class="result ${newMatch.score>=80?"ok":"warn"}">Match antes: ${score}% / Match com o currículo adaptado: ${newMatch.score}%</div>
      ${newMatch.missing.length?`<p><b>Ainda faltam:</b> ${newMatch.missing.slice(0,20).map(esc).join(", ")}</p><p class="note">Só inclua se você realmente tiver essa experiência/ferramenta, não invente.</p>`:`<p><b>Nenhuma palavra da vaga faltando.</b></p>`}
      <div class="card" id="adaptPreview" style="background:#0e1526">
        ${adaptedCV.name?`<h2 style="margin-top:0">${esc(adaptedCV.name)}</h2>`:""}
        ${adaptedCV.contact?`<p class="micro">${esc(adaptedCV.contact)}</p>`:""}
        ${prevSection("Objetivo",adaptedCV.objective)}
        ${prevSection("Resumo",adaptedCV.summary)}
        ${adaptedCV.skills.length?`<h3>Competências técnicas</h3><p>${adaptedCV.skills.map(w=>`<span class="chip">${esc(w)}</span>`).join("")}</p>`:""}
        ${prevSection("Experiência",adaptedCV.experience)}
        ${prevSection("Projetos",adaptedCV.projects)}
        ${prevSection("Formação",adaptedCV.education)}
        ${prevSection("Cursos e certificações",adaptedCV.courses)}
        ${prevSection("Idiomas",adaptedCV.languages)}
      </div>
      <h3>✅ Palavras pra manter em destaque</h3><p>${found.slice(0,30).map(w=>`<span class="chip">${esc(w)}</span>`).join("")||"Nenhuma."}</p>
      <h3>⚠️ Palavras que faltam</h3><p>${missing.slice(0,30).map(w=>`<span class="chip miss">${esc(w)}</span>`).join("")||"Nenhuma."}</p>
      <p class="note">Só inclua se você realmente tiver essa experiência/ferramenta, não invente.</p>
      <button class="btn" id="btnDownloadAdapted" style="margin-top:10px">⬇️ Baixar currículo adaptado</button>`;
    $("#btnDownloadAdapted").onclick=()=>{
      downloadDoc(buildCurriculoDoc(adaptedCV), slugifyName(name));
    };
  };
  $("#btnDownloadMatch").onclick=()=>{
    // Ordem do nome: 1) campo digitado, 2) primeira linha do curriculo
    // colado, quando parece nome de pessoa, 3) conta logada, 4) em branco.
    // Nunca inventa um nome, e nunca bloqueia o download por falta dele.
    const name=($("#cvName")?.value||"").trim()
      || extractNameFromCv(cv)
      || (localStorage.getItem("hiresetby_session")||"").trim();
    const jobTitle=job.split("\n")[0].trim().slice(0,80);
    downloadDoc(buildCurriculoDoc({name, objective:jobTitle, summary:cv, found}), slugifyName(name));
  };
});
function download(text,name){
  const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([text],{type:"text/plain"})); a.download=name; a.click(); URL.revokeObjectURL(a.href);
}
// Nome do arquivo a partir do nome da pessoa, sem espacos nem acentos.
// Ex.: "Bruna Rafaela Gidaro dos Santos" -> "Curriculo-Bruna-Rafaela-Gidaro-dos-Santos.doc"
function slugifyName(name){
  const s=(name||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9]+/g,"-").replace(/^-+|-+$/g,"");
  return s?`Curriculo-${s}.doc`:"Curriculo.doc";
}
// Extrai o nome da primeira linha do curriculo colado, quando ela parece
// um nome de pessoa: 2 a 5 palavras capitalizadas, sem numeros e sem
// palavras de cargo ou de secao. Ex.: "Bruna Rafaela Gidaro dos Santos".
function extractNameFromCv(cv){
  const first=((cv||"").split("\n").map(l=>l.trim()).find(l=>l)||"").replace(/[|•\-–—]+.*$/,"").trim();
  const words=first.split(/\s+/).filter(Boolean);
  // 2 a 5 palavras: o nome completo dela tem 5 ("Bruna Rafaela Gidaro
  // dos Santos"). Conectores minusculos ("dos", "da", "de", "do") contam
  // como parte do nome, nao como palavra de cargo.
  if(words.length<2||words.length>5) return "";
  const bad=/^(curriculo|curriculum|analista|assistente|desenvolvedor|estudante|resumo|objetivo|perfil|contato|dados|pessoais)$/i;
  if(words.some(w=>bad.test(w)||/\d/.test(w)||!(/^[A-ZÀ-Ú][a-zà-ú]+$/.test(w)||/^(dos|das|do|da|de)$/.test(w)))) return "";
  return words.join(" ");
}

// ---- Adaptar currículo pra vaga (só com fatos do CV colado) ----
// Pega frases reais do currículo, na ordem original, prefere as que
// contêm palavras que combinam com a vaga. Não inventa experiência,
// empresa, data, habilidade ou certificação: tudo vem do texto colado.
// Cabeçalhos de seção conhecidos, normalizados (sem acento).
// Uma linha só é cabeçalho se for EXATAMENTE um deles (com ou sem
// dois-pontos no fim) ou "Cabeçalho: conteúdo" com dois-pontos.
// Isso impede que "Experiência em atendimento..." (frase do Resumo)
// seja lida como cabeçalho de Experiência, e que "CURSOS E
// CERTIFICAÇÕES" vaze "E CERTIFICAÇÕES" como conteúdo.
const KNOWN_HEADERS=["resumo","objetivo","perfil","experiencia","formacao","educacao","habilidades","competencias tecnicas","competencias","projetos","projeto","cursos e certificacoes","cursos","certificacoes","idiomas","contato","dados pessoais"];
function normHeader(s){ return (s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[:\s]+$/,"").trim(); }
// Devolve {label, rest} se a linha for cabeçalho de seção, ou null.
// rest só existe no formato rotulado "Cabeçalho: conteúdo".
function sectionHeaderOf(line){
  const norm=normHeader(line);
  if(KNOWN_HEADERS.includes(norm)) return {label:norm, rest:""};
  const m=line.match(/^([A-Za-zÀ-ú ]+):\s+(.+)$/);
  if(m && KNOWN_HEADERS.includes(normHeader(m[1]))) return {label:normHeader(m[1]), rest:m[2].trim()};
  return null;
}
function cvSentences(cv){
  const lines=(cv||"").split("\n").map(l=>l.trim()).filter(Boolean);
  const out=[];
  lines.forEach(l=>{
    // ignora nome no topo, contato, links e títulos de seção
    if(/@|linkedin|github|http|www\.|\(\d{2}\)|\d{5}-\d{4}/i.test(l)) return;
    if(sectionHeaderOf(l)) return;
    // ignora lista de habilidades ("AWS | SQL | Python ...")
    if((l.match(/\|/g)||[]).length>=2) return;
    // uma linha pode ter mais de uma frase
    l.split(/(?<=[.!])\s+/).forEach(s=>{
      s=s.trim().replace(/\s+/g," ");
      if(s.length>=25) out.push(s);
    });
  });
  return out;
}
function buildAdaptedSummary(cv, job, found, missing){
  const jobTitle=(job||"").split("\n")[0].trim().slice(0,80);
  // Resumo adaptado = só as frases da seção RESUMO do CV colado.
  // A lista de habilidades não entra aqui: ela já vai para a seção
  // Competências técnicas do currículo novo.
  const resumoSection=extractSection(cv,/resumo/i);
  const source=resumoSection||"";
  const sents=[];
  source.split("\n").forEach(l=>{
    l.split(/(?<=[.!])\s+/).forEach(s=>{
      s=s.trim().replace(/\s+/g," ");
      if(s.length>=25) sents.push(s);
    });
  });
  const fallback=!sents.length?cvSentences(cv):[];
  const all=sents.length?sents:fallback;
  const foundNorm=found.map(w=>w.toLowerCase());
  const scored=all.map(s=>{
    const low=normText(s);
    let n=0; foundNorm.forEach(w=>{ if(low.includes(w.replace(/_/g," "))) n++; });
    return {s,n};
  });
  // 2 frases reais com mais palavras que combinam, na ordem original
  const picked=scored.filter(x=>x.n>0).sort((a,b)=>b.n-a.n).slice(0,2)
    .sort((a,b)=>all.indexOf(a.s)-all.indexOf(b.s)).map(x=>x.s);
  if(!picked.length && all.length) picked.push(all[0]);
  return picked.slice(0,2).join(" ");
}
if(typeof window!=="undefined"){ window.buildAdaptedSummary=buildAdaptedSummary; }

// Extrai o texto de uma seção do CV colado. Uma linha só vira
// cabeçalho se for exatamente um cabeçalho conhecido ou o formato
// rotulado "Cabeçalho: conteúdo". Frases que começam com a palavra
// da seção ("Experiência em atendimento...") NÃO são cabeçalhos.
// Devolve "" quando a seção não existe.
function extractSection(cv, headerRe){
  const lines=(cv||"").split("\n").map(l=>l.trim());
  let current=null, out=[];
  for(const line of lines){
    if(!line) continue;
    const sec=sectionHeaderOf(line);
    if(sec){
      if(headerRe.test(sec.label)){ current="target"; if(sec.rest) out.push(sec.rest); }
      else if(current==="target"){ break; }
      else current="other";
      continue;
    }
    if(current==="target") out.push(line);
  }
  return out.join("\n");
}
function contactFromCv(cv){
  return (cv||"").split("\n").map(l=>l.trim())
    .filter(l=>/@|linkedin|github|http|www\.|\(\d{2}\)|\d{5}-\d{4}/i.test(l))
    .join(" | ");
}
// Monta o NOVO currículo completo pra vaga, só com fatos do CV colado:
// nome e contato, objetivo = cargo da vaga, resumo adaptado, habilidades
// reordenadas (palavras que combinam primeiro), experiência reordenada
// pra enfatizar o que a vaga pede, projetos, formação, cursos e idiomas.
// Seção sem dado é omitida. Nada é inventado.
function buildAdaptedCV(cv, job, found, missing, name){
  const jobTitle=(job||"").split("\n")[0].trim().slice(0,80);
  const summary=buildAdaptedSummary(cv,job,found,missing);
  // habilidades do CV: linha "Habilidades: ..." ou seção, senão as
  // palavras que combinam (que já estão no CV, por definição do match)
  let cvSkills=[];
  const skillsLine=(cv||"").split("\n").map(l=>l.trim())
    .find(l=>/habilidades|competências|competencias/i.test(l));
  if(skillsLine){
    // só usa o texto depois dos dois-pontos quando a linha é rotulada
    // ("Habilidades: SQL, Python..."); o cabeçalho sozinho
    // ("COMPETÊNCIAS TÉCNICAS") não é uma habilidade.
    const after=skillsLine.includes(":")?skillsLine.replace(/^[^:]*:/,""):"";
    cvSkills=(after?after:extractSection(cv,/habilidades|competencias/i))
      .split(/[,;|]/).map(s=>s.trim()).filter(s=>s.length>1 && s.length<50);
  }
  const norm=s=>normText(s).replace(/_/g," ").trim();
  const skills=[...found];
  cvSkills.forEach(s=>{ if(!skills.some(f=>norm(f)===norm(s))) skills.push(s); });
  // experiência: empregos reais do CV, em blocos (título + linhas),
  // reordenados por relevância pra vaga, sem quebrar um emprego no
  // meio. Um bloco começa na linha de título, que tem " | " e data.
  const expSection=extractSection(cv,/experiencia/i);
  const expLines=expSection?expSection.split("\n").filter(l=>l.length>=10):[];
  const isJobTitle=l=>/\|/.test(l) && /\d{2}\/\d{4}/.test(l);
  const blocks=[];
  expLines.forEach(l=>{
    if(isJobTitle(l)) blocks.push([l]);
    else if(blocks.length) blocks[blocks.length-1].push(l);
    else blocks.push([l]);
  });
  const foundNorm=found.map(w=>w.toLowerCase());
  const expScored=blocks.map(lines=>{
    const low=normText(lines.join(" ")); let n=0;
    foundNorm.forEach(w=>{ if(low.includes(w.replace(/_/g," "))) n++; });
    return {text:lines.join("\n"), n};
  });
  const experience=expScored.sort((a,b)=>b.n-a.n).map(x=>x.text).join("\n\n");
  const education=extractSection(cv,/forma|educa/i)
    || (cvSentences(cv).find(s=>/fiap|ciência da computação|ciencia da computacao|graduação|graduacao/i.test(s))||"");
  return {
    name:name||"",
    contact:contactFromCv(cv),
    objective:jobTitle,
    summary,
    skills,
    experience,
    projects:extractSection(cv,/projeto/i),
    education,
    courses:extractSection(cv,/curso|certifica/i),
    languages:extractSection(cv,/idioma/i),
    found:[] // já embutido em skills, pra não duplicar no .doc
  };
}
// Texto do novo CV, pra recalcular o match com a mesma lógica de antes.
function adaptedCVText(d){
  return [d.name,d.contact,d.objective,d.summary,(d.skills||[]).join(", "),
    d.experience,d.projects,d.education,d.courses,d.languages]
    .filter(Boolean).join("\n");
}
if(typeof window!=="undefined"){ window.buildAdaptedCV=buildAdaptedCV; window.adaptedCVText=adaptedCVText; }

// ---- Baixar currículo (.doc, Word, só no navegador) ----
// Gera um arquivo .doc com marcação HTML compatível com o Word, com a
// estrutura completa de um currículo: nome e contato, objetivo, resumo,
// competências, experiência, projetos, formação, cursos e idiomas.
// Não inventa nada: usa só o resumo, a vaga, as respostas da pessoa e o
// texto do currículo que ela colou. Seção sem dado é omitida.
// O título dentro do arquivo é o nome da pessoa, nunca "currículo adaptado".
function buildCurriculoDoc(d){
  const lines=(s)=>(s||"").split("\n").map(l=>`<p>${esc(l)||"&nbsp;"}</p>`).join("");
  const section=(label,val)=>val?`<h2>${esc(label)}</h2>${lines(val)}`:"";
  const skills=[...(d.skills||[]),...(d.found||[])].filter((v,i,a)=>v&&a.indexOf(v)===i);
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(d.name||"Currículo")}</title><style>body{font-family:Calibri,Arial,sans-serif;font-size:12pt;color:#1f2a44}h1{font-size:20pt;margin:0 0 4pt}h2{font-size:12pt;color:#2e6b8a;text-transform:uppercase;margin:16pt 0 4pt}p{margin:0 0 6pt;line-height:1.4}.sub{color:#5a6472;font-size:11pt}</style></head><body>`
    + (d.name?`<h1>${esc(d.name)}</h1>`:`<p>&nbsp;</p>`)
    + (d.contact?`<p class="sub">${esc(d.contact)}</p>`:"")
    + section("Objetivo",d.objective)
    + section("Resumo",d.summary)
    + (skills.length?`<h2>Competências técnicas</h2><p>${skills.map(w=>esc(w)).join(", ")}</p>`:"")
    + section("Experiência",d.experience)
    + section("Projetos",d.projects)
    + section("Formação",d.education)
    + section("Cursos e certificações",d.courses)
    + section("Idiomas",d.languages)
    + `</body></html>`;
}
function downloadDoc(html,name){
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob(["\ufeff"+html],{type:"application/msword"}));
  a.download=name; a.click(); URL.revokeObjectURL(a.href);
}

// ---- Assistente guiado ----
const QUESTIONS=[
 {key:"nome",q:"Qual seu nome completo?",ph:"Ex.: Bruna Rafaela Gidaro dos Santos"},
 {key:"cargo",q:"Qual cargo você quer?",ph:"Ex.: Analista de Dados Júnior"},
 {key:"experiencia",q:"Qual sua experiência mais forte pra essa vaga?",ph:"Conte em 1 ou 2 frases, com resultado se tiver."},
 {key:"habilidades",q:"Quais habilidades você já tem que a vaga pede?",ph:"Ex.: SQL, Python, Power BI, atendimento"},
 {key:"resultado",q:"Qual resultado você já entregou?",ph:"Ex.: 120 assinaturas orgânicas, painel em Power BI"},
 {key:"formacao",q:"Qual sua formação?",ph:"Ex.: Ciência da Computação em andamento, FIAP"},
];
let step=0; const answers={};
function renderStep(){
  const total=QUESTIONS.length+1;
  $("#botProgress").style.width=Math.round(100*step/total)+"%";
  $("#botStepLabel").textContent=`Passo ${step+1} de ${total}`;
  const box=$("#botBox");
  if(step<QUESTIONS.length){
    const cur=QUESTIONS[step];
    box.innerHTML=`<label>${esc(cur.q)}</label><input id="botInput" placeholder="${esc(cur.ph)}" value="${esc(answers[cur.key]||"")}">
    <div style="display:flex;gap:10px;margin-top:16px">
      ${step>0?`<button class="btn ghost" id="botBack">Voltar</button>`:""}
      <button class="btn" id="botNext" style="flex:1">Continuar</button></div>`;
    $("#botNext").onclick=()=>{ answers[cur.key]=$("#botInput").value.trim(); step++; renderStep(); };
    $("#botBack")?.addEventListener("click",()=>{ step--; renderStep(); });
    $("#botInput").focus();
  } else {
    box.innerHTML=`<label>Cole a descrição da vaga aqui</label><textarea id="botJob" placeholder="Ex.: Analista de Dados Júnior, SQL, Python, Power BI, remoto..."></textarea>
    <button class="btn block" id="botGenerate" style="margin-top:16px">✨ Gerar resumo adaptado</button>
    <button class="btn ghost block" id="botRestart" style="margin-top:10px">Começar de novo</button>`;
    $("#botGenerate").onclick=()=>{
      const job=$("#botJob").value.trim();
      if(!job||!answers.cargo){ $("#botResult").innerHTML=`<div class="note">Cole a vaga e responda pelo menos qual cargo você quer.</div>`; return; }
      const {score,missing}=matchScore(Object.values(answers).join(" "),job);
      const {found}=matchScore(Object.values(answers).join(" "),job);
      // evita "com experiência em Na Cloudworkers": tira o "na/no/em" inicial
      // que a pessoa ja escreveu, e comeca a frase com maiuscula.
      let exp=(answers.experiencia||"").trim().replace(/^(na|no|em|nos|nas|de|do|da)\s+/i,"");
      exp=exp?exp.charAt(0).toUpperCase()+exp.slice(1):"—";
      const resumo=`${answers.cargo} com experiência em ${exp}\nHabilidades: ${answers.habilidades||"—"}\nResultado: ${answers.resultado||"—"}\nFormação: ${answers.formacao||"—"}`;
      $("#botResult").innerHTML=`<h3>📝 Resumo adaptado pra copiar</h3><textarea readonly style="min-height:140px">${esc(resumo)}</textarea>
      <p><b>✅ Checklist ATS:</b> use as palavras exatas da vaga; evite tabelas, imagens e colunas; use títulos claros: Resumo, Experiência, Habilidades, Formação; coloque números e resultados; salve em PDF como Cargo_Nome.pdf.</p>
      <p><b>Match das suas respostas com a vaga: ${score}%</b></p>
      ${missing.length?`<p><b>Palavras que ainda faltam:</b> ${missing.slice(0,20).map(esc).join(", ")}</p>`:""}
      <button class="btn" id="botDownload">⬇️ Baixar resumo</button>
      <button class="btn" id="botDownloadCV" style="margin-top:10px">⬇️ Baixar currículo</button>`;
      $("#botDownload").onclick=()=>download(resumo,"resumo-adaptado.txt");
      $("#botDownloadCV").onclick=()=>{
        // Ordem do nome: 1) nome digitado na primeira pergunta do
        // assistente, 2) conta logada, 3) em branco. Sem nome, baixa
        // mesmo assim, com o titulo em branco, nunca com nome de teste.
        const name=(answers.nome||"").trim()||(localStorage.getItem("hiresetby_session")||"").trim();
        downloadDoc(buildCurriculoDoc({
          name,
          objective:answers.cargo||"",
          summary:resumo,
          skills:answers.habilidades?[answers.habilidades]:[],
          experience:answers.experiencia||"",
          education:answers.formacao||"",
          found
        }), slugifyName(name));
      };
    };
    $("#botRestart").onclick=()=>{ step=0; Object.keys(answers).forEach(k=>delete answers[k]); $("#botResult").innerHTML=""; renderStep(); };
  }
}
if($("#botBox")) renderStep();

// ---- Vagas com Match ----
$("#btnRank")?.addEventListener("click", ()=>{
  const cv=$("#rankCv").value.trim(), raw=$("#rankJobs").value.trim();
  const out=$("#rankResult");
  if(!cv||!raw){ out.innerHTML=`<div class="note">Cole o currículo e pelo menos uma vaga.</div>`; return; }
  const vagas=raw.split("---").map(v=>v.trim()).filter(Boolean);
  const res=vagas.map(v=>({...matchScore(cv,v),title:v.slice(0,80)})).sort((a,b)=>b.score-a.score);
  out.innerHTML=res.map(r=>`<div class="card"><b>${esc(r.title)}...</b><div class="result">${r.score}% de match</div><div class="bar"><i style="width:${r.score}%"></i></div><p>Combina: ${r.found.slice(0,15).map(esc).join(", ")||"—"}</p><p>Falta: ${r.missing.slice(0,15).map(esc).join(", ")||"—"}</p></div>`).join("");
});

// ---- Kanban Organizador ----
const COLS=["Sugestões","Preparação","Entrevista","Proposta"];
function loadCards(){ try{ return JSON.parse(localStorage.getItem("hiresetby_cards")||"[]"); }catch{ return []; } }
function saveCards(c){ localStorage.setItem("hiresetby_cards",JSON.stringify(c)); }
function renderKanban(){
  const cards=loadCards();
  COLS.forEach((col,i)=>{
    const el=document.getElementById("kan-"+i); if(!el) return;
    el.innerHTML=`<h3>${col} (${cards.filter(c=>c.status===col).length})</h3>`+cards.map((c,idx)=>c.status===col?`<div class="kan-card"><b>${esc(c.cargo)}</b><small>${esc(c.empresa)}</small><div class="row">${idx>0?`<button data-move="${idx}|-1">←</button>`:""}<button data-move="${idx}|1">→</button><button data-del="${idx}">✕</button></div></div>`:"").join("");
  });
  $$("[data-move]").forEach(b=>b.onclick=()=>{ const [idx,d]=b.dataset.move.split("|").map(Number); const cards=loadCards(); const cur=COLS.indexOf(cards[idx].status); const next=Math.min(COLS.length-1,Math.max(0,cur+d)); cards[idx].status=COLS[next]; saveCards(cards); renderKanban(); });
  $$("[data-del]").forEach(b=>b.onclick=()=>{ const cards=loadCards(); cards.splice(Number(b.dataset.del),1); saveCards(cards); renderKanban(); });
}
$("#btnAddCard")?.addEventListener("click", ()=>{
  const empresa=$("#kanEmpresa").value.trim(), cargo=$("#kanCargo").value.trim(), status=$("#kanStatus").value;
  if(!empresa||!cargo) return;
  const cards=loadCards(); cards.push({empresa,cargo,status}); saveCards(cards);
  $("#kanEmpresa").value=""; $("#kanCargo").value=""; renderKanban();
});
$("#btnClearKan")?.addEventListener("click", ()=>{ saveCards([]); renderKanban(); });

// ---- Carta e Entrevista ----
$("#btnLetter")?.addEventListener("click", ()=>{
  const nome=$("#letterNome").value.trim(), cargo=$("#letterCargo").value.trim(), empresa=$("#letterEmpresa").value.trim(), exp=$("#letterExp").value.trim();
  const out=$("#letterResult");
  if(!nome||!cargo){ out.innerHTML=`<div class="note">Preencha nome e cargo da vaga.</div>`; return; }
  const carta=`Olá, equipe ${empresa}!\n\nMeu nome é ${nome} e tenho interesse na vaga de ${cargo}. Minha experiência mais relevante é: ${exp}\n\nTenho interesse nessa vaga porque meu perfil combina com o que vocês buscam, e estou pronta para contribuir com o time.\n\nFico à disposição para uma conversa.\n\nAtenciosamente,\n${nome}`;
  out.innerHTML=`<h3>Carta pronta pra copiar</h3><textarea readonly style="min-height:200px">${esc(carta)}</textarea><button class="btn" id="btnDlLetter">⬇️ Baixar carta</button>
  <h3 style="margin-top:20px">🎤 Perguntas prováveis de entrevista</h3><ul><li>Conte sobre sua trajetória profissional.</li><li>Qual projeto você mais se orgulha e por quê?</li><li>Como você lidou com um desafio técnico ou operacional?</li><li>Quais ferramentas você domina e como usou elas na prática?</li><li>Por que você quer essa vaga e o que pode entregar nos primeiros 90 dias?</li></ul>`;
  $("#btnDlLetter").onclick=()=>download(carta,"carta-apresentacao.txt");
});

// ---- Previsão XGBoost ----
async function wakeApi(ms){
  // acorda a API no plano gratuito antes de prever, com 1 tentativa de aquecimento
  try{
    const ctrl=new AbortController(); const t=setTimeout(()=>ctrl.abort(),ms);
    await fetch(API_URL+"/",{signal:ctrl.signal}); clearTimeout(t); return true;
  }catch{ return false; }
}
$("#btnPredict")?.addEventListener("click", async ()=>{
  const out=$("#predictResult");
  const payload={tempo_resposta:Number($("#predTempo").value),feedback_bin:$("#predFeedback").value==="Sim"?1:0,score_curriculo:Number($("#predScore").value)};
  // tentativa 1: acorda a API, depois prevê (ate 90s). Se falhar, espera e tenta de novo.
  for(let attempt=1; attempt<=2; attempt++){
    out.innerHTML=`<div class="note">Falando com a API... tentativa ${attempt} de 2. No plano gratuito ela pode levar até 2 minutos pra acordar. Aguarde, não feche a página.</div>`;
    try{
      await wakeApi(90000);
      const ctrl=new AbortController(); const t=setTimeout(()=>ctrl.abort(),90000);
      const res=await fetch(API_URL+"/predict",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),signal:ctrl.signal});
      clearTimeout(t);
      if(!res.ok) throw new Error("API respondeu "+res.status);
      const data=await res.json();
      out.innerHTML=data.prediction===1
        ? `<div class="result ok">✅ Provável resposta: Respondido</div><p>Resposta da API: ${esc(JSON.stringify(data))}</p>`
        : `<div class="result warn">⚠️ Provável resposta: Ignorado</div><p>Resposta da API: ${esc(JSON.stringify(data))}</p>`;
      return;
    }catch(e){
      if(attempt===2){
        out.innerHTML=`<div class="note">Não consegui falar com a API agora (${esc(e.message||"tempo esgotado")}), mesmo depois de 2 tentativas. Ela pode estar acordando no plano gratuito. Espere 1 minuto e tente de novo. As outras 6 ferramentas continuam funcionando, porque rodam no seu navegador.</div>`;
      }
      await new Promise(r=>setTimeout(r,15000));
    }
  }
});

// ---- Conta grátis (localStorage) ----
function hash(s){ let h=0; for(let i=0;i<s.length;i++){ h=((h<<5)-h+s.charCodeAt(i))|0; } return String(h); }
function users(){ try{ return JSON.parse(localStorage.getItem("hiresetby_users")||"{}"); }catch{ return {}; } }
function saveUsers(u){ localStorage.setItem("hiresetby_users",JSON.stringify(u)); }
function refreshUser(){
  const name=localStorage.getItem("hiresetby_session");
  $("#userLabel").textContent=name?`Olá, ${name}`:"Conta grátis";
  $("#accountBox").innerHTML=name
    ? `<p>Você está logada como <b>${esc(name)}</b>.</p><button class="btn ghost" id="btnLogout">Sair</button>`
    : `<p>Crie sua conta grátis com e-mail e senha. Sem cartão, sem plano pago. Seus dados ficam só no seu navegador.</p>
       <label>Nome</label><input id="accName" placeholder="Seu nome">
       <label>E-mail</label><input id="accEmail" type="email" placeholder="voce@email.com">
       <label>Senha</label><input id="accPass" type="password" placeholder="Pelo menos 4 caracteres">
       <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap"><button class="btn" id="btnSignup">✨ Criar minha conta grátis</button><button class="btn ghost" id="btnLogin">Entrar</button></div><div id="accMsg"></div>`;
  $("#btnLogout")?.addEventListener("click",()=>{ localStorage.removeItem("hiresetby_session"); refreshUser(); });
  $("#btnSignup")?.addEventListener("click",()=>{
    const n=$("#accName").value.trim(), e=$("#accEmail").value.trim().toLowerCase(), p=$("#accPass").value;
    const msg=$("#accMsg");
    if(!n||!e||p.length<4){ msg.innerHTML=`<div class="note">Preencha nome, e-mail e uma senha com pelo menos 4 caracteres.</div>`; return; }
    const u=users(); if(u[e]){ msg.innerHTML=`<div class="note">Já existe uma conta com esse e-mail. Tente entrar.</div>`; return; }
    u[e]={name:n,hash:hash(p)}; saveUsers(u); localStorage.setItem("hiresetby_session",n); refreshUser();
  });
  $("#btnLogin")?.addEventListener("click",()=>{
    const e=$("#accEmail").value.trim().toLowerCase(), p=$("#accPass").value;
    const u=users()[e]; const msg=$("#accMsg");
    if(u&&u.hash===hash(p)){ localStorage.setItem("hiresetby_session",u.name); refreshUser(); }
    else if(msg) msg.innerHTML=`<div class="note">E-mail ou senha incorretos.</div>`;
  });
}
refreshUser(); renderKanban();
