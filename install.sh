#!/bin/sh
# AZET Harness installer: curl -fsSL https://raw.githubusercontent.com/azet-llc/azet-harness/main/install.sh | sh
# Puts the harness in ~/.azet/harness and the `azet` command in ~/.local/bin. Needs Node 24+ (pnpm comes through corepack).
set -eu
REPO=azet-llc/azet-harness
DIR="${AZET_HARNESS_DIR:-$HOME/.azet/harness}"
BIN="${AZET_BIN_DIR:-$HOME/.local/bin}"
command -v node >/dev/null || { echo "azet: Node.js 24 or newer is needed: https://nodejs.org" >&2; exit 1; }
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 24 ] || { echo "azet: Node.js 24 or newer is needed (found $(node -v))" >&2; exit 1; }
command -v pnpm >/dev/null || corepack enable pnpm 2>/dev/null || npm install -g pnpm >/dev/null
TAG=$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest" | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -1)
[ -n "$TAG" ] || { echo "azet: could not find a release of $REPO" >&2; exit 1; }
echo "azet: installing $TAG into $DIR"
mkdir -p "$DIR" "$BIN"
curl -fsSL "https://github.com/$REPO/archive/refs/tags/$TAG.tar.gz" | tar -xz -C "$DIR" --strip-components 1
mkdir -p "$DIR/dist"
curl -fsSL -o "$DIR/dist/azet-tui.tgz" "https://github.com/$REPO/releases/download/$TAG/azet-tui.tgz"
(cd "$DIR" && pnpm install --frozen-lockfile --silent)
ln -sf "$DIR/bin/azet.mjs" "$BIN/azet"
case ":$PATH:" in *":$BIN:"*) ;; *) echo "azet: add $BIN to your PATH" ;; esac
echo "azet: ready. Run: azet"
