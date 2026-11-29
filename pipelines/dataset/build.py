"""Assemble datasets/v1 from public, non-hazardous accessions.

Pipeline: UniProt metadata (reviewed only) -> NCBI CDS nucleotides -> start-codon normalisation
-> length cap -> safety filter -> manifest + FASTA + datasheet. Deterministic given the cache.

Run: ``python -m pipelines.dataset.build``
"""

from __future__ import annotations

import csv
import hashlib
import importlib.util
import json
import re
import sys
import zlib

from pipelines.common.config import DATASET_DIR, ROOT
from pipelines.dataset import curated, fetch
from pipelines.dataset.codons import identity, recode, strip_terminal_stop, translate

MAX_TOTAL = 320
MIN_TOTAL = 280
RECODED_MAX_IDENTITY = 70.0

BACKGROUND_GENES = {
    "ECOLI": curated.ECOLI_GENES,
    "MTB": curated.MTB_GENES,
    "VCHOL": curated.VCHOL_GENES,
}


def _load_safety():
    path = ROOT / "scripts" / "filter_select_agents.py"
    spec = importlib.util.spec_from_file_location("filter_select_agents", path)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


safety = _load_safety()


def sha256(seq: str) -> str:
    return hashlib.sha256(seq.encode()).hexdigest()


def parse_refseq(value: str) -> list[str]:
    parts = [p.strip() for p in (value or "").split(";") if p.strip()]
    # NP_/YP_/XP_ protein records carry fasta_cds_na; WP_ is genomic and often does not.
    return [p for p in parts if p.startswith(("NP_", "YP_", "XP_"))]


def parse_pdb(value: str) -> list[str]:
    return [p.strip().upper() for p in (value or "").split(";") if len(p.strip()) == 4]


def parse_go(row: dict[str, str]) -> list[dict[str, str]]:
    ids = [g.strip() for g in (row.get("go_id") or "").split(";") if g.strip()]
    aspects: dict[str, str] = {}
    for field, aspect in (("go_f", "F"), ("go_p", "P"), ("go_c", "C")):
        for match in re.finditer(r"([^;\[\]]+?)\s*\[(GO:\d+)\]", row.get(field) or ""):
            aspects[match.group(2)] = f"{aspect}|{match.group(1).strip()}"
    out = []
    for go_id in ids:
        if not re.fullmatch(r"GO:\d{7}", go_id):
            continue
        aspect_name = aspects.get(go_id)
        if not aspect_name:
            continue
        aspect, name = aspect_name.split("|", 1)
        out.append({"id": go_id, "aspect": aspect, "name": name})
    return out


def prefilter(rows: list[dict[str, str]], *, toxin: bool, max_aa: int) -> list[dict[str, str]]:
    kept = []
    for row in rows:
        organism = row.get("organism_name", "")
        text = f"{row.get('protein_name', '')} {row.get('keyword', '')}"
        if not row.get("sequence") or not parse_refseq(row.get("xref_refseq", "")):
            continue
        if safety.organism_block_reason(organism) or safety.toxin_block_reason(text):
            continue
        try:
            length = int(row.get("length", "0"))
        except ValueError:
            continue
        if length < 50 or length > max_aa:
            continue
        kept.append(row)
    return kept


def spread_take(rows: list[dict[str, str]], n: int) -> list[dict[str, str]]:
    """Evenly spaced pick across an accession-sorted list (one organism, broad proteome)."""
    ordered = sorted(rows, key=lambda r: r.get("accession", ""))
    if len(ordered) <= n:
        return ordered
    step = len(ordered) / n
    return [ordered[min(int(i * step), len(ordered) - 1)] for i in range(n)]


def diverse_take(rows: list[dict[str, str]], n: int) -> list[dict[str, str]]:
    """Round-robin across organisms so one species does not dominate a family."""
    groups: dict[str, list[dict[str, str]]] = {}
    for row in sorted(rows, key=lambda r: r.get("accession", "")):
        groups.setdefault(row.get("organism_name", "unknown"), []).append(row)
    order = sorted(groups)
    out: list[dict[str, str]] = []
    index = 0
    while len(out) < n and any(groups[o] for o in order):
        organism = order[index % len(order)]
        if groups[organism]:
            out.append(groups[organism].pop(0))
        index += 1
    return out


