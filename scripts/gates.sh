#!/usr/bin/env bash
#
# Run CI's gates locally: all ten, or only the ones a diff can affect.
#
#   scripts/gates.sh                gates affected by this branch: its diff against
#                                   origin/main, uncommitted and untracked files included
#   scripts/gates.sh --base <ref>   the same, against another branch (an epic branch, say)
#   scripts/gates.sh --all          every gate; run this before anything reaches main
#   scripts/gates.sh --stdin        gates affected by the paths on stdin, one per line
#   scripts/gates.sh --pre-push <remote>
#                                   what a pre-push hook calls: reads git's pre-push lines
#                                   on stdin and scopes to the commits being pushed; a push
#                                   to main runs every gate
#
# Add --list to print the selected gates and run nothing.
#
# The selection is by path (gates_for, below). A path no rule places selects every
# gate, and src-tauri/src/gates_script_test.rs pins both the rules and the commands.
#
# One limit is deliberate. The web UI reaches most of the backend through its API, yet
# a backend change selects the e2e suite only when it touches the web server or the e2e
# harness. CI's "Web UI E2E" job on the pull request covers the rest, and so does --all.

set -euo pipefail
cd "$(dirname "$0")/.."

# name|directory|command: the commands .github/workflows/ci.yml runs, in the order of
# the gate table in CLAUDE.md.
GATES='
fmt|.|cargo fmt --all --check
clippy|.|cargo clippy --workspace --all-targets -- -D warnings
clippy-mobi|.|cargo clippy --workspace --all-targets --features mobi -- -D warnings
test|src-tauri|cargo test
test-mobi|src-tauri|cargo test --features mobi
core-test|.|cargo test -p carrel-core --features mobi -- --test-threads=1
audit|.|cargo audit
type-check|.|pnpm run type-check
vitest|.|pnpm run test
e2e|.|pnpm run test:e2e
'

ALL=$(awk -F'|' 'NF == 3 { printf "%s ", $1 }' <<<"$GATES")
RUST="fmt clippy clippy-mobi test test-mobi"
EVERY_GATE="<every gate>"

