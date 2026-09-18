#!/bin/bash
# Deploy SEO/data pages (entity prerenders, sitemaps).
# STUB — replace with your own steps. The nightly data batch owns these;
# code deploys skip them (SKIP_ENTITY_PRERENDER=1).
# Usage: deploy-seo-pages.sh [dev|prod]
set -euo pipefail
ENV="${1:-prod}"
echo "TODO: deploy SEO pages for env=${ENV} — replace this stub." >&2
exit 1
