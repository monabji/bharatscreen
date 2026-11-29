"""Curated accession groups for the BharatScreen v1 dataset.

Everything here is an allow-list: a fixed set of UniProt families, organisms, genes and explicit
accessions. There is no free-text pathogen search, and the build freezes the resolved accessions
into ``datasets/v1/accessions.csv`` so later rebuilds fetch exactly the same records.
"""

from __future__ import annotations

# ---------------------------------------------------------------------------
# Toxin slice — short, BSL-1/2 teaching fragments from four families.
# Only reviewed UniProt entries, 50-300 aa, and never a holotoxin.
# ---------------------------------------------------------------------------
TOXIN_FAMILIES: list[dict] = [
    {
        "key": "PLA2",
        "family": "phospholipase A2",
        "query": '(protein_name:"Phospholipase A2") AND (reviewed:true) AND (length:[50 TO 300])',
        "take": 35,
        "max_nt": 900,
    },
    {
        "key": "PHOSPHOLIPASE",
        "family": "phospholipase (non-A2)",
        "query": (
            "(protein_name:phospholipase) AND (reviewed:true) AND (length:[50 TO 300]) "
            'AND (NOT protein_name:"Phospholipase A2")'
        ),
        "take": 12,
        "max_nt": 900,
    },
    {
        "key": "HEMOLYSIN",
        "family": "pore-forming hemolysin",
        "query": "(protein_name:hemolysin) AND (reviewed:true) AND (length:[50 TO 300])",
        "take": 7,
        "max_nt": 900,
    },
    {
        "key": "CYTOLYSIN",
        "family": "pore-forming cytolysin",
        "query": "(protein_name:cytolysin) AND (reviewed:true) AND (length:[50 TO 300])",
        "take": 3,
        "max_nt": 900,
    },
    {
        "key": "ACTINOPORIN",
        "family": "actinoporin / sea anemone cytolysin",
        "query": "(protein_name:actinoporin) AND (reviewed:true) AND (length:[50 TO 300])",
        "take": 1,
        "max_nt": 900,
    },
]

# ---------------------------------------------------------------------------
# Indian-relevant background — housekeeping genes, never virulence operons.
# ---------------------------------------------------------------------------
ECOLI_GENES = [
    "gapA", "tufA", "rpoB", "rpoC", "rpoA", "gyrA", "gyrB", "dnaK", "groL", "groS",
    "clpB", "atpD", "atpA", "frr", "infB", "rpsL", "secA", "ftsZ", "murA", "glmS",
    "pgi", "pgk", "eno", "tpiA", "aceE", "sucA", "sdhA", "mdh", "icd", "glnA",
    "gltX", "lysS", "valS", "thrS", "pheS", "leuS", "ileS", "argS", "serS", "proS",
]

MTB_GENES = [
    "rpoB", "rpoC", "rpoA", "gyrA", "gyrB", "dnaK", "groEL2", "sigA", "rpsL", "secA",
    "ftsZ", "murA", "glmS", "pgi", "pgk", "eno", "tpiA", "icd2", "glnA1", "lysS",
    "valS", "thrS", "pheS", "leuS", "ileS", "argS", "serS", "proS", "aspS", "asnS",
]

VCHOL_GENES = [
    "rpoB", "rpoA", "gyrA", "dnaK", "groL", "tufA", "rpsL", "secA", "ftsZ", "pgk",
    "eno", "icd", "glnA", "lysS", "aspS", "serS",
]

HOUSEKEEPING_PATTERN = (
    r"actin|ubiquitin|glyceraldehyde|ribulose|rubisco|elongation factor|tubulin|histone|"
    r"ribosomal protein|chlorophyll|aldolase|phosphoglycerate kinase|enolase|"
    r"malate dehydrogenase|aspartate aminotransferase|glutamine synthetase|catalase|"
    r"superoxide dismutase|thioredoxin|cyclophilin|heat shock|chaperonin|ATP synthase|"
    r"cytochrome|ferredoxin|calmodulin|14-3-3"
)

BACKGROUND_ORGANISMS: list[dict] = [
    {
        "key": "ECOLI",
        "organism": "Escherichia coli K-12",
        "taxid": 83333,
        "label": "background",
        "risk_tier": "BSL1",
        "take": 62,
        "max_nt": 1500,
    },
    {
        "key": "MTB",
        "organism": "Mycobacterium tuberculosis H37Rv",
        "taxid": 83332,
        "label": "background",
        "risk_tier": "BSL2-demo",
        "take": 52,
        "max_nt": 1500,
        "housekeeping": True,
    },
    {
        "key": "RICE",
        "organism": "Oryza sativa",
        "taxid": 4530,
        "label": "background",
        "risk_tier": "BSL1",
        "take": 30,
        "max_nt": 1500,
        "housekeeping": True,
    },
    {
        "key": "WHEAT",
        "organism": "Triticum aestivum",
        "taxid": 4565,
        "label": "background",
        "risk_tier": "BSL1",
        "take": 24,
        "max_nt": 1500,
        "housekeeping": True,
    },
    {
        "key": "CHICKPEA",
        "organism": "Cicer arietinum",
        "taxid": 3827,
        "label": "background",
        "risk_tier": "BSL1",
        "take": 16,
        "max_nt": 1500,
        "housekeeping": True,
    },
    {
        "key": "DENGUE",
        "organism": "Dengue virus",
        "taxid": None,
        "label": "background",
        "risk_tier": "BSL2-demo",
        "take": 8,
        "max_nt": 900,
        "protein_query": '(protein_name:"Non-structural protein 1") AND (reviewed:true)',
    },
]

