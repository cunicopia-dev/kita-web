#!/usr/bin/env bash
# Shared helpers for the kita-web deploy scripts. Sourced, not executed.
#
# Exit codes: 2 = configuration missing or invalid (nothing was built or
# published), 3 = quality gate refused the build, 1 = anything else.

DRY_RUN=${DRY_RUN:-false}

die()    { echo "ERROR: $*" >&2; exit 1; }
config() { echo "CONFIG ERROR: $*" >&2; exit 2; }
gate()   { echo "QUALITY GATE: $*" >&2; exit 3; }
info()   { echo "==> $*"; }

# Print the command. Run it unless --dry-run.
run() {
  printf '+'; printf ' %q' "$@"; printf '\n'
  [[ "$DRY_RUN" == true ]] || "$@"
}

# load_env <file>: source a KEY=value file if it exists. Values already set
# in the environment win, so CI can override a checked-out file.
load_env() {
  local file="$1" line key
  [[ -f "$file" ]] || return 0
  info "loading $file"
  while IFS= read -r line || [[ -n "$line" ]]; do
    [[ "$line" =~ ^[[:space:]]*(#|$) ]] && continue
    key="${line%%=*}"
    [[ "$key" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || config "$file: bad line: $line"
    [[ -n "${!key+x}" ]] && continue
    export "$key=${line#*=}"
  done < "$file"
}

# require_env VAR...: collect every missing or template-valued variable,
# then fail once with the full list.
require_env() {
  local missing=() var val
  for var in "$@"; do
    val="${!var:-}"
    if [[ -z "$val" ]]; then missing+=("$var (unset)")
    elif [[ "$val" =~ (PLACEHOLDER|YOURAPP|\{\{|//example\.com) ]]; then missing+=("$var (template value: $val)")
    fi
  done
  if (( ${#missing[@]} )); then
    {
      echo "CONFIG ERROR: required deploy settings are missing:"
      printf '  - %s\n' "${missing[@]}"
      echo "Set them in the environment or in ${ENV_FILE:-.env.deploy.<env>}. See .env.example."
    } >&2
    exit 2
  fi
}

# CloudFront distribution IDs are 13-14 uppercase alphanumerics (E...).
require_distribution_id() {
  [[ "${!1}" =~ ^[A-Z0-9]{13,14}$ ]] || config "$1='${!1}' is not a CloudFront distribution ID (13-14 chars, e.g. E1234567890ABC)"
}

require_tool() {
  command -v "$1" >/dev/null || config "'$1' not found on PATH ($2)"
}

# Human gate for production: type the env name, or pass --yes.
confirm_prod() {
  [[ "$1" == prod && "$DRY_RUN" != true && "${ASSUME_YES:-false}" != true ]] || return 0
  [[ -t 0 ]] || config "prod deploy needs confirmation: run interactively or pass --yes"
  local answer
  read -r -p "Publishing to PRODUCTION (s3://$DEPLOY_BUCKET). Type 'prod' to continue: " answer
  [[ "$answer" == prod ]] || die "aborted"
}

# Gates shared by both deploys: the artifact exists, is not a bare SPA shell,
# and carries no unfilled template placeholders or dev credentials.
gate_common() {
  local dist="$1"
  [[ -f "$dist/200.html" ]] || gate "$dist/200.html missing: SPA fallback not built"
  [[ -f "$dist/index.html" ]] || gate "$dist/index.html missing: home page not prerendered"
  grep -q '<h1' "$dist/index.html" || gate "$dist/index.html has no <h1>: home page rendered empty"
  if grep -rlE --include='*.html' --include='*.xml' --include='*.txt' '\{\{[A-Za-z_-]+\}\}' "$dist" >/dev/null; then
    gate "unfilled template placeholder tokens in: $(grep -rlE --include='*.html' --include='*.xml' --include='*.txt' '\{\{[A-Za-z_-]+\}\}' "$dist" | head -5 | tr '\n' ' ')"
  fi
  local secret
  for secret in "${DEV_AUTOAUTH_EMAIL:-}" "${DEV_AUTOAUTH_PASSWORD:-}"; do
    [[ -n "$secret" ]] && grep -rqF -- "$secret" "$dist" && gate "dev auto-auth credentials leaked into $dist"
  done
  return 0
}
