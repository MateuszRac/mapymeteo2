#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

echo "[$(date '+%Y-%m-%d %H:%M:%S')] Uruchamianie pipeline ICON-EU-EPS..."
uv run --project "$PROJECT_ROOT" \
    python "$PROJECT_ROOT/src/icon_pipeline.py"
echo "[$(date '+%Y-%m-%d %H:%M:%S')] Zakończono."
