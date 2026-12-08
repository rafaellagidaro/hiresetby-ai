import os
import re
import hashlib
import sqlite3
import requests
import streamlit as st
import pandas as pd

API_URL = os.environ.get("API_URL", "http://localhost:8000").rstrip("/")
if not API_URL.startswith("http://") and not API_URL.startswith("https://"):
    API_URL = "https://" + API_URL
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "")
LINKEDIN_CLIENT_ID = os.environ.get("LINKEDIN_CLIENT_ID", "")
APP_URL = os.environ.get("APP_URL", "https://hiresetby-dashboard.onrender.com")

st.set_page_config(page_title="Hiresetby AI — Emprego com IA, grátis", page_icon="🚀", layout="wide")

st.markdown("""
<style>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800;900&display=swap');
html, body, [class*="css"] { font-family: 'Inter', sans-serif; }
#MainMenu, footer, header { visibility: hidden; }
.stApp { background: #080b14; color: #f8fafc; }
.block-container { padding-top: 1.5rem; max-width: 1100px; }
.hero { background: radial-gradient(1200px 400px at 20% 0%, #7c3aed55, transparent), linear-gradient(135deg, #7c3aed 0%, #2563eb 55%, #06b6d4 100%); padding: 48px 36px; border-radius: 28px; margin-bottom: 28px; box-shadow: 0 20px 60px rgba(124,58,237,0.35); }
.hero h1 { font-size: 46px; line-height: 1.05; margin: 0; color: white; font-weight: 900; letter-spacing: -1px; }
.hero p { font-size: 19px; color: #e0e7ff; margin-top: 14px; max-width: 640px; }
.pill { display: inline-block; background: rgba(255,255,255,0.18); border: 1px solid rgba(255,255,255,0.3); color: white; padding: 6px 14px; border-radius: 999px; font-size: 13px; font-weight: 700; margin-bottom: 16px; }
.card { background: linear-gradient(180deg, rgba(255,255,255,0.09), rgba(255,255,255,0.04)); border: 1px solid rgba(255,255,255,0.14); border-radius: 22px; padding: 24px; margin-bottom: 16px; box-shadow: 0 10px 30px rgba(0,0,0,0.25); }
.card h3 { margin-top: 0; font-size: 20px; }
.card p { color: #cbd5e1; }
.stButton>button { background: linear-gradient(90deg, #7c3aed, #2563eb); color: white; border: none; border-radius: 999px; padding: 0.75em 1.8em; font-weight: 800; box-shadow: 0 8px 24px rgba(124,58,237,0.45); }
.stButton>button:hover { transform: translateY(-1px); opacity: 0.95; }
div[data-testid="stMetric"] { background: linear-gradient(180deg, rgba(255,255,255,0.09), rgba(255,255,255,0.03)); border: 1px solid rgba(255,255,255,0.14); border-radius: 18px; padding: 16px; }
section[data-testid="stSidebar"] { background: #0b1120; border-right: 1px solid rgba(255,255,255,0.08); }
h1, h2, h3 { letter-spacing: -0.5px; }
</style>
""", unsafe_allow_html=True)

DB_PATH = "users.db"
def init_db():
    conn = sqlite3.connect(DB_PATH)
    conn.execute("CREATE TABLE IF NOT EXISTS users (email TEXT PRIMARY KEY, name TEXT, password_hash TEXT)")
    conn.commit(); conn.close()
def hash_pw(pw): return hashlib.sha256(pw.encode()).hexdigest()
def create_user(name, email, pw):
    init_db(); conn = sqlite3.connect(DB_PATH)
    try:
        conn.execute("INSERT INTO users VALUES (?, ?, ?)", (email.lower(), name, hash_pw(pw))); conn.commit(); return True
    except sqlite3.IntegrityError: return False
    finally: conn.close()
def check_user(email, pw):
    init_db(); conn = sqlite3.connect(DB_PATH)
    row = conn.execute("SELECT name, password_hash FROM users WHERE email=?", (email.lower(),)).fetchone(); conn.close()
    return row[0] if row and row[1] == hash_pw(pw) else None
