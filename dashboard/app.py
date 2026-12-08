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

st.set_page_config(page_title="Hiresetby AI", page_icon="🚀", layout="wide")

# ---------- conta gratis, simples, local ----------
DB_PATH = "users.db"

def init_db():
    conn = sqlite3.connect(DB_PATH)
    conn.execute("CREATE TABLE IF NOT EXISTS users (email TEXT PRIMARY KEY, name TEXT, password_hash TEXT)")
    conn.commit()
    conn.close()

def hash_pw(pw):
    return hashlib.sha256(pw.encode()).hexdigest()

def create_user(name, email, pw):
    init_db()
    conn = sqlite3.connect(DB_PATH)
    try:
        conn.execute("INSERT INTO users VALUES (?, ?, ?)", (email.lower(), name, hash_pw(pw)))
        conn.commit()
        return True
    except sqlite3.IntegrityError:
        return False
    finally:
        conn.close()

def check_user(email, pw):
    init_db()
    conn = sqlite3.connect(DB_PATH)
    row = conn.execute("SELECT name, password_hash FROM users WHERE email=?", (email.lower(),)).fetchone()
    conn.close()
    if row and row[1] == hash_pw(pw):
        return row[0]
    return None

init_db()
if "user" not in st.session_state:
    st.session_state.user = None

# ---------- match curriculo x vaga ----------
STOPWORDS = set("de da do das dos em para com por um uma uns umas e ou se que ao aos a o os as no na nos nas seu sua seus suas como mais sem ao que".split())

def keywords(text):
    text = text.lower()
    words = re.findall(r"[a-zà-ú0-9\+\#\.]+", text)
    out = []
    for w in words:
        if len(w) < 3 or w in STOPWORDS:
            continue
        if w not in out:
            out.append(w)
    return out

def extract_pdf_text(uploaded):
    try:
        from pypdf import PdfReader
        reader = PdfReader(uploaded)
        return "\n".join([p.extract_text() or "" for p in reader.pages])
    except Exception as e:
        return f"Erro ao ler o PDF: {e}"

def match_score(cv_text, job_text):
    cv_words = set(keywords(cv_text))
    job_words = keywords(job_text)
    found = [w for w in job_words if w in cv_words]
    missing = [w for w in job_words if w not in cv_words]
    score = int(round(100 * len(found) / len(job_words))) if job_words else 0
    return score, found, missing

# ---------- layout ----------
st.title("🚀 Hiresetby AI")
st.markdown("### Previsão de resposta, análise de currículo e match com a vaga, grátis")

if st.session_state.user:
    st.success(f"Olá, {st.session_state.user}! Você está logada.")
    if st.button("Sair"):
        st.session_state.user = None
        st.rerun()

tab1, tab2, tab3, tab4, tab5, tab6, tab7 = st.tabs(["🔮 Previsão", "📄 Currículo x Vaga", "👤 Entrar / Criar conta grátis", "🤖 Assistente de Currículo", "🔎 Vagas com Match", "🗂️ Organizador", "✉️ Carta e Entrevista"])

with tab1:
    col1, col2, col3 = st.columns(3)
    col1.metric("Modelo", "XGBoost")
    col2.metric("Variáveis", "3")
    col3.metric("API", "Online")
    st.divider()
    left, right = st.columns([1, 1])
    with left:
        st.subheader("✏️ Dados do candidato")
        tempo = st.slider("Tempo de resposta (dias)", 0, 10, 3)
        feedback = st.selectbox("Feedback dado?", ["Sim", "Não"])
        score = st.slider("Score do currículo", 0, 100, 80)
        feedback_bin = 1 if feedback == "Sim" else 0
        if st.button("🔮 Prever resposta"):
            with st.spinner("Consultando a API..."):
                try:
                    res = requests.post(f"{API_URL}/predict", json={"tempo_resposta": tempo, "feedback_bin": feedback_bin, "score_curriculo": score}, timeout=30)
                    res.raise_for_status()
                    pred = res.json().get("prediction")
                    if pred == 1:
                        st.success("✅ Provável resposta: Respondido")
                        st.balloons()
                    else:
                        st.warning("⚠️ Provável resposta: Ignorado")
                    st.caption(f"Resposta da API: {res.json()}")
                except Exception as e:
                    st.error(f"Não consegui falar com a API em {API_URL}. Erro: {e}")
    with right:
        st.subheader("📊 Base de exemplo")
        df = pd.DataFrame({"Status": ["Respondido", "Ignorado"], "Quantidade": [2, 2]})
        st.bar_chart(df.set_index("Status"))
        st.markdown("Tempo de resposta menor, feedback dado e score alto tendem a aumentar a chance de resposta.")

