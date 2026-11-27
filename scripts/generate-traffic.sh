#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:5000}"
MODE="${1:-normal}"

echo "Target: $BASE_URL | Mode: $MODE"
echo "Press Ctrl+C to stop."

while true; do
  case "$MODE" in
    normal)
      curl -s -o /dev/null "$BASE_URL/health"
      curl -s -o /dev/null "$BASE_URL/api/tasks"
      sleep 0.5
      ;;
    error)
      curl -s -o /dev/null "$BASE_URL/api/tasks"
      curl -s -o /dev/null "$BASE_URL/api/error"
      sleep 0.3
      ;;
    slow)
      curl -s -o /dev/null "$BASE_URL/api/slow" &
      sleep 0.4
      ;;
    stress)
      curl -s -o /dev/null "$BASE_URL/api/stress" &
      sleep 0.2
      ;;
    *)
      echo "Usage: $0 [normal|error|slow|stress]"
      exit 1
      ;;
  esac
done