init_db()
if "user" not in st.session_state: st.session_state.user = None
if "page" not in st.session_state: st.session_state.page = "🏠 Início"

STOPWORDS = set("de da do das dos em para com por um uma uns umas e ou se que ao aos a o os as no na nos nas seu sua seus suas como mais sem ao que".split())
def keywords(text):
    words = re.findall(r"[a-zà-ú0-9\+\#\.]+", text.lower())
    out = []
    for w in words:
        if len(w) >= 3 and w not in STOPWORDS and w not in out: out.append(w)
    return out
def extract_pdf_text(uploaded):
    try:
        from pypdf import PdfReader
        return "\n".join([p.extract_text() or "" for p in PdfReader(uploaded).pages])
    except Exception as e: return f"Erro ao ler o PDF: {e}"
def match_score(cv_text, job_text):
    cv_words = set(keywords(cv_text)); job_words = keywords(job_text)
    found = [w for w in job_words if w in cv_words]; missing = [w for w in job_words if w not in cv_words]
    score = int(round(100 * len(found) / len(job_words))) if job_words else 0
    return score, found, missing

with st.sidebar:
    st.markdown("## 🚀 Hiresetby AI")
    st.markdown("Emprego com IA, grátis.")
    if st.session_state.user:
        st.success(f"Olá, {st.session_state.user}")
        if st.button("Sair"):
            st.session_state.user = None; st.rerun()
    page = st.radio("Navegar", ["🏠 Início", "🔮 Previsão", "📄 Currículo x Vaga", "🤖 Assistente de Currículo", "🔎 Vagas com Match", "🗂️ Organizador", "✉️ Carta e Entrevista", "👤 Conta grátis"], index=["🏠 Início", "🔮 Previsão", "📄 Currículo x Vaga", "🤖 Assistente de Currículo", "🔎 Vagas com Match", "🗂️ Organizador", "✉️ Carta e Entrevista", "👤 Conta grátis"].index(st.session_state.page), key="nav_sidebar")
    st.session_state.page = page
    st.divider()
    st.markdown("**100% grátis**\n\nSem cartão, sem plano pago.")

# Menu visível no topo, pra não depender só da barra lateral que some no celular
st.markdown("### Menu")
menu_choice = st.selectbox("Escolha uma ferramenta", ["🏠 Início", "🔮 Previsão", "📄 Currículo x Vaga", "🤖 Assistente de Currículo", "🔎 Vagas com Match", "🗂️ Organizador", "✉️ Carta e Entrevista", "👤 Conta grátis"], index=["🏠 Início", "🔮 Previsão", "📄 Currículo x Vaga", "🤖 Assistente de Currículo", "🔎 Vagas com Match", "🗂️ Organizador", "✉️ Carta e Entrevista", "👤 Conta grátis"].index(st.session_state.page), key="nav_top", label_visibility="collapsed")
if menu_choice != st.session_state.page:
    st.session_state.page = menu_choice
    st.rerun()
page = st.session_state.page

if page == "🏠 Início":
    st.markdown('<div class="hero"><span class="pill">✦ 100% GRÁTIS • SEM CARTÃO</span><h1>Seu próximo emprego começa com um currículo que passa no filtro.</h1><p>Analise seu currículo, veja seu match com a vaga, adapte com IA e organize suas candidaturas, tudo grátis.</p></div>', unsafe_allow_html=True)
    c1, c2, c3 = st.columns(3)
    with c1: st.markdown('<div class="card"><h3>📄 Match 0 a 100</h3><p>Cole o currículo e a vaga e veja o que combina e o que falta.</p></div>', unsafe_allow_html=True)
    with c2: st.markdown('<div class="card"><h3>🤖 Assistente de IA</h3><p>Responda perguntas e receba um resumo adaptado, pronto pra ATS.</p></div>', unsafe_allow_html=True)
    with c3: st.markdown('<div class="card"><h3>🗂️ Organizador</h3><p>Acompanhe cada candidatura, da inscrição à entrevista.</p></div>', unsafe_allow_html=True)
    st.markdown("### Comece agora")
    st.markdown("Use o menu ao lado para abrir a análise de currículo, o assistente ou a busca de vagas. É grátis.")
    m1, m2, m3 = st.columns(3)
    m1.metric("Ferramentas", "7")
    m2.metric("Custo", "R$ 0")
    m3.metric("Modelo", "XGBoost")