with tab2:
    st.subheader("📄 Análise de Currículo x Vaga, grátis")
    st.markdown("Envie o currículo em PDF ou cole o texto dele, cole a descrição da vaga e veja o match, o que já combina e o que falta.")
    uploaded = st.file_uploader("Envie o currículo em PDF", type=["pdf"])
    cv_text = ""
    if uploaded is not None:
        cv_text = extract_pdf_text(uploaded)
        st.text_area("Texto lido do currículo", cv_text, height=150)
    cv_text = st.text_area("Ou cole o texto do currículo aqui", cv_text, height=150, key="cv_paste")
    job_text = st.text_area("Cole a descrição da vaga aqui", height=200, placeholder="Ex.: Analista de Dados Júnior, SQL, Python, Power BI, remoto...")
    if st.button("🔍 Analisar match"):
        if not cv_text.strip() or not job_text.strip():
            st.warning("Cole o currículo e a vaga para analisar.")
        else:
            score, found, missing = match_score(cv_text, job_text)
            st.metric("Match com a vaga", f"{score}%")
            st.progress(score / 100)
            if score >= 80:
                st.success("Excelente match! Seu currículo já fala a língua da vaga.")
            elif score >= 50:
                st.info("Bom match, mas dá pra melhorar com alguns ajustes.")
            else:
                st.warning("Match baixo. Vale adaptar o currículo com as palavras da vaga.")
            c1, c2 = st.columns(2)
            with c1:
                st.markdown("**✅ Já combina:**")
                st.write(", ".join(found[:30]) if found else "Nada encontrado.")
            with c2:
                st.markdown("**❌ Falta no currículo:**")
                st.write(", ".join(missing[:30]) if missing else "Nada faltando.")
            st.markdown("**💡 Como adaptar, sem inventar experiência:**")
            st.markdown("- Inclua as palavras que faltam, só se você realmente já fez ou estudou aquilo.\n- Reescreva o resumo e as experiências usando os termos da vaga.\n- Coloque as habilidades que batem logo no começo do currículo.")
            adapted = f"Match: {score}%\n\nJá combina: {', '.join(found)}\n\nFalta: {', '.join(missing)}\n\nSugestão: inclua no resumo as palavras que faltam e que você já domina, e reforce as experiências que usam essas habilidades."
            st.download_button("⬇️ Baixar análise em texto", adapted, file_name="analise-curriculo-vaga.txt")

with tab3:
    st.subheader("👤 Entrar / Criar conta grátis")
    st.markdown("Crie sua conta grátis para salvar suas análises. Sem cartão, sem plano pago.")
    if GOOGLE_CLIENT_ID:
        st.link_button("🔵 Entrar com Google", f"https://accounts.google.com/o/oauth2/v2/auth?client_id={GOOGLE_CLIENT_ID}&redirect_uri={APP_URL}&response_type=code&scope=openid%20email%20profile")
    else:
        st.info("Entrar com Google: disponível assim que a chave do Google for configurada no Render. Por enquanto, crie a conta grátis por e-mail abaixo.")
    if LINKEDIN_CLIENT_ID:
        st.link_button("🔷 Entrar com LinkedIn", f"https://www.linkedin.com/oauth/v2/authorization?client_id={LINKEDIN_CLIENT_ID}&redirect_uri={APP_URL}&response_type=code&scope=openid%20profile%20email")
    else:
        st.info("Entrar com LinkedIn: disponível assim que a chave do LinkedIn for configurada no Render.")
    st.divider()
    mode = st.radio("O que você quer fazer?", ["Criar conta grátis", "Entrar"])
    name = st.text_input("Nome") if mode == "Criar conta grátis" else ""
    email = st.text_input("E-mail")
    pw = st.text_input("Senha", type="password")
    if mode == "Criar conta grátis":
        if st.button("✨ Criar minha conta grátis"):
            if not name or not email or len(pw) < 4:
                st.warning("Preencha nome, e-mail e uma senha com pelo menos 4 caracteres.")
            elif create_user(name, email, pw):
                st.session_state.user = name
                st.success("Conta criada! Bem-vinda ao Hiresetby AI.")
                st.rerun()
            else:
                st.warning("Já existe uma conta com esse e-mail. Tente entrar.")
    else:
        if st.button("Entrar"):
            user_name = check_user(email, pw)
            if user_name:
                st.session_state.user = user_name
                st.success(f"Bem-vinda de volta, {user_name}!")
                st.rerun()
            else:
                st.error("E-mail ou senha incorretos.")

