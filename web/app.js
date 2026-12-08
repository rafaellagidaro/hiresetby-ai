// Hiresetby AI — client-side, free. No Google/LinkedIn. Email account in localStorage only.
const API_URL = "https://hiresetby-api.onrender.com";
const STOP = new Set("de da do das dos em para com por um uma uns umas e ou se que ao aos a o os as no na nos nas seu sua seus suas como mais sem ao que pra junior pleno senior estagio remoto presencial hibrido requisitos desejavel obrigatorio vaga empresa salario beneficios jornada candidato candidata".split(" "));
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => s.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// ---- feedback: toast + estado de carregamento (padrão em todas as ferramentas) ----
let toastTimer=null;
function showToast(msg){
  const el=document.getElementById("toast"); if(!el) return;
  el.textContent=msg; el.classList.add("show");
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove("show"),3200);
}
if(typeof window!=="undefined"){ window.showToast=showToast; }
function setLoading(btn, loading, label){
  if(!btn) return;
  if(loading){
    if(!btn.dataset.orig) btn.dataset.orig=btn.innerHTML;
    btn.disabled=true; btn.setAttribute("aria-busy","true");
    btn.innerHTML=`<span class="spinner" aria-hidden="true"></span> ${label||"Carregando..."}`;
  } else {
    btn.disabled=false; btn.removeAttribute("aria-busy");
    if(btn.dataset.orig){ btn.innerHTML=btn.dataset.orig; delete btn.dataset.orig; }
  }
}
if(typeof window!=="undefined"){ window.setLoading=setLoading; }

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
  el.innerHTML=`<svg width="150" height="150" viewBox="0 0 150 150"><circle cx="75" cy="75" r="62" fill="none" stroke="#1e293b" stroke-width="12"/><circle cx="75" cy="75" r="62" fill="none" stroke="#8b5cf6" stroke-width="12" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c*(1-score/100)}"/></svg><b>${score}</b>`;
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
  if(!cv||!job){ out.innerHTML=`<div class="note error">Falta algo para analisar: cole o texto do currículo e a descrição da vaga. Sem os dois, não dá para calcular o match.</div>`; return; }
  const btn=$("#btnMatch");
  setLoading(btn,true,"Analisando...");
  out.innerHTML=`<div class="note">Analisando seu currículo com a vaga... Isso leva poucos segundos.</div>`;
  setTimeout(()=>{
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
    <h3>❌ Falta no currículo</h3><p>${missing.slice(0,30).map(w=>`<span class="chip miss">${esc(w)}</span>`).join("")||"Tudo certo, nada faltando."}</p>`;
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
    out.innerHTML=`
      <h3>✨ Novo currículo pra vaga</h3>
      <p class="micro">Currículo completo, gerado só com o que já está no seu currículo. Nada foi inventado, leia antes de baixar.</p>
      <div class="result ${newMatch.score>=80?"ok":"warn"}">Match antes: ${score}% / Match com o currículo adaptado: ${newMatch.score}%</div>
      ${newMatch.missing.length?`<p><b>Ainda faltam:</b> ${newMatch.missing.slice(0,20).map(esc).join(", ")}</p><p class="note">Só inclua se você realmente tiver essa experiência/ferramenta, não invente.</p>`:`<p><b>Nenhuma palavra da vaga faltando.</b></p>`}
      <div id="adaptCvBox"></div>
      <h3>✅ Palavras pra manter em destaque</h3><p>${found.slice(0,30).map(w=>`<span class="chip">${esc(w)}</span>`).join("")||"Nenhuma."}</p>
      <h3>⚠️ Palavras que faltam</h3><p>${missing.slice(0,30).map(w=>`<span class="chip miss">${esc(w)}</span>`).join("")||"Nenhuma."}</p>
      <p class="note">Só inclua se você realmente tiver essa experiência/ferramenta, não invente.</p>`;
    $("#adaptCvBox").innerHTML=cvDownloadBoxHTML("adapt");
    wireCvDownload("adapt", adaptedCV, name);
  };
  $("#btnDownloadMatch").onclick=()=>{
    // Abre a caixa de download com seletor de modelo (8 modelos),
    // prévia e os botões de PDF e .doc. O .doc é o
    // mesmo de antes: buildCurriculoDoc + slugifyName.
    // Ordem do nome: 1) campo digitado, 2) primeira linha do curriculo
    // colado, quando parece nome de pessoa, 3) conta logada, 4) em branco.
    // Nunca inventa um nome, e nunca bloqueia o download por falta dele.
    const name=($("#cvName")?.value||"").trim()
      || extractNameFromCv(cv)
      || (localStorage.getItem("hiresetby_session")||"").trim();
    const jobTitle=job.split("\n")[0].trim().slice(0,80);
    const cvData={name, objective:jobTitle, summary:cv, found};
    const box=$("#cvDownloadBox");
    box.innerHTML=cvDownloadBoxHTML("match");
    wireCvDownload("match", cvData, name);
    box.scrollIntoView({behavior:"smooth", block:"nearest"});
    showToast("Currículo pronto para baixar.");
  };
  setLoading(btn,false);
  showToast(`Análise pronta: ${score}% de match.`);
  try{ localStorage.setItem("hiresetby_last_match", JSON.stringify({score, date:new Date().toISOString()})); }catch{}
  },600);
});
function download(text,name){
  const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([text],{type:"text/plain"})); a.download=name; a.click(); URL.revokeObjectURL(a.href);
}
// Nome do arquivo a partir do nome da pessoa, sem espacos nem acentos.
// Ex.: "Maria Silva" -> "Curriculo-Maria-Silva.doc"
function slugifyName(name){
  const s=(name||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9]+/g,"-").replace(/^-+|-+$/g,"");
  return s?`Curriculo-${s}.doc`:"Curriculo.doc";
}
// Extrai o nome da primeira linha do curriculo colado, quando ela parece
// um nome de pessoa: 2 a 5 palavras capitalizadas, sem numeros e sem
// palavras de cargo ou de secao. Ex.: "Maria Silva".
function extractNameFromCv(cv){
  const first=((cv||"").split("\n").map(l=>l.trim()).find(l=>l)||"").replace(/[|•\-–—]+.*$/,"").trim();
  const words=first.split(/\s+/).filter(Boolean);
  // 2 a 5 palavras. Conectores minusculos ("dos", "das", "do", "da", "de")
  // contam como parte do nome, nao como palavra de cargo.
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
    || (cvSentences(cv).find(s=>/ciência da computação|ciencia da computacao|graduação|graduacao/i.test(s))||"");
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

// ---- Modelos de currículo (8 modelos) + PDF ----
// Os 8 modelos mudam só cores, fontes e layout da prévia imprimível.
// O conteúdo é sempre o mesmo objeto de CV real (nome, contato,
// objetivo, resumo, competências, experiência, projetos, formação,
// cursos, idiomas). Nada é inventado aqui. O site continua dark premium;
// o modelo só vale dentro da prévia do currículo.
// PDF = impressão do navegador (window.print) com a folha de estilo de
// impressão em styles.css, que mostra só a prévia marcada com
// .cv-printing. O .doc continua existindo, com buildCurriculoDoc e
// slugifyName, sem "currículo adaptado" no título ou no arquivo.
const CV_TEMPLATES=[
  {id:"classico",label:"Clássico",desc:"serifado e tradicional, para qualquer vaga"},
  {id:"moderno",label:"Moderno",desc:"com cor e destaque, para tecnologia e startups"},
  {id:"compacto",label:"Compacto",desc:"menor, cabe em menos páginas"},
  {id:"harvard",label:"Harvard",desc:"limpo e centrado, padrão de carreira universitária e corporativo"},
  {id:"ats",label:"ATS Simples",desc:"o mais seguro para passar no filtro do ATS"},
  {id:"elegante",label:"Elegante",desc:"serifado e refinado, para administrativo e atendimento"},
  {id:"executivo",label:"Executivo",desc:"nome forte e resumo em destaque, para cargos de liderança"},
  {id:"criativo",label:"Criativo Leve",desc:"toque de cor discreto, para marketing e design, sem quebrar o ATS"},
];
// Mesmas seções do buildCurriculoDoc, em HTML pra prévia na tela.
function cvPreviewHTML(d){
  const lines=(s)=>(s||"").split("\n").map(l=>`<p>${esc(l)||"&nbsp;"}</p>`).join("");
  const section=(label,val)=>val?`<section><h2>${esc(label)}</h2>${lines(val)}</section>`:"";
  const skills=[...(d.skills||[]),...(d.found||[])].filter((v,i,a)=>v&&a.indexOf(v)===i);
  return (d.name?`<h1>${esc(d.name)}</h1>`:"")
    + (d.contact?`<p class="cv-contact">${esc(d.contact)}</p>`:"")
    + section("Objetivo",d.objective)
    + section("Resumo",d.summary)
    + (skills.length?`<section><h2>Competências técnicas</h2><p>${skills.map(w=>esc(w)).join(", ")}</p></section>`:"")
    + section("Experiência",d.experience)
    + section("Projetos",d.projects)
    + section("Formação",d.education)
    + section("Cursos e certificações",d.courses)
    + section("Idiomas",d.languages);
}
// Caixa de download com seletor de modelo + prévia + PDF + .doc.
// prefixo (p) diferencia as 3 instâncias: "match", "adapt" e "bot".
function cvDownloadBoxHTML(p){
  return `<h3>📄 Escolha o modelo do currículo</h3>
  <label for="${p}Template">Modelo</label>
  <select id="${p}Template">
    ${CV_TEMPLATES.map(t=>`<option value="${t.id}">${t.label}, ${t.desc}</option>`).join("")}
  </select>
  <div id="${p}Preview" class="cv-preview tpl-classico" style="margin-top:14px"></div>
  <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap">
    <button class="btn" id="${p}DownloadPdf">⬇️ Baixar PDF</button>
    <button class="btn ghost" id="${p}DownloadDoc">⬇️ Baixar .doc</button>
  </div>
  <p class="micro">O PDF é gerado pela impressão do navegador: na janela de impressão, escolha "Salvar como PDF".</p>`;
}
function wireCvDownload(p, cvData, name){
  const preview=document.getElementById(p+"Preview");
  const sel=document.getElementById(p+"Template");
  const render=()=>{ preview.innerHTML=cvPreviewHTML(cvData); preview.className="cv-preview tpl-"+sel.value; };
  sel.addEventListener("change", render);
  render();
  document.getElementById(p+"DownloadPdf").onclick=()=>{
    preview.classList.add("cv-printing");
    showToast("Janela de impressão aberta. Escolha Salvar como PDF.");
    window.print();
  };
  document.getElementById(p+"DownloadDoc").onclick=()=>{
    downloadDoc(buildCurriculoDoc(cvData), slugifyName(name));
    showToast("Currículo baixado em .doc.");
  };
}
// Tira a marca .cv-printing depois da impressão, pra próxima vez.
if(typeof window!=="undefined"){
  window.addEventListener("afterprint", ()=>{
    document.querySelectorAll(".cv-preview.cv-printing").forEach(el=>el.classList.remove("cv-printing"));
  });
  window.CV_TEMPLATES=CV_TEMPLATES;
  window.cvPreviewHTML=cvPreviewHTML;
  window.cvDownloadBoxHTML=cvDownloadBoxHTML;
  window.wireCvDownload=wireCvDownload;
}

// ---- Assistente guiado ----
const QUESTIONS=[
 {key:"nome",q:"Qual seu nome completo?",ph:"Ex.: Maria Silva"},
 {key:"cargo",q:"Qual cargo você quer?",ph:"Ex.: Analista de Dados Júnior"},
 {key:"experiencia",q:"Qual sua experiência mais forte pra essa vaga?",ph:"Conte em 1 ou 2 frases, com resultado se tiver."},
 {key:"habilidades",q:"Quais habilidades você já tem que a vaga pede?",ph:"Ex.: SQL, Python, Power BI, atendimento"},
 {key:"resultado",q:"Qual resultado você já entregou?",ph:"Ex.: aumento de vendas em 20%, painel em Power BI"},
 {key:"formacao",q:"Qual sua formação?",ph:"Ex.: Graduação em andamento em Ciência da Computação"},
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
      if(!job||!answers.cargo){ $("#botResult").innerHTML=`<div class="note error">Falta algo: cole a descrição da vaga e confirme o cargo. Sem a vaga, o resumo fica genérico.</div>`; return; }
      const genBtn=$("#botGenerate"); setLoading(genBtn,true,"Gerando resumo...");
      setTimeout(()=>{
      const {score,missing}=matchScore(Object.values(answers).join(" "),job);
      const {found}=matchScore(Object.values(answers).join(" "),job);
      // evita "com experiência em Na Empresa X": tira o "na/no/em" inicial
      // que a pessoa ja escreveu, e comeca a frase com maiuscula.
      let exp=(answers.experiencia||"").trim().replace(/^(na|no|em|nos|nas|de|do|da)\s+/i,"");
      exp=exp?exp.charAt(0).toUpperCase()+exp.slice(1):"Não informado";
      const resumo=`${answers.cargo} com experiência em ${exp}\nHabilidades: ${answers.habilidades||"Não informado"}\nResultado: ${answers.resultado||"Não informado"}\nFormação: ${answers.formacao||"Não informado"}`;
      $("#botResult").innerHTML=`<h3>📝 Resumo adaptado pra copiar</h3><textarea readonly style="min-height:140px">${esc(resumo)}</textarea>
      <p><b>✅ Checklist ATS:</b> use as palavras exatas da vaga; evite tabelas, imagens e colunas; use títulos claros: Resumo, Experiência, Habilidades, Formação; coloque números e resultados; salve em PDF como Cargo_Nome.pdf.</p>
      <p><b>Match das suas respostas com a vaga: ${score}%</b></p>
      ${missing.length?`<p><b>Palavras que ainda faltam:</b> ${missing.slice(0,20).map(esc).join(", ")}</p>`:""}
      <button class="btn" id="botDownload">⬇️ Baixar resumo</button>
      <div id="botCvBox" style="margin-top:18px"></div>`;
      $("#botDownload").onclick=()=>{ download(resumo,"resumo-adaptado.txt"); showToast("Resumo baixado."); };
      setLoading(genBtn,false);
      showToast("Resumo adaptado gerado.");
      // Mesmo seletor de modelo + PDF + .doc do Verificador, com os
      // dados que a pessoa respondeu. Ordem do nome: 1) nome digitado
      // na primeira pergunta, 2) conta logada, 3) em branco.
      const name=(answers.nome||"").trim()||(localStorage.getItem("hiresetby_session")||"").trim();
      $("#botCvBox").innerHTML=cvDownloadBoxHTML("bot");
      wireCvDownload("bot", {
        name,
        objective:answers.cargo||"",
        summary:resumo,
        skills:answers.habilidades?[answers.habilidades]:[],
        experience:answers.experiencia||"",
        education:answers.formacao||"",
        found
      }, name);
    },600);
    };
    $("#botRestart").onclick=()=>{ step=0; Object.keys(answers).forEach(k=>delete answers[k]); $("#botResult").innerHTML=""; renderStep(); };
  }
}
if($("#botBox")) renderStep();

// ---- Vagas com Match ----
$("#btnRank")?.addEventListener("click", ()=>{
  const cv=$("#rankCv").value.trim();
  const out=$("#rankResult");
  const btn=$("#btnRank");
  // Uma vaga por campo: Vaga 1 obrigatoria, Vaga 2 e Vaga 3 opcionais.
  // Campos vazios sao ignorados, sem nenhum separador.
  const vagas=["#rankJob1","#rankJob2","#rankJob3"]
    .map(s=>document.querySelector(s)?.value.trim()||"").filter(Boolean);
  if(!cv||!vagas.length){ out.innerHTML=`<div class="note error">Falta algo: cole o currículo e preencha pelo menos a Vaga 1. Sem o currículo, não dá para calcular o match.</div>`; return; }
  setLoading(btn,true,"Ranqueando...");
  out.innerHTML=`<div class="note">Ranqueando as vagas pelo match com o seu currículo...</div>`;
  setTimeout(()=>{
  const res=vagas.map(v=>({...matchScore(cv,v),title:v.slice(0,80)})).sort((a,b)=>b.score-a.score);
  out.innerHTML=res.map(r=>`<div class="card"><b>${esc(r.title)}...</b><div class="result">${r.score}% de match</div><div class="bar"><i style="width:${r.score}%"></i></div><p>Combina: ${r.found.slice(0,15).map(esc).join(", ")||"Nenhuma"}</p><p>Falta: ${r.missing.slice(0,15).map(esc).join(", ")||"Nenhuma"}</p></div>`).join("");
  setLoading(btn,false);
  showToast(`${res.length} ${res.length===1?"vaga ranqueada":"vagas ranqueadas"} por match.`);
  },600);
});

// ---- Buscar vagas reais (APIs públicas gratuitas, sem chave) ----
// As DUAS fontes são consultadas em paralelo e os resultados são
// juntados, sem duplicar pela URL, e ordenados por match. A Remotive
// é remota por natureza e tende a trazer vagas júnior/remotas; a
// Arbeitnow, sozinha, trazia quase só vagas sênior europeias.
// Fonte 1: Arbeitnow — GET https://www.arbeitnow.com/api/job-board-api
//   Resposta ao vivo (08/12/2026, curl): HTTP 200, Access-Control-Allow-Origin: *,
//   {"data":[{slug, company_name, title, description (HTML), remote ("True"/"False"),
//   url, tags (string "[...]"), job_types (string "[...]"), location, created_at (unix s)}],
//   "links":..., "meta":...} — 300 vagas, sem parâmetro de busca: o filtro é no cliente.
// Fallback: Remotive — GET https://remotive.com/api/remote-jobs?limit=100
//   Resposta ao vivo (08/12/2026, curl): HTTP 200, Access-Control-Allow-Origin: *,
//   {"job-count":N, "jobs":[{id, url, title, company_name, category, tags (string "[...]"),
//   job_type, publication_date (ISO), candidate_required_location, salary, description (HTML)}]}
//   O parâmetro ?search= da Remotive não filtrou de forma confiável no teste
//   (search=python devolveu as mesmas vagas do topo), então o filtro também é no cliente.
//   Termos da Remotive: linkar de volta para a URL da vaga e citar a Remotive como
//   fonte; não pedir os dados com frequência (máx. ~4x/dia recomendado).
// NENHUMA vaga é inventada: se as duas APIs falharem, mostra erro; se voltarem
// sem nada que bata com as palavras digitadas, diz isso — nunca mostra vaga falsa.
const REAL_JOBS_API={
  arbeitnow:"https://www.arbeitnow.com/api/job-board-api",
  remotive:"https://remotive.com/api/remote-jobs?limit=100"
};
const REAL_JOBS_MAX=20;      // vagas mostradas por busca
const REAL_JOBS_TIMEOUT_MS=20000;
// Tira as tags HTML da descrição da API, sem executar nada dela.
function stripHtml(html){
  const d=document.createElement("div"); d.innerHTML=html||"";
  return (d.textContent||"").replace(/\s+/g," ").trim();
}
// Normaliza uma vaga da Arbeitnow para o formato interno.
function parseArbeitnowJob(j){
  const ts=Number(j.created_at);
  const date=ts?new Date(ts*1000).toISOString().slice(0,10):"";
  return {
    title:j.title||"Vaga sem título",
    company:j.company_name||"Empresa não informada",
    location:[j.location, j.remote==="True"?"Remoto":""].filter(Boolean).join(" • ")||"Não informada",
    url:j.url||"",
    description:stripHtml(j.description||""),
    date, source:"Arbeitnow"
  };
}
// Normaliza uma vaga da Remotive para o formato interno.
function parseRemotiveJob(j){
  return {
    title:j.title||"Vaga sem título",
    company:j.company_name||"Empresa não informada",
    location:j.candidate_required_location||"Não informada",
    url:j.url||"",
    description:stripHtml(j.description||""),
    date:(j.publication_date||"").slice(0,10),
    source:"Remotive"
  };
}
// Palavras digitadas (separadas por vírgula) -> lista normalizada.
// "analista de dados junior, python" -> ["analista de dados junior","python"]
function parseSearchKeywords(raw){
  return (raw||"").split(",").map(s=>normText(s).trim()).filter(Boolean);
}
// A vaga bate com a busca se ALGUMA palavra/frase digitada aparecer no
// título, na empresa, na localização ou na descrição (sem acento, minúsculo).
function jobMatchesKeywords(job, kws){
  if(!kws.length) return false;
  const hay=normText([job.title,job.company,job.location,job.description].join(" "));
  return kws.some(k=>hay.includes(k));
}
async function fetchJsonWithTimeout(url, ms){
  const ctrl=new AbortController(); const t=setTimeout(()=>ctrl.abort(),ms);
  try{
    const res=await fetch(url,{signal:ctrl.signal});
    if(!res.ok) throw new Error("HTTP "+res.status);
    return await res.json();
  } finally { clearTimeout(t); }
}
// ---- Nível da vaga (para relevância júnior/remoto) ----
// Título júnior/entrada: júnior, jr, entry, intern, estágio, trainee.
// Título sênior: senior, sr., lead, principal, staff.
// Remoto: Arbeitnow remote="True", localização com remote/remoto/worldwide,
// ou qualquer vaga da Remotive (o portal só lista vagas remotas).
function jobLevel(title){
  const t=normText(title||"");
  const senior=/(^|[^a-z])senior([^a-z]|$)|(^|[^a-z])sr([^a-z]|$)|lead|principal|staff|manager|director|head of|architect/.test(t);
  const junior=/junior|jr\.?|entry|intern|estagio|trainee/.test(t);
  return {senior, junior};
}
function jobIsRemote(j){
  if(j.source==="Remotive") return true;
  const hay=normText([j.location,j.title,j.description].join(" "));
  return /remote|remoto|worldwide/.test(hay);
}
// Match final da vaga real: match de palavras (título + 500 primeiros
// caracteres da descrição) com a mesma lógica do verificador, mais um
// bônus honesto e visível: +15 júnior/entrada, +10 remoto, -20 sênior.
// A penalidade sênior só vale quando o usuário NÃO pediu para ver vagas
// sênior: com a caixa marcada, a vaga sênior compete só pelo match base,
// senão ela ficaria sempre em 0% e a caixa não mudaria nada na lista.
// O bônus/penalidade aparece no rótulo, nunca é escondido no número.
function scoreRealJob(job, cv, opts){
  const base=cv?matchScore(cv,job.title+" "+job.description.slice(0,500)):null;
  const baseScore=base?base.score:0;
  const {senior,junior}=jobLevel(job.title);
  const remote=jobIsRemote(job);
  let boost=0; const parts=[];
  if(junior){ boost+=15; parts.push("+15 júnior"); }
  if(remote){ boost+=10; parts.push("+10 remoto"); }
  if(senior && !(opts&&opts.showSenior)){ boost-=20; parts.push("-20 sênior"); }
  const final=Math.min(100,Math.max(0,baseScore+boost));
  return {base, baseScore, boost, parts, final, senior, junior, remote};
}
// Checkbox "Mostrar vagas sênior também", criado aqui (só app.js muda):
// por padrão as vagas sênior ficam fora da lista.
(function addSeniorCheckbox(){
  const btn=document.getElementById("btnRealJobs");
  if(!btn||document.getElementById("showSeniorJobs")) return;
  const label=document.createElement("label");
  label.style.cssText="display:flex;gap:8px;align-items:center;margin-top:10px;font-size:14px;cursor:pointer";
  label.innerHTML=`<input type="checkbox" id="showSeniorJobs" style="width:auto"> Mostrar vagas sênior também`;
  btn.insertAdjacentElement("afterend",label);
})();
// Busca vagas reais: Arbeitnow E Remotive em paralelo, junta tudo,
// remove duplicadas pela URL e devolve {jobs, tried}.
// NENHUMA vaga é inventada: se as duas APIs falharem, lança erro;
// se voltarem sem nada que bata com as palavras, devolve lista vazia.
async function fetchRealJobs(kws){
  const tried=[];
  const results=await Promise.allSettled([
    fetchJsonWithTimeout(REAL_JOBS_API.arbeitnow,REAL_JOBS_TIMEOUT_MS),
    fetchJsonWithTimeout(REAL_JOBS_API.remotive,REAL_JOBS_TIMEOUT_MS)
  ]);
  const merged=[]; const seen=new Set();
  const pushAll=(list)=>{
    list.forEach(j=>{
      const key=(j.url||"").trim().toLowerCase();
      if(key){ if(seen.has(key)) return; seen.add(key); }
      merged.push(j);
    });
  };
  if(results[0].status==="fulfilled"){
    const data=results[0].value;
    const all=Array.isArray(data?.data)?data.data.map(parseArbeitnowJob):[];
    tried.push({source:"Arbeitnow",total:all.length,matched:all.filter(j=>jobMatchesKeywords(j,kws)).length});
    pushAll(all.filter(j=>jobMatchesKeywords(j,kws)));
  }else{
    const e=results[0].reason;
    tried.push({source:"Arbeitnow",error:e?.name==="AbortError"?"tempo esgotado":(e?.message||"falha de rede")});
  }
  if(results[1].status==="fulfilled"){
    const data=results[1].value;
    const all=Array.isArray(data?.jobs)?data.jobs.map(parseRemotiveJob):[];
    tried.push({source:"Remotive",total:all.length,matched:all.filter(j=>jobMatchesKeywords(j,kws)).length});
    pushAll(all.filter(j=>jobMatchesKeywords(j,kws)));
  }else{
    const e=results[1].reason;
    tried.push({source:"Remotive",error:e?.name==="AbortError"?"tempo esgotado":(e?.message||"falha de rede")});
  }
  const errors=tried.filter(t=>t.error);
  if(errors.length===tried.length && tried.length){
    throw new Error(errors.map(t=>`${t.source}: ${t.error}`).join(" | "));
  }
  return {jobs:merged, tried};
}
function renderRealJobs(jobs, cv, sourceLabel, searchedAt){
  const out=$("#realJobsResult");
  const showSenior=document.getElementById("showSeniorJobs")?.checked||false;
  const head=`<p class="micro">Fontes: ${esc(sourceLabel)} • Busca feita em ${esc(searchedAt)} • As vagas são reais e o link leva ao anúncio original. Vagas da Remotive são citadas como fonte, conforme os termos do portal.</p>`;
  if(!jobs.length){
    out.innerHTML=head+`<div class="note">Nenhuma vaga real encontrada para essas palavras nas fontes consultadas (${esc(sourceLabel)}). Tente outras palavras, como "data", "python", "social media" ou "suporte". Nenhuma vaga foi inventada.</div>`;
    return;
  }
  // Match com bônus júnior/remoto e penalidade sênior; por padrão as
  // vagas sênior ficam fora, a menos que o usuário marque a caixa.
  const scored=jobs.map(j=>({j,s:scoreRealJob(j,cv,{showSenior})}))
    .filter(({s})=>showSenior||!s.senior);
  if(!scored.length){
    out.innerHTML=head+`<div class="note">As vagas encontradas para essas palavras são de nível sênior e foram ocultadas. Marque "Mostrar vagas sênior também" para vê-las, ou tente outras palavras.</div>`;
    return;
  }
  scored.sort((a,b)=>b.s.final-a.s.final);
  const top=scored.slice(0,REAL_JOBS_MAX);
  const cards=top.map(({j,s})=>{
    const m=s.base;
    const boostLabel=s.parts.length?` <span class="micro">(base ${s.baseScore}% ${s.parts.join(" ")}, bônus júnior/remoto aplicado)</span>`:"";
    const matchHtml=m
      ? `<div class="result">${s.final}% de match</div><div class="bar"><i style="width:${s.final}%"></i></div>${boostLabel}
         <p>Combina: ${m.found.slice(0,12).map(esc).join(", ")||"Nenhuma"}</p>
         <p>Falta: ${m.missing.slice(0,12).map(esc).join(", ")||"Nenhuma"}</p>`
      : `<p class="micro">Cole seu currículo acima para ver o match com essa vaga.</p>`;
    return `<div class="card" style="margin-bottom:12px">
      <b>${esc(j.title)}</b><br><small>${esc(j.company)} • ${esc(j.location)}${j.date?` • publicada em ${esc(j.date)}`:""} • Fonte: ${esc(j.source)}</small>
      ${matchHtml}
      <p class="micro">${esc(j.description.slice(0,220))}${j.description.length>220?"…":""}</p>
      ${j.url?`<a class="btn small" href="${esc(j.url)}" target="_blank" rel="noopener">Ver vaga original ↗</a>`:`<span class="micro">Sem link original informado pela fonte.</span>`}
    </div>`;
  }).join("");
  out.innerHTML=head+`<p class="micro">${top.length} vagas reais, ordenadas por match. ${showSenior?"Incluindo vagas sênior.":"Vagas sênior ocultadas."}</p>`+cards;
}
$("#btnRealJobs")?.addEventListener("click", async ()=>{
  const btn=$("#btnRealJobs"), out=$("#realJobsResult");
  const kws=parseSearchKeywords($("#realKeywords").value);
  const cv=($("#rankCv").value||"").trim();
  if(!kws.length){ out.innerHTML=`<div class="note">Digite o cargo ou as tecnologias que você procura, por exemplo: analista de dados júnior, python, sql.</div>`; return; }
  btn.disabled=true; btn.textContent="🔎 Buscando vagas reais...";
  out.innerHTML=`<div class="note">Buscando vagas reais em aberto... Isso pode levar alguns segundos.</div>`;
  try{
    const {jobs,tried}=await fetchRealJobs(kws);
    const source=tried.map(t=>t.source).join(" e ");
    renderRealJobs(jobs,cv,source,new Date().toLocaleString("pt-BR"));
    showToast(jobs.length?`${jobs.length} vagas reais encontradas.`:"Nenhuma vaga real encontrada para essas palavras.");
  }catch(e){
    out.innerHTML=`<div class="note">Não consegui buscar vagas reais agora (${esc(e.message||"falha de rede")}). Verifique sua conexão e tente de novo. Nenhuma vaga foi mostrada porque nenhuma fonte respondeu. Nada aqui foi inventado.</div>`;
  }finally{
    btn.disabled=false; btn.textContent="🌐 Buscar vagas reais";
  }
});
if(typeof window!=="undefined"){
  window.__realJobs={fetchRealJobs,parseArbeitnowJob,parseRemotiveJob,
    jobMatchesKeywords,parseSearchKeywords,stripHtml,renderRealJobs,
    scoreRealJob,jobLevel,jobIsRemote,
    REAL_JOBS_API,REAL_JOBS_MAX};
}

// ---- Kanban Organizador ----
// 6 etapas. Cartoes antigos (4 etapas) continuam funcionando: a
// migracao em normalizeCard mantem o status quando ele ainda existe
// e preenche os campos novos com "" — nenhum dado e perdido.
const COLS=["Sugestões","Preparação","Entrevista","Proposta","Oferta","Rejeitado"];
const COL_SLUG={"Sugestões":"sugestoes","Preparação":"preparacao","Entrevista":"entrevista","Proposta":"proposta","Oferta":"oferta","Rejeitado":"rejeitado"};
function normalizeCard(c){
  c=c||{};
  return {
    empresa:String(c.empresa||""),
    cargo:String(c.cargo||""),
    status:COLS.includes(c.status)?c.status:"Sugestões",
    notes:String(c.notes||""),
    appliedDate:String(c.appliedDate||""),
    interviewDate:String(c.interviewDate||""),
    link:String(c.link||"")
  };
}
function loadCards(){ try{ const raw=JSON.parse(localStorage.getItem("hiresetby_cards")||"[]"); return Array.isArray(raw)?raw.map(normalizeCard):[]; }catch{ return []; } }
function saveCards(c){ localStorage.setItem("hiresetby_cards",JSON.stringify(c.map(normalizeCard))); }
// Migra cartoes antigos (4 etapas, sem os campos novos) no primeiro
// carregamento: normaliza e grava de volta, sem perder nenhum dado.
(function migrateCards(){
  try{
    const raw=localStorage.getItem("hiresetby_cards");
    if(!raw) return;
    const parsed=JSON.parse(raw);
    if(!Array.isArray(parsed)) return;
    const norm=parsed.map(normalizeCard);
    if(JSON.stringify(parsed)!==JSON.stringify(norm)) saveCards(norm);
  }catch{}
})();
// "2026-12-08" -> "08/12/2026". Devolve o texto original se nao for data ISO.
function fmtDate(d){
  if(!d) return "";
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  return m?`${m[3]}/${m[2]}/${m[1]}`:d;
}
function isUrl(s){ return /^https?:\/\/\S+$/i.test((s||"").trim()); }
let editingIdx=-1;
function cardMeta(c){
  const parts=[];
  if(c.appliedDate) parts.push(`<span>📅 Candidatura: ${esc(fmtDate(c.appliedDate))}</span>`);
  if(c.interviewDate) parts.push(`<span>🎤 Entrevista: ${esc(fmtDate(c.interviewDate))}</span>`);
  if(c.notes) parts.push(`<span class="kan-notes">${esc(c.notes)}</span>`);
  if(c.link) parts.push(isUrl(c.link)
    ? `<a href="${esc(c.link)}" target="_blank" rel="noopener">📎 Ver CV/carta ↗</a>`
    : `<span class="kan-notes">📎 ${esc(c.link)}</span>`);
  return parts.length?`<div class="kan-meta">${parts.join("")}</div>`:"";
}
function cardEditForm(c,idx){
  return `<div class="kan-edit">
    <label>Empresa</label><input id="edEmpresa-${idx}" value="${esc(c.empresa)}">
    <label>Cargo</label><input id="edCargo-${idx}" value="${esc(c.cargo)}">
    <label>Etapa</label><select id="edStatus-${idx}">${COLS.map(s=>`<option${s===c.status?" selected":""}>${s}</option>`).join("")}</select>
    <label>Data da candidatura</label><input type="date" id="edApplied-${idx}" value="${esc(c.appliedDate)}">
    <label>Data da entrevista</label><input type="date" id="edInterview-${idx}" value="${esc(c.interviewDate)}">
    <label>Anotações</label><textarea id="edNotes-${idx}" rows="3" placeholder="Ex.: falar com o RH, enviar portfólio...">${esc(c.notes)}</textarea>
    <label>CV / carta usado (cole o link ou o texto)</label><textarea id="edLink-${idx}" rows="2" placeholder="Cole o link do CV/carta ou o texto usado">${esc(c.link)}</textarea>
    <div class="row"><button data-save="${idx}">💾 Salvar</button><button data-cancel="${idx}">Cancelar</button></div>
  </div>`;
}
function renderKanban(){
  const cards=loadCards();
  COLS.forEach((col,i)=>{
    const el=document.getElementById("kan-"+i); if(!el) return;
    el.classList.add("kan-"+COL_SLUG[col]);
    el.innerHTML=`<h3>${col} (${cards.filter(c=>c.status===col).length})</h3>`+cards.map((c,idx)=>{
      if(c.status!==col) return "";
      if(idx===editingIdx) return `<div class="kan-card">${cardEditForm(c,idx)}</div>`;
      const cur=COLS.indexOf(c.status);
      return `<div class="kan-card"><b>${esc(c.cargo)}</b><small>${esc(c.empresa)}</small>${cardMeta(c)}<div class="row">${cur>0?`<button data-move="${idx}|-1" title="Voltar etapa">←</button>`:""}${cur<COLS.length-1?`<button data-move="${idx}|1" title="Avançar etapa">→</button>`:""}<button data-edit="${idx}" title="Editar">✎</button><button data-del="${idx}" title="Excluir">✕</button></div></div>`;
    }).join("");
  });
  $$("[data-move]").forEach(b=>b.onclick=()=>{ const [idx,d]=b.dataset.move.split("|").map(Number); const cards=loadCards(); const cur=COLS.indexOf(cards[idx].status); const next=Math.min(COLS.length-1,Math.max(0,cur+d)); cards[idx].status=COLS[next]; saveCards(cards); renderKanban(); showToast(`Candidatura movida para ${COLS[next]}.`); });
  $$("[data-del]").forEach(b=>b.onclick=()=>{ const cards=loadCards(); cards.splice(Number(b.dataset.del),1); saveCards(cards); renderKanban(); showToast("Candidatura excluída."); });
  $$("[data-edit]").forEach(b=>b.onclick=()=>{ editingIdx=Number(b.dataset.edit); renderKanban(); });
  $$("[data-cancel]").forEach(b=>b.onclick=()=>{ editingIdx=-1; renderKanban(); });
  $$("[data-save]").forEach(b=>b.onclick=()=>{
    const idx=Number(b.dataset.save); const cards=loadCards();
    cards[idx]=normalizeCard({
      empresa:$("#edEmpresa-"+idx).value.trim(),
      cargo:$("#edCargo-"+idx).value.trim(),
      status:$("#edStatus-"+idx).value,
      appliedDate:$("#edApplied-"+idx).value,
      interviewDate:$("#edInterview-"+idx).value,
      notes:$("#edNotes-"+idx).value.trim(),
      link:$("#edLink-"+idx).value.trim()
    });
    editingIdx=-1; saveCards(cards); renderKanban(); showToast("Candidatura atualizada.");
  });
}
$("#btnAddCard")?.addEventListener("click", ()=>{
  const empresa=$("#kanEmpresa").value.trim(), cargo=$("#kanCargo").value.trim(), status=$("#kanStatus").value;
  if(!empresa||!cargo){ showToast("Preencha empresa e cargo para adicionar."); return; }
  const cards=loadCards();
  cards.push(normalizeCard({empresa,cargo,status,
    appliedDate:$("#kanApplied")?.value||"",
    interviewDate:$("#kanInterview")?.value||"",
    notes:$("#kanNotes")?.value.trim()||"",
    link:$("#kanLink")?.value.trim()||""}));
  saveCards(cards);
  ["#kanEmpresa","#kanCargo","#kanNotes","#kanLink"].forEach(s=>{ const el=$(s); if(el) el.value=""; });
  ["#kanApplied","#kanInterview"].forEach(s=>{ const el=$(s); if(el) el.value=""; });
  renderKanban(); showToast("Candidatura adicionada ao organizador.");
});
$("#btnClearKan")?.addEventListener("click", ()=>{ saveCards([]); renderKanban(); showToast("Organizador limpo."); });
if(typeof window!=="undefined"){ window.loadCards=loadCards; window.saveCards=saveCards; window.normalizeCard=normalizeCard; window.renderKanban=renderKanban; }

// ---- Simulado de entrevista (só com fatos digitados pela pessoa) ----
// Gera 5 perguntas a partir do currículo e da vaga que a pessoa colou
// (ou da experiência/cargo digitados na Carta). Cada pergunta cita um
// item REAL encontrado no texto: habilidade, empresa, formação, projeto
// ou cargo. Nada é inventado: se um item não está no texto digitado,
// ele nunca aparece numa pergunta.
// Catálogo: [rótulo exibido, tipo, padrões a procurar no texto normalizado]
const MOCK_EVIDENCE=[
  // habilidades
  ["SQL","skill",[/\bsql\b/]],["Python","skill",[/\bpython\b/]],
  ["Power BI","skill",[/power_bi/,/\bpowerbi\b/]],["Excel","skill",[/\bexcel\b/]],
  ["Pandas","skill",[/\bpandas\b/]],["NumPy","skill",[/\bnumpy\b/]],
  ["XGBoost","skill",[/\bxgboost\b/]],["SHAP","skill",[/\bshap\b/]],
  ["Streamlit","skill",[/\bstreamlit\b/]],["Plotly","skill",[/\bplotly\b/]],
  ["AWS","skill",[/\baws\b/,/amazon web services/]],
  ["Machine Learning","skill",[/machine_learning/]],
  ["HTML","skill",[/\bhtml\b/]],["CSS","skill",[/\bcss\b/]],
  ["JavaScript","skill",[/\bjavascript\b/]],["TypeScript","skill",[/\btypescript\b/]],
  ["Java","skill",[/\bjava\b/]],["Git","skill",[/\bgit\b/]],
  ["GitHub","skill",[/\bgithub\b/]],["Figma","skill",[/\bfigma\b/]],
  ["Canva","skill",[/\bcanva\b/]],["Photoshop","skill",[/\bphotoshop\b/]],
  ["Illustrator","skill",[/\b illustrator\b/,/\billustrator\b/]],
  ["CapCut","skill",[/\bcapcut\b/]],["Instagram","skill",[/\binstagram\b/]],
  ["TikTok","skill",[/\btiktok\b/]],["Google Analytics","skill",[/google analytics/]],
  ["Looker","skill",[/\blooker\b/]],["Tableau","skill",[/\btableau\b/]],
  ["DAX","skill",[/\bdax\b/]],["ETL","skill",[/\betl\b/]],
  // empresas (só as que estão no texto digitado; o nome da empresa
  // também pode vir do campo "Empresa" do formulário da Carta)
  ["Empresa Exemplo","company",[/\bempresa exemplo\b/]],
  // formação
  ["Ciência da Computação","education",[/ciencia da computacao/]],
  ["AWS re/Start","education",[/re\/start/,/aws re/]],
  ["Marketing Digital","education",[/marketing digital/]],
  ["USP","education",[/\busp\b/]],["Insper","education",[/\binsper\b/]],
  ["FGV","education",[/\bfgv\b/]],["IFRS","education",[/\bifrs\b/]],
  // projetos (só os descritos no texto digitado, com nomes genéricos)
  ["Projeto de Dados","project",[/projeto de dados/]],
  ["Projeto Pessoal","project",[/projeto pessoal/]],
  // cargos / funções
  ["Analista de Dados","role",[/analista de dados/]],
  ["Social Media","role",[/social media/]],
  ["Suporte ao Cliente","role",[/suporte ao cliente/]],
  ["Assistente Administrativo","role",[/assistente administrativo/]],
];
function detectInterviewEvidence(source){
  const norm=normText(source||"");
  const found=[];
  MOCK_EVIDENCE.forEach(([label,kind,patterns])=>{
    if(found.some(f=>f.label===label)) return;
    const hit=patterns.some(re=>re.test(norm));
    if(hit) found.push({label,kind});
  });
  return found;
}
function mockQuestionFor(ev, ctx){
  const L=ev.label, cargo=ctx.cargo||"essa vaga";
  if(ev.kind==="skill") return {
    q:`Conte sobre sua experiência com ${L}: em que situação você usou ${L} e qual foi o resultado?`,
    tip:`Responda com situação, o que você fez e o resultado. Cite um exemplo real com ${L}, com números se tiver.`};
  if(ev.kind==="company") return {
    q:`No seu trabalho na ${L}, qual foi sua principal responsabilidade e o que você aprendeu lá?`,
    tip:`Fale de uma tarefa real que você fazia na ${L} e de algo concreto que aprendeu ou entregou.`};
  if(ev.kind==="education") return {
    q:`Como o que você aprendeu em ${L} ajuda você na vaga de ${cargo}?`,
    tip:`Ligue um conteúdo real de ${L} a uma tarefa da vaga. Não fale de matérias que você não cursou.`};
  if(ev.kind==="project") return {
    q:`Conte sobre o projeto ${L}: qual problema ele resolve e qual foi o seu papel nele?`,
    tip:`Explique o problema, o que você fez de concreto e o resultado. Se não lembrar um detalhe, diga o que lembra, sem inventar.`};
  return {
    q:`O que você já fez como ${L} que mostra que você está pronto(a) para essa vaga?`,
    tip:`Cite uma situação real como ${L}, com o que você fez e o resultado que entregou.`};
}
// Monta as 5 perguntas. Ordem: habilidades, depois empresa, formação,
// projeto e cargo — sempre citando algo do texto digitado. Se faltar
// evidência no catálogo, completa com perguntas que citam a experiência
// digitada ou o cargo/empresa digitados, nunca com item inventado.
function buildMockInterview(input){
  const ctx={cv:input.cv||"",job:input.job||"",exp:input.exp||"",
    cargo:(input.cargo||"").trim(),empresa:(input.empresa||"").trim()};
  const source=[ctx.cv,ctx.job,ctx.exp,ctx.cargo,ctx.empresa].join("\n");
  const evidence=detectInterviewEvidence(source);
  const byKind=k=>evidence.filter(e=>e.kind===k);
  // Até 3 habilidades, depois 1 empresa, 1 formação, 1 projeto e 1
  // cargo, e só então o restante: assim o simulado cobre habilidades
  // E experiência/formação, em vez de 5 itens do mesmo tipo.
  const picked=[...byKind("skill").slice(0,3),...byKind("company").slice(0,1),
    ...byKind("education").slice(0,1),...byKind("project").slice(0,1),
    ...byKind("role").slice(0,1)];
  const seen=new Set(picked.map(e=>e.label));
  const ordered=[...picked,...evidence.filter(e=>!seen.has(e.label))];
  const questions=ordered.slice(0,5).map(ev=>({...mockQuestionFor(ev,ctx),evidence:ev.label}));
  // Completar até 5, sempre com algo digitado pela pessoa.
  const expSnippet=(ctx.exp||"").split(/(?<=[.!])\s+/)[0]?.trim().slice(0,140)||"";
  if(questions.length<5 && expSnippet){
    questions.push({q:`Você mencionou: "${expSnippet}". Pode detalhar essa experiência com um exemplo real?`,
      tip:`Detalhe o exemplo que você mesma citou: o que você fez, como fez e qual foi o resultado.`,evidence:"sua experiência"});
  }
  if(questions.length<5 && ctx.cargo){
    const where=ctx.empresa?` na ${ctx.empresa}`:"";
    questions.push({q:`Por que você quer a vaga de ${ctx.cargo}${where} e o que pode entregar nos primeiros 90 dias?`,
      tip:`Ligue sua resposta a algo real do seu currículo e a uma necessidade da vaga. Seja específica, sem prometer o que não faz.`,evidence:ctx.cargo});
  }
  if(questions.length<5 && ctx.cargo){
    questions.push({q:`Conte sua trajetória até chegar a ${ctx.cargo}: o que você já fez que se conecta com essa vaga?`,
      tip:`Faça um resumo curto da sua trajetória real, terminando no que te preparou para ${ctx.cargo}.`,evidence:ctx.cargo});
  }
  if(questions.length<5 && (ctx.cv||ctx.job)){
    questions.push({q:`Olhando para o currículo e a vaga que você colou, qual é o seu ponto mais forte para essa vaga e por quê?`,
      tip:`Escolha um ponto que está de fato no seu currículo e mostre como ele ajuda na vaga.`,evidence:"seu currículo e a vaga"});
  }
  return questions.slice(0,5);
}
if(typeof window!=="undefined"){ window.detectInterviewEvidence=detectInterviewEvidence; window.buildMockInterview=buildMockInterview; }

// Respostas salvas no navegador, por pergunta (a pergunta é a chave).
const MOCK_KEY="hiresetby_mock_answers";
function loadMockAnswers(){ try{ return JSON.parse(localStorage.getItem(MOCK_KEY)||"{}"); }catch{ return {}; } }
function saveMockAnswer(q,a){
  const all=loadMockAnswers();
  if(a.trim()) all[q]=a; else delete all[q];
  try{ localStorage.setItem(MOCK_KEY,JSON.stringify(all)); }catch{}
  return all;
}
function renderMockInterview(questions){
  const box=$("#mockResult"); if(!box) return;
  const saved=loadMockAnswers();
  const answered=questions.filter(q=>(saved[q.q]||"").trim()).length;
  box.innerHTML=`<h3 style="margin-top:20px">🎤 Simulado de entrevista</h3>
    <p class="micro">5 perguntas geradas só com o que você digitou: habilidades, empresas, formação e projetos reais. Responda digitando abaixo. Sua resposta é salva neste navegador.</p>
    <p><span class="mock-count" id="mockCount">${answered} de ${questions.length} respondidas</span> <span class="mock-saved" id="mockSaved"></span></p>
    ${questions.map((item,i)=>`<div class="mock-q">
      <div class="mock-evidence">Pergunta ${i+1} • sobre ${esc(item.evidence)}</div>
      <h4><span class="mock-num">${i+1}</span>${esc(item.q)}</h4>
      <textarea class="mock-answer" data-q="${esc(item.q)}" placeholder="Digite sua resposta aqui...">${esc(saved[item.q]||"")}</textarea>
      <div class="mock-tip"><b>💡 Dica:</b> ${esc(item.tip)}</div>
    </div>`).join("")}
    <button class="btn ghost" id="btnCopyMock">📋 Copiar perguntas e respostas</button>`;
  const update=()=>{
    const all=loadMockAnswers();
    const n=questions.filter(q=>(all[q.q]||"").trim()).length;
    const c=$("#mockCount"); if(c) c.textContent=`${n} de ${questions.length} respondidas`;
  };
  $$(".mock-answer").forEach(ta=>ta.addEventListener("input",()=>{
    saveMockAnswer(ta.dataset.q,ta.value);
    const s=$("#mockSaved"); if(s) s.textContent="✓ Resposta salva";
    update();
  }));
  $("#btnCopyMock").onclick=async ()=>{
    const all=loadMockAnswers();
    const text=questions.map((item,i)=>`${i+1}. ${item.q}\nResposta: ${all[item.q]||"(sem resposta)"}`).join("\n\n");
    try{ await navigator.clipboard.writeText(text); $("#btnCopyMock").textContent="✓ Copiado!"; showToast("Perguntas e respostas copiadas."); }
    catch{ download(text,"simulado-entrevista.txt"); }
  };
}
function mockSourceFromForm(){
  return {cv:$("#letterCv")?.value||"",job:$("#letterJob")?.value||"",
    exp:$("#letterExp")?.value||"",cargo:$("#letterCargo")?.value||"",
    empresa:$("#letterEmpresa")?.value||""};
}
$("#btnMock")?.addEventListener("click", ()=>{
  const src=mockSourceFromForm();
  if(![src.cv,src.job,src.exp,src.cargo].join("").trim()){
    $("#mockResult").innerHTML=`<div class="note error">Falta algo: cole seu currículo ou a vaga, ou preencha cargo e experiência. Sem isso, não dá para gerar perguntas sobre você.</div>`;
    return;
  }
  const btn=$("#btnMock"); setLoading(btn,true,"Gerando simulado...");
  setTimeout(()=>{ renderMockInterview(buildMockInterview(src)); setLoading(btn,false); showToast("Simulado de entrevista gerado: 5 perguntas."); },600);
});

// ---- Carta e Entrevista ----
$("#btnLetter")?.addEventListener("click", ()=>{
  const nome=$("#letterNome").value.trim(), cargo=$("#letterCargo").value.trim(), empresa=$("#letterEmpresa").value.trim(), exp=$("#letterExp").value.trim();
  const out=$("#letterResult");
  if(!nome||!cargo){ out.innerHTML=`<div class="note error">Falta algo: preencha seu nome e o cargo da vaga para gerar a carta.</div>`; return; }
  const btn=$("#btnLetter"); setLoading(btn,true,"Gerando carta...");
  setTimeout(()=>{
  const carta=`Olá, equipe ${empresa}!\n\nMeu nome é ${nome} e tenho interesse na vaga de ${cargo}. Minha experiência mais relevante é: ${exp}\n\nTenho interesse nessa vaga porque meu perfil combina com o que vocês buscam, e posso contribuir com o time.\n\nFico à disposição para uma conversa.\n\nAtenciosamente,\n${nome}`;
  out.innerHTML=`<h3>Carta pronta pra copiar</h3><textarea readonly style="min-height:200px">${esc(carta)}</textarea><button class="btn" id="btnDlLetter">⬇️ Baixar carta</button>`;
  $("#btnDlLetter").onclick=()=>{ download(carta,"carta-apresentacao.txt"); showToast("Carta baixada."); };
  setLoading(btn,false); showToast("Carta gerada.");
  // Simulado junto com a carta, com as mesmas informações digitadas.
  const src=mockSourceFromForm();
  if([src.cv,src.job,src.exp,src.cargo].join("").trim()){
    renderMockInterview(buildMockInterview(src));
  }
  },600);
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
  const btn=$("#btnPredict"); setLoading(btn,true,"Previsão em andamento...");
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
      setLoading(btn,false); showToast("Previsão pronta.");
      return;
    }catch(e){
      if(attempt===2){
        out.innerHTML=`<div class="note error">Não consegui falar com a API agora (${esc(e.message||"tempo esgotado")}), mesmo depois de 2 tentativas. Ela pode estar acordando no plano gratuito. Espere 1 minuto e tente de novo. As outras 6 ferramentas continuam funcionando, porque rodam no seu navegador.</div>`;
        setLoading(btn,false); showToast("A API não respondeu. Tente de novo em 1 minuto.");
      }
      await new Promise(r=>setTimeout(r,15000));
    }
  }
});

// ---- Pedrinho, chatbot assistente Hiresetby (regras, sem API externa) ----
// Responde só com o que o produto faz e com o que a pessoa digitou.
// Nunca inventa nota, empresa, experiência ou vaga: quando não há
// análise feita, o bot diz que precisa do currículo e da vaga no
// Verificador primeiro. Histórico: últimas 20 mensagens, no navegador.
const CHAT_KEY="hiresetby_chat";
const CHAT_CHIPS=[
  {label:"Como funciona o Verificador?", text:"Como funciona o Verificador?"},
  {label:"Como melhorar meu match?", text:"Como melhorar meu match?"},
  {label:"Me ajuda com a entrevista", text:"Me ajuda com a entrevista"},
  {label:"O que é a Previsão?", text:"O que é a Previsão?"},
  {label:"Colar meu currículo e a vaga", text:"Quero colar meu currículo e a vaga"},
  {label:"Melhorar meu currículo com o Pedrinho", text:"Quero melhorar meu currículo com o Pedrinho"},
];
function lastMatchScore(){
  try{
    const raw=localStorage.getItem("hiresetby_last_match");
    if(!raw) return null;
    const d=JSON.parse(raw);
    return (typeof d.score==="number")?d.score:null;
  }catch{ return null; }
}
// Contexto colado no chat: currículo e vaga, nota, o que combina e o
// que falta. Fica no navegador, para o Pedrinho responder perguntas
// sobre eles depois, sem inventar nada.
const CHAT_CTX_KEY="hiresetby_chat_context";
function getChatContext(){
  try{ const d=JSON.parse(localStorage.getItem(CHAT_CTX_KEY)||"null"); return d&&d.cv&&d.job?d:null; }catch{ return null; }
}
function saveChatContext(ctx){
  try{ if(ctx) localStorage.setItem(CHAT_CTX_KEY,JSON.stringify(ctx)); else localStorage.removeItem(CHAT_CTX_KEY); }catch{}
}
let chatFlow=null; // null | "awaitCv" | "awaitJob"
const CHAT_TOOL_LINKS=[
  {label:"Abrir o Verificador", view:"verificador"},
  {label:"Gerar carta", view:"carta"},
  {label:"Treinar entrevista", view:"carta"},
  {label:"Ver vagas", view:"vagas"},
];
// Roda o matchScore existente sobre o currículo e a vaga colados no
// chat e devolve a resposta completa, sem inventar experiência.
function chatMatchReply(cv, job){
  const {score,found,missing}=matchScore(cv,job);
  const ctx={cv,job,score,found,missing,date:new Date().toISOString()};
  saveChatContext(ctx);
  const steps=[];
  if(missing.length) steps.push("Inclua no currículo, se você já tiver: "+missing.slice(0,3).join(", ")+". Só inclua o que é real, não invente.");
  else steps.push("Seu currículo já cobre as palavras da vaga. Revise os resultados com números, para ficar mais forte.");
  steps.push("Descreva um resultado por experiência, com número quando tiver, por exemplo entregas, prazos ou métricas.");
  steps.push("Use o botão Adapte o currículo pra vaga, no Verificador, para gerar o currículo novo com o match recalculado.");
  const text="Seu match com essa vaga é "+score+" de 100.\n"
    +"Já combina: "+(found.length?found.join(", "):"Nada ainda.")+"\n"
    +"Falta no currículo: "+(missing.length?missing.join(", "):"Nada, tudo certo.")+"\n"
    +"Próximos passos:\n1. "+steps[0]+"\n2. "+steps[1]+"\n3. "+steps[2];
  return {text, links:CHAT_TOOL_LINKS};
}
// Apresentação curta só com o texto colado: nome da primeira linha,
// habilidades que combinam e a primeira frase real do currículo.
function chatIntroFromContext(){
  const ctx=getChatContext(); if(!ctx) return null;
  const name=extractNameFromCv(ctx.cv)||"";
  const first=(cvSentences(ctx.cv)[0]||"").trim();
  const skills=ctx.found.slice(0,4).join(", ");
  let intro="Pode falar assim: ";
  if(name) intro+="Olá, eu sou "+name+". ";
  else intro+="Olá. ";
  if(skills) intro+="Tenho experiência com "+skills+". ";
  if(first) intro+=first+" ";
  intro+="É por isso que essa vaga faz sentido para mim.";
  return intro;
}
// Entrevista guiada do Pedrinho para melhorar o currículo.
// 3 perguntas, uma por vez, só com o que está no currículo e na vaga
// colados no chat. Cada resposta vira uma sugestão de bullet que usa
// SÓ o que a pessoa disse, com resultado ou número quando ela deu.
// No fim, o match é recalculado com os bullets sugeridos, para mostrar
// quanto ele subiria se a pessoa incluir de verdade o que disse.
let chatInterview=null; // {step, questions:[{q,kind,ref}], answers:[], bullets:[]}
function chatJobTitleFromCv(cv){
  const exp=extractSection(cv,/experiencia/i);
  const lines=(exp||cv||"").split("\n").map(l=>l.trim()).filter(Boolean);
  const title=lines.find(l=>/\|/.test(l) && /\d{2}\/\d{4}/.test(l)) || lines[0] || "";
  return title.replace(/\s*\|.*$/,"").trim() || "";
}
function buildInterviewQuestions(ctx){
  const qs=[];
  const title=chatJobTitleFromCv(ctx.cv);
  if(title) qs.push({q:"O que você fez na "+title+"?", kind:"duties", ref:title});
  else {
    const first=(cvSentences(ctx.cv)[0]||"").trim();
    qs.push({q:first?"Você mencionou: \""+first.slice(0,120)+"\". O que você fez aí, na prática?":"Qual foi sua experiência mais forte do currículo?", kind:"duties", ref:"sua experiência"});
  }
  qs.push({q:"Qual resultado você teve aí? Pode me dar um número, se tiver.", kind:"result", ref:title||"sua experiência"});
  if(ctx.missing.length) qs.push({q:"Você já usou "+ctx.missing[0]+"? Se sim, me conta como.", kind:"missing", ref:ctx.missing[0]});
  else if(ctx.found.length) qs.push({q:"Você domina "+ctx.found[0]+". Me conta um exemplo de quando você usou isso.", kind:"missing", ref:ctx.found[0]});
  else qs.push({q:"Qual habilidade da vaga você mais domina? Me conta um exemplo.", kind:"missing", ref:""});
  return qs.slice(0,3);
}
function chatBulletFor(q, answer){
  const a=(answer||"").trim();
  const no=/^(nao|não|nunca|nao usei|não usei|nao tenho|não tenho)\b/i.test(a);
  if(q.kind==="missing" && no) return {bullet:"", note:"Anotado, não vou sugerir incluir "+q.ref+", porque você disse que não usou. Não inclua no currículo."};
  const clean=a.replace(/\s+/g," ").replace(/\.+$/,"");
  const text=clean?clean.charAt(0).toUpperCase()+clean.slice(1)+".":"";
  return {bullet:text, note:""};
}
// Currículo final da entrevista, pronto para baixar ou copiar.
// cvData vem de buildAdaptedCV (só fatos do CV colado) com os bullets
// sugeridos anexados à experiência. O nome vem da primeira linha do
// currículo colado, nunca inventado.
let chatInterviewFinal=null;
function chatBuildFinalCv(){
  const ctx=getChatContext(); if(!ctx) return null;
  const bullets=chatInterview?chatInterview.bullets.filter(Boolean):[];
  const name=extractNameFromCv(ctx.cv)||"";
  const cvData=buildAdaptedCV(ctx.cv,ctx.job,ctx.found,ctx.missing,name);
  // Sem cabeçalho "Experiência" no texto colado, o emprego não entra
  // na seção: usa a linha do cargo com empresa e datas, que é real.
  if(!cvData.experience){
    const line=(ctx.cv||"").split("\n").map(l=>l.trim()).find(l=>/\|/.test(l) && /\d{2}\/\d{4}/.test(l)) || "";
    if(line) cvData.experience=line;
  }
  if(bullets.length) cvData.experience=((cvData.experience||"")+"\n"+bullets.join("\n")).trim();
  return {cvData, plainText:adaptedCVText(cvData), name, template:"classico"};
}
function chatDownloadCv(){
  const f=chatInterviewFinal; if(!f) return;
  downloadDoc(buildCurriculoDoc(f.cvData), slugifyName(f.name));
  showToast("Currículo baixado em .doc.");
}
// PDF = impressão do navegador, igual ao fluxo do Verificador: a
// prévia do currículo é marcada com .cv-printing e o window.print
// abre a janela, onde a pessoa escolhe "Salvar como PDF". O modelo
// é o que a pessoa escolheu no chat, entre os 8 modelos.
function chatDownloadPdf(){
  const f=chatInterviewFinal; if(!f) return;
  const prev=document.createElement("div");
  prev.id="chatCvPrint";
  prev.className="cv-preview tpl-"+(f.template||"classico")+" cv-printing";
  prev.style.cssText="position:fixed;left:-9999px;top:0;width:800px;";
  prev.innerHTML=cvPreviewHTML(f.cvData);
  document.body.appendChild(prev);
  const cleanup=()=>{ const el=document.getElementById("chatCvPrint"); if(el) el.remove(); };
  window.addEventListener("afterprint", cleanup, {once:true});
  // Se o navegador não disparar afterprint, tira a prévia depois de um tempo.
  setTimeout(cleanup, 60000);
  showToast("Janela de impressão aberta. Escolha Salvar como PDF.");
  window.print();
}
async function chatCopyCv(){
  const f=chatInterviewFinal; if(!f) return;
  try{
    if(!navigator.clipboard || !navigator.clipboard.writeText) throw new Error("clipboard indisponivel");
    await navigator.clipboard.writeText(f.plainText);
    showToast("Currículo copiado.");
  }catch{
    chatAdd("bot","Não consegui copiar automaticamente neste navegador. Use o botão Baixar currículo (.doc) para baixar o arquivo, ou copie o texto pela ferramenta Verificador.");
  }
}
function chatInterviewSummary(){
  const ctx=getChatContext();
  const bullets=chatInterview.bullets.filter(Boolean);
  let text="Pronto, terminamos. Aqui estão os bullets sugeridos para o currículo, só com o que você me disse, para copiar:\n"
    +(bullets.length?bullets.map(b=>"• "+b).join("\n"):"Nenhum bullet novo, porque você disse que não usou o que faltava.")+"\n";
  if(ctx){
    const newCv=ctx.cv+"\n"+bullets.join("\n");
    const ns=matchScore(newCv,ctx.job).score;
    text+="Seu match era "+ctx.score+" de 100. Com esses bullets incluídos de verdade, ele iria para "+ns+" de 100. Só inclua o que é real, o número é uma estimativa com o que você disse.";
  }
  chatInterviewFinal=chatBuildFinalCv();
  text+="\n\nQuer que eu transforme tudo num currículo pronto? São 3 jeitos: .doc para editar depois, PDF para enviar pronto, e Copiar para colar no Docs ou onde quiser. Escolha o modelo e o botão abaixo.";
  return {text, links:CHAT_TOOL_LINKS};
}
function chatAnswerFor(rawText){
  const t=normText(rawText||"");
  const has=(...ws)=>ws.some(w=>t.includes(w));
  const go=(text,view,label)=>({text,go:view,goLabel:label||"Abrir ferramenta"});
  // saudação
  // saudação (palavra inteira: "reais" contém "eai", não é saudação)
  if(/\b(ola|oi|hey|eai)\b/.test(t)||has("bom dia","boa tarde","boa noite")) return {text:"Olá! Posso explicar cada ferramenta, ajudar com currículo, match, carta, entrevista, organizador e vagas. O que você quer fazer primeiro?"};
  // colar currículo e vaga no chat: Pedrinho pede em ordem, primeiro
  // o currículo, depois a vaga, e analisa aqui mesmo.
  if(has("colar meu curriculo","colar curriculo","colar meu cv","colar o curriculo","analisar meu curriculo","quero colar meu curriculo")) return {text:"Vamos lá, eu analiso aqui mesmo. Cola seu currículo aqui, pode colar o texto inteiro.", flow:"awaitCv"};
  // entrevista guiada para melhorar o currículo
  if(has("melhorar meu curriculo com o pedrinho","melhorar meu curriculo","entrevista para melhorar","entrevista do pedrinho")){
    const c0=getChatContext();
    if(!c0) return {text:"Para eu te entrevistar, primeiro cola seu currículo e a vaga aqui no chat. Vamos começar pelo currículo, cola ele aqui.", flow:"awaitCv"};
    chatInterview={step:0, questions:buildInterviewQuestions(c0), answers:[], bullets:[]};
    return {text:"Vamos melhorar seu currículo juntos, são 3 perguntas. Pergunta 1 de 3: "+chatInterview.questions[0].q};
  }
  // perguntas sobre o currículo e a vaga já colados no chat
  const ctx=getChatContext();
  if(ctx){
    if(has("o que falta","o que esta faltando","falta no meu curriculo","o que falta no meu curriculo")) return {text:"No seu currículo colado aqui, falta: "+(ctx.missing.length?ctx.missing.join(", "):"Nada, tudo certo.")+" Já combina: "+(ctx.found.length?ctx.found.join(", "):"Nada ainda.")+" Seu match é "+ctx.score+" de 100.", links:CHAT_TOOL_LINKS};
    if(has("me apresentar","me apresente","apresentacao","como me apresentar")) return {text:chatIntroFromContext()||"Ainda não tenho seu currículo e a vaga colados aqui. Cola os dois que eu monto sua apresentação com o que está neles.", links:CHAT_TOOL_LINKS};
    if(has("melhorar meu match","aumentar o match","subir o match","melhorar o match","match baixo")){
      const miss=ctx.missing.slice(0,3).join(", ");
      return {text:"Seu match aqui no chat é "+ctx.score+" de 100. Para melhorar: 1. Inclua no currículo, se você já tiver: "+(miss||"nada, o currículo já cobre a vaga")+". 2. Descreva um resultado por experiência, com número. 3. Use o botão Adapte o currículo pra vaga, no Verificador, e rode a análise de novo.", links:CHAT_TOOL_LINKS};
    }
    if(has("qual meu match","meu match","minha nota","qual a minha nota")) return {text:"Seu match aqui no chat é "+ctx.score+" de 100. Já combina: "+(ctx.found.length?ctx.found.join(", "):"Nada ainda.")+" Falta: "+(ctx.missing.length?ctx.missing.join(", "):"Nada.")+" Quer que eu diga os próximos passos para melhorar?", links:CHAT_TOOL_LINKS};
  }
  // preço
  if(has("preco","valor","pago","pagar","plano","assinatura","gratis","custa","custo")) return {text:"Tudo aqui é grátis, sem cartão e sem plano pago. As 7 ferramentas, Verificador, Assistente, Vagas, Organizador, Carta, Simulado e Previsão, são gratuitas."};
  // privacidade
  if(has("privacidade","dados","seguranca","vendem","lgpd","meus dados","apagar")) return {text:"Seus dados ficam no seu navegador. A análise do currículo roda no navegador e nada é enviado para um servidor nosso, exceto a Previsão, que usa a API pública do projeto. Você pode apagar a conta e limpar o organizador quando quiser."};
  // humano
  if(has("humano","atendente","falar com","suporte","ajuda humana","alguem")) return {text:"Não há atendimento humano aqui, eu sou o Pedrinho, assistente automático do site. Mas posso te guiar na ferramenta certa, me diga o que você precisa: currículo, match, carta ou entrevista?"};
  // previsão
  if(has("previsao","xgboost","prever","resposta","respondido","ignorado")) return go("A Previsão usa um modelo XGBoost que prevê se um candidato tende a responder ou ser ignorado, a partir de 3 variáveis: tempo de resposta em dias, se houve feedback e o score do currículo. É um exemplo com uma base pequena, não um modelo de churn com milhares de clientes, então use como referência, não como garantia.","previsao","Abrir Previsão");
  // match: o que é / melhorar / minha nota
  if(has("melhorar meu match","aumentar o match","subir o match","melhorar o match","match baixo")){
    const s=lastMatchScore();
    const base=s===null?"":"Sua última análise no Verificador foi "+s+" de 100. ";
    return go(base+"Para melhorar o match, use as palavras exatas da vaga no currículo, com o mesmo nome da ferramenta, por exemplo SQL, Python e Power BI. Descreva um resultado por experiência, com número quando tiver, e use títulos claros: Resumo, Experiência, Habilidades e Formação. Depois rode a análise de novo e use o botão Adapte o currículo pra vaga.","verificador","Abrir Verificador");
  }
  if(has("match","nota","pontuacao","pontuacao")){
    const s=lastMatchScore();
    if(s===null) return go("Ainda não há uma análise feita neste navegador, então não tenho uma nota para mostrar. Cole seu currículo e a vaga no Verificador e clique em Analisar match, depois volte aqui que eu comento o resultado.","verificador","Abrir Verificador");
    return go("Sua última análise no Verificador foi "+s+" de 100. A partir de 80 já é um bom match. Se quiser melhorar, use as palavras exatas da vaga e rode a análise de novo.","verificador","Ver minha análise");
  }
  if(has("por que falta","falta","faltando","palavra falta","nao combina")) return {text:"Uma palavra aparece como faltando quando ela está na vaga e não foi encontrada no texto do currículo, com o mesmo nome. Vale checar se você usa outro nome para a mesma ferramenta, ou se a habilidade está só em um arquivo e não no texto colado. Só inclua uma palavra se você realmente tiver essa experiência ou ferramenta, não invente."};
  // entrevista / simulado
  if(has("entrevista","simulado","pergunta de entrevista","preparar para entrevista","me ajuda com a entrevista")) return go("O Simulado fica na ferramenta Carta e Entrevista. Cole seu currículo e a vaga, ou preencha cargo e experiência, e clique em Gerar simulado de entrevista. São 5 perguntas geradas só com o que você digitou, cada uma com dica e espaço para responder, e a resposta fica salva no navegador.","carta","Abrir Carta e Entrevista");
  // carta
  if(has("carta","apresentacao")) return go("A Carta de apresentação fica na ferramenta Carta e Entrevista. Preencha nome, cargo, empresa e sua experiência mais relevante, e clique em Gerar carta. Dá para baixar em texto e gerar o simulado junto.","carta","Abrir Carta");
  // organizador
  if(has("organizador","kanban","candidatura","acompanhar","organizar")) return go("O Organizador é um quadro Kanban com 6 etapas: Sugestões, Preparação, Entrevista, Proposta, Oferta e Rejeitado. Você adiciona empresa e cargo, com data da candidatura, data da entrevista, anotações e o link do CV ou da carta, e move o cartão com as setas. Tudo fica salvo no seu navegador.","organizador","Abrir Organizador");
  // vagas reais
  if(has("vagas reais","vaga real","buscar vaga","buscar vagas","onde tem vaga","emprego")) return go("Na ferramenta Vagas você busca vagas reais em aberto nas APIs públicas gratuitas Arbeitnow e Remotive, sem chave. Digite o cargo ou as tecnologias, por exemplo analista de dados júnior, python, sql, e clique em Buscar vagas reais. Cada vaga mostra empresa, local, data, fonte, link original e match com o seu currículo.","vagas","Buscar vagas reais");
  // vagas ranking
  if(has("ranquear","ranking","qual vaga","comparar vaga")) return go("Na ferramenta Vagas, cole seu currículo e até 3 vagas, uma em cada campo, e clique em Ranquear vagas coladas. O site ordena por match e mostra o que combina e o que falta em cada uma.","vagas","Abrir Vagas");
  // verificador / como funciona
  if(has("verificador","ats","como funciona","como usar","ajuda","help","o que voce faz","o que vc faz","o que faz")) return go("O Verificador ATS compara seu currículo com a vaga e dá uma nota de 0 a 100, com Abrangência, Estrutura e Clareza, e mostra o que já combina e o que falta. Cole o currículo em texto ou envie o PDF, cole a vaga e clique em Analisar match. Depois dá para baixar o currículo e adaptar para a vaga.","verificador","Abrir Verificador");
  // assistente guiado
  if(has("assistente","resumo","resumo adaptado","adaptar curriculo","adaptar o curriculo")) return go("O Assistente de currículo faz uma pergunta por vez, são 6 perguntas e a vaga no fim, e gera um resumo adaptado, com checklist ATS, match das respostas e download do currículo em .doc ou PDF, em 8 modelos, de Harvard e ATS Simples a Executivo e Criativo Leve.","assistente","Abrir Assistente");
  // conta
  if(has("conta","login","entrar","cadastro","criar conta","senha")) return go("A conta é grátis, só com e-mail e senha, sem Google, sem LinkedIn e sem cartão. Você pode usar tudo sem conta, ela só guarda sua sessão no seu navegador.","conta","Abrir Conta grátis");
  // currículo: ATS, palavras-chave, resultados, formatação
  if(has("palavra-chave","palavras-chave","palavras chave","keyword")) return {text:"O ATS procura as palavras exatas da vaga no seu currículo. Use o mesmo nome que a vaga usa, por exemplo Power BI e não só BI, e coloque as ferramentas nas habilidades e também dentro das experiências, onde você usou cada uma."};
  if(has("resultado","numero","numeros","metricas")) return {text:"Coloque um resultado por experiência, com número quando tiver, por exemplo: aumento de vendas em 20%, ou painel em Power BI usado pela diretoria. Resultado com número mostra impacto, não só tarefa."};
  if(has("formatacao","formato","modelo","template","curriculo")) return go("Para o ATS, use títulos claros, Resumo, Experiência, Habilidades e Formação, sem tabelas, imagens ou colunas. Aqui você baixa o currículo em 8 modelos, de Harvard e ATS Simples a Executivo e Criativo Leve, em .doc ou PDF, só com o que já está no seu currículo.","verificador","Abrir Verificador");
  // fallback honesto
  return {text:"Não sei responder isso aqui, mas posso ajudar com o Verificador, o match, o currículo, a carta, a entrevista, o organizador, as vagas reais e a Previsão. O que você quer fazer?"};
}
function loadChat(){
  try{ const raw=JSON.parse(localStorage.getItem(CHAT_KEY)||"[]"); return Array.isArray(raw)?raw.slice(-20):[]; }catch{ return []; }
}
function saveChat(msgs){
  try{ localStorage.setItem(CHAT_KEY,JSON.stringify(msgs.slice(-20))); }catch{}
}
let chatMsgs=loadChat();
// Blocos ao fim da conversa (chips, links de ferramenta, ações finais):
// só os do turno atual, sempre abaixo da última mensagem, dentro da
// área rolável, renderizados junto com as mensagens. Antes, os chips
// ficavam fixos fora da conversa e nunca sumiam, e os botões de ação
// eram anexados direto ao DOM e apagados a cada chatRender, então a
// conversa parecia subir e as opções antigas se amontoavam na tela.
let chatTrailingBlocks=[];
function chatSetTrailing(blocks){ chatTrailingBlocks=blocks||[]; }
function chatShowDefaultChips(){ chatSetTrailing([{kind:"chips", items:CHAT_CHIPS}]); chatRender(); }
function chatAppendChips(){ chatTrailingBlocks.push({kind:"chips", items:CHAT_CHIPS}); chatRender(); }
// Rola a área de mensagens só depois que o navegador calculou o layout do
// painel. Definir scrollTop no mesmo instante em que o painel sai de
// display:none (ou quando o teclado virtual muda o viewport) mede uma
// altura ainda zerada e corta a primeira mensagem no topo, no celular.
// O scroll é imediato e com reforço, para a última mensagem ficar
// visível sempre que algo novo entra na conversa.
function chatScrollToEnd(){
  const box=$("#chatMessages"); if(!box) return;
  const go=()=>{ box.scrollTop=box.scrollHeight; };
  go();
  if(typeof requestAnimationFrame==="function") requestAnimationFrame(()=>requestAnimationFrame(go));
  setTimeout(go,50);
}
function chatRenderTrailing(box){
  chatTrailingBlocks.forEach(b=>{
    if(b.kind==="chips"){
      const row=document.createElement("div"); row.className="chat-chips";
      b.items.forEach(c=>{
        const btn=document.createElement("button"); btn.type="button"; btn.textContent=c.label;
        btn.addEventListener("click",()=>chatSend(c.text));
        row.appendChild(btn);
      });
      box.appendChild(row);
    } else if(b.kind==="links"){
      const wrap=document.createElement("div"); wrap.className="chat-go";
      (b.links||[]).forEach(l=>{
        const btn=document.createElement("button"); btn.type="button"; btn.textContent=l.label;
        btn.addEventListener("click",()=>{ show(l.view); toggleChat(false); });
        wrap.appendChild(btn);
      });
      box.appendChild(wrap);
    } else if(b.kind==="actions"){
      const wrap=document.createElement("div"); wrap.className="chat-go";
      (b.actions||[]).forEach(a=>{
        const btn=document.createElement("button"); btn.type="button"; btn.textContent=a.label;
        btn.addEventListener("click",()=>a.fn());
        wrap.appendChild(btn);
      });
      box.appendChild(wrap);
    } else if(b.kind==="final"){
      const wrap=document.createElement("div"); wrap.className="chat-go";
      const label=document.createElement("label");
      label.textContent="Modelo do currículo:";
      label.style.cssText="font-size:13px;font-weight:700;color:#cbd5e1;align-self:center";
      const sel=document.createElement("select");
      sel.id="chatTemplate"; sel.setAttribute("aria-label","Modelo do currículo");
      sel.style.cssText="width:auto;min-height:40px;padding:8px 10px;font-size:13px";
      sel.innerHTML=CV_TEMPLATES.map(t=>`<option value="${t.id}">${t.label}</option>`).join("");
      sel.addEventListener("change",()=>{ if(chatInterviewFinal) chatInterviewFinal.template=sel.value; });
      wrap.appendChild(label); wrap.appendChild(sel);
      [
        {label:"Baixar currículo (.doc)", fn:chatDownloadCv},
        {label:"Baixar em PDF", fn:chatDownloadPdf},
        {label:"Copiar currículo", fn:chatCopyCv},
      ].forEach(a=>{
        const btn=document.createElement("button"); btn.type="button"; btn.textContent=a.label;
        btn.addEventListener("click",()=>a.fn());
        wrap.appendChild(btn);
      });
      box.appendChild(wrap);
    }
  });
}
function chatRender(){
  const box=$("#chatMessages"); if(!box) return;
  box.innerHTML=chatMsgs.map(m=>`<div class="chat-msg ${m.role}">${esc(m.text)}</div>`).join("");
  chatRenderTrailing(box);
  chatScrollToEnd();
}
function chatAdd(role,text){
  chatMsgs=[...chatMsgs,{role,text}].slice(-20);
  saveChat(chatMsgs); chatRender();
}
function chatGreet(){
  chatAdd("bot","Oi, eu sou o Pedrinho. Como posso te ajudar?");
  chatShowDefaultChips();
}
function chatRenderFinalActions(){
  chatTrailingBlocks.push({kind:"final"});
  chatRender();
}
function chatRenderActions(actions){
  chatTrailingBlocks.push({kind:"actions", actions:actions||[]});
  chatRender();
}
function chatRenderLinks(links){
  chatTrailingBlocks.push({kind:"links", links:links||[]});
  chatRender();
}
function chatSend(text){
  const msg=(text||"").trim(); if(!msg) return;
  // A escolha some na hora: as opções do turno anterior não ficam
  // amontoadas na tela. Só voltam opções novas, abaixo da resposta.
  chatSetTrailing([]);
  chatAdd("user",msg);
  const box=$("#chatMessages");
  const typing=document.createElement("div");
  typing.className="chat-msg bot typing"; typing.setAttribute("aria-label","Pedrinho digitando");
  typing.innerHTML="<i></i><i></i><i></i>";
  box.appendChild(typing); chatScrollToEnd();
  setTimeout(()=>{
    typing.remove();
    // entrevista guiada: a mensagem é a resposta da pergunta atual
    const cancel=/^(cancelar|parar|desistir|esquecer)$/.test(normText(msg));
    if(cancel && chatInterview){ chatInterview=null; chatAdd("bot","Tudo bem, parei a entrevista. Os bullets que já sugeri continuam acima, e você pode recomeçar quando quiser."); chatAppendChips(); return; }
    if(chatInterview){
      const q=chatInterview.questions[chatInterview.step];
      chatInterview.answers.push(msg);
      const sug=chatBulletFor(q,msg);
      if(sug.bullet) chatInterview.bullets.push(sug.bullet);
      chatInterview.step++;
      if(chatInterview.step<chatInterview.questions.length){
        const next=chatInterview.questions[chatInterview.step];
        const fb=sug.bullet?("Sugestão para o currículo: • "+sug.bullet+"\n\n"):((sug.note||"")+"\n\n");
        chatAdd("bot",fb+"Pergunta "+(chatInterview.step+1)+" de "+chatInterview.questions.length+": "+next.q);
      } else {
        const last=sug.bullet?("Sugestão para o currículo: • "+sug.bullet+"\n\n"):((sug.note||"")+"\n\n");
        const fin=chatInterviewSummary();
        chatInterview=null;
        chatAdd("bot",last+fin.text);
        chatRenderFinalActions();
        chatRenderLinks(fin.links);
      }
      return;
    }
    // fluxo de colar currículo e vaga, em ordem
    const cancel2=cancel;
    if(cancel2 && chatFlow){ chatFlow=null; chatAdd("bot","Tudo bem, cancelei. Quando quiser, é só pedir para colar o currículo e a vaga de novo."); chatAppendChips(); return; }
    if(chatFlow==="awaitCv"){
      saveChatContext({cv:msg, job:"", score:0, found:[], missing:[], date:new Date().toISOString()});
      chatFlow="awaitJob";
      chatAdd("bot","Recebi seu currículo. Agora cola a vaga, pode colar a descrição inteira.");
      return;
    }
    if(chatFlow==="awaitJob"){
      let cv="";
      try{ cv=(JSON.parse(localStorage.getItem(CHAT_CTX_KEY)||"{}").cv)||""; }catch{}
      chatFlow=null;
      const ans=chatMatchReply(cv||msg,msg);
      chatAdd("bot",ans.text);
      chatRenderLinks(ans.links);
      chatAppendChips();
      return;
    }
    const ans=chatAnswerFor(msg);
    if(ans.flow) chatFlow=ans.flow;
    chatAdd("bot",ans.text);
    if(ans.links) { chatRenderLinks(ans.links); chatAppendChips(); }
    else if(ans.go) { chatRenderLinks([{label:ans.goLabel||"Abrir ferramenta", view:ans.go}]); chatAppendChips(); }
    else chatShowDefaultChips();
  },600);
}
function toggleChat(open){
  const panel=$("#chatPanel"), fab=$("#chatFab");
  const willOpen=open!==undefined?open:panel.classList.contains("hidden");
  panel.classList.toggle("hidden",!willOpen);
  fab.setAttribute("aria-expanded",String(willOpen));
  if(willOpen){
    // Espera o navegador tirar o painel de display:none e calcular a altura
    // da área de mensagens antes de rolar, senão a saudação fica cortada.
    chatRender();
    // Só foca o input no desktop (ponteiro fino). No celular, o focus
    // abriria o teclado virtual na hora, encolheria o viewport e
    // empurraria a primeira mensagem para fora da área visível.
    const finePointer=typeof window.matchMedia==="function" && window.matchMedia("(pointer:fine)").matches;
    if(finePointer) $("#chatInput")?.focus();
  }
}
// Teclado virtual, rotação ou mudança de viewport: recalcula a rolagem
// com o painel já aberto, para a última mensagem continuar visível.
if(typeof window!=="undefined" && typeof window.addEventListener==="function"){
  window.addEventListener("resize",()=>{
    const panel=$("#chatPanel");
    if(panel && !panel.classList.contains("hidden")) chatScrollToEnd();
  });
}
$("#chatFab")?.addEventListener("click",()=>toggleChat());
$("#chatClose")?.addEventListener("click",()=>toggleChat(false));
$("#chatClear")?.addEventListener("click",()=>{
  chatMsgs=[]; saveChat(chatMsgs); saveChatContext(null); chatFlow=null; chatInterview=null; chatInterviewFinal=null; chatSetTrailing([]); chatGreet();
});
$("#chatSend")?.addEventListener("click",()=>{ const i=$("#chatInput"); chatSend(i.value); i.value=""; i.focus(); });
$("#chatInput")?.addEventListener("keydown",e=>{ if(e.key==="Enter"){ e.preventDefault(); $("#chatSend").click(); } });
if(!chatMsgs.length) chatGreet(); else { chatShowDefaultChips(); }
if(typeof window!=="undefined"){ window.__chatbot={answerFor:chatAnswerFor,send:chatSend,load:loadChat,lastMatch:lastMatchScore,CHAT_KEY,getContext:getChatContext,matchReply:chatMatchReply,buildInterview:buildInterviewQuestions,getInterview:()=>chatInterview,getFinalCv:()=>chatInterviewFinal,downloadCv:chatDownloadCv,copyCv:chatCopyCv,downloadPdf:chatDownloadPdf,getMsgs:()=>chatMsgs,getTrailing:()=>chatTrailingBlocks,toggle:toggleChat}; }

// ---- Conta grátis (localStorage) ----
function hash(s){ let h=0; for(let i=0;i<s.length;i++){ h=((h<<5)-h+s.charCodeAt(i))|0; } return String(h); }
function users(){ try{ return JSON.parse(localStorage.getItem("hiresetby_users")||"{}"); }catch{ return {}; } }
function saveUsers(u){ localStorage.setItem("hiresetby_users",JSON.stringify(u)); }
function refreshUser(){
  const name=localStorage.getItem("hiresetby_session");
  $("#userLabel").textContent=name?`Olá, ${name}`:"Conta grátis";
  $("#accountBox").innerHTML=name
    ? `<p>Você entrou como <b>${esc(name)}</b>.</p><button class="btn ghost" id="btnLogout">Sair</button>`
    : `<p>Crie sua conta grátis com e-mail e senha. Sem cartão, sem plano pago. Seus dados ficam só no seu navegador.</p>
       <label>Nome</label><input id="accName" placeholder="Seu nome">
       <label>E-mail</label><input id="accEmail" type="email" placeholder="voce@email.com">
       <label>Senha</label><input id="accPass" type="password" placeholder="Pelo menos 4 caracteres">
       <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap"><button class="btn" id="btnSignup">✨ Criar minha conta grátis</button><button class="btn ghost" id="btnLogin">Entrar</button></div><div id="accMsg"></div>`;
  $("#btnLogout")?.addEventListener("click",()=>{ localStorage.removeItem("hiresetby_session"); refreshUser(); showToast("Você saiu da conta."); });
  $("#btnSignup")?.addEventListener("click",()=>{
    const n=$("#accName").value.trim(), e=$("#accEmail").value.trim().toLowerCase(), p=$("#accPass").value;
    const msg=$("#accMsg");
    if(!n||!e||p.length<4){ msg.innerHTML=`<div class="note">Preencha nome, e-mail e uma senha com pelo menos 4 caracteres.</div>`; return; }
    const u=users(); if(u[e]){ msg.innerHTML=`<div class="note">Já existe uma conta com esse e-mail. Tente entrar.</div>`; return; }
    u[e]={name:n,hash:hash(p)}; saveUsers(u); localStorage.setItem("hiresetby_session",n); refreshUser(); showToast("Conta criada. Bem-vinda ao Hiresetby.");
  });
  $("#btnLogin")?.addEventListener("click",()=>{
    const e=$("#accEmail").value.trim().toLowerCase(), p=$("#accPass").value;
    const u=users()[e]; const msg=$("#accMsg");
    if(u&&u.hash===hash(p)){ localStorage.setItem("hiresetby_session",u.name); refreshUser(); showToast(`Olá de volta, ${u.name}.`); }
    else if(msg) msg.innerHTML=`<div class="note">E-mail ou senha incorretos.</div>`;
  });
}
refreshUser(); renderKanban();