elif page == "🔮 Previsão":
    st.markdown("## 🔮 Previsão de resposta")
    st.markdown("Modelo XGBoost que prevê se um candidato tende a responder ou ser ignorado.")
    col1, col2, col3 = st.columns(3); col1.metric("Modelo", "XGBoost"); col2.metric("Variáveis", "3"); col3.metric("API", "Online")
    left, right = st.columns([1, 1])
    with left:
        st.markdown('<div class="card"><h3>✏️ Dados do candidato</h3></div>', unsafe_allow_html=True)
        tempo = st.slider("Tempo de resposta (dias)", 0, 10, 3)
        feedback = st.selectbox("Feedback dado?", ["Sim", "Não"])
        score = st.slider("Score do currículo", 0, 100, 80)
        feedback_bin = 1 if feedback == "Sim" else 0
        if st.button("🔮 Prever resposta"):
            try:
                res = requests.post(f"{API_URL}/predict", json={"tempo_resposta": tempo, "feedback_bin": feedback_bin, "score_curriculo": score}, timeout=60)
                res.raise_for_status(); pred = res.json().get("prediction")
                if pred == 1: st.success("✅ Provável resposta: Respondido"); st.balloons()
                else: st.warning("⚠️ Provável resposta: Ignorado")
                st.caption(f"Resposta da API: {res.json()}")
            except Exception as e: st.error(f"Não consegui falar com a API em {API_URL}. Erro: {e}")
    with right:
        st.markdown('<div class="card"><h3>📊 Base de exemplo</h3><p>Distribuição dos 4 registros de exemplo do dataset do projeto.</p></div>', unsafe_allow_html=True)
        df = pd.DataFrame({"Status": ["Respondido", "Ignorado"], "Quantidade": [2, 2]})
        st.bar_chart(df.set_index("Status"))

elif page == "📄 Currículo x Vaga":
    st.markdown("## 📄 Análise de Currículo x Vaga, grátis")
    uploaded = st.file_uploader("Envie o currículo em PDF", type=["pdf"])
    cv_text = ""
    if uploaded is not None:
        cv_text = extract_pdf_text(uploaded); st.text_area("Texto lido do currículo", cv_text, height=120)
    cv_text = st.text_area("Ou cole o texto do currículo aqui", cv_text, height=150)
    job_text = st.text_area("Cole a descrição da vaga aqui", height=200, placeholder="Ex.: Analista de Dados Júnior, SQL, Python, Power BI, remoto...")
    if st.button("🔍 Analisar match"):
        if not cv_text.strip() or not job_text.strip(): st.warning("Cole o currículo e a vaga para analisar.")
        else:
            score, found, missing = match_score(cv_text, job_text)
            st.metric("Match com a vaga", f"{score}%"); st.progress(score / 100)
            if score >= 80: st.success("Excelente match! Seu currículo já fala a língua da vaga.")
            elif score >= 50: st.info("Bom match, mas dá pra melhorar com alguns ajustes.")
            else: st.warning("Match baixo. Vale adaptar o currículo com as palavras da vaga.")
            c1, c2 = st.columns(2)
            with c1: st.markdown("**✅ Já combina:**"); st.write(", ".join(found[:30]) if found else "Nada encontrado.")
            with c2: st.markdown("**❌ Falta no currículo:**"); st.write(", ".join(missing[:30]) if missing else "Nada faltando.")
            adapted = f"Match: {score}%\n\nJá combina: {', '.join(found)}\n\nFalta: {', '.join(missing)}\n\nSugestão: inclua no resumo as palavras que faltam e que você já domina, e reforce as experiências que usam essas habilidades."
            st.download_button("⬇️ Baixar análise em texto", adapted, file_name="analise-curriculo-vaga.txt")

