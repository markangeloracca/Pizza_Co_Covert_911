#!/usr/bin/env bash
# Unit test coverage for the five backend microservices, as one PDF.
#
# Runs `./mvnw test` in each service (the JaCoCo plugin in each pom.xml writes
# target/site/jacoco/), then combines the results into
#   reports/coverage/unit-test-coverage.pdf   first page: a navigator linking to each service
#   reports/coverage/unit-test-coverage.html  the same report as a web page
#   reports/coverage/html/<service>/          each service's own JaCoCo HTML report
#
# Usage:
#   ./coverage-report.sh                 run every service's tests, then build the report
#   ./coverage-report.sh --skip-tests    build the report from the last test run
#   ./coverage-report.sh --no-pdf        HTML only
#   ./coverage-report.sh --out DIR       write somewhere other than reports/coverage
#
# A failing test does not stop the run: it shows as FAILED in the report and the
# script exits 1 at the end. Needs Java 17 and Google Chrome (or Chromium, or
# CHROME_PATH) for the PDF. No running platform is needed; these are unit tests.

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVICES=(order_service order_incident_adapter_service command_center_service responder_service live_location_service)

skip_tests=false
report_args=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --skip-tests) skip_tests=true ;;
    --no-pdf) report_args+=(--no-pdf) ;;
    --out) report_args+=(--out "$2"); shift ;;
    -h|--help) sed -n '2,19p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $1 (see --help)" >&2; exit 2 ;;
  esac
  shift
done

if [[ -z "${JAVA_HOME:-}" || ! -x "${JAVA_HOME}/bin/java" ]]; then
  if [[ -d /opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home ]]; then
    export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
  elif [[ -x /usr/libexec/java_home ]]; then
    JAVA_HOME="$(/usr/libexec/java_home -v 17 2>/dev/null || true)"; export JAVA_HOME
  fi
fi

failed=()
if ! $skip_tests; then
  mkdir -p "$ROOT/.logs"
  for svc in "${SERVICES[@]}"; do
    log="$ROOT/.logs/coverage-$svc.log"
    printf '%-34s' "$svc"
    # test.failure.ignore keeps JaCoCo's report step running when a test fails.
    if (cd "$ROOT/$svc" && ./mvnw -B test -Dmaven.test.failure.ignore=true > "$log" 2>&1); then
      if grep -q "There are test failures\|Tests run:.*Failures: [1-9]\|Tests run:.*Errors: [1-9]" "$log"; then
        echo "tests failed (see .logs/coverage-$svc.log)"; failed+=("$svc")
      else
        echo "ok"
      fi
    else
      echo "build failed (see .logs/coverage-$svc.log)"; failed+=("$svc")
    fi
  done
fi

python3 "$ROOT/tools/coverage/jacoco_pdf.py" "${report_args[@]+"${report_args[@]}"}" || exit $?

if [[ ${#failed[@]} -gt 0 ]]; then
  echo "Failures in: ${failed[*]}" >&2
  exit 1
fi
