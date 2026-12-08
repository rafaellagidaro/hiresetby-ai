# Hiresetby AI

Plataforma gratuita para quem está procurando emprego: previsão de resposta, análise de currículo x vaga, match com vagas, organizador de candidaturas, assistente de currículo com checklist ATS, carta de apresentação e preparação para entrevista.

## No ar

- Dashboard: https://hiresetby-dashboard.onrender.com
- API: https://hiresetby-api.onrender.com

## O que o site faz, grátis

1. **Previsão** — modelo XGBoost que prevê se um candidato tende a responder ou ser ignorado, a partir de tempo de resposta, feedback e score do currículo.
2. **Currículo x Vaga** — envie o currículo em PDF ou cole o texto, cole a descrição da vaga e veja o match de 0 a 100, o que já combina e o que falta.
3. **Entrar / Criar conta grátis** — conta por e-mail e senha, sem cartão e sem plano pago. Login com Google e LinkedIn fica disponível quando as chaves de OAuth forem configuradas no Render.
4. **Assistente de Currículo** — bot que faz perguntas sobre cargo, experiência, habilidades, resultados e formação, e monta um resumo adaptado, com checklist para passar no filtro ATS. Ele só usa o que você responder, não inventa experiência.
5. **Vagas com Match** — cole o currículo e até 3 vagas, e veja qual combina mais.
6. **Organizador de Candidaturas** — anote empresa, cargo e etapa: quero me candidatar, candidatei, entrevista, aguardando resposta, aprovada ou não avançou.
7. **Carta e Entrevista** — gera a carta de apresentação para a vaga e mostra perguntas prováveis de entrevista.

## Stack

- Python
- XGBoost, scikit-learn, SHAP
- FastAPI, SQLAlchemy
- Streamlit
- Render, plano free

## Estrutura

- `api/app.py` — API FastAPI, endpoints `/predict` e `/explain`
- `dashboard/app.py` — app Streamlit com as 7 abas
- `src/models/train.py` — treino com XGBoost, divisão estratificada e scale_pos_weight
- `src/explain/shap_explainer.py` — SHAP com summary_plot e force_plot
- `src/features/build_features.py` — criação das variáveis binárias
- `src/data/load_data.py` — leitura do dataset
- `models/model.pkl` — modelo treinado
- `render.yaml` — deploy no Render, API e dashboard

## Rodar localmente

```bash
pip install -r requirements.txt
python pipeline.py
uvicorn api.app:app --reload
streamlit run dashboard/app.py
```

## Aviso honesto

O modelo atual prevê Respondido ou Ignorado, com 3 variáveis: tempo de resposta, feedback e score do currículo. O dataset de exemplo do repositório tem 4 linhas, então ele é um exemplo de funcionamento, não um modelo de churn de clientes com base grande. Para virar um modelo de churn de verdade, seria preciso trocar o dataset e as variáveis por dados de clientes e cancelamento.