elif page == "🤖 Assistente de Currículo":
    st.markdown("## 🤖 Assistente de Currículo, grátis")
    st.markdown("Responda as perguntas e receba um resumo adaptado pra vaga, com checklist pra passar no filtro ATS. Ele só usa o que você responder, não inventa experiência.")
    if "bot_answers" not in st.session_state: st.session_state.bot_answers = {}
    job_bot = st.text_area("Cole a descrição da vaga aqui", height=150)
    questions = [("cargo", "Qual cargo você quer?"), ("experiencia", "Qual sua experiência mais forte pra essa vaga? Conte em 1 ou 2 frases, com resultado se tiver."), ("habilidades", "Quais habilidades você já tem que a vaga pede?"), ("resultado", "Qual resultado você já entregou?"), ("formacao", "Qual sua formação?")]
    for key, q in questions:
        st.session_state.bot_answers[key] = st.text_input(q, value=st.session_state.bot_answers.get(key, ""), key=f"bot_{key}")
    if st.button("✨ Gerar resumo adaptado"):
        a = st.session_state.bot_answers
        if not job_bot.strip() or not a.get("cargo"): st.warning("Cole a vaga e responda pelo menos qual cargo você quer.")
        else:
            score2, found2, missing2 = match_score(" ".join([v for v in a.values() if v]), job_bot)
            resumo = f"{a.get('cargo','')} com experiência em {a.get('experiencia','')}\nHabilidades: {a.get('habilidades','')}\nResultado: {a.get('resultado','')}\nFormação: {a.get('formacao','')}"
            st.markdown("**📝 Resumo adaptado pra copiar:**"); st.text_area("Resumo", resumo, height=150)
            st.markdown("**✅ Checklist ATS:**\n- Use as palavras exatas da vaga.\n- Evite tabelas, imagens e colunas.\n- Use títulos claros: Resumo, Experiência, Habilidades, Formação.\n- Coloque números e resultados.\n- Salve em PDF com o nome Cargo_Nome.pdf.")
            st.metric("Match das suas respostas com a vaga", f"{score2}%")
            if missing2: st.markdown(f"**Palavras que ainda faltam:** {', '.join(missing2[:20])}")
            st.download_button("⬇️ Baixar resumo adaptado", resumo, file_name="resumo-adaptado.txt")

elif page == "🔎 Vagas com Match":
    st.markdown("## 🔎 Vagas com Match, grátis")
    cv_search = st.text_area("Cole o texto do seu currículo", height=150)
    vagas_text = st.text_area("Cole as vagas, separadas por ---", height=200, placeholder="Vaga 1...\n---\nVaga 2...")
    if st.button("🔎 Ranquear vagas"):
        if not cv_search.strip() or not vagas_text.strip(): st.warning("Cole o currículo e pelo menos uma vaga.")
        else:
            vagas = [v.strip() for v in vagas_text.split("---") if v.strip()]
            resultados = []
            for v in vagas:
                s, f, m = match_score(cv_search, v); resultados.append((s, v[:80], f, m))
            resultados.sort(reverse=True)
            for s, titulo, f, m in resultados:
                st.metric(titulo + "...", f"{s}% de match"); st.progress(s / 100)
                st.markdown(f"Combina: {', '.join(f[:15])}"); st.markdown(f"Falta: {', '.join(m[:15])}")

elif page == "🗂️ Organizador":
    st.markdown("## 🗂️ Organizador de Candidaturas")
    if "candidaturas" not in st.session_state: st.session_state.candidaturas = []
    with st.form("nova_candidatura"):
        empresa = st.text_input("Empresa"); cargo_org = st.text_input("Cargo")
        status_org = st.selectbox("Etapa", ["Quero me candidatar", "Candidatei", "Entrevista", "Aguardando resposta", "Aprovada", "Não avançou"])
        if st.form_submit_button("➕ Adicionar"):
            if empresa and cargo_org: st.session_state.candidaturas.append({"empresa": empresa, "cargo": cargo_org, "status": status_org})
    for c in st.session_state.candidaturas: st.markdown(f"- **{c['cargo']}** na {c['empresa']} — {c['status']}")
    if st.button("🗑️ Limpar organizador"):
        st.session_state.candidaturas = []; st.rerun()

