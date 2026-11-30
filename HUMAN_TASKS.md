# HUMAN_TASKS.md — Obex

> Human-only queue. Agents work around these and never pause the build for them.
> Update status as items are completed. Sort by deadline when handing off.
> Status: `TODO` · `IN PROGRESS` · `DONE` · `BLOCKED`
>
> **Current state (1 Dec):** **deployed and verified live.**
> Site https://main.d1ynaxq7mgl8mj.amplifyapp.com · API
> https://tc5f5mopeb.execute-api.ap-southeast-2.amazonaws.com (Region `ap-southeast-2`).
> `python scripts/smoke.py` against the live API: GFP PASS and recoded toxin BLOCK, both PDFs
> downloaded; the UI was driven end to end in a browser with no console errors.
> Remaining human work: budget/alarm email (HT-011), demo video (HT-005), Drive folder (HT-006),
> and Techfest submission (HT-004).

| ID | Task | Why human | Steps / command | Acceptance | Deadline | Blocks submission? | Status |
|---|---|---|---|---|---|---|---|
| HT-001 | AWS account + Free Tier + budget alarm | Billing/KYC and account ownership | Create account at aws.amazon.com/free; enable Free Plan; set a $5 budget alarm in `ap-southeast-2`; confirm `aws sts get-caller-identity` | `aws sts get-caller-identity` returns the project account; budget alarm visible | 30 Nov 2026 | Yes (live URL) | DONE |
| HT-002 | AWS Builder Center profile + alias + SheerID | Identity/student verification | Create profile at builder.aws.com; claim alias; complete SheerID verification | Alias recorded in `README.md`; verification email received | 30 Nov 2026 | Yes (eligibility) | TODO |
| HT-003 | Provide AWS credentials or approve deploy | Secret handling / account authority | Create IAM user `obex-deployer` with policy `infra/iam/deploy-policy.json`, then `aws configure` with its key; agent runs `cd infra && ./deploy.sh --guided` (see `infra/README.md`) | `sam deploy` succeeds; stack outputs `ApiUrl` and `HealthUrl` | 30 Nov 2026 | Yes (live URL) | DONE |
| HT-004 | Techfest registration + team ID | Account/identity on Techfest portal | Register at techfest.org; record Team ID; only Team Leader submits | Team ID in `README.md`; portal shows registered | 30 Nov 2026 | Yes | TODO |
| HT-005 | Record demo video (<3 min) | Human voice/face and final narrative | Follow `docs/DEMO_SCRIPT.md`; record screen + voice; export MP4 <3 min | Video plays, audio clear, all five beats covered | 30 Nov 2026 | Yes | TODO |
| HT-006 | Create Drive folder + final submission | Google account and portal action | Create folder with the eight files in `submission/README.md`; paste link in the Techfest portal | Folder shared "anyone with link"; portal submission confirmed | 30 Nov 2026 | Yes | TODO |
| HT-008 | Connect Amplify Hosting | Console action and repo permissions | Amplify Console → Hosting → connect `monabji/obex`, branch `main`; set `NEXT_PUBLIC_API_URL` to the `ApiUrl` output | Amplify build green; site serves the four pages | 30 Nov 2026 | Yes (live URL) | DONE |
| HT-009 | Lock CORS to Amplify origin | Requires the Amplify domain | Redeploy stack with `AllowedOrigin=https://main.<app-id>.amplifyapp.com` | `curl -I` shows the Amplify origin, not `*` | 30 Nov 2026 | No | DONE |
| HT-010 | Deployed smoke: 10 uploads | Needs the live URL | `make smoke URL=<api-url>` and 10 uploads from the Amplify UI; check PDFs | 10/10 jobs DONE, PDFs download | 30 Nov 2026 | Yes (demo confidence) | DONE |
| HT-011 | Confirm budget + alarm email | Inbox access | Accept the SNS subscription; confirm the $5/$10 budget notifications arrive | Test alarm email received | 30 Nov 2026 | No | TODO |
| HT-012 | Verify the pipeline image build | Needs docker group or sudo | `sudo docker build -f infra/Dockerfile.bio -t obex-bio:local .`; record size and cold start | Image builds, size <1.5 GB, `/health` and one upload work | 30 Nov 2026 | No | DONE |
| HT-007 | Optional custom domain / DNS | Purchase and DNS control | Buy domain or use the Amplify default; add CNAME if custom | URL resolves over HTTPS | 15 Dec 2026 | No | TODO |

## Agent notes

- Before adding a task, check whether it can be automated with existing credentials. Queue only
  what truly needs a human.
- At every handoff, list open `TODO` items with their deadline at the top of the status message.
- The live URL is up. HT-011 needs an `ALERT_EMAIL`: `ALERT_EMAIL=you@example.com cd infra && ./deploy.sh`
  adds the SNS and budget subscribers, then confirm the subscription email.
- HT-004/005/006 remain the only submission blockers.
- Deliverable PDFs are generated with `make docs` into `docs/out/`; `benchmark.csv` is at the repo
  root. `submission/README.md` has the exact folder contents.
- Do not store credentials, PINs, or billing details in this file.
