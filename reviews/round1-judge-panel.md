# Round 1 judge panel — BharatScreen

**Panel:** three agents briefed as *Round 1 judges of the Campus to Cloud Hackathon sponsored by AWS*
(Techfest, IIT Bombay). Each was told to be a 2nd/3rd-year engineering student with surface-level
tech literacy and **no biology knowledge**, evaluating 30–60 entries in one sitting at 3–6 minutes
each. Each scored the four official criteria independently.

| Delegate | Model | Bharat Impact 30% | AWS Build 25% | Innovation 25% | Storytelling 20% | Weighted |
|---|---|---:|---:|---:|---:|---:|
| DeepSeek (technical lens) | `opencode-go/deepseek-v4.1-flash` | 5.0 | 2.5 | 6.0 | 2.0 | **4.03** |
| GLM 5.3 (Bharat-impact lens) | `opencode-go/glm-5.3` | 5.0 | 2.0 | 8.0 | 1.5 | **4.28** |
| Panel C (design/story lens) | `gpt-6-luna` | 5.5 | 2.0 | 6.5 | 4.5 | **4.68** |
| **Panel mean** | | **5.2** | **2.2** | **6.8** | **2.7** | **4.33 / 10** |

> Muse Spark 1.3 was requested but is not in this environment's model catalog (available providers:
> opencode, codex, claudeAgent, antigravity, fx, kiro, pi). Panel C ran on `gpt-6-luna` with the same
> brief. Recorded here rather than substituted silently.

## Projection

All three judges independently converged on the same conclusion: **the gap is deliverables and
framing, not engineering.**

| State | Panel estimate |
|---|---|
| Graded today (no URL, no video, no Drive folder) | **4.3 – 4.7 / 10** — "out in a field of 50–60" |
| URL + video + folder submitted, no other change | **~6.5 – 7.0** |
| Plus the framing/AWS-visibility fixes below | **~7.2** — a plausible top-35 entry |

That spread — roughly three points — is the single most useful number here. It is not bought with
engineering. It is bought with a deploy and a 3-minute video.

## Consensus findings

1. **No live URL.** `submission/Live-URL.txt` reads "PENDING - AWS deploy not run (no credentials on
   the build machine)." The rubric's first question is "Is it live on AWS". A judge who only opens
   the Drive folder scores AWS Build **0**. DeepSeek's 2.5 was granted only because it opened the
   repo and ran the tests.
2. **Nothing on the site says AWS.** No footer line, region, status or architecture. 25% of the
   score is invisible unless a judge opens `infra/`.
3. **The first click fails.** The textarea's grey placeholder looks prefilled but is empty;
   "Screen sequence" returns `INVALID FASTA`. Three of three flagged this.
4. **The first sentence on the page is a disclaimer.** "A PI and the IBSC must review every REVIEW
   or BLOCK" — two undefined acronyms before any value is established. It reads as a compliance form.
5. **"Cached examples. No API call needed."** `frontend/components/ExampleTiles.tsx:16` — the most
   damaging sentence on the site. It tells a tired judge the app is a static mock.
6. **The wrong audience story.** The brief's test is "why should the *majority* of people care?" The
   site says "for Indian university labs" and stops. No person, campus, name or consequence appears.
7. **"500+ labs" and "none of them has a screen" are unsourced absolutes.** One unverifiable number
   makes a judge discount the real ones.
8. **The report is the best 10 seconds of the product.** All three said so unprompted. It is also
   invisible from the homepage.

## Verified defects (I re-checked each against the files)

