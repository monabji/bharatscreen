# Infrastructure runbook — BharatScreen on AWS Free Tier

One SAM stack in **ap-south-1**, one container image, two Lambdas. No Step Functions, no VPC, no
NAT Gateway, no EFS, no always-on compute. Idle cost is **$0**.

## What the stack creates

| Resource | Purpose | Free Tier position |
|---|---|---|
| S3 `bharatscreen-data-<account>-<region>` | uploads, intermediates, results, reports, models, datasets | 5 GB, 20k GET, 2k PUT |
| DynamoDB `bharatscreen-jobs` (pk/sk, TTL) | jobs, idempotency pointers, daily counter | 25 GB always free |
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

1. AWS account on the Free Plan, region `ap-south-1` (HT-001).
2. `aws configure` with a deploy user allowed to create the resources above (HT-003).
3. `awscli` v2 + `aws-sam-cli`:
   ```bash
   sudo pacman -S aws-cli-v2
   pipx install aws-sam-cli
   ```
4. Docker running locally (for the pipeline image).
5. `python3.12` on `PATH` for `sam build` (the system Python may be newer). If needed:
   `export PATH="$PWD/.venv/bin:$PATH"` after `make setup`.

## Build and deploy

```bash
make models                     # dataset -> DB -> embeddings -> head -> ONNX int8 (once)
export AWS_REGION=ap-south-1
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

## Local verification before deploy

```bash
make test
make api          # http://localhost:3001/docs
make smoke        # health -> GFP -> recoded -> PDF
sam validate --template infra/template.yaml --region ap-south-1
docker build -t bharatscreen-bio:local -f infra/Dockerfile.bio .
docker images bharatscreen-bio:local --format '{{.Size}}'
```

## Amplify Hosting

1. Amplify Console → Hosting → connect `monabji/bharatscreen`, branch `main`.
2. The build spec is [`amplify.yml`](../amplify.yml).
3. Set `NEXT_PUBLIC_API_URL` to the `ApiUrl` output (replace the placeholder).
4. After the first Amplify deploy, set `AllowedOrigin` to the Amplify domain and redeploy the stack
   so CORS is locked.

## Rollback

```bash
aws cloudformation rollback-stack --stack-name bharatscreen --region ap-south-1
docker pull "$IMAGE_URI"   # or redeploy a previous tag: IMAGE_TAG=<sha> ./deploy.sh
```

## Teardown (after Demo Day)

```bash
aws cloudformation delete-stack --stack-name bharatscreen --region ap-south-1
aws ecr delete-repository --repository-name bharatscreen-bio --force --region ap-south-1
aws s3 rm s3://bharatscreen-data-<account>-ap-south-1 --recursive
```