# The gates one changed path can affect. The first matching rule wins, so the specific
# rules come before the general ones. `*` matches across `/`.
gates_for() {
  case "$1" in
    "$EVERY_GATE")
      echo "$ALL" ;;

    # Dependencies and toolchain: everything Rust builds against them, the advisory
    # check, and the e2e harness, which is built from the same lockfile.
    Cargo.lock | Cargo.toml | */Cargo.toml | rust-toolchain.toml)
      echo "$RUST core-test audit e2e" ;;
    .cargo/audit.toml)
      echo "audit" ;;
    package.json | pnpm-lock.yaml)
      echo "type-check vitest e2e" ;;

    # The embedded web UI. Its assets hold no Rust, but carrel include_str!s them and
    # guard-tests them (CACHE_VERSION among others), and the e2e suite drives them.
    src-tauri/src/web_server/static/*)
      echo "test test-mobi e2e" ;;
    src-tauri/src/web_server/* | src-tauri/examples/*)
      echo "$RUST vitest e2e" ;;
    e2e/* | playwright.config.ts)
      echo "e2e" ;;

    # Vendored MOBI fixtures: carrel-core's tests are their only reader.
    src-tauri/test-fixtures/*)
      echo "core-test" ;;

    # Rust. carrel (src-tauri) depends on carrel-core, so a core change runs both
    # crates' tests. vitest is here because src/lib/errors.sync.test.ts reads the Rust
    # sources.
    carrel-core/*)
      echo "$RUST core-test vitest" ;;
    src-tauri/*)
      echo "$RUST vitest" ;;

    # Files a guard test in src-tauri/src/*_test.rs includes.
    .github/workflows/* | packaging/* | scripts/gates.sh)
      echo "test" ;;

    # The desktop frontend.
    src/* | public/* | index.html | tsconfig.json | tsconfig.node.json | vite.config.ts | vite-plugin-release-notes*)
      echo "type-check vitest" ;;

    # Prose, pictures, agent skills, and the WebdriverIO suite CI does not run.
    docs/* | screenshots/* | tests/e2e/* | .claude/* | *.md | LICENSE | .gitignore)
      ;;

    *)
      echo "gates: no rule places '$1', so every gate runs" >&2
      echo "$ALL" ;;
  esac
}

# Changed paths on stdin -> the gates they select, in table order.
select_gates() {
  local path gate chosen=""
  while IFS= read -r path || [ -n "$path" ]; do
    [ -n "$path" ] || continue
    chosen="$chosen $(gates_for "$path")"
  done
  for gate in $ALL; do
    case " $chosen " in *" $gate "*) echo "$gate" ;; esac
  done
}

# Everything this branch changes against <base>, committed or not.
branch_paths() {
  local fork
  fork=$(git merge-base "$1" HEAD) || {
    echo "gates: cannot find '$1'. Fetch it, or pass --base <ref>." >&2
    exit 1
  }
  git -c core.quotePath=false diff --name-only --no-renames "$fork"
  git -c core.quotePath=false ls-files --others --exclude-standard
}

# git's pre-push lines on stdin -> the paths the pushed commits change.
pushed_paths() {
  local remote=$1 local_ref local_sha remote_ref remote_sha base
  while read -r local_ref local_sha remote_ref remote_sha; do
    # All zeros: the push deletes a remote ref and carries no commit.
    [[ $local_sha =~ [^0] ]] || continue
    if [ "$remote_ref" = refs/heads/main ]; then
      echo "gates: $local_ref is going to main, so every gate runs" >&2
      echo "$EVERY_GATE"
      continue
    fi
    base=$remote_sha
    # A new remote ref (all zeros), or a remote tip this clone has not fetched:
    # scope to what the ref adds on top of the remote's main.
    if ! git cat-file -e "$base^{commit}" 2>/dev/null; then
      base=$(git merge-base "$local_sha" "refs/remotes/$remote/main" 2>/dev/null) || {
        echo "gates: no common history with $remote/main, so every gate runs" >&2
        echo "$EVERY_GATE"
        continue
      }
    fi
    git -c core.quotePath=false diff --name-only --no-renames "$base" "$local_sha"
  done
}

usage() {
  sed -n '3,15p' scripts/gates.sh >&2
  exit 2
}

mode=branch base=origin/main remote="" list=0
while [ $# -gt 0 ]; do
  case "$1" in
    --all) mode=all ;;
    --stdin) mode=stdin ;;
    --list) list=1 ;;
    --base) [ $# -ge 2 ] || usage; base=$2; shift ;;
    --pre-push) [ $# -ge 2 ] || usage; mode=pre-push remote=$2; shift ;;
    *) usage ;;
  esac
  shift
done

case $mode in
  all) selected=$ALL ;;
  stdin) selected=$(select_gates) ;;
  branch) selected=$(branch_paths "$base" | select_gates) ;;
  pre-push) selected=$(pushed_paths "$remote" | select_gates) ;;
esac
selected=$(echo $selected)

if [ $list = 1 ]; then
  [ -z "$selected" ] || printf '%s\n' $selected
  exit 0
fi
if [ -z "$selected" ]; then
  echo "gates: this diff affects none of them."
  exit 0
fi

# The table is read on fd 3 so the gate commands keep the script's own stdin.
skipped=""
while IFS='|' read -r name dir cmd <&3; do
  [ -n "$name" ] || continue
  case " $selected " in
    *" $name "*) ;;
    *) skipped="$skipped $name"; continue ;;
  esac
  printf '\n==> %s: %s  (in %s)\n' "$name" "$cmd" "$dir"
  started=$SECONDS
  (cd "$dir" && $cmd) || { echo "gates: FAILED at $name"; exit 1; }
  echo "==> $name passed in $((SECONDS - started))s"
done 3<<<"$GATES"

printf '\ngates passed: %s\n' "$selected"
[ -z "$skipped" ] || echo "not affected by this diff:$skipped"
