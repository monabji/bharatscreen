.PHONY: help install test lint fmt dataset embeddings train bench api web build smoke sam-validate deploy clean

PY := .venv/bin/python
PIP := uv pip install --python $(PY)

help:
	@echo "BharatScreen targets"
	@echo "  make install      create .venv and install Python deps"
	@echo "  make test         run pytest"
	@echo "  make lint         ruff + eslint"
	@echo "  make dataset      rebuild datasets/v1 (fetches public accessions)"
	@echo "  make embeddings   precompute ESM-2 embeddings for the dataset"
	@echo "  make train        train the toxin head + build the GO index"
	@echo "  make bench        run the full benchmark -> benchmark.csv + metrics.json"
	@echo "  make api          run the screening API on :8000"
	@echo "  make web          run the Next.js frontend on :3000"
	@echo "  make smoke        end-to-end smoke test (upload -> verdict -> PDF)"
	@echo "  make sam-validate validate the SAM template (needs aws-sam-cli)"
	@echo "  make deploy       build + deploy the AWS stack (needs credentials)"

install:
	uv venv .venv --python 3.12
	$(PIP) -r requirements.txt
	cd frontend && npm install

test:
	$(PY) -m pytest -q

lint:
	$(PY) -m ruff check .
	cd frontend && npm run lint

fmt:
	$(PY) -m ruff format .

dataset:
	$(PY) -m pipelines.dataset.build

embeddings:
	$(PY) -m pipelines.toxin_go.embed --all

train:
	$(PY) -m pipelines.toxin_go.train_toxin

bench:
	$(PY) -m pipelines.benchmark.run

api:
	$(PY) -m uvicorn api.local_server:app --reload --port 8000

web:
	cd frontend && npm run dev

build:
	cd frontend && npm run build

smoke:
	$(PY) scripts/smoke.py

sam-validate:
	sam validate --template infra/template.yaml --region ap-south-1

deploy:
	cd infra && ./deploy.sh

clean:
	rm -rf var tmp .pytest_cache .ruff_cache frontend/.next frontend/out
