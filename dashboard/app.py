import os
import requests
import streamlit as st

API_URL = os.environ.get("API_URL", "http://localhost:8000").rstrip("/")

st.title("Hiresetby AI")

st.write("Previsao de resposta, com XGBoost, a partir de tempo de resposta, feedback e score do curriculo.")

tempo = st.slider("Tempo de resposta", 0, 10)
feedback = st.selectbox("Feedback", [0, 1])
score = st.slider("Score curriculo", 0, 100)

if st.button("Prever"):
    try:
        res = requests.post(
            f"{API_URL}/predict",
            json={
                "tempo_resposta": tempo,
                "feedback_bin": feedback,
                "score_curriculo": score,
            },
            timeout=30,
        )
        res.raise_for_status()
        st.write(res.json())
    except Exception as e:
        st.error(f"Nao consegui falar com a API em {API_URL}. Erro: {e}")
