#!/usr/bin/env bash
# =============================================================================
# verify-adoption.sh — prove the kita-web template adopts, builds and gates.
#
# Follows the README adoption steps into a scratch app, with sample values:
#   1. copy template/ + kita-auth's session store, rename *.template.*, fill
#      {{PLACEHOLDERS}}, assert none remain
#   2. npm install
#   3. nuxt build   (SSR server build)
#   4. nuxt generate, then check dist/: public pages prerendered with real
#      content, gated routes NOT prerendered, SPA shell, sitemaps, robots,
#      no dev credentials, __APP_ENV__ baked for kita-mobile
#   5. Playwright e2e against dist/ served like S3 + CloudFront: guest and
#      authenticated tiers behave
#   6. deploy scripts: refuse loudly without config; --dry-run builds, gates
#      and prints the publish plan without touching AWS
#   7. MOBILE_BUILD=1 generate ships no entity pages
#
# Usage: scripts/verify-adoption.sh [workdir]
#   workdir defaults to a new temp dir. Never point it inside a repo.
# Env:
#   KITA_AUTH_DIR        kita-auth checkout (default: ../kita-auth, else a
#                        shallow clone of github.com/cunicopia-dev/kita-auth)
#   KITA_SEO_ENGINE_DIR  kita-seo-engine checkout (optional; enables the
#                        record-sitemap step of the seo deploy dry run)
#   KEEP_GOING=1         reuse an existing workdir's node_modules
# =============================================================================
set -euo pipefail

KITA_WEB="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${1:-$(mktemp -d "${TMPDIR:-/tmp}/kita-web-verify.XXXXXX")}"
APP="$WORK/app"
PASS=0

step() { echo; echo "=== $*"; }
ok()   { echo "  ok: $*"; PASS=$((PASS + 1)); }
fail() { echo "  FAIL: $*" >&2; exit 1; }

