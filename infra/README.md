# Infrastructure runbook — BharatScreen on AWS Free Tier

Everything is one SAM stack in **ap-south-1** plus one ECR image. No NAT Gateway, no VPC, no
always-on compute. Idle cost is **$0**.

## What the stack creates

| Resource | Purpose | Free Tier position |
|---|---|---|
| S3 bucket `bharatscreen-<account>-<region>` | uploads, reports, dataset snapshot | 5 GB, 20k GET, 2k PUT |
| DynamoDB `jobs` (on-demand, TTL 30d) | job status and scores | 25 GB always free |
| HTTP API (`/{proxy+}`) | POST /jobs, GET /jobs/{id}, /benchmark, /health | 1M req/month (12 mo) |
| Step Functions **Express** | ORF → [homology ∥ toxin+GO] → aggregate → report | 400k GB-s/month |
| 7 Lambda functions (container image) | API + 6 pipeline steps | 400k GB-s, 1M req |
| ECR | one image, ~1.2 GB | 500 MB free (rest ≈ $0.10/GB-mo) |
| CloudWatch Logs | 14-day retention, hashes only | 5 GB |
| Budgets + SNS | $5 monthly alarm | first 2 budgets free |

**Cost estimate:** demo traffic (1,000 jobs/month, 2 kb each, 1024 MB × ~8 s) ≈ 8,000 GB-s —
inside the 400k GB-s free allowance. Expected bill: **$0.00**, worst case a few cents for ECR
storage above 500 MB.

## One-time human prerequisites

1. AWS account on the Free Plan, region `ap-south-1` (HT-001).
2. `aws configure` with a deploy user that can create the resources above (HT-003).
3. `awscli` v2 + `aws-sam-cli`:
   ```bash
   # Arch
   sudo pacman -S aws-cli-v2
   pipx install aws-sam-cli
   ```
4. Budget alert email. The stack creates the $5 budget even without an email; pass
   `AlertEmail=you@example.com` to also get SNS notifications.

## Deploy

```bash
export AWS_REGION=ap-south-1
export ALERT_EMAIL=you@example.com
cd infra && ./deploy.sh          # add --guided for the first interactive deploy
```

The script:
1. `aws sts get-caller-identity` — fails fast if credentials are absent.
2. creates the ECR repo, builds and pushes the image (tagged with the short git SHA),
3. `sam deploy` with `BioImageUri=<ecr>:<sha>`,
4. prints `ApiUrl`, `HealthUrl`, `BucketName`, `JobsTableName`, `StateMachineArn`.

Then:

```bash
curl -s "$HEALTH_URL"          # {"status":"ok",...}
```

Point the frontend at the API URL (`NEXT_PUBLIC_API_URL`) and redeploy Amplify. Set
`AllowedOrigin` to the Amplify domain and redeploy the stack to lock CORS.

## Local verification before deploy

```bash
make test
make api        # runs the exact pipeline code the Lambdas run
make smoke      # upload -> verdict -> PDF
sam validate --template infra/template.yaml --region ap-south-1
docker build -t bharatscreen-bio:local .
```

## Rollback

```bash
aws cloudformation rollback-stack --stack-name bharatscreen --region ap-south-1
```

Or redeploy a previous image tag: `IMAGE_TAG=<sha> ./deploy.sh`.

## Teardown (after Demo Day)

```bash
aws cloudformation delete-stack --stack-name bharatscreen --region ap-south-1
aws ecr delete-repository --repository-name bharatscreen-bio --force --region ap-south-1
```
The S3 bucket is retained by CloudFormation only if it still holds objects; empty it first with
`aws s3 rm s3://bharatscreen-<account>-<region> --recursive`.
