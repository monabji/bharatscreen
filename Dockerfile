# syntax=docker/dockerfile:1
# BharatScreen pipeline image — one image, one handler per Lambda (ImageConfig.Command).
# CPU-only torch keeps the image deployable and the 1024 MB Lambda viable.
FROM public.ecr.aws/lambda/python:3.12

ENV PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    TRANSFORMERS_NO_ADVISORY_WARNINGS=1 \
    TOKENIZERS_PARALLELISM=false

# CPU torch first, from the CPU index, so no CUDA wheels are pulled in.
COPY requirements.txt ${LAMBDA_TASK_ROOT}/requirements.txt
RUN python -m pip install --upgrade pip \
 && python -m pip install torch --index-url https://download.pytorch.org/whl/cpu \
 && python -m pip install -r ${LAMBDA_TASK_ROOT}/requirements.txt

COPY pipelines ${LAMBDA_TASK_ROOT}/pipelines
COPY api ${LAMBDA_TASK_ROOT}/api
COPY models ${LAMBDA_TASK_ROOT}/models
COPY datasets/v1 ${LAMBDA_TASK_ROOT}/datasets/v1
COPY policy ${LAMBDA_TASK_ROOT}/policy

ENV BHARATSCREEN_MODEL_DIR=${LAMBDA_TASK_ROOT}/models \
    BHARATSCREEN_DATASET_DIR=${LAMBDA_TASK_ROOT}/datasets/v1 \
    HF_HOME=/tmp/hf \
    SENTENCE_TRANSFORMERS_HOME=/tmp/hf

# Default handler; each Lambda overrides this with ImageConfig.Command.
CMD ["api.handler.api_handler"]
