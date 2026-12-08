# Hiresetby AI — Web (padrão JobStep, gratuito)

Site estático, rápido, sem build. Original Hiresetby, sem copiar texto, logo ou marca do JobStep. Segue o padrão aprovado: fundo creme, laranja, hero grande, cabeçalho em pílula, nota em anel 0 a 100, vagas com match em %, Kanban, assistente guiado uma pergunta por tela, valor antes do cadastro.

## O que tem

- Landing: hero original, Como funciona em 3 passos, 6 cartões de recursos, FAQ, CTA final
- Verificador ATS / Currículo x Vaga: colar texto ou PDF (pdf.js no navegador), nota 0 a 100 em anel, Abrangência / Estrutura / Clareza, palavras que combinam e que faltam, baixar análise
- Assistente de Currículo: 5 perguntas, uma por tela, barra de progresso, resumo adaptado + checklist ATS + match
- Vagas com Match: currículo + até 3 vagas separadas por `---`, ranking por match
- Organizador Kanban: Sugestões, Preparação, Entrevista, Proposta, salvo em localStorage
- Carta e Entrevista: gera carta, baixa em texto, 5 perguntas prováveis
- Previsão XGBoost: chama `https://hiresetby-api.onrender.com/predict` com tempo_resposta, feedback_bin, score_curriculo. No plano free a API pode levar até 1 minuto pra acordar; o site avisa e não trava.
- Conta grátis: só e-mail e senha, salvo em localStorage. Sem Google, sem LinkedIn.

## Rodar local

```bash
cd workspace/hiresetby-web
python3 -m http.server 8000
# abrir http://localhost:8000
```

Não precisa de `npm install` nem build.

## Deploy no Vercel

Opção 1, pelo site: crie um projeto no Vercel, importe o repositório com esta pasta como raiz, framework **Other**, sem comando de build, diretório de saída `.` (a raiz).

Opção 2, pela CLI:

```bash
cd workspace/hiresetby-web
npx vercel
```

O `vercel.json` já está incluído e serve `index.html` como SPA.

## Estrutura

```
workspace/hiresetby-web/
  index.html   # landing + todas as ferramentas
  styles.css   # tema creme/laranja, responsivo
  app.js       # navegação, match, assistente, Kanban, carta, previsão, conta
  vercel.json  # deploy estático no Vercel
  README.md
```

## Aviso honesto

O modelo de previsão é um exemplo com 3 variáveis e uma base pequena, não um modelo de churn com milhares de clientes. Não repetir a alegação de 94,2% sem reconciliar código, LinkedIn e portfólio.