elif page == "✉️ Carta e Entrevista":
    st.markdown("## ✉️ Carta de Apresentação e Preparação pra Entrevista")
    nome_carta = st.text_input("Seu nome"); cargo_carta = st.text_input("Cargo da vaga"); empresa_carta = st.text_input("Empresa")
    vaga_carta = st.text_area("Descrição da vaga", height=150); exp_carta = st.text_area("Sua experiência mais relevante", height=100)
    if st.button("✉️ Gerar carta"):
        if not nome_carta or not cargo_carta: st.warning("Preencha nome e cargo da vaga.")
        else:
            carta = f"Olá, equipe {empresa_carta}!\n\nMeu nome é {nome_carta} e tenho interesse na vaga de {cargo_carta}. Minha experiência mais relevante é: {exp_carta}\n\nTenho interesse nessa vaga porque meu perfil combina com o que vocês buscam, e estou pronta para contribuir com o time.\n\nFico à disposição para uma conversa.\n\nAtenciosamente,\n{nome_carta}"
            st.text_area("Carta pronta pra copiar", carta, height=220)
            st.download_button("⬇️ Baixar carta", carta, file_name="carta-apresentacao.txt")
    st.divider()
    st.markdown("**🎤 Perguntas prováveis de entrevista:**\n- Conte sobre sua trajetória profissional.\n- Qual projeto você mais se orgulha e por quê?\n- Como você lidou com um desafio técnico ou operacional?\n- Quais ferramentas você domina e como usou elas na prática?\n- Por que você quer essa vaga e o que pode entregar nos primeiros 90 dias?")

elif page == "👤 Conta grátis":
    st.markdown("## 👤 Entrar / Criar conta grátis")
    st.markdown("Crie sua conta grátis para salvar suas análises. Sem cartão, sem plano pago.")
    c1, c2 = st.columns(2)
    with c1:
        if GOOGLE_CLIENT_ID: st.link_button("🔵 Entrar com Google", f"https://accounts.google.com/o/oauth2/v2/auth?client_id={GOOGLE_CLIENT_ID}&redirect_uri={APP_URL}&response_type=code&scope=openid%20email%20profile")
        else: st.markdown('<div class="card"><h3>🔵 Google</h3><p>Em breve, com a chave configurada.</p></div>', unsafe_allow_html=True)
    with c2:
        if LINKEDIN_CLIENT_ID: st.link_button("🔷 Entrar com LinkedIn", f"https://www.linkedin.com/oauth/v2/authorization?client_id={LINKEDIN_CLIENT_ID}&redirect_uri={APP_URL}&response_type=code&scope=openid%20profile%20email")
        else: st.markdown('<div class="card"><h3>🔷 LinkedIn</h3><p>Em breve, com a chave configurada.</p></div>', unsafe_allow_html=True)
    st.divider()
    mode = st.radio("O que você quer fazer?", ["Criar conta grátis", "Entrar"])
    name = st.text_input("Nome") if mode == "Criar conta grátis" else ""
    email = st.text_input("E-mail"); pw = st.text_input("Senha", type="password")
    if mode == "Criar conta grátis":
        if st.button("✨ Criar minha conta grátis"):
            if not name or not email or len(pw) < 4: st.warning("Preencha nome, e-mail e uma senha com pelo menos 4 caracteres.")
            elif create_user(name, email, pw): st.session_state.user = name; st.success("Conta criada! Bem-vinda ao Hiresetby AI."); st.rerun()
            else: st.warning("Já existe uma conta com esse e-mail. Tente entrar.")
    else:
        if st.button("Entrar"):
            user_name = check_user(email, pw)
            if user_name: st.session_state.user = user_name; st.success(f"Bem-vinda de volta, {user_name}!"); st.rerun()
            else: st.error("E-mail ou senha incorretos.")

st.divider()
st.caption("Hiresetby AI • Grátis • Python • XGBoost • FastAPI • Streamlit • Render")
