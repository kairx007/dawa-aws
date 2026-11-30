#!/usr/bin/env bash
# Upload the clean CSVs to s3://$BUCKET/raw-data/. BUCKET defaults to the stack output.
set -euo pipefail

REGION="ap-southeast-2"
DIR="$(cd "$(dirname "$0")/../clean" && pwd)"
BUCKET="${BUCKET:-$(aws cloudformation describe-stacks --region "$REGION" --stack-name DawaSaathiStack \
  --query "Stacks[0].Outputs[?OutputKey=='BucketName'].OutputValue" --output text)}"

for f in pmbjp_products.csv kendras.csv brands.csv; do
  if [[ ! -f "$DIR/$f" ]]; then
    echo "missing $DIR/$f" >&2
    exit 1
  fi
  aws s3 cp "$DIR/$f" "s3://$BUCKET/raw-data/$f" --region "$REGION"
done
echo "uploaded to s3://$BUCKET/raw-data/"
