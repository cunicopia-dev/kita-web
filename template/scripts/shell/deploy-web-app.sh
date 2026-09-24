#!/usr/bin/env bash
# =============================================================================
# deploy-web-app.sh — code deploy of the kita-web artifact to S3 + CloudFront.
#
#   build (SKIP_ENTITY_PRERENDER=1) -> quality gate -> S3 -> CloudFront
#
# This is kita-infra's static-site-deploy.sh pattern, made env-driven and
# dry-runnable. The rules it keeps (each one cost an incident):
#   1. NEVER `aws s3 sync --delete`: bundle filenames are content-hashed and
#      open tabs still reference old chunks. /_nuxt uploads additively.
#   2. Refuse to publish a degraded build (quality gate).
#   3. Sitemaps are excluded from the sync and uploaded explicitly, only when
#      built. record-sitemap.xml and record/ pages belong to the nightly data
#      job (kita-seo-engine track A); code deploys never touch them.
#   4. Upload the source snapshot the nightly job rebuilds from, so a nightly
#      refresh can never revert the site to older code.
#
# Usage: scripts/shell/deploy-web-app.sh <dev|prod> [--dry-run] [--skip-build] [--backup] [--yes]
#   --dry-run     build + gate for real, print every aws command, publish nothing
#   --skip-build  gate and publish the existing dist/
#   --backup      also sync to DEPLOY_BACKUP_BUCKET
#   --yes         skip the interactive prod confirmation
#
# Config (environment, or .env.deploy.<env> — gitignored):
#   DEPLOY_BUCKET               required  S3 bucket that serves the site
#   CLOUDFRONT_DISTRIBUTION_ID  required  e.g. E1234567890ABC
#   DEPLOY_BACKUP_BUCKET        --backup  backup bucket
#   SRC_BUCKET                  optional  source snapshot bucket (kita-seo-engine SRC_BUCKET)
#   SRC_KEY                     optional  default web-src/latest.tar.gz
# =============================================================================
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/shell/lib.sh

usage() { sed -n '/^# Usage:/,/^#   --yes/p' "$0" | sed 's/^# \{0,1\}//' >&2; exit 2; }

ENV="" SKIP_BUILD=false BACKUP=false
for arg in "$@"; do
  case "$arg" in
    dev|prod)     ENV="$arg" ;;
    --dry-run)    DRY_RUN=true ;;
    --skip-build) SKIP_BUILD=true ;;
    --backup)     BACKUP=true ;;
    --yes)        ASSUME_YES=true ;;
    -h|--help)    usage ;;
    *)            echo "unknown argument: $arg" >&2; usage ;;
  esac
done
[[ -n "$ENV" ]] || usage

ENV_FILE=".env.deploy.$ENV"
load_env "$ENV_FILE"
require_env DEPLOY_BUCKET CLOUDFRONT_DISTRIBUTION_ID
require_distribution_id CLOUDFRONT_DISTRIBUTION_ID
[[ "$BACKUP" == true ]] && require_env DEPLOY_BACKUP_BUCKET
SRC_KEY="${SRC_KEY:-web-src/latest.tar.gz}"
[[ "$DRY_RUN" == true ]] || require_tool aws "install the AWS CLI v2 and configure credentials"
[[ -z "${SRC_BUCKET:-}" ]] || require_tool git "the source snapshot is built with git archive"

info "deploy env=$ENV bucket=s3://$DEPLOY_BUCKET distribution=$CLOUDFRONT_DISTRIBUTION_ID$([[ "$DRY_RUN" == true ]] && echo ' (DRY RUN)')"
confirm_prod "$ENV"

# --- build -------------------------------------------------------------------
DIST=dist
if [[ "$SKIP_BUILD" == false ]]; then
  info "building (SKIP_ENTITY_PRERENDER=1: entity pages are the nightly job's)"
  SKIP_ENTITY_PRERENDER=1 APP_ENV="$ENV" npx nuxt generate
fi

# --- quality gate ------------------------------------------------------------
info "quality gate"
gate_common "$DIST"
[[ -f "$DIST/sitemap-main.xml" ]] || gate "$DIST/sitemap-main.xml missing"
info "quality gate OK"

# --- publish -----------------------------------------------------------------
info "publishing to s3://$DEPLOY_BUCKET (additive: no --delete)"
run aws s3 sync "$DIST/_nuxt" "s3://$DEPLOY_BUCKET/_nuxt" --only-show-errors \
  --cache-control "public, max-age=31536000, immutable"
run aws s3 sync "$DIST" "s3://$DEPLOY_BUCKET" --only-show-errors \
  --exclude "_nuxt/*" --exclude "record/*" --exclude "*sitemap*.xml" \
  --cache-control "public, max-age=0, must-revalidate"

for SM in "$DIST"/*sitemap*.xml; do
  [[ -f "$SM" ]] || continue
  name="$(basename "$SM")"
  [[ "$name" == record-sitemap.xml ]] && continue   # nightly-owned
  run aws s3 cp "$SM" "s3://$DEPLOY_BUCKET/$name" \
    --content-type application/xml --cache-control "public, max-age=3600" --only-show-errors
done

if [[ "$BACKUP" == true ]]; then
  run aws s3 sync "$DIST" "s3://$DEPLOY_BACKUP_BUCKET" --only-show-errors
fi

# --- source snapshot for kita-seo-engine's nightly rebuild --------------------
if [[ -n "${SRC_BUCKET:-}" ]]; then
  REV="$(git rev-parse HEAD)"
  git diff --quiet HEAD -- || REV="$REV-dirty"
  SNAP="$(mktemp -d)"
  trap 'rm -rf "$SNAP"' EXIT
  info "source snapshot $REV -> s3://$SRC_BUCKET/$SRC_KEY"
  git archive --format=tar --prefix=src/ HEAD | tar -x -C "$SNAP"
  echo "$REV" > "$SNAP/src/.source-revision"
  tar -czf "$SNAP/latest.tar.gz" -C "$SNAP/src" .
  run aws s3 cp "$SNAP/latest.tar.gz" "s3://$SRC_BUCKET/$SRC_KEY" --only-show-errors
else
  echo "WARN: SRC_BUCKET unset: no source snapshot uploaded (kita-seo-engine's nightly job needs one)"
fi

# --- invalidate --------------------------------------------------------------
run aws cloudfront create-invalidation --distribution-id "$CLOUDFRONT_DISTRIBUTION_ID" --paths "/*" \
  --query Invalidation.Id --output text

info "deploy to $ENV $([[ "$DRY_RUN" == true ]] && echo 'dry run complete: nothing was published' || echo complete)"
