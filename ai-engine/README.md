# Scholarship Navigator AI Engine

FastAPI recommendation ranking service using scikit-learn TF-IDF similarity and structured eligibility alignment.

## Run locally

```bash
venv\Scripts\uvicorn main:app --host 0.0.0.0 --port 8000
```

## Optional Internal Auth

Set `AI_SERVICE_KEY` in both `ai-engine` and `backend/.env` to require the `X-Internal-Key` header on `POST /recommend`.

## Run ranking evaluation

```bash
venv\Scripts\python eval_ranking.py
```
