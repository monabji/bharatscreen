# Infrastructure runbook — Obex on AWS Free Tier

One SAM stack in **ap-southeast-2**, one container image, two Lambdas. No Step Functions, no VPC, no
NAT Gateway, no EFS, no always-on compute. Idle cost is **$0**.

## What the stack creates

| Resource | Purpose | Free Tier position |
|---|---|---|
| S3 `obex-data-<account>-<region>` | uploads, intermediates, results, reports, models, datasets | 5 GB, 20k GET, 2k PUT |
| DynamoDB `obex-jobs` (pk/sk, TTL) | jobs, idempotency pointers, daily counter | 25 GB always free |
| HTTP API (`$default`) | POST /jobs, GET /jobs/{id}, GET /jobs/{id}/report, GET /health | 1M req/month (12 mo) |
| Lambda `api` (zip, 256 MB / 10 s) | validate, idempotency, daily cap, async invoke | 400k GB-s, 1M req |
| Lambda `pipeline` (container, 3 GB / 300 s) | ORF, MMseqs2, ONNX function, aggregate, PDF | 400k GB-s |
| ECR | one `bio-runtime` image | 500 MB free, then ≈ $0.10/GB-mo |
| CloudWatch | 14-day logs, 2 alarms | 5 GB |
| SNS | alarm + budget notifications | first 1M publishes free |
| Budgets | $5 warning and $10 hard-stop notification | first 2 budgets free |

**Cost estimate:** 20 jobs/day cap, 3 GB × ~60 s = 180 GB-s per job → 600 jobs/month ≈ 108,000
GB-s typical (p95 ~324,000, worst ~432,000), around the 400,000 GB-s free allowance. Expected bill **$0.00**; ECR storage may add a few
cents in the worst case (~$0.53 over Free Tier). The daily cap is the hard spend stop; budgets are
notifications.

## One-time human prerequisites

1. AWS account on the Free Plan, region `ap-southeast-2` (HT-001).
2. A deploy IAM user with the policy in [`iam/deploy-policy.json`](iam/deploy-policy.json), then
   `aws configure` with that user's access key (HT-003). Console steps:

   ```text
   IAM → Policies → Create policy → JSON → paste iam/deploy-policy.json → name obex-deploy
   IAM → Users → Create user → obex-deployer → attach policy obex-deploy directly
   IAM → Users → obex-deployer → Security credentials → Create access key → CLI
   → download the .csv, then run `aws configure` with it
   ```

   The policy grants IAM write access because CloudFormation must create the two Lambda execution
   roles. Treat the key as privileged: keep it out of git, and delete the user after Demo Day.
3. `awscli` + `aws-sam-cli` on `PATH`:
   ```bash
   uv tool install --python 3.12 awscli
   uv tool install aws-sam-cli
   # or, on a system with pacman/pipx: sudo pacman -S aws-cli-v2 && pipx install aws-sam-cli
   ```
4. Docker running and usable by your user (for the pipeline image):
   ```bash
   sudo usermod -aG docker "$USER"   # then log out and back in
   docker info
   ```
5. `python3.12` on `PATH` for `sam build` (the system Python may be newer). If needed:
   `export PATH="$PWD/.venv/bin:$PATH"` after `make setup`.

Preflight the toolchain in one line:

```bash
aws sts get-caller-identity && sam --version && docker info >/dev/null && echo toolchain-ok
```

## Build and deploy

```bash
make models                     # dataset -> DB -> embeddings -> head -> ONNX int8 (once)
export AWS_REGION=ap-southeast-2
export ALERT_EMAIL=you@example.com
export ALLOWED_ORIGIN=https://main.<app-id>.amplifyapp.com
cd infra && ./deploy.sh --guided
```

The script:
1. verifies `aws sts get-caller-identity`,
2. builds and pushes `infra/Dockerfile.bio` to ECR (tagged with the short git SHA),
3. `sam deploy` with `BioImageUri`, `AlertEmail`, `AllowedOrigin`,
4. prints `ApiUrl`, `HealthUrl`, `BucketName`, `JobsTableName`, `PipelineFunctionName`,
5. seeds models, datasets and benchmark artifacts to S3.

Verify:

