#!/usr/bin/env bash
# First public push helper for Z.ROUTER.
#
# Run from Git Bash, WSL, or Linux after first creating an EMPTY repository at:
#   https://github.com/mikcyber/zrouter
#
# This script never publishes to npm. It creates a local Git repository, stages
# the source, creates the first commit, and pushes main only after an exact
# confirmation. Review all output before confirming.

set -Eeuo pipefail

REMOTE_URL="https://github.com/mikcyber/zrouter.git"
BRANCH="main"
COMMIT_MESSAGE="feat: initial public Z.ROUTER release"
DRY_RUN=0
ASSUME_YES=0

usage() {
  cat <<'EOF'
Usage:
  bash scripts/first-github-push.sh --dry-run
  bash scripts/first-github-push.sh
  bash scripts/first-github-push.sh --yes

Options:
  --dry-run  Validate prerequisites and display the plan without changing Git.
  --yes      Skip the final typed confirmation. Use only after reviewing output.
  --help     Show this help.

Requirements:
  * Run inside the Z.ROUTER project root.
  * Create an EMPTY GitHub repository at https://github.com/mikcyber/zrouter first.
  * Configure git user.name and git user.email first.
  * Do not run this script if you do not intend the repository contents to be public.
EOF
}

log() { printf '\n==> %s\n' "$*"; }
die() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) DRY_RUN=1 ;;
    --yes) ASSUME_YES=1 ;;
    --help|-h) usage; exit 0 ;;
    *) die "Unknown argument: $1" ;;
  esac
  shift
done

command -v git >/dev/null 2>&1 || die "Git is not installed or is not on PATH."
PROJECT_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$PROJECT_ROOT"

[[ -f package.json ]] || die "Run this script from the Z.ROUTER project root (package.json is missing)."
[[ -f LICENSE ]] || die "LICENSE is missing. Do not create a public repository without the owner-approved license."
[[ -f .gitignore ]] || die ".gitignore is missing."

if [[ -d .git ]]; then
  die "A .git directory already exists. This script is for the FIRST initialization only; inspect the existing repository manually."
fi

GIT_NAME="$(git config --global --get user.name || true)"
GIT_EMAIL="$(git config --global --get user.email || true)"
[[ -n "$GIT_NAME" ]] || die "Set your identity first: git config --global user.name \"mikcyber\""
[[ -n "$GIT_EMAIL" ]] || die "Set your verified GitHub email first: git config --global user.email \"you@example.com\""

# Verify that any existing local state, credentials, or build/dependency files
# are ignored by the current .gitignore. Development artifacts may exist; they
# are safe to leave locally only when Git would ignore them. .env.example is
# intentionally not matched because it is a public template.
unignored_sensitive_paths=()
while IFS= read -r -d '' path; do
  relative="${path#./}"
  case "$relative" in
    .git/*|node_modules/*|.next/*|db/*|data/*|projects/*|logs/*|*.db|*.pem|*.key|*.p12|*.pfx|*.log|.env|.env.local|.env.*.local)
      if ! git check-ignore --no-index -q -- "$path"; then
        unignored_sensitive_paths+=("$relative")
      fi
      ;;
  esac
done < <(find . -mindepth 1 -print0)

if (( ${#unignored_sensitive_paths[@]} > 0 )); then
  printf 'Sensitive/local files are present but are NOT ignored by .gitignore:\n' >&2
  printf '  - %s\n' "${unignored_sensitive_paths[@]}" >&2
  die "Add correct ignore rules or move these files before the first public commit."
fi

if (( DRY_RUN )); then
  log "Dry-run preflight passed. No Git repository, index, commit, tag, push, or npm publication was created."
  cat <<EOF

Planned actions:
  1. git init -b $BRANCH
  2. git add -A
  3. review staged names and scan staged contents
  4. git commit -m "$COMMIT_MESSAGE"
  5. git remote add origin $REMOTE_URL
  6. ask for an exact typed confirmation
  7. git push -u origin $BRANCH
EOF
  exit 0
fi

log "Initializing local Git repository"
git init -b "$BRANCH"

git add -A

log "Review the staged file list"
git diff --cached --name-only

# Verify that ignored local state did not accidentally reach the index.
staged_forbidden="$(git diff --cached --name-only | grep -E '(^|/)(\.env($|\.)|node_modules/|\.next/|db/|data/|projects/|logs/|.*\.(db|pem|key|p12|pfx|log)$)' || true)"
[[ -z "$staged_forbidden" ]] || die "Forbidden paths were staged:\n$staged_forbidden"

# Detect common real credential formats. This intentionally does not reject
# variable names or harmless .env.example placeholders, but every staged diff
# still needs human review.
secret_hits="$(git grep --cached -n -I -E 'BEGIN [A-Z ]*PRIVATE KEY|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}' -- . || true)"
[[ -z "$secret_hits" ]] || die "Possible credential material found in staged files:\n$secret_hits"

log "Staged summary"
git diff --cached --stat

printf '\nPUBLIC DISCLOSURE CHECK:\n'
printf '%s\n' 'This commit may expose all staged source files, including intentional public developer-profile assets and contact information.'
printf '%s\n' 'Review the staged list above. Do not continue unless you accept that public GitHub forks can copy the content.'

if (( ! ASSUME_YES )); then
  read -r -p "Type exactly PUBLISH mikcyber/zrouter to create the first commit and push main: " confirmation
  [[ "$confirmation" == "PUBLISH mikcyber/zrouter" ]] || die "Cancelled before commit and push. Local .git directory remains; no remote change was made."
fi

log "Creating first commit"
git commit -m "$COMMIT_MESSAGE"

git remote add origin "$REMOTE_URL"
ACTUAL_REMOTE="$(git remote get-url origin)"
[[ "$ACTUAL_REMOTE" == "$REMOTE_URL" ]] || die "origin remote does not match expected URL: $ACTUAL_REMOTE"

log "Pushing $BRANCH to origin"
git push -u origin "$BRANCH"

log "Push complete"
printf '%s\n' "Repository: https://github.com/mikcyber/zrouter"
printf '%s\n' "Next: review GitHub Actions, verify no sensitive files are public, then configure npm Trusted Publishing."
