#!/bin/bash
set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Validate input
if [ -z "$1" ]; then
    echo -e "${RED}Error: Version argument required${NC}"
    echo "Usage: ./release.sh <version>"
    echo "Examples:"
    echo "  ./release.sh 1.0.3"
    echo "  ./release.sh patch  (auto-increment patch)"
    echo "  ./release.sh minor  (auto-increment minor)"
    echo "  ./release.sh major  (auto-increment major)"
    exit 1
fi

release=$1

# Check for uncommitted changes
if ! git diff-index --quiet HEAD --; then
    echo -e "${YELLOW}Warning: You have uncommitted changes${NC}"
    read -p "Continue anyway? (y/N) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

# Update version in package.json
echo -e "${GREEN}→ Preparing version update to ${release}${NC}"

# Read current version
current_version=$(node -p "require('./package.json').version")

# If user requested a semver bump keyword, let npm handle it. Otherwise
# if the requested version is identical to the current one, skip running
# `npm version` (it can fail or produce no changes) and proceed — we'll
# still create a release by committing (using an empty commit if needed).
if [[ "$release" == "patch" || "$release" == "minor" || "$release" == "major" ]]; then
    echo -e "${GREEN}→ Bumping version (${release}) via npm${NC}"
    npm version "$release" --no-git-tag-version
    new_version=$(node -p "require('./package.json').version")
else
    if [[ "$release" == "$current_version" ]]; then
        echo -e "${YELLOW}→ Requested version matches package.json (${current_version}). Will override and continue.${NC}"
        new_version="$release"
    else
        echo -e "${GREEN}→ Setting explicit version to ${release}${NC}"
        npm version "$release" --no-git-tag-version
        new_version=$(node -p "require('./package.json').version")
    fi
fi

# Commit the version change (allow an empty commit if package.json didn't change)
echo -e "${GREEN}→ Committing version change${NC}"
git add package.json
if git diff --cached --quiet -- package.json; then
    echo -e "${YELLOW}→ No changes to package.json to commit. Creating empty commit to record release.${NC}"
    git commit --allow-empty -m "Xceef Release - v${new_version}"
else
    git commit -m "Xceef Release - v${new_version}"
fi

# Create tag (delete existing tag if present)
echo -e "${GREEN}→ Preparing tag v${new_version}${NC}"
if git rev-parse "v${new_version}" >/dev/null 2>&1; then
    echo -e "${YELLOW}Tag v${new_version} already exists locally.${NC}"
    read -p "Delete and recreate local tag v${new_version}? (y/N) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        git tag -d "v${new_version}"
    else
        echo "Aborting to avoid overwriting existing local tag." && exit 1
    fi
fi

if git ls-remote --tags origin | grep -q "refs/tags/v${new_version}"; then
    echo -e "${YELLOW}Tag v${new_version} already exists on remote.${NC}"
    read -p "Delete remote tag v${new_version} and recreate? (y/N) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        git push --delete origin "v${new_version}" || true
    else
        echo "Aborting to avoid overwriting existing remote tag." && exit 1
    fi
fi

# Create new tag
echo -e "${GREEN}→ Creating tag v${new_version}${NC}"
git tag "v${new_version}"

# Push commits and tag
echo -e "${GREEN}→ Pushing to origin${NC}"
git push origin main
git push origin "v${new_version}"

echo -e "${GREEN}✓ Release v${new_version} completed successfully!${NC}"
echo "GitHub Actions will now build and publish the release."
