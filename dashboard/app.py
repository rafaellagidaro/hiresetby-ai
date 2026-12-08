import os
import requests
import streamlit as st
import pandas as pd

API_URL = os.environ.get("API_URL", "http://localhost:8000").rstrip("/")
if not API_URL.startswith("http://") and not API_URL.startswith("https://"):
    API_URL = "https://" + API_URL

st.set_page_config(page_title="Hiresetby AI", page_icon="🚀", layout="wide")

st.markdown("""
<style>
.main { background-color: #0f172a; }
h1 { color: #f8fafc; }
h2, h3 { color: #e2e8f0; }
.stButton>button { background-color: #7c3aed; color: white; border-radius: 12px; padding: 0.6em 1.4em; font-weight: 600; }
</style>
""", unsafe_allow_html=True)

st.title("🚀 Hiresetby AI")
st.markdown("### Previsão de resposta de candidatos, com XGBoost")
st.markdown("Ajuste os valores abaixo e clique em **Prever** para ver a probabilidade de resposta do candidato.")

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
                res = requests.post(
                    f"{API_URL}/predict",
                    json={
                        "tempo_resposta": tempo,
                        "feedback_bin": feedback_bin,
                        "score_curriculo": score,
                    },
                    timeout=30,
                )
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
    st.markdown("Distribuição dos 4 registros de exemplo do dataset do projeto.")
    df = pd.DataFrame({
        "Status": ["Respondido", "Ignorado"],
        "Quantidade": [2, 2],
    })
    st.bar_chart(df.set_index("Status"))
    st.markdown("""
    **Como funciona**
    - Tempo de resposta menor, feedback dado e score alto tendem a aumentar a chance de resposta.
    - O modelo é o XGBoost treinado no projeto, servido pela API FastAPI.
    """)

st.divider()
st.caption("Hiresetby AI • Python • XGBoost • FastAPI • Streamlit • Render")
