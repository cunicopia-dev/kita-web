#!/usr/bin/env bash
# =============================================================================
# deploy-seo-pages.sh — manual deploy of the DATA pages (entity prerenders +
# record sitemap) from this checkout.
#
# The scheduled path is kita-seo-engine's track-a/nightly-prerender.sh, which
# rebuilds from the last-deployed source snapshot. Use this script for a
# one-off refresh after changing scripts/seo/route-manifest.json.
#
#   build (entity prerender ON) -> sitemap -> quality gate -> S3 -> CloudFront
#
# Rules kept from kita-seo-engine: /_nuxt uploads additively (the new record
# pages reference new chunks); record-sitemap.xml is uploaded explicitly and
# only when built; the gate refuses a build with missing entity pages.
#
# Usage: scripts/shell/deploy-seo-pages.sh <dev|prod> [--dry-run] [--skip-build] [--yes]
#
# Config (environment, or .env.deploy.<env>):
#   DEPLOY_BUCKET               required
#   CLOUDFRONT_DISTRIBUTION_ID  required
#   SITE_URL                    required  canonical origin for record-sitemap.xml
#   KITA_SEO_ENGINE_DIR         optional  default ../kita-seo-engine; provides
#                                         track-a/build-record-sitemap.mjs
#   ENTITY_MIN_RATIO            optional  default 0.9: share of manifest ids that
#                                         must have a built page
# =============================================================================
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/shell/lib.sh

usage() { sed -n '/^# Usage:/p' "$0" | sed 's/^# //' >&2; exit 2; }

ENV="" SKIP_BUILD=false
for arg in "$@"; do
  case "$arg" in
    dev|prod)     ENV="$arg" ;;
    --dry-run)    DRY_RUN=true ;;
    --skip-build) SKIP_BUILD=true ;;
    --yes)        ASSUME_YES=true ;;
    -h|--help)    usage ;;
    *)            echo "unknown argument: $arg" >&2; usage ;;
  esac
done
[[ -n "$ENV" ]] || usage

ENV_FILE=".env.deploy.$ENV"
load_env "$ENV_FILE"
require_env DEPLOY_BUCKET CLOUDFRONT_DISTRIBUTION_ID SITE_URL
require_distribution_id CLOUDFRONT_DISTRIBUTION_ID
[[ "$DRY_RUN" == true ]] || require_tool aws "install the AWS CLI v2 and configure credentials"

MANIFEST=scripts/seo/route-manifest.json
[[ -f "$MANIFEST" ]] || config "$MANIFEST not found: the nightly data job must write it"
IDS=$(node -e 'const m=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(String((m.ids||[]).length))' "$MANIFEST")
(( IDS > 0 )) || config "$MANIFEST has no ids"

SITEMAP_SCRIPT="${KITA_SEO_ENGINE_DIR:-../kita-seo-engine}/track-a/build-record-sitemap.mjs"

info "seo deploy env=$ENV bucket=s3://$DEPLOY_BUCKET manifest ids=$IDS$([[ "$DRY_RUN" == true ]] && echo ' (DRY RUN)')"
confirm_prod "$ENV"

DIST=dist
if [[ "$SKIP_BUILD" == false ]]; then
  info "building with entity prerender"
  env -u SKIP_ENTITY_PRERENDER -u MOBILE_BUILD APP_ENV="$ENV" npx nuxt generate
fi

if [[ -f "$SITEMAP_SCRIPT" ]]; then
  SITE_URL="$SITE_URL" node "$SITEMAP_SCRIPT" "$MANIFEST" "$DIST"
else
  echo "WARN: $SITEMAP_SCRIPT not found (set KITA_SEO_ENGINE_DIR): record-sitemap.xml not rebuilt, live copy untouched"
fi

# --- quality gate ------------------------------------------------------------
info "quality gate"
gate_common "$DIST"
PAGES=$(find "$DIST/record" -name index.html 2>/dev/null | wc -l | tr -d ' ')
NEED=$(node -e 'process.stdout.write(String(Math.ceil(process.argv[1]*process.argv[2])))' "$IDS" "${ENTITY_MIN_RATIO:-0.9}")
(( PAGES >= NEED )) || gate "only $PAGES of $IDS entity pages built (need $NEED)"
info "quality gate OK ($PAGES entity pages)"

# --- publish -----------------------------------------------------------------
run aws s3 sync "$DIST/_nuxt" "s3://$DEPLOY_BUCKET/_nuxt" --only-show-errors \
  --cache-control "public, max-age=31536000, immutable"
run aws s3 sync "$DIST/record" "s3://$DEPLOY_BUCKET/record" --only-show-errors \
  --cache-control "public, max-age=0, must-revalidate"
if [[ -f "$DIST/record-sitemap.xml" ]]; then
  run aws s3 cp "$DIST/record-sitemap.xml" "s3://$DEPLOY_BUCKET/record-sitemap.xml" \
    --content-type application/xml --cache-control "public, max-age=3600" --only-show-errors
fi
run aws cloudfront create-invalidation --distribution-id "$CLOUDFRONT_DISTRIBUTION_ID" \
  --paths "/record/*" "/record-sitemap.xml" --query Invalidation.Id --output text

info "seo deploy to $ENV $([[ "$DRY_RUN" == true ]] && echo 'dry run complete: nothing was published' || echo complete)"
