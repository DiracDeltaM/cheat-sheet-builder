#!/bin/sh
# Publishes the app: copies main's latest commit, without the private files, onto
# the `public` branch and pushes it to the public repo, whose workflow tests,
# builds and deploys it to GitHub Pages. Only committed work is published, and
# the working folder is never touched (the copy is made in a temporary index).
set -eu

PUBLIC_REMOTE=public
PUBLIC_BRANCH=public
# Session reporting and transcripts (private), and the project's notes (kept in
# the course repo only, Madhav's choice on 2026-11-23).
PRIVATE_PATHS=".claude .claude-sessions .githooks PLAN.md CLAUDE.md"
# GitHub's no-reply address, so the public history doesn't show a real email.
PUBLIC_NAME="Madhav Pabreja"
PUBLIC_EMAIL="72686794+DiracDeltaM@users.noreply.github.com"

if ! git remote get-url "$PUBLIC_REMOTE" >/dev/null 2>&1; then
  echo "No '$PUBLIC_REMOTE' remote. Add it with:" >&2
  echo "  git remote add $PUBLIC_REMOTE git@github.com:DiracDeltaM/cheat-sheet-builder.git" >&2
  exit 1
fi

temp_dir=$(mktemp -d)
trap 'rm -rf "$temp_dir"' EXIT
export GIT_INDEX_FILE="$temp_dir/index"
git read-tree main
# shellcheck disable=SC2086 # the paths are meant to be split into separate arguments
git rm -r --cached --quiet --ignore-unmatch $PRIVATE_PATHS
tree=$(git write-tree)
unset GIT_INDEX_FILE

parent=$(git rev-parse --verify --quiet "refs/heads/$PUBLIC_BRANCH" || true)
if [ -n "$parent" ] && [ "$(git rev-parse "$parent^{tree}")" = "$tree" ]; then
  echo "Nothing new to publish since the last deploy."
else
  commit=$(git log -1 --format=%B main |
    GIT_AUTHOR_NAME="$PUBLIC_NAME" GIT_AUTHOR_EMAIL="$PUBLIC_EMAIL" \
      GIT_COMMITTER_NAME="$PUBLIC_NAME" GIT_COMMITTER_EMAIL="$PUBLIC_EMAIL" \
      git commit-tree "$tree" ${parent:+-p "$parent"})
  git update-ref "refs/heads/$PUBLIC_BRANCH" "$commit"
  echo "Copied main ($(git rev-parse --short main)) to $PUBLIC_BRANCH ($(git rev-parse --short "$commit"))."
fi

git push "$PUBLIC_REMOTE" "$PUBLIC_BRANCH:main"
echo "Pushed. The site updates in a minute or two: https://diracdeltam.github.io/cheat-sheet-builder/"
