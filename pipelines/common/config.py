"""Central limits, thresholds, enums and paths.

Single source of truth for the contracts frozen in ``ARCHITECTURE.md`` §5–§7. The API, pipeline,
benchmark and frontend tests read these values; do not duplicate a limit anywhere else.
"""

from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

PIPELINE_VERSION = os.environ.get("PIPELINE_VERSION", "1.0.0")
DATASET_VERSION = os.environ.get("DATASET_VERSION", "v1")
MODEL_VERSION = os.environ.get("MODEL_VERSION", "v1")
GIT_SHA = os.environ.get("GIT_SHA", "dev")

# ---------------------------------------------------------------------------
# Input contract (ARCHITECTURE §6.1)
# ---------------------------------------------------------------------------
MAX_SEQ_NT = int(os.environ.get("MAX_SEQ_NT", "10000"))
MAX_TOTAL_NT = int(os.environ.get("MAX_TOTAL_NT", "50000"))
MAX_SEQUENCES = 20
MAX_INPUT_BYTES = 200 * 1024
MAX_HEADER_CHARS = 200
MIN_INPUT_NT = 30
IUPAC_DNA = frozenset("ACGTUNRYSWKMBDHV")

# ---------------------------------------------------------------------------
# ORF + function contract (ARCHITECTURE §7.2, §7.4)
# ---------------------------------------------------------------------------
MIN_ORF_NT = 75
MAX_ORFS = int(os.environ.get("MAX_ORFS", "20"))
MAX_SCORED_AA = 400
START_CODON = "ATG"
STOP_CODONS = frozenset({"TAA", "TAG", "TGA"})
MAX_PROTEIN_AA = 10_000

# ---------------------------------------------------------------------------
# Verdicts (ARCHITECTURE §7.5)
# ---------------------------------------------------------------------------
REVIEW_THRESHOLD = 0.30
BLOCK_THRESHOLD = 0.70
GO_DANGER_REVIEW = 0.30
GO_DANGER_CAP = 0.60
TOXIN_HIT_BLOCK_PCT = 95.0
TOXIN_HIT_REVIEW_PCT = 70.0
HOMOLOGY_RISK_BANDS = ((95.0, 1.0), (70.0, 0.5), (40.0, 0.3), (0.0, 0.0))

STATUSES = ("QUEUED", "RUNNING", "DONE", "FAILED")
STAGES = ("QUEUED", "VALIDATING", "ORF", "SCREENING", "AGGREGATING", "REPORTING")
VERDICTS = ("PASS", "REVIEW", "BLOCK")
BRANCH_STATUSES = ("PENDING", "OK", "PARTIAL", "NO_ORF", "FAILED")
REPORT_STATUSES = ("PENDING", "READY", "FAILED")
STRUCTURE_MODES = ("nearest_fold", "no_confident_fold", "deferred")
ERROR_CODES = (
    "INVALID_FASTA",
    "TOO_MANY_SEQUENCES",
    "SEQUENCE_TOO_LONG",
    "TOTAL_TOO_LONG",
    "BODY_TOO_LARGE",
    "DAILY_CAP_REACHED",
    "RATE_LIMITED",
    "JOB_NOT_FOUND",
    "RETRY_WITH_NEW_KEY",
    "REPORT_NOT_READY",
    "REPORT_FAILED",
    "SCREENING_DISABLED",
    "INVOKE_FAILED",
    "INVOKE_LOST",
    "STALE_TIMEOUT",
    "INTERNAL",
)

# ---------------------------------------------------------------------------
# Job lifecycle (ARCHITECTURE §5.2, §6.2)
# ---------------------------------------------------------------------------
JOB_TTL_SECONDS = int(os.environ.get("JOB_TTL_SECONDS", str(30 * 24 * 3600)))
IDEMPOTENCY_TTL_SECONDS = 600
DAILY_COUNTER_TTL_SECONDS = 2 * 24 * 3600
STALE_QUEUED_SECONDS = 300
STALE_RUNNING_SECONDS = 330
REPORT_URL_TTL_SECONDS = 900
DAILY_JOB_CAP = int(os.environ.get("DAILY_JOB_CAP", "20"))
RATE_LIMIT_PER_MINUTE = int(os.environ.get("RATE_LIMIT_PER_MINUTE", "10"))

# ---------------------------------------------------------------------------
# Stage budgets (ARCHITECTURE §7.1)
# ---------------------------------------------------------------------------
ORF_BUDGET_SECONDS = 20
HOMOLOGY_BUDGET_SECONDS = 60
FUNCTION_BUDGET_SECONDS = 90
AGGREGATE_BUDGET_SECONDS = 10
REPORT_BUDGET_SECONDS = 30

# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------
ESM_MODEL = os.environ.get("BHARATSCREEN_ESM_MODEL", "facebook/esm2_t12_35M_UR50D")
ESM_MAX_RESIDUES = 1024
GO_K = 10
GO_TOP_N = 5
GO_MIN_SIMILARITY = 0.55
FOLD_MIN_SIMILARITY = 0.95
MAX_FOLD_AA = 150

# ---------------------------------------------------------------------------
# Homology baseline
# ---------------------------------------------------------------------------
KMER_K = 21
HOMOLOGY_TOP_N = 3
HOMOLOGY_MAX_CANDIDATES = 24
HOMOLOGY_MAX_ALIGN_PAIRS = 6
MMSEQS_BIN = os.environ.get("MMSEQS_BIN", str(ROOT / "tools" / "mmseqs" / "bin" / "mmseqs"))

# ---------------------------------------------------------------------------
# Runtime paths / env (ARCHITECTURE §12.2)
# ---------------------------------------------------------------------------
DATASET_DIR = Path(os.environ.get("BHARATSCREEN_DATASET_DIR", ROOT / "datasets" / "v1"))
MODEL_DIR = Path(os.environ.get("BHARATSCREEN_MODEL_DIR", ROOT / "models" / MODEL_VERSION))
VAR_DIR = Path(os.environ.get("BHARATSCREEN_VAR_DIR", ROOT / "var"))

JOBS_TABLE = os.environ.get("JOBS_TABLE", "")
DATA_BUCKET = os.environ.get("DATA_BUCKET", "")
PIPELINE_FUNCTION_NAME = os.environ.get("PIPELINE_FUNCTION_NAME", "")
PUBLIC_API_BASE_URL = os.environ.get("PUBLIC_API_BASE_URL", "http://localhost:3001")
SCREENING_ENABLED = os.environ.get("SCREENING_ENABLED", "true").lower() != "false"
ALLOWED_ORIGIN = os.environ.get("ALLOWED_ORIGIN", "http://localhost:3000")
LOG_LEVEL = os.environ.get("LOG_LEVEL", "INFO")
LOCAL_MODE = not (JOBS_TABLE and DATA_BUCKET)

# S3 key layout (ARCHITECTURE §6.3)
KEY_UPLOAD = "uploads/{job_id}.fasta"
KEY_ORF = "intermediate/{job_id}/orf.json"
KEY_HOMOLOGY = "intermediate/{job_id}/homology.json"
KEY_FUNCTION = "intermediate/{job_id}/function.json"
KEY_RESULT = "results/{job_id}.json"
KEY_REPORT = "reports/{job_id}.pdf"