with tab4:
    st.subheader("🤖 Assistente de Currículo, grátis")
    st.markdown("Responda as perguntas do bot e ele monta um resumo adaptado pra vaga, com checklist pra passar no filtro ATS. Ele só usa o que você responder, não inventa experiência.")
    if "bot_answers" not in st.session_state:
        st.session_state.bot_answers = {}
    if "bot_step" not in st.session_state:
        st.session_state.bot_step = 0
    questions = [
        ("cargo", "Qual cargo você quer? Ex.: Analista de Dados Júnior"),
        ("experiencia", "Qual sua experiência mais forte pra essa vaga? Conte em 1 ou 2 frases, com resultado se tiver."),
        ("habilidades", "Quais habilidades você já tem que a vaga pede? Ex.: SQL, Python, Power BI"),
        ("resultado", "Qual resultado você já entregou? Ex.: 120 assinaturas, 94,2% de acurácia, 15 criadores"),
        ("formacao", "Qual sua formação? Ex.: Ciência da Computação, FIAP, em andamento"),
    ]
    job_bot = st.text_area("Cole a descrição da vaga aqui", height=150, key="bot_job")
    for i, (key, q) in enumerate(questions):
        st.session_state.bot_answers[key] = st.text_input(q, value=st.session_state.bot_answers.get(key, ""), key=f"bot_{key}")
    if st.button("✨ Gerar resumo adaptado"):
        a = st.session_state.bot_answers
        if not job_bot.strip() or not a.get("cargo"):
            st.warning("Cole a vaga e responda pelo menos qual cargo você quer.")
        else:
            score2, found2, missing2 = match_score(" ".join([v for v in a.values() if v]), job_bot)
            resumo = (
                f"{a.get('cargo','')} com experiência em {a.get('experiencia','')}\n"
                f"Habilidades: {a.get('habilidades','')}\n"
                f"Resultado: {a.get('resultado','')}\n"
                f"Formação: {a.get('formacao','')}"
            )
            st.markdown("**📝 Resumo adaptado pra copiar:**")
            st.text_area("Resumo", resumo, height=150)
            st.markdown("**✅ Checklist ATS:**")
            st.markdown(
                "- Use as palavras exatas da vaga no resumo e nas habilidades.\n"
                "- Evite tabelas, imagens e colunas, o ATS lê melhor texto simples.\n"
                "- Use títulos claros: Resumo, Experiência, Habilidades, Formação.\n"
                "- Coloque números e resultados sempre que puder.\n"
                "- Salve em PDF com o nome Cargo_Nome.pdf."
            )
            st.metric("Match das suas respostas com a vaga", f"{score2}%")
            if missing2:
                st.markdown(f"**Palavras da vaga que ainda faltam nas suas respostas:** {', '.join(missing2[:20])}")
                st.markdown("Só inclua as que você realmente já fez ou estudou.")
            st.download_button("⬇️ Baixar resumo adaptado", resumo, file_name="resumo-adaptado.txt")