case "$(cd "$(dirname "$WORK")" && pwd)/" in
  "$KITA_WEB"/*) fail "workdir $WORK is inside the kita-web repo" ;;
esac

# Sample adoption values.
APP_NAME_VAL="Acme Ledger"
APP_URL_VAL="acme-ledger.example.net"
APP_TAGLINE_VAL="Bookkeeping that closes itself."
APP_SLUG_VAL="acme-ledger"

# --- 1. adopt ---------------------------------------------------------------
step "1. adopt template into $APP"
mkdir -p "$WORK"
if [[ -z "${KITA_AUTH_DIR:-}" ]]; then
  if [[ -d "$KITA_WEB/../kita-auth" ]]; then KITA_AUTH_DIR="$KITA_WEB/../kita-auth"
  else
    KITA_AUTH_DIR="$WORK/kita-auth"
    [[ -d "$KITA_AUTH_DIR" ]] || git clone -q --depth 1 https://github.com/cunicopia-dev/kita-auth "$KITA_AUTH_DIR"
  fi
fi
[[ -f "$KITA_AUTH_DIR/frontend/auth-store.pattern.ts" ]] || fail "kita-auth store not found under $KITA_AUTH_DIR"

if [[ -d "$APP" && "${KEEP_GOING:-}" == 1 ]]; then
  find "$APP" -mindepth 1 -maxdepth 1 ! -name node_modules ! -name package-lock.json -exec rm -rf {} +
else
  rm -rf "$APP"
fi
mkdir -p "$APP"

# The README's adoption steps, verbatim in shell form.
cp -R "$KITA_WEB/template/." "$APP/"
( cd "$APP"
  find . -name '*.template.*' -not -path './node_modules/*' | while read -r f; do mv "$f" "${f/.template/}"; done
  mkdir -p app/stores
  cp "$KITA_AUTH_DIR/frontend/auth-store.pattern.ts" app/stores/auth.ts
  grep -rlE '\{\{[A-Za-z_-]+\}\}' --exclude-dir=node_modules . | while read -r f; do
    sed -i.bak \
      -e "s|{{APP_NAME}}|$APP_NAME_VAL|g" \
      -e "s|{{APP_URL}}|$APP_URL_VAL|g" \
      -e "s|{{APP_TAGLINE}}|$APP_TAGLINE_VAL|g" \
      -e "s|{{app-name}}|$APP_SLUG_VAL|g" "$f"
    rm -f "$f.bak"
  done
)
left="$(cd "$APP" && grep -rnE '\{\{[A-Za-z_-]+\}\}' --exclude-dir=node_modules . || true)"
[[ -z "$left" ]] || fail "unfilled placeholders after adoption:\n$left"
ok "template copied, templates renamed, placeholders filled"
[[ -z "$(find "$APP" -name '*.template.*' -not -path '*/node_modules/*')" ]] || fail "*.template.* files left"
ok "no *.template.* files left"

cd "$APP"

# --- 2. install -------------------------------------------------------------
step "2. npm install"
npm install --no-audit --no-fund --loglevel=error
ok "dependencies installed"

# Sample Firebase WEB config: exercises the real kita-auth store + Firebase
# init path. No network call happens until someone signs in.
export NUXT_PUBLIC_FIREBASE_API_KEY="verify-sample-api-key"
export NUXT_PUBLIC_FIREBASE_AUTH_DOMAIN="acme-ledger.firebaseapp.com"
export NUXT_PUBLIC_FIREBASE_PROJECT_ID="acme-ledger"
export NUXT_PUBLIC_FIREBASE_APP_ID="1:000000000000:web:0000000000000000"
# Present in the build shell; the NODE_ENV guard must keep them out of dist/.
export DEV_AUTOAUTH_EMAIL="leak-canary@verify.invalid"
export DEV_AUTOAUTH_PASSWORD="leak-canary-password-7f3a"
export APP_ENV=prod

# --- 3. nuxt build ----------------------------------------------------------
step "3. nuxt build (SSR server)"
npx nuxt build > "$WORK/build.log" 2>&1 || { tail -40 "$WORK/build.log"; fail "nuxt build failed (log: $WORK/build.log)"; }
[[ -f .output/server/index.mjs ]] || fail ".output/server/index.mjs missing"
ok "nuxt build produced .output/server"

# --- 4. nuxt generate -------------------------------------------------------
step "4. nuxt generate (the artifact)"
rm -rf dist .output
npx nuxt generate > "$WORK/generate.log" 2>&1 || { tail -40 "$WORK/generate.log"; fail "nuxt generate failed (log: $WORK/generate.log)"; }
[[ -d dist && ! -L dist ]] || fail "dist/ is not a real directory"
ok "dist/ built"

has() { grep -qF -- "$2" "dist/$1" || fail "dist/$1 does not contain: $2"; }
for page in index.html pricing/index.html about/index.html signin/index.html signup/index.html docs/index.html record/demo-1/index.html record/demo-3/index.html; do
  [[ -f "dist/$page" ]] || fail "public page not prerendered: dist/$page"
  grep -qE '<h1[ >]' "dist/$page" || fail "dist/$page has no <h1>: rendered empty"
  grep -qF "$APP_NAME_VAL" "dist/$page" || fail "dist/$page does not carry the app name"
done
ok "8 public pages prerendered with real content"
has index.html "$APP_TAGLINE_VAL"
has pricing/index.html "Go Pro"
has record/demo-1/index.html "Record demo-1"
has docs/index.html "Adding a page"
has index.html 'href="#main"'
has index.html 'lang="en"'
ok "home, pricing, record and docs content present; skip link and lang set"

for gated in dashboard account please-verify-email; do
  [[ ! -e "dist/$gated" && ! -e "dist/$gated.html" ]] || fail "gated route was prerendered: dist/$gated"
done
ok "gated routes (dashboard, account, please-verify-email) not prerendered"

[[ -f dist/200.html && -f dist/404.html ]] || fail "SPA shell 200.html / 404.html missing"
grep -qE '<h1[ >]' dist/200.html && fail "dist/200.html contains rendered page content; it must be a bare shell"
ok "SPA shell 200.html is a bare shell"

[[ -f dist/sitemap-main.xml ]] || fail "dist/sitemap-main.xml missing"
grep -qF "https://$APP_URL_VAL/pricing" dist/sitemap-main.xml || fail "sitemap-main.xml lacks /pricing"
grep -qF "https://$APP_URL_VAL/docs" dist/sitemap-main.xml || fail "sitemap-main.xml lacks /docs"
grep -qE '/(dashboard|account|signin|record/)' dist/sitemap-main.xml && fail "sitemap-main.xml lists gated, auth or record URLs"
grep -qF "https://$APP_URL_VAL/sitemap-main.xml" dist/sitemap.xml || fail "sitemap index does not reference sitemap-main.xml"
grep -qF "Sitemap: https://$APP_URL_VAL/sitemap.xml" dist/robots.txt || fail "robots.txt does not list the sitemap index"
ok "sitemap-main.xml, sitemap index and robots.txt agree"

grep -rqF "$DEV_AUTOAUTH_EMAIL" dist .output && fail "dev auto-auth email leaked into the build"
grep -rqF "$DEV_AUTOAUTH_PASSWORD" dist .output && fail "dev auto-auth password leaked into the build"
ok "dev auto-auth credentials absent from the build"

grep -rqE '\{\{[A-Za-z_-]+\}\}' dist --include='*.html' --include='*.xml' --include='*.txt' && fail "placeholders in dist/"
grep -qF "verify-sample-api-key" dist/200.html || fail "Firebase web config not baked into the SPA shell"
ok "no placeholders in dist/; Firebase web config baked in"


# --- 5. browser e2e ---------------------------------------------------------
step "5. Playwright e2e against dist/ (guest + authenticated tiers)"
npx playwright install chromium > "$WORK/playwright-install.log" 2>&1 || { tail -20 "$WORK/playwright-install.log"; fail "playwright browser install failed"; }
E2E_PORT="${E2E_PORT:-4319}" npx playwright test || fail "e2e failed"
ok "e2e: prerendered HTML, hydration, guest tier, authenticated redirects"

# --- 6. deploy scripts ------------------------------------------------------
step "6. deploy scripts refuse without config, dry-run with config"
unset_deploy=(env -u DEPLOY_BUCKET -u CLOUDFRONT_DISTRIBUTION_ID -u SITE_URL -u SRC_BUCKET)
set +e
out="$("${unset_deploy[@]}" ./scripts/shell/deploy-web-app.sh dev --dry-run 2>&1)"; code=$?
set -e
[[ $code -eq 2 ]] || fail "deploy-web-app.sh without config exited $code, want 2"
grep -q 'DEPLOY_BUCKET (unset)' <<<"$out" && grep -q 'CLOUDFRONT_DISTRIBUTION_ID (unset)' <<<"$out" \
  || fail "deploy-web-app.sh did not name the missing settings: $out"
ok "deploy-web-app.sh without config: exit 2, names DEPLOY_BUCKET + CLOUDFRONT_DISTRIBUTION_ID"

set +e
out="$(DEPLOY_BUCKET=YOURAPP-dev CLOUDFRONT_DISTRIBUTION_ID=DISTRIBUTION_ID_PLACEHOLDER ./scripts/shell/deploy-web-app.sh dev --dry-run 2>&1)"; code=$?
set -e
[[ $code -eq 2 ]] && grep -q 'template value' <<<"$out" || fail "deploy-web-app.sh accepted template values (exit $code): $out"
ok "deploy-web-app.sh rejects kita-infra template values"

set +e
out="$(DEPLOY_BUCKET=acme-ledger-dev CLOUDFRONT_DISTRIBUTION_ID=nope ./scripts/shell/deploy-web-app.sh dev --dry-run 2>&1)"; code=$?
set -e
[[ $code -eq 2 ]] && grep -q 'not a CloudFront distribution ID' <<<"$out" || fail "bad distribution id accepted (exit $code)"
ok "deploy-web-app.sh rejects a malformed distribution ID"

set +e
out="$("${unset_deploy[@]}" ./scripts/shell/deploy-seo-pages.sh prod --dry-run 2>&1)"; code=$?
set -e
[[ $code -eq 2 ]] && grep -q 'SITE_URL (unset)' <<<"$out" || fail "deploy-seo-pages.sh without config exited $code: $out"
ok "deploy-seo-pages.sh without config: exit 2, names SITE_URL"

# The seo dry run gates the full dist/ from step 4 (entity pages included).
DEPLOY_BUCKET=acme-ledger-prod CLOUDFRONT_DISTRIBUTION_ID=E1234567890ABC SITE_URL="https://$APP_URL_VAL" \
  KITA_SEO_ENGINE_DIR="${KITA_SEO_ENGINE_DIR:-/nonexistent}" \
  ./scripts/shell/deploy-seo-pages.sh prod --dry-run --skip-build > "$WORK/seo-dry-run.log" 2>&1 \
  || { cat "$WORK/seo-dry-run.log"; fail "deploy-seo-pages.sh --dry-run failed"; }
grep -qF '+ aws s3 sync dist/record s3://acme-ledger-prod/record' "$WORK/seo-dry-run.log" || fail "seo dry run did not plan the record sync"
grep -q 'dry run complete' "$WORK/seo-dry-run.log" || fail "seo dry run did not complete"
ok "deploy-seo-pages.sh prod --dry-run: gate passed, record/ publish planned, nothing published"

# Code deploy dry run: a real SKIP_ENTITY_PRERENDER=1 generate, gate, plan.
git init -q . && git add -A && git -c user.email=verify@kita.invalid -c user.name=verify commit -qm snapshot
DEPLOY_BUCKET=acme-ledger-dev CLOUDFRONT_DISTRIBUTION_ID=E1234567890ABC SRC_BUCKET=acme-ledger-src \
  ./scripts/shell/deploy-web-app.sh dev --dry-run > "$WORK/deploy-dry-run.log" 2>&1 \
  || { tail -40 "$WORK/deploy-dry-run.log"; fail "deploy-web-app.sh --dry-run failed"; }
for want in \
  '+ aws s3 sync dist/_nuxt s3://acme-ledger-dev/_nuxt' \
  '+ aws s3 sync dist s3://acme-ledger-dev ' \
  '--exclude record/\*' \
  '+ aws s3 cp dist/sitemap-main.xml s3://acme-ledger-dev/sitemap-main.xml' \
  's3://acme-ledger-src/web-src/latest.tar.gz' \
  '+ aws cloudfront create-invalidation --distribution-id E1234567890ABC' \
  'dry run complete'; do
  grep -qF -- "$want" "$WORK/deploy-dry-run.log" || { cat "$WORK/deploy-dry-run.log"; fail "deploy dry run lacks: $want"; }
done
grep '^+ aws' "$WORK/deploy-dry-run.log" | grep -q -- '--delete' && fail "deploy dry run plans a --delete sync"
[[ ! -d dist/record ]] || fail "code deploy build prerendered entity pages (SKIP_ENTITY_PRERENDER ignored)"
ok "deploy-web-app.sh dev --dry-run: built without entity pages, gated, additive publish + snapshot + invalidation planned"

# --- 7. mobile build --------------------------------------------------------
step "7. MOBILE_BUILD=1 generate (kita-mobile's bundle), without Firebase config"
# Probe: kita-mobile's mobileEnvironment.ts reads the __APP_ENV__ define.
cat > app/plugins/zz-verify-app-env.client.ts <<'PROBE'
declare const __APP_ENV__: string
export default defineNuxtPlugin(() => { (window as any).__kitaVerifyAppEnv = 'app-env=' + __APP_ENV__ })
PROBE
env -u NUXT_PUBLIC_FIREBASE_API_KEY -u NUXT_PUBLIC_FIREBASE_AUTH_DOMAIN -u NUXT_PUBLIC_FIREBASE_PROJECT_ID \
  MOBILE_BUILD=1 APP_ENV=dev npx nuxt generate > "$WORK/mobile.log" 2>&1 || { tail -40 "$WORK/mobile.log"; fail "mobile generate failed"; }
rm app/plugins/zz-verify-app-env.client.ts
[[ ! -d dist/record ]] || fail "mobile build shipped entity pages"
[[ -f dist/index.html && -f dist/200.html ]] || fail "mobile build lacks index.html / 200.html"
ok "mobile bundle: no entity pages, shell present"
grep -rqE 'app-env=(dev|"\+"dev)' dist/_nuxt/ || fail "__APP_ENV__ define not baked into the mobile bundle"
ok "__APP_ENV__=dev baked into the bundle (kita-mobile mobileEnvironment.ts)"
grep -qF 'Sign-in is not configured' dist/signin/index.html || fail "signin page does not say auth is unconfigured"
ok "missing Firebase config: signin page says so instead of failing silently"

echo
echo "PASS: $PASS checks. Scratch app: $APP"
