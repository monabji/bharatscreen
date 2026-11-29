# Submission pack

Everything a human needs to assemble the Drive folder. Agents can generate all of it except the
live URL and the video.

## Generate the documents

```bash
make docs
ls docs/out
# Idea-Brief.pdf  Build-Summary.pdf  Policy-Note.pdf
```

## Assemble the folder

```text
BharatScreen-Round1/
  Idea-Brief.pdf
  Build-Summary.pdf
  Policy-Note.pdf
  Benchmark.csv                 # cp benchmark.csv
  Live-URL.txt                  # after deploy: the Amplify URL + API health URL
  Repo-link.txt                 # https://github.com/monabji/bharatscreen
  Demo-Video.mp4                # <3 min, human voice
  README.txt                    # 5-line orientation and local run command
```

## Local demo URL (already works)

```bash
make api    # :3001
make web    # :3000
```

- Home: http://localhost:3000/
- Cached PASS: http://localhost:3000/report?example=gfp
- Cached BLOCK: http://localhost:3000/report?example=recoded-toxin
- Benchmark: http://localhost:3000/benchmark
- Policy: http://localhost:3000/policy

## Cloud deploy (needs HT-001/003)

```bash
make models
export AWS_REGION=ap-south-1
export ALERT_EMAIL=you@example.com
cd infra && ./deploy.sh --guided
```

Then:

1. Amplify Console → connect `monabji/bharatscreen` → branch `main` → build with
   [`amplify.yml`](../amplify.yml).
2. Set `NEXT_PUBLIC_API_URL` to the `ApiUrl` stack output.
3. Set `AllowedOrigin` to the Amplify domain and redeploy the stack.
4. Put the Amplify URL in `Live-URL.txt`.
5. Run `make smoke URL=<api-url>` and 10 uploads.

## Drive upload (human)

1. Create `BharatScreen-Round1` in Google Drive.
2. Upload the eight files above.
3. Share → "Anyone with the link" → Viewer.
4. Paste the link into the Techfest portal (HT-006).

Do not upload raw model weights or the `var/` directory; they are not deliverables and should not
leave the machine.