with tab5:
    st.subheader("🔎 Vagas com Match, grátis")
    st.markdown("Cole até 3 descrições de vaga, uma por bloco, e veja qual combina mais com o seu currículo. A nota é calculada com as palavras da vaga que já estão no seu currículo.")
    cv_search = st.text_area("Cole o texto do seu currículo", height=150, key="cv_search")
    vagas_text = st.text_area("Cole as vagas, separadas por ---", height=200, placeholder="Vaga 1...\n---\nVaga 2...\n---\nVaga 3...")
    if st.button("🔎 Ranquear vagas"):
        if not cv_search.strip() or not vagas_text.strip():
            st.warning("Cole o currículo e pelo menos uma vaga.")
        else:
            vagas = [v.strip() for v in vagas_text.split("---") if v.strip()]
            resultados = []
            for v in vagas:
                s, f, m = match_score(cv_search, v)
                resultados.append((s, v[:80], f, m))
            resultados.sort(reverse=True)
            for s, titulo, f, m in resultados:
                st.metric(titulo + "...", f"{s}% de match")
                st.progress(s / 100)
                st.markdown(f"Combina: {', '.join(f[:15])}")
                st.markdown(f"Falta: {', '.join(m[:15])}")

with tab6:
    st.subheader("🗂️ Organizador de Candidaturas")
    st.markdown("Anote onde você já se candidatou e em que etapa está. Grátis, sem limite.")
    if "candidaturas" not in st.session_state:
        st.session_state.candidaturas = []
    with st.form("nova_candidatura"):
        empresa = st.text_input("Empresa")
        cargo_org = st.text_input("Cargo")
        status_org = st.selectbox("Etapa", ["Quero me candidatar", "Candidatei", "Entrevista", "Aguardando resposta", "Aprovada", "Não avançou"])
        if st.form_submit_button("➕ Adicionar"):
            if empresa and cargo_org:
                st.session_state.candidaturas.append({"empresa": empresa, "cargo": cargo_org, "status": status_org})
    for c in st.session_state.candidaturas:
        st.markdown(f"- **{c['cargo']}** na {c['empresa']} — {c['status']}")
    if st.button("🗑️ Limpar organizador"):
        st.session_state.candidaturas = []
        st.rerun()

with tab7:
    st.subheader("✉️ Carta de Apresentação e Preparação pra Entrevista")
    st.markdown("Gera a carta pra vaga e perguntas prováveis de entrevista, com base no currículo e na vaga.")
    nome_carta = st.text_input("Seu nome", key="carta_nome")
    cargo_carta = st.text_input("Cargo da vaga", key="carta_cargo")
    empresa_carta = st.text_input("Empresa", key="carta_empresa")
    vaga_carta = st.text_area("Descrição da vaga", height=150, key="carta_vaga")
    exp_carta = st.text_area("Sua experiência mais relevante", height=100, key="carta_exp")
    if st.button("✉️ Gerar carta"):
        if not nome_carta or not cargo_carta:
            st.warning("Preencha nome e cargo da vaga.")
        else:
            carta = (
                f"Olá, equipe {empresa_carta}!\n\n"
                f"Meu nome é {nome_carta} e tenho interesse na vaga de {cargo_carta}. "
                f"Minha experiência mais relevante é: {exp_carta}\n\n"
                f"Tenho interesse nessa vaga porque meu perfil combina com o que vocês buscam, "
                f"e estou pronta para contribuir com o time.\n\n"
                f"Fico à disposição para uma conversa.\n\nAtenciosamente,\n{nome_carta}"
            )
            st.text_area("Carta pronta pra copiar", carta, height=220)
            st.download_button("⬇️ Baixar carta", carta, file_name="carta-apresentacao.txt")
    st.divider()
    st.markdown("**🎤 Perguntas prováveis de entrevista:**")
    st.markdown(
        "- Conte sobre sua trajetória profissional.\n"
        "- Qual projeto você mais se orgulha e por quê?\n"
        "- Como você lidou com um desafio técnico ou operacional?\n"
        "- Quais ferramentas você domina e como usou elas na prática?\n"
        "- Por que você quer essa vaga e o que pode entregar nos primeiros 90 dias?"
    )
    st.markdown("Dica: responda com exemplo real, resultado e número sempre que puder.")

st.divider()
st.caption("Hiresetby AI • Grátis • Python • XGBoost • FastAPI • Streamlit • Render")
