#!/bin/bash

# Xceef Release Script
# Automates version bumping, tagging, and publishing to GitHub

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Print colored message
print_message() {
    color=$1
    message=$2
    echo -e "${color}${message}${NC}"
}

# Check if GH_TOKEN is set
check_token() {
    if [ -z "$GH_TOKEN" ] && [ -z "$XCEEF_SECRET" ]; then
        print_message "$RED" "Error: Neither GH_TOKEN nor XCEEF_SECRET environment variable is set!"
        print_message "$YELLOW" "Please set your GitHub token:"
        echo "  export GH_TOKEN='your_github_token_here'"
        echo "  OR"
        echo "  export XCEEF_SECRET='your_github_token_here'"
        echo ""
        print_message "$YELLOW" "Or add it to your shell profile (~/.zshrc or ~/.bash_profile):"
        echo "  echo 'export GH_TOKEN=\"your_token\"' >> ~/.zshrc"
        echo "  source ~/.zshrc"
        exit 1
    fi
    
    # Set GH_TOKEN if only XCEEF_SECRET is set
    if [ -z "$GH_TOKEN" ] && [ -n "$XCEEF_SECRET" ]; then
        export GH_TOKEN="$XCEEF_SECRET"
    fi
}

# Get current version from package.json
get_current_version() {
    node -p "require('./package.json').version"
}

# Show usage
usage() {
    echo "Usage: $0 [version_type]"
    echo ""
    echo "Version types:"
    echo "  patch    - Increment patch version (1.0.0 -> 1.0.1)"
    echo "  minor    - Increment minor version (1.0.0 -> 1.1.0)"
    echo "  major    - Increment major version (1.0.0 -> 2.0.0)"
    echo "  custom   - Specify custom version number"
    echo ""
    echo "Examples:"
    echo "  $0 patch"
    echo "  $0 minor"
    echo "  $0 custom 1.5.0"
    exit 1
}

# Main script
main() {
    print_message "$BLUE" "================================"
    print_message "$BLUE" "  Xceef Release Publisher"
    print_message "$BLUE" "================================"
    echo ""

    # Check if git working directory is clean
    if [ -n "$(git status --porcelain)" ]; then
        print_message "$RED" "Error: Git working directory is not clean!"
        print_message "$YELLOW" "Please commit or stash your changes before releasing."
        git status --short
        exit 1
    fi

    # Get version type
    version_type=${1:-""}
    
    if [ -z "$version_type" ]; then
        usage
    fi

    # Get current version
    current_version=$(get_current_version)
    print_message "$BLUE" "Current version: $current_version"
    echo ""

    # Determine new version
    if [ "$version_type" == "custom" ]; then
        new_version=${2:-""}
        if [ -z "$new_version" ]; then
            print_message "$RED" "Error: Custom version not specified!"
            usage
        fi
        print_message "$YELLOW" "Setting custom version: $new_version"
        npm version $new_version --no-git-tag-version
    elif [[ "$version_type" =~ ^(patch|minor|major)$ ]]; then
        print_message "$YELLOW" "Bumping $version_type version..."
        npm version $version_type --no-git-tag-version
        new_version=$(get_current_version)
    else
        print_message "$RED" "Error: Invalid version type!"
        usage
    fi

    new_version=$(get_current_version)
    print_message "$GREEN" "New version: $new_version"
    echo ""

    # Prompt for release notes
    print_message "$YELLOW" "Enter release notes (press Ctrl+D when done):"
    release_notes=$(cat)
    echo ""

    # Confirm release
    print_message "$YELLOW" "Ready to release version $new_version"
    print_message "$YELLOW" "This will:"
    echo "  1. Commit the version change"
    echo "  2. Create a git tag v$new_version"
    echo "  3. Push to GitHub"
    echo "  4. Build and publish release assets"
    echo ""
    read -p "Continue? (y/N) " -n 1 -r
    echo ""

    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        print_message "$RED" "Release cancelled."
        exit 1
    fi

    # Check GitHub token
    # check_token

    # Commit version change
    print_message "$BLUE" "Committing version change..."
    git add package.json package-lock.json
    git commit -m "Release: Version $new_version"

    # Create and push tag
    print_message "$BLUE" "Creating git tag v$new_version..."
    git tag -a "v$new_version" -m "$release_notes"
    
    print_message "$BLUE" "Pushing to GitHub..."
    git push origin main
    git push origin "v$new_version"

    # Build and publish
    print_message "$BLUE" "Building and publishing release..."
    echo ""
    
    npm run build -- --publish always

    print_message "$GREEN" "================================"
    print_message "$GREEN" "  Release completed successfully!"
    print_message "$GREEN" "================================"
    echo ""
    print_message "$BLUE" "Version $new_version has been published to GitHub."
    print_message "$BLUE" "View release at: https://github.com/rrajendran/xceef/releases/tag/v$new_version"
}

# Run main function
main "$@"