```bash
curl -s "$HEALTH_URL"
curl -s -X POST "$API_URL/jobs" -H 'content-type: application/json' \
  -d '{"filename":"gfp.fasta","fasta":">gfp\nATGGTGAGCAAGGGCGAGGAGCTGTTCACCGGGGTGGTGCCCATCCTGGTCGAGCTGGACGGCGACGTAAACGGCCACAAGTTCAGCGTGTCCGGCGAGGGCGAGGGCGATGCCACCTACGGCAAGCTGACCCTGAAGTTCATCTGCACCACCGGCAAGCTGCCCGTGCCCTGGCCCACCCTCGTGACCACCCTGACCTACGGCGTGCAGTGCTTCAGCCGCTACCCCGACCACATGAAGCAGCACGACTTCTTCAAGTCCGCCATGCCCGAAGGCTACGTCCAGGAGCGCACCATCTTCTTCAAGGACGACGGCAACTACAAGACCCGCGCCGAGGTGAAGTTCGAGGGCGACACCCTGGTGAACCGCATCGAGCTGAAGGGCATCGACTTCAAGGAGGACGGCAACATCCTGGGGCACAAGCTGGAGTACAACTACAACAGCCACAACGTCTATATCATGGCCGACAAGCAGAAGAACGGCATCAAGGTGAACTTCAAGATCCGCCACAACATCGAGGACGGCAGCGTGCAGCTCGCCGACCACTACCAGCAGAACACCCCCATCGGCGACGGCCCCGTGCTGCTGCCCGACAACCACTACCTGAGCACCCAGTCCGCCCTGAGCAAAGACCCCAACGAGAAGCGCGATCACATGGTCCTGCTGGAGTTCGTGACCGCCGCCGGGATCACTCTCGGCATGGACGAGCTGTACAAGTAA\n"}'
```

## Migrating an existing stack to the Obex names

The template names every resource `obex-*` and `deploy.sh` defaults to `STACK_NAME=obex`. If a
`bharatscreen` stack is already running, the rename has to be applied deliberately — CloudFormation
treats a changed table or bucket name as a replacement, not an update.

**Recommended: new stack, then retire the old one.**

```bash
export STACK_NAME=obex AWS_REGION=ap-southeast-2 ALERT_EMAIL=you@example.com
export ALLOWED_ORIGIN=https://main.<app-id>.amplifyapp.com
cd infra && ./deploy.sh --guided
# point Amplify's NEXT_PUBLIC_API_URL at the new ApiUrl, redeploy, smoke-test
aws s3 rm "s3://bharatscreen-data-<account>-ap-southeast-2" --recursive
aws cloudformation delete-stack --stack-name bharatscreen
```

**Alternative: replace in place** with `STACK_NAME=bharatscreen ./deploy.sh`. The stack keeps its old
name, so every `--stack-name obex` command later in this runbook has to be run against
`bharatscreen` instead. The jobs table is recreated empty (jobs already have a 30-day TTL, so only
demo rows are lost), and the old data bucket must be emptied first — CloudFormation cannot delete a
non-empty bucket and the update will roll back. The HTTP API keeps its URL, so Amplify does not need
re-pointing.

Either way, the budget and alarm names change, so confirm the $5/$10 guards exist on the new stack
before closing the old one.

## Local verification before deploy

```bash
make test
make api          # http://localhost:3001/docs
make smoke        # health -> GFP -> recoded -> PDF
sam validate --template infra/template.yaml --region ap-southeast-2
docker build -t obex-bio:local -f infra/Dockerfile.bio .
docker images obex-bio:local --format '{{.Size}}'
```

## Amplify Hosting

1. Amplify Console → Hosting → connect `monabji/obex`, branch `main`.
2. The build spec is [`amplify.yml`](../amplify.yml).
3. Set `NEXT_PUBLIC_API_URL` to the `ApiUrl` output (replace the placeholder).
4. After the first Amplify deploy, set `AllowedOrigin` to the Amplify domain and redeploy the stack
   so CORS is locked.

## Rollback

```bash
aws cloudformation rollback-stack --stack-name obex --region ap-southeast-2
docker pull "$IMAGE_URI"   # or redeploy a previous tag: IMAGE_TAG=<sha> ./deploy.sh
```

## Teardown (after Demo Day)

```bash
aws cloudformation delete-stack --stack-name obex --region ap-southeast-2
aws ecr delete-repository --repository-name obex-bio --force --region ap-southeast-2
aws s3 rm s3://obex-data-<account>-ap-southeast-2 --recursive
```