| # | Defect | Evidence | Severity |
|---|---|---|---|
| 1 | Report page overflows 200 px at 390 px; BLOCK card, "Why" bullets and tables clipped | Measured via CDP: `scrollWidth` 590 vs 390. Cause: grid item `min-width:auto` inheriting the 540 px ORF table floor at `frontend/app/report/page.tsx:294`. **Verified fix: `min-w-0` → 0 px overflow** | Blocks mobile demo |
| 2 | Download PDF sits 1,810 px down on mobile (~2 screens), after every table | Measured; DOM order puts the aside last | High |
| 3 | `amplify.yml:22` ships `NEXT_PUBLIC_API_URL: https://REPLACE_ME...` | Confirmed | Breaks live site |
| 4 | CORS default is `http://localhost:3000` (`infra/template.yaml:20-21`) and `HT-009` marks the Amplify lock as *not* submission-blocking | Confirmed in `HUMAN_TASKS.md` | Breaks live site |
| 5 | Daily cap is **global**, not per user — `DAILY#{today()}` in `pipelines/store.py:327,381` | Confirmed | 30 judges exhaust 20 jobs |
| 6 | BLOCK report self-contradicts: "…the composite score enters the review band" on a BLOCK verdict | `pipelines/toxin_go/aggregate.py:114-118`; present in the shipped PDF | High credibility |
| 7 | Cached and live wording differ for identical input ("Risk-associated" vs "Dangerous" GO term) | Confirmed via live run | Medium |
| 8 | Deliverable PDFs say "page 1/1" then "page 2/2" | `scripts/make_docs_pdf.py:56` renders `page_no()/pages_count` at write time; confirmed in `submission/Idea-Brief.pdf` | Visible in every doc |
| 9 | `docs/DEMO_SCRIPT.md:50` says precision `0.97` (actual `0.9867`); `:61` says cap `50` (actual `20`) | Confirmed | Permanent once recorded |
| 10 | Working-copy regression: homology DB size changed 266 → 286 at `frontend/app/page.tsx:33` | `git show HEAD:` shows 266; the 20 recoded records are *absent* from the DB | Factual error |
| 11 | `PRD.md:14` — "Mirrors: SafeFold (UK AI Agent Hackathon 2026, 1st place). **Same pipeline.**" | Confirmed; public repo; rules require original work | Originality risk |
| 12 | `docs/IDEA_BRIEF.md:56` section titled "Why this wins the rubric" with the weights as headings | Confirmed | Reads as gaming |
| 13 | Live errors instruct the user to run a dev server (`Uploader.tsx:16`, `lib/api.ts:71`) | Confirmed | "Laptop project" tell |

## The rewrite: what a lay judge should see in 60 seconds

**Now:** disclaimer → jargon eyebrow → abstract H1 → three unknown terms → a box that
errors on click → "cached examples, no API call needed" → "nothing says AWS".

**Proposed order:**

1. **One-line advisory strip,** not a paragraph: *"Advisory only · every REVIEW or BLOCK needs PI and
   IBSC sign-off"* + a "Why" link to `/policy`. Keep the full text in the footer.
2. **Eyebrow:** *For Indian university labs.*
3. **H1:** *Before your lab orders DNA, check what it does.*
4. **Sub:** *Paste a sequence. Two minutes later you get a one-page report for your PI: PASS, REVIEW
   or BLOCK — with the reasons spelled out.*
5. **Uploader prefilled with the GFP example,** button labelled *"Screen this example →"* until the
   user edits it. The first click must produce a PASS, never an error.
6. **Why anyone cares, in three lines:** *Any student with a lab account can order a synthetic gene.
   Most Indian campuses have no local check on what that DNA would produce. BharatScreen is that
   check: a browser tab, a two-minute report, a signature line for the biosafety committee.*
7. **What a report looks like** — a cropped image of the BLOCK card, not a description of it.
8. **Examples renamed:** *Harmless sample → PASS* / *Same protein, recoded DNA → BLOCK*, captioned
   *"Two saved runs. Open either, or re-run it live."*
9. **AWS strip:** *Running on AWS · Mumbai (ap-south-1) · Amplify · API Gateway · Lambda · S3 ·
   DynamoDB* + a live `/health` dot. This is the only way a judge who never opens `infra/` can score
   25% of the rubric.
10. **Team block** — names, college, one line each. Judges score people.

**Report page:** verdict badge first and full-width, then the human sentence; move *Download PDF*
into the verdict card; add an "In plain English" box above the tables; gloss the four labels
("protein segments found", "looks like a toxin", "DNA similarity", "secondary function signal")
and keep the raw terms in a "How this was scored" disclosure.

**Benchmark page:** lead with *"A standard 70% DNA-identity rule missed 13 of 20 recoded toxins.
We missed 0 — on this 286-sample set."* Put the caveat in the same visual block, and demote the
precision tables below it.

## Fix plan

**Tier 0 — blocks grading (human):** HT-001 account · HT-003 deploy · HT-008 Amplify ·
`NEXT_PUBLIC_API_URL` · redeploy `AllowedOrigin` · HT-005 video · HT-006 Drive folder + portal.
Commit the dirty working copy first, or Amplify builds the old copy and the regression in #10 ships.

**Tier 1 — under 2 h, largest score movement:** `min-w-0` on the report grid · prefill the uploader ·
delete "No API call needed" · AWS footer + health chip · fix the live error copy · raise the cap to
100 and soften the 429 · fix the BLOCK "review band" clause and regenerate the cached JSON/PDFs ·
fix the demo-script numbers · fix the PDF page counter.

**Tier 2 — the framing:** hero + why-care block + report visual + report plain-English layer +
benchmark reframe + team block.

**Tier 3 — Demo Day (17 Dec):** a named student and a named campus in the first 10 seconds; show the
live pipeline stages, not just cached results; a latency/cost line ("2.1 s, ₹0.00 per job"); the PI
sign-off flow as the closing beat.