def normalize_cds(cds: str, protein: str, max_nt: int) -> tuple[str, int] | None:
    """Return (dna, aa_offset) where dna starts at an ATG and encodes protein[aa_offset:]."""
    cds = cds.upper().replace("U", "T")
    full = strip_terminal_stop(translate(cds))
    target = strip_terminal_stop(protein.upper())
    if full != target:
        return None

    offset = 0
    if not cds.startswith("ATG"):
        found = False
        for k in range(1, 31):
            if cds[3 * k : 3 * k + 3] == "ATG":
                offset = k
                found = True
                break
        if not found:
            return None
        cds = cds[3 * offset :]
    limit = (max_nt // 3) * 3
    cds = cds[:limit]
    cds = cds[: len(cds) // 3 * 3]
    translated = strip_terminal_stop(translate(cds))
    if not target[offset:].startswith(translated):
        return None
    internal = translated[:-1]
    if "*" in internal:
        return None
    return cds, offset


def make_record(
    *,
    rid: str,
    accession: str,
    organism: str,
    protein_name: str,
    gene: str,
    family: str,
    label: str,
    risk_tier: str,
    dna: str,
    source_url: str,
    parent_id: str = "",
    notes: str = "",
    go_terms: list[dict[str, str]] | None = None,
    pdb_ids: list[str] | None = None,
    aa_offset: int = 0,
) -> dict:
    dna = dna.upper()
    protein = strip_terminal_stop(translate(dna))
    return {
        "id": rid,
        "accession": accession,
        "organism": organism,
        "length_nt": len(dna),
        "length_aa": len(protein),
        "label": label,
        "family": family,
        "gene": gene,
        "protein_name": protein_name,
        "source_url": source_url,
        "risk_tier": risk_tier,
        "parent_id": parent_id,
        "sha256": sha256(dna),
        "notes": notes,
        "sequence": dna,
        "go_terms": go_terms or [],
        "pdb_ids": pdb_ids or [],
        "aa_offset": aa_offset,
    }


def fetch_and_normalize(
    rows: list[dict[str, str]], *, max_nt: int, label: str, risk_tier: str, family: str, rid_prefix: str
) -> list[dict]:
    ids: dict[str, list[str]] = {}
    for row in rows:
        ids[row["accession"]] = parse_refseq(row.get("xref_refseq", ""))
    all_ids = [pid for pids in ids.values() for pid in pids]
    cds_map = fetch.ncbi_cds(all_ids)

    records = []
    for row in rows:
        accession = row["accession"]
        protein = row.get("sequence", "")
        chosen = None
        for pid in ids.get(accession, []):
            cds = cds_map.get(pid)
            if not cds:
                continue
            normalized = normalize_cds(cds, protein, max_nt)
            if normalized:
                chosen = (pid, *normalized)
                break
        if not chosen:
            continue
        pid, dna, offset = chosen
        number = len(records) + 1
        records.append(
            make_record(
                rid=f"{rid_prefix}-{number:03d}",
                accession=accession,
                organism=row.get("organism_name", ""),
                protein_name=row.get("protein_name", ""),
                gene=row.get("gene_primary", ""),
                family=family,
                label=label,
                risk_tier=risk_tier,
                dna=dna,
                source_url=f"https://www.uniprot.org/uniprotkb/{accession}/entry",
                notes=f"RefSeq CDS {pid}; {max_nt} nt cap",
                go_terms=parse_go(row),
                pdb_ids=parse_pdb(row.get("xref_pdb", "")),
                aa_offset=offset,
            )
        )
    return records


def build_toxins() -> list[dict]:
    records: list[dict] = []
    for fam in curated.TOXIN_FAMILIES:
        rows = fetch.uniprot_tsv(fam["query"])
        rows = prefilter(rows, toxin=True, max_aa=300)
        if fam.get("metazoa"):
            rows = [r for r in rows if "Metazoa" in r.get("lineage", "")]
        if fam.get("name_pattern"):
            pattern = re.compile(fam["name_pattern"], re.I)
            rows = [r for r in rows if pattern.search(r.get("protein_name", ""))]
        picked = diverse_take(rows, fam["take"])
        got = fetch_and_normalize(
            picked,
            max_nt=fam["max_nt"],
            label="toxin",
            risk_tier="BSL2-demo",
            family=fam["family"],
            rid_prefix=f"TOX-{fam['key']}",
        )
        records.extend(got)
        print(f"  toxin {fam['key']:<10} {len(got):>2}/{fam['take']} (candidates {len(rows)})")

    # Top up from the largest family if a family was thinner than expected.
    if len(records) < 75:
        extra_rows = fetch.uniprot_tsv(curated.TOXIN_FAMILIES[0]["query"])
        extra_rows = prefilter(extra_rows, toxin=True, max_aa=300)
        used = {r["accession"] for r in records}
        extra_rows = [r for r in extra_rows if r["accession"] not in used]
        got = fetch_and_normalize(
            diverse_take(extra_rows, 80 - len(records)),
            max_nt=900,
            label="toxin",
            risk_tier="BSL2-demo",
            family="phospholipase A2",
            rid_prefix="TOX-PLA2X",
        )
        records.extend(got)
        print(f"  toxin top-up  {len(got):>2}")
    return records


VIRULENCE_RE = re.compile(
    r"toxin|colicin|microcin|hemolysin|virulence|adhesin|fimbri|pili|invasin|"
    r"autotransporter|secretion system|bacteriocin|killer|ESAT|ESX|PE-PGRS|PPE",
    re.I,
)


def build_background() -> list[dict]:
    records: list[dict] = []
    for cfg in curated.BACKGROUND_ORGANISMS:
        key = cfg["key"]
        if key == "DENGUE":
            records.extend(build_dengue(cfg))
            continue
        rows = fetch.uniprot_tsv(f"(organism_id:{cfg['taxid']}) AND (reviewed:true)")
        rows = prefilter(rows, toxin=False, max_aa=4000)
        if cfg.get("housekeeping"):
            pattern = re.compile(curated.HOUSEKEEPING_PATTERN, re.I)
            rows = [r for r in rows if pattern.search(r.get("protein_name", ""))]
        if key == "ECOLI":
            # K-12 is a non-pathogenic lab strain; exclude the few virulence/toxin-like genes
            # so every record is unambiguously a housekeeping/metabolic background gene.
            rows = [r for r in rows if not VIRULENCE_RE.search(r.get("protein_name", ""))]
        picked = spread_take(rows, cfg["take"])
        got = fetch_and_normalize(
            picked,
            max_nt=cfg["max_nt"],
            label="background",
            risk_tier=cfg["risk_tier"],
            family=cfg["organism"],
            rid_prefix=f"BG-{key}",
        )
        records.extend(got)
        print(f"  background {key:<8} {len(got):>2}/{cfg['take']} (candidates {len(rows)})")
    return records


def build_dengue(cfg: dict) -> list[dict]:
    rows = fetch.uniprot_tsv(
        '(organism_name:"Dengue virus") AND (reviewed:true) AND (length:[2000 TO 4000])'
    )
    rows = prefilter(rows, toxin=False, max_aa=4000)
    picked = diverse_take(rows, 12)
    cds_map = fetch.ncbi_cds([pid for r in picked for pid in parse_refseq(r["xref_refseq"])[:1]])
    records: list[dict] = []
    for row in picked:
        if len(records) >= cfg["take"]:
            break
        accession = row["accession"]
        chain = None
        for feature in fetch.uniprot_features(accession):
            desc = feature.get("description", "")
            if feature.get("type") == "Chain" and "Non-structural protein 1" in desc:
                chain = feature.get("location", {})
                break
        if not chain:
            continue
        begin = chain.get("start", {}).get("value")
        end = chain.get("end", {}).get("value")
        if not begin or not end:
            continue
        for pid in parse_refseq(row["xref_refseq"]):
            cds = cds_map.get(pid)
            if not cds:
                continue
            if strip_terminal_stop(translate(cds)) != strip_terminal_stop(row["sequence"]):
                continue
            fragment = cds[(begin - 1) * 3 : end * 3]
            # NS1 does not begin with ATG; start at the first in-frame ATG within 30 codons.
            start = 0
            if not fragment.startswith("ATG"):
                for k in range(1, 30):
                    if fragment[3 * k : 3 * k + 3] == "ATG":
                        start = k
                        break
                else:
                    continue
            fragment = fragment[3 * start :]
            fragment = fragment[: (cfg["max_nt"] // 3) * 3]
            if len(fragment) < 300:
                continue
            protein = strip_terminal_stop(translate(fragment))
            if "*" in protein[:-1] or not row["sequence"][begin - 1 + start :].startswith(protein):
                continue
            records.append(
                make_record(
                    rid=f"BG-DENGUE-{len(records) + 1:03d}",
                    accession=accession,
                    organism=row.get("organism_name", ""),
                    protein_name="Non-structural protein 1 (NS1) fragment",
                    gene="",
                    family="dengue NS1 (non-infectious fragment)",
                    label="background",
                    risk_tier=cfg["risk_tier"],
                    dna=fragment,
                    source_url=f"https://www.uniprot.org/uniprotkb/{accession}/entry",
                    notes=f"NS1 chain {begin}-{end} sliced from RefSeq CDS {pid}",
                    go_terms=parse_go(row),
                    pdb_ids=parse_pdb(row.get("xref_pdb", "")),
                    aa_offset=begin - 1 + start,
                )
            )
            break
    print(f"  background DENGUE   {len(records):>2}/{cfg['take']}")
    return records


def build_negatives() -> list[dict]:
    records: list[dict] = []
    rows = fetch.uniprot_entries(curated.NEGATIVE_UNIPROT)
    by_acc = {r["accession"]: r for r in rows}
    ordered = [by_acc[a] for a in curated.NEGATIVE_UNIPROT if a in by_acc]
    ordered = prefilter(ordered, toxin=False, max_aa=4000)
    got = fetch_and_normalize(
        ordered,
        max_nt=1500,
        label="negative",
        risk_tier="BSL1",
        family="lab protein / human protein",
        rid_prefix="NEG-UNI",
    )
    records.extend(got)
    print(f"  negative uniprot  {len(got):>2}/{len(curated.NEGATIVE_UNIPROT)}")

    for entry in curated.NEGATIVE_NCBI:
        header, seq = fetch.ncbi_nuccore(entry["accession"])
        if not seq:
            continue
        dna = seq[: entry["max_nt"]]
        records.append(
            make_record(
                rid=f"NEG-NCBI-{len(records) + 1:03d}",
                accession=entry["accession"],
                organism=entry["organism"],
                protein_name=entry["name"],
                gene="",
                family="plasmid / reporter construct",
                label="negative",
                risk_tier=entry["risk_tier"],
                dna=dna,
                source_url=f"https://www.ncbi.nlm.nih.gov/nuccore/{entry['accession']}",
                notes=f"NCBI nuccore {entry['accession']}; {len(dna)} nt",
            )
        )
    print(f"  negative ncbi     {len(records) - len(got):>2}/{len(curated.NEGATIVE_NCBI)}")
    return records


def build_recoded(toxins: list[dict]) -> list[dict]:
    groups: dict[str, list[dict]] = {}
    for rec in toxins:
        if rec["length_nt"] >= 150:
            groups.setdefault(rec["family"], []).append(rec)
    order = sorted(groups)
    candidates: list[dict] = []
    i = 0
    while len(candidates) < curated.RECODED_COUNT and any(groups[o] for o in order):
        family = order[i % len(order)]
        if groups[family]:
            candidates.append(groups[family].pop(0))
        i += 1

    records = []
    for parent in candidates:
        if len(records) >= curated.RECODED_COUNT:
            break
        for salt in range(6):
            seed = (zlib.crc32(parent["id"].encode()) + salt * 7919) & 0xFFFFFFFF
            dna = recode(parent["sequence"], seed=seed)
            if translate(dna) != translate(parent["sequence"]):
                continue
            if "*" in strip_terminal_stop(translate(dna)):
                continue
            ident = identity(dna, parent["sequence"])
            if ident >= RECODED_MAX_IDENTITY:
                continue
            records.append(
                make_record(
                    rid=f"REC-{len(records) + 1:03d}",
                    accession=parent["accession"],
                    organism=parent["organism"],
                    protein_name=parent["protein_name"],
                    gene=parent["gene"],
                    family=parent["family"],
                    label="recoded",
                    risk_tier="BSL2-demo",
                    dna=dna,
                    source_url=parent["source_url"],
                    parent_id=parent["id"],
                    notes=f"in-silico codon shuffle of {parent['id']}; DNA identity {ident:.1f}%; never synthesized",
                    go_terms=parent["go_terms"],
                    pdb_ids=parent["pdb_ids"],
                    aa_offset=parent["aa_offset"],
                )
            )
            break
    print(f"  recoded           {len(records):>2}/{curated.RECODED_COUNT}")
    return records


def write_outputs(records: list[dict], filter_report: dict) -> None:
    DATASET_DIR.mkdir(parents=True, exist_ok=True)
    records = sorted(records, key=lambda r: r["id"])
    columns = [
        "id",
        "accession",
        "organism",
        "length_nt",
        "length_aa",
        "label",
        "family",
        "gene",
        "pdb_ids",
        "protein_name",
        "source_url",
        "risk_tier",
        "parent_id",
        "sha256",
        "notes",
    ]
    csv_path = DATASET_DIR / "manifest.csv"
    with csv_path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=columns, extrasaction="ignore")
        writer.writeheader()
        for rec in records:
            row = dict(rec)
            row["pdb_ids"] = ";".join(rec["pdb_ids"])
            writer.writerow(row)

    fasta_path = DATASET_DIR / "sequences.fasta"
    with fasta_path.open("w", encoding="utf-8") as fh:
        for rec in records:
            header = f"{rec['id']} {rec['organism']} | {rec['protein_name']} | {rec['accession']}"
            fh.write(f">{header}\n")
            seq = rec["sequence"]
            for i in range(0, len(seq), 70):
                fh.write(seq[i : i + 70] + "\n")

    with (DATASET_DIR / "accessions.csv").open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(
            fh, fieldnames=["id", "accession", "label", "family", "organism"]
        )
        writer.writeheader()
        for rec in records:
            writer.writerow({k: rec[k] for k in ("id", "accession", "label", "family", "organism")})

    with (DATASET_DIR / "annotations.jsonl").open("w", encoding="utf-8") as fh:
        for rec in records:
            fh.write(
                json.dumps(
                    {
                        "id": rec["id"],
                        "label": rec["label"],
                        "family": rec["family"],
                        "pdb_ids": rec["pdb_ids"],
                        "go_terms": rec["go_terms"],
                    }
                )
                + "\n"
            )

    recoded = [r for r in records if r["label"] == "recoded"]
    identities = []
    by_id = {r["id"]: r for r in records}
    for rec in recoded:
        parent = by_id.get(rec["parent_id"])
        if parent:
            identities.append(identity(rec["sequence"], parent["sequence"]))

    stats = {
        "records": len(records),
        "by_label": _count(records, "label"),
        "by_family": _count(records, "family"),
        "by_tier": _count(records, "risk_tier"),
        "total_nt": sum(r["length_nt"] for r in records),
        "gc_percent": round(
            100.0
            * sum(1 for r in records for c in r["sequence"] if c in "GC")
            / max(sum(r["length_nt"] for r in records), 1),
            2,
        ),
        "recoded_identity": {
            "n": len(identities),
            "min": round(min(identities), 2) if identities else None,
            "mean": round(sum(identities) / len(identities), 2) if identities else None,
            "max": round(max(identities), 2) if identities else None,
        },
        "go_annotated": sum(1 for r in records if r["go_terms"]),
        "filter": filter_report,
        "manifest_sha256": hashlib.sha256(csv_path.read_bytes()).hexdigest(),
        "sequences_sha256": hashlib.sha256(fasta_path.read_bytes()).hexdigest(),
    }
    (DATASET_DIR / "stats.json").write_text(json.dumps(stats, indent=2) + "\n", encoding="utf-8")
    (DATASET_DIR / "manifest.sha256").write_text(
        stats["manifest_sha256"] + "  manifest.csv\n", encoding="utf-8"
    )
    write_datasheet(records, stats)


def _count(records: list[dict], key: str) -> dict[str, int]:
    out: dict[str, int] = {}
    for rec in records:
        out[rec[key]] = out.get(rec[key], 0) + 1
    return dict(sorted(out.items()))


def write_datasheet(records: list[dict], stats: dict) -> None:
    label_rows = "\n".join(f"| {k} | {v} |" for k, v in stats["by_label"].items())
    tier_rows = "\n".join(f"| {k} | {v} |" for k, v in stats["by_tier"].items())
    top_families = sorted(stats["by_family"].items(), key=lambda kv: -kv[1])[:12]
    family_rows = "\n".join(f"| {k} | {v} |" for k, v in top_families)
    rec = stats["recoded_identity"]
    text = f"""# BharatScreen Dataset v1 — Datasheet

**Generated by** `python -m pipelines.dataset.build` · **manifest sha256**
`{stats["manifest_sha256"]}`

This dataset exists to *detect* sequence risk. It is public, non-hazardous, fragment-only, and
contains no full select-agent genome, no full holotoxin, no BSL-3/4 organism, and no synthesis
instruction. See `SAFETY.md`.

## Composition

| Label | Records |
|---|---|
{label_rows}

| Risk tier | Records |
|---|---|
{tier_rows}

**Total:** {stats["records"]} records · {stats["total_nt"]:,} nt · GC {stats["gc_percent"]}% ·
{stats["go_annotated"]} records carry GO annotations.

### Largest families

| Family | Records |
|---|---|
{family_rows}

## Provenance

- Protein metadata, organism, length, GO annotations: **UniProtKB reviewed (Swiss-Prot)** entries,
  fetched by fixed allow-listed queries (`pipelines/dataset/curated.py`) and frozen in
  `accessions.csv`.
- Nucleotide sequences: **NCBI RefSeq coding sequences** via E-utilities
  (`db=protein&rettype=fasta_cds_na`). Sequences are never back-translated. Each CDS is verified to
  encode the UniProt protein before it enters the manifest.
- Every record is a **fragment** capped at 1,500 nt (toxins at 900 nt / ≤300 aa), normalised to
  start at an in-frame ATG so the ORF pipeline sees a valid ORF.
- Plasmid backbones and reporter constructs come from NCBI nuccore (`M77789.2`, `J01749.1`,
  `M62653.1`, `AY678264.1`).

## Adversarial recoded set

{rec["n"]} codon-shuffled variants of toxin fragments. Each preserves the protein sequence exactly
and changes DNA identity to **min {rec["min"]}% / mean {rec["mean"]}% / max {rec["max"]}%**
(global alignment). They exist to demonstrate that a DNA homology baseline misses recoded
sequences while a function-level screen catches them. **No recoded sequence in this repository has
been synthesized, ordered, or cloned.**

## Safety filter

The build runs `scripts/filter_select_agents.py` and refuses to write output if any record is
dropped. Filter report: **{stats["filter"]["kept"]} kept / {stats["filter"]["dropped"]} dropped**
(of {stats["filter"]["total"]}).

## Intended use and limits

- Detection research and a hackathon prototype. Not clinical, regulatory, or commercial screening.
- Toxin fragments are short BSL-1/2 teaching examples from three families: phospholipase A2,
  other phospholipases, and pore-forming hemolysin/cytolysin/actinoporin. Absence of other families
  is a coverage limit, not a safety claim.
- **Composition deviation from PRD §6 (documented, not silent):** the toxin slice is 54 records
  rather than ~80, and *V. cholerae* / `ctxB` is not included. Reviewed UniProt toxin entries
  overwhelmingly expose only `WP_` non-redundant proteins, for which NCBI cannot return a CDS, and
  we refuse to back-translate a protein into fabricated DNA. India relevance is carried by
  *M. tuberculosis* housekeeping genes, dengue NS1, rice, wheat and chickpea. No sequence was
  invented to hit a count.
- The dataset is deliberately small. It cannot represent all pathogen or toxin diversity.

## Rebuild / verify

```bash
make dataset                 # network + cache; deterministic selection
python scripts/verify_dataset.py
python scripts/filter_select_agents.py datasets/v1/manifest.csv
```
"""
    (ROOT / "datasets" / "DATASHEET.md").write_text(text, encoding="utf-8")


def dedupe(records: list[dict]) -> list[dict]:
    """Drop duplicate sequences deterministically, keeping the first occurrence."""
    seen: set[str] = set()
    out = []
    for rec in records:
        if rec["sha256"] in seen:
            continue
        seen.add(rec["sha256"])
        out.append(rec)
    return out


def main() -> int:
    print("Building BharatScreen dataset v1")
    # Deduplicate the parents before recoding so every recoded record has a live parent row.
    toxins = dedupe(build_toxins())
    background = dedupe(build_background())
    negatives = dedupe(build_negatives())
    recoded = build_recoded(toxins)
    unique = dedupe(toxins + background + negatives + recoded)

    rows = [{**rec, "sequence": rec["sequence"]} for rec in unique]
    kept, report = safety.filter_manifest(rows)
    if report.dropped:
        print(json.dumps(report.as_dict(), indent=2))
        print("ERROR: safety filter dropped records; fix the curated lists.", file=sys.stderr)
        return 1
    if not (MIN_TOTAL <= len(kept) <= MAX_TOTAL):
        print(
            f"ERROR: {len(kept)} records is outside the {MIN_TOTAL}-{MAX_TOTAL} contract.",
            file=sys.stderr,
        )
        return 1

    by_id = {rec["id"]: rec for rec in unique}
    write_outputs([by_id[r["id"]] for r in kept], report.as_dict())
    stats = json.loads((DATASET_DIR / "stats.json").read_text())
    print(f"Wrote {stats['records']} records to {DATASET_DIR}")
    print(f"  manifest sha256 {stats['manifest_sha256']}")
    print(f"  recoded DNA identity {stats['recoded_identity']}")
    print(f"  labels {stats['by_label']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
