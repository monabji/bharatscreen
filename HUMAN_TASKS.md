# HUMAN_TASKS.md — BharatScreen

> Human-only queue. Agents work around these and never pause the build for them.
> Update status as items are completed. Sort by deadline when handing off.
> Status: `TODO` · `IN PROGRESS` · `DONE` · `BLOCKED`

| ID | Task | Why human | Steps / command | Acceptance | Deadline | Blocks submission? | Status |
|---|---|---|---|---|---|---|---|
| HT-001 | AWS account + Free Tier + budget alarm | Billing/KYC and account ownership | Create account at aws.amazon.com/free; enable Free Plan; set a $5 budget alarm in `ap-south-1`; confirm `aws sts get-caller-identity` | `aws sts get-caller-identity` returns the project account; budget alarm visible | 30 Nov 2026 | Yes (live URL) | TODO |
| HT-002 | AWS Builder Center profile + alias + SheerID | Identity/student verification | Create profile at builder.aws.com; claim alias; complete SheerID student verification | Alias recorded in `README.md`; verification email received | 30 Nov 2026 | Yes (eligibility) | TODO |
| HT-003 | Provide AWS credentials or approve deploy | Secret handling / account authority | Either configure an IAM deploy user locally, or run the prepared `sam deploy --guided` command from the runbook | `sam deploy` succeeds; stack outputs URL | 30 Nov 2026 | Yes (live URL) | TODO |
| HT-004 | Techfest registration + team ID | Account/identity on Techfest portal | Register at techfest.org; record Team ID; only Team Leader submits | Team ID in `README.md`; portal shows registered | 30 Nov 2026 | Yes | TODO |
| HT-005 | Record demo video (<3 min) | Human voice/face and final narrative | Follow `docs/DEMO_SCRIPT.md`; record screen + voice; export MP4 <3 min | Video plays, audio clear, all 5 beats covered | 30 Nov 2026 | Yes | TODO |
| HT-006 | Create Drive folder + final submission | Google account and portal action | Create folder with Idea Brief, Build Summary, Live URL, repo link, video, benchmark, policy note; paste link in Techfest portal | Folder shared "anyone with link"; portal submission confirmed | 30 Nov 2026 | Yes | TODO |
| HT-007 | Optional custom domain / DNS | Purchase and DNS control | Buy domain or use Amplify default; add CNAME if custom | URL resolves over HTTPS | 15 Dec 2026 | No | TODO |

## Agent notes

- Before adding a task, check whether it can be automated with existing credentials. Queue only what truly needs a human.
- At every handoff, list open `TODO` items with their deadline at the top of the status message.
- HT-001/002/003 are the critical path to the live AWS URL. Prepare the deploy runbook early so these can be done in one sitting.
- Do not store credentials, PINs, or billing details in this file.
