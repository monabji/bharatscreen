"""Central limits and thresholds.

Every number that affects a score or a rejection lives here so the report, the API, the
benchmark and the safety note cannot drift apart.
"""

from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

# ---------------------------------------------------------------------------
# Input validation (PRD F1)
# ---------------------------------------------------------------------------
MAX_SEQ_NT = 10_000
MAX_SEQUENCES = 20
MAX_INPUT_BYTES = 256 * 1024
MIN_INPUT_NT = 30
MAX_HEADER_CHARS = 200

# IUPAC nucleotide alphabet. Ambiguity codes are accepted (real orders contain them) and
# counted, never silently rewritten into A/C/G/T.
IUPAC_DNA = frozenset("ACGTUNRYSWKMBDHV")

# ---------------------------------------------------------------------------
# ORF detection (PRD §5 step 2)
# ---------------------------------------------------------------------------
MIN_ORF_NT = 75
START_CODON = "ATG"
STOP_CODONS = frozenset({"TAA", "TAG", "TGA"})
MAX_ORFS_KEPT = 50
MAX_PROTEIN_AA = 5_000

# ---------------------------------------------------------------------------
# Verdict thresholds (PRD §5 step 5) — single source of truth
# ---------------------------------------------------------------------------
REVIEW_THRESHOLD = 0.30
BLOCK_THRESHOLD = 0.70

# Homology component of the aggregate score. Deterministic piecewise map from % identity to a
# risk contribution; >=95% identity to a toxin reference is an automatic BLOCK.
HOMOLOGY_BANDS = (
    (95.0, 1.00),
    (70.0, 0.60),
    (40.0, 0.20),
    (0.0, 0.00),
)

# Structure is deferred above this length (PRD §5 step 4b).
MAX_FOLD_AA = 150

# ---------------------------------------------------------------------------
# Runtime paths / env
# ---------------------------------------------------------------------------
DATASET_DIR = Path(os.environ.get("BHARATSCREEN_DATASET_DIR", ROOT / "datasets" / "v1"))
MODEL_DIR = Path(os.environ.get("BHARATSCREEN_MODEL_DIR", ROOT / "models"))
VAR_DIR = Path(os.environ.get("BHARATSCREEN_VAR_DIR", ROOT / "var"))

JOBS_TABLE = os.environ.get("JOBS_TABLE", "")
REPORTS_BUCKET = os.environ.get("REPORTS_BUCKET", "")
UPLOADS_BUCKET = os.environ.get("UPLOADS_BUCKET", REPORTS_BUCKET)
JOB_TTL_DAYS = int(os.environ.get("JOB_TTL_DAYS", "30"))
REPORT_URL_TTL_SECONDS = 3600

# ESM-2 checkpoint. 35M is the largest variant that fits a 1024 MB Lambda with headroom.
ESM_MODEL = os.environ.get("BHARATSCREEN_ESM_MODEL", "facebook/esm2_t12_35M_UR50D")
ESM_MAX_RESIDUES = int(os.environ.get("BHARATSCREEN_ESM_MAX_RESIDUES", "1024"))

# Cosine kNN settings for GO transfer.
GO_K = 10
GO_TOP_N_PER_ASPECT = 5
GO_MIN_SIMILARITY = 0.55

# Homology baseline
KMER_K = 21
HOMOLOGY_TOP_N = 3
HOMOLOGY_MAX_CANDIDATES = 24
HOMOLOGY_MAX_ALIGN_PAIRS = 6

# API
RATE_LIMIT_PER_MINUTE = int(os.environ.get("RATE_LIMIT_PER_MINUTE", "10"))
JOB_TIMEOUT_SECONDS = int(os.environ.get("JOB_TIMEOUT_SECONDS", "180"))
