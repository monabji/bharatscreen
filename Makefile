.PHONY: help setup install test lint fmt dataset db embeddings train models examples bench api web build smoke preflight docs sam-validate deploy seed clean

PY := .venv/bin/python
PIP := uv pip install --python $(PY)

help:
	@echo "Obex targets"
	@echo "  make setup        create .venv, install Python + frontend deps, fetch MMseqs2"
	@echo "  make test         run pytest"
	@echo "  make lint         ruff + eslint"
	@echo "  make dataset      rebuild datasets/v1 from public accessions"
	@echo "  make db           build the MMseqs2 native DNA database"
	@echo "  make models       dataset -> db -> embeddings -> toxin head -> ONNX int8"
	@echo "  make examples     regenerate cached demo JSON + PDFs"
	@echo "  make bench        run the benchmark and refresh frontend data"
	@echo "  make api          run the screening API on :3001"
	@echo "  make web          run the Next.js frontend on :3000"
	@echo "  make smoke        end-to-end smoke test against the local API"
	@echo "  make preflight    pre-demo checks (models, data, API, static export)"
	@echo "  make docs         build Idea Brief / Build Summary / Policy PDFs"
	@echo "  make sam-validate validate the SAM template"
	@echo "  make deploy       build + deploy the AWS stack (needs credentials)"

setup: install

install:
	uv venv .venv --python 3.12
	$(PIP) -r requirements.txt
	cd frontend && npm install
	./scripts/get_mmseqs.sh
	chmod +x scripts/*.sh infra/deploy.sh

test:
	$(PY) -m pytest -q

lint:
	$(PY) -m ruff check .
	cd frontend && npm run lint

fmt:
	$(PY) -m ruff format .

dataset:
	$(PY) -m pipelines.dataset.build
	$(PY) scripts/verify_dataset.py

db:
	$(PY) -m pipelines.homology.build_db

embeddings:
	$(PY) -m pipelines.toxin_go.train_toxin

train:
	$(PY) -m pipelines.toxin_go.train_toxin

models: dataset db train

examples:
	$(PY) -m pipelines.benchmark.examples

bench:
	$(PY) -m pipelines.benchmark.run
	$(PY) -m pipelines.benchmark.examples
	cp benchmark.csv frontend/public/data/benchmark.csv
	$(PY) scripts/build_chart_data.py

api:
	$(PY) -m uvicorn api.local_server:app --reload --port 3001

web:
	cd frontend && npm run dev

build:
	cd frontend && npm run build

smoke:
	$(PY) scripts/smoke.py $(URL)

preflight: build
	./scripts/preflight.sh $(URL)

docs:
	$(PY) scripts/make_docs_pdf.py

sam-validate:
	sam validate --template infra/template.yaml --region ap-southeast-2

deploy:
	cd infra && ./deploy.sh

seed:
	./scripts/seed_s3.sh "$${BUCKET:?set BUCKET}" "$${AWS_REGION:-ap-southeast-2}"

clean:
	rm -rf var tmp .pytest_cache .ruff_cache frontend/.next frontend/out docs/out