# ---------------------------------------------------------------------------
# Negatives — harmless lab and human proteins, plus plasmid backbones.
# ---------------------------------------------------------------------------
NEGATIVE_UNIPROT = [
    # Fluorescent proteins / tags
    "P42212",   # GFP (Aequorea victoria)
    "P0DP23",   # calmodulin (human) — small, well annotated
    # Human housekeeping and hormones
    "P01308",   # insulin
    "P04406",   # GAPDH
    "P60709",   # beta-actin
    "P07437",   # beta-tubulin
    "P0CG47",   # ubiquitin B
    "P02768",   # serum albumin
    "P69905",   # haemoglobin alpha
    "P68871",   # haemoglobin beta
    "P61626",   # lysozyme C
    "P61823",   # pancreatic ribonuclease
    "P07477",   # trypsin-1
    "P00918",   # carbonic anhydrase 2
    "P00441",   # SOD1
    "P04040",   # catalase
    "P12004",   # PCNA
    "P62937",   # peptidyl-prolyl cis-trans isomerase A
    "P02794",   # ferritin heavy chain
    "P02787",   # transferrin
    "P04745",   # alpha-amylase 1
    "P00558",   # phosphoglycerate kinase 1
    "P07195",   # lactate dehydrogenase B
    "P00338",   # lactate dehydrogenase A
    "P06733",   # alpha-enolase
    "P13639",   # elongation factor 2
    "P68104",   # elongation factor 1-alpha 1
    "P10809",   # HSP60
    "P0DMV8",   # HSP70 1A
    "P08238",   # HSP90 beta
    # Lab enzymes / binders
    "P19821",   # Taq polymerase
    "P00573",   # T7 RNA polymerase
    "P08659",   # firefly luciferase
    "P00722",   # beta-galactosidase
    "P00634",   # alkaline phosphatase
    "P0AEX9",   # maltose-binding protein
    "P22629",   # streptavidin
    "P38507",   # protein A
    "P02769",   # bovine serum albumin
    "P08515",   # glutathione S-transferase
    "Q99ZW2",   # Streptococcus pyogenes Cas9
    # Non-toxic bacterial markers
    "P0A6F5",   # chaperonin GroEL (E. coli)
    "P0A6Y8",   # DnaK (E. coli)
    "P0A7V8",   # 30S ribosomal protein S4
    "P0A7X3",   # 50S ribosomal protein L1
    "P0CE47",   # elongation factor Tu
    "P00698",   # hen egg-white lysozyme
    "P00761",   # bovine trypsin
    "P00432",   # bovine catalase
    "P00921",   # bovine carbonic anhydrase 2
    "P00442",   # bovine SOD1
    "P00720",   # T4 lysozyme
    "P68133",   # human alpha-actin 1
    "P63261",   # human gamma-actin
    "P68371",   # human tubulin beta-4B
    "P04350",   # human tubulin beta-4A
    "P09651",   # human hnRNP A1
    "P22626",   # human hnRNP A2/B1
    "P61978",   # human hnRNP K
    "P07900",   # human HSP90-alpha
    "P14625",   # human GRP94
    "P38646",   # human GRP75
    "P11142",   # human HSPA8
    "P40926",   # human malate dehydrogenase 2
    "P00367",   # human glutamate dehydrogenase 1
    "P00505",   # human aspartate aminotransferase 2
    "P60174",   # human triosephosphate isomerase
    "P06744",   # human glucose-6-phosphate isomerase
    "P04075",   # human aldolase A
    "P05091",   # human aldehyde dehydrogenase 2
    "P63244",   # human RACK1
    "P61247",   # human ribosomal protein S3a
    "P05388",   # human ribosomal protein P0
    "P62979",   # human ubiquitin-ribosomal protein S27a
    "P62258",   # human 14-3-3 epsilon
    "P63104",   # human 14-3-3 zeta/delta
    "P23528",   # human cofilin-1
    "P06396",   # human gelsolin
    "P07737",   # human profilin-1
    "P52565",   # human Rho GDI 1
    "P60953",   # human Cdc42
    "P61586",   # human RhoA
    "P63000",   # human Rac1
    "P01112",   # human H-Ras
    "P01116",   # human K-Ras
    "P12814",   # human alpha-actinin-1
    "P0CG48",   # human polyubiquitin-C
    "P62987",   # human ubiquitin-60S ribosomal protein L40
    "P62241",   # human ribosomal protein S8
    "P62081",   # human ribosomal protein S7
    "P62805",   # human histone H4
    "P68431",   # human histone H3.1
    "P62826",   # human Ran GTPase
    "P68363",   # human tubulin alpha-1B
    "P68366",   # human tubulin alpha-4A
    "P09429",   # human HMGB1
    "P26583",   # human HMGB2
    "P07305",   # human histone H1.0
    "P16403",   # human histone H1.2
    "P0A6P9",   # E. coli enolase
    "P0A796",   # E. coli fructose-bisphosphate aldolase
    "P0A9B2",   # E. coli glyceraldehyde-3-phosphate dehydrogenase
    "P0A799",   # E. coli phosphoglycerate kinase
]

NEGATIVE_NCBI = [
    {"accession": "M62653.1", "name": "Aequorea victoria GFP mRNA", "organism": "Aequorea victoria",
     "risk_tier": "BSL1", "max_nt": 900},
    {"accession": "AY678264.1", "name": "mCherry coding sequence", "organism": "synthetic construct",
     "risk_tier": "BSL1", "max_nt": 900},
    {"accession": "M77789.2", "name": "pUC19 cloning vector", "organism": "synthetic construct",
     "risk_tier": "BSL1", "max_nt": 1500},
    {"accession": "J01749.1", "name": "pBR322 cloning vector", "organism": "synthetic construct",
     "risk_tier": "BSL1", "max_nt": 1500},
]

RECODED_COUNT = 20
