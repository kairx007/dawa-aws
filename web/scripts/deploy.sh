#!/usr/bin/env bash
# Build web/ against the deployed API and publish it to Amplify Hosting (manual deploy).
# Usage: bash web/scripts/deploy.sh
set -euo pipefail
REGION="ap-southeast-2"
cd "$(dirname "$0")/.."

out() { aws cloudformation describe-stacks --region "$REGION" --stack-name DawaSaathiStack \
  --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text; }
API_URL="$(out ApiUrl)"; APP_ID="$(out WebAppId)"; WEB_URL="$(out WebUrl)"
[[ -n "$API_URL" && -n "$APP_ID" && "$APP_ID" != "None" ]] || { echo "Deploy the CDK stack first (missing outputs)"; exit 1; }

echo "Building against $API_URL"
rm -rf out out.zip
NEXT_PUBLIC_API_URL="$API_URL" NEXT_PUBLIC_USE_MOCK=0 bun run build
(cd out && zip -qr ../out.zip .)

read -r JOB_ID UPLOAD_URL < <(aws amplify create-deployment --region "$REGION" --app-id "$APP_ID" --branch-name main \
  --query "[jobId, zipUploadUrl]" --output text)
curl -sf -T out.zip -H "Content-Type: application/zip" "$UPLOAD_URL" -o /dev/null
aws amplify start-deployment --region "$REGION" --app-id "$APP_ID" --branch-name main --job-id "$JOB_ID" >/dev/null

for _ in $(seq 1 60); do
  STATUS="$(aws amplify get-job --region "$REGION" --app-id "$APP_ID" --branch-name main --job-id "$JOB_ID" --query "job.summary.status" --output text)"
  [[ "$STATUS" == "SUCCEED" ]] && { rm -f out.zip; echo "Live: $WEB_URL"; exit 0; }
  [[ "$STATUS" == "FAILED" || "$STATUS" == "CANCELLED" ]] && { echo "Amplify job $JOB_ID $STATUS"; exit 1; }
  sleep 5
done
echo "Timed out waiting for Amplify job $JOB_ID"; exit 1
