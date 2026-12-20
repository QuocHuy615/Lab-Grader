#!/usr/bin/env bash
set -euo pipefail

commit=${1:?Provide the tested Git commit}
[[ "$commit" =~ ^[0-9a-f]{40}$ ]] || exit 2
public_api=https://labgrader.pro.vn/api
endpoint=http://127.0.0.1:4318/v1/traces
collector=http://127.0.0.1:16686
image=cr.jaegertracing.io/jaegertracing/jaeger:2.23.0@sha256:3823829974ccfc2485d2e48b165579091f32295022ae80ca49704e2f4834116e
container=leetkob-jaeger

if ! command -v node >/dev/null && [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  set +u
  source "$HOME/.nvm/nvm.sh"
  nvm use --silent 22 >/dev/null
  set -u
fi
command -v node >/dev/null || { echo 'Node.js is unavailable to the deploy user.' >&2; exit 1; }

# Match the running release to the existing checkout before editing its environment.
running=$(curl --fail --silent --show-error --max-time 10 "$public_api/version" |
  node -e 'const fs = require("node:fs"); process.stdout.write(JSON.parse(fs.readFileSync(0, "utf8")).commit)')
[[ "$running" =~ ^[0-9a-f]{40}$ ]] || exit 2
checkouts=()
while IFS= read -r -d '' git_dir; do
  candidate=${git_dir%/.git}
  remote=$(git -C "$candidate" remote get-url origin 2>/dev/null) || continue
  case "${remote,,}" in
    git@github.com:quochuy615/lab-grader.git|ssh://git@github.com/quochuy615/lab-grader.git|https://github.com/quochuy615/lab-grader.git|https://github.com/quochuy615/lab-grader)
      ;;
    *) continue ;;
  esac
  [[ $(git -C "$candidate" rev-parse HEAD) == "$running" ]] || continue
  git -C "$candidate" check-ignore -q .env || continue
  checkouts+=("$candidate")
done < <(find "$HOME" /srv /opt /var/www -maxdepth 4 -name .git -print0 -prune 2>/dev/null)

if [[ ${#checkouts[@]} -ne 1 ]]; then
  echo 'Tracing setup requires one identifiable checkout for the running release.' >&2
  exit 1
fi
repo=${checkouts[0]}

# Leave a previously configured collector alone.
for config in "$repo/.env" "$repo/apps/backend/.env"; do
  [[ -f "$config" ]] || continue
  configured=$(grep -E '^[[:space:]]*(export[[:space:]]+)?OTEL_EXPORTER_OTLP(_TRACES)?_ENDPOINT[[:space:]]*=' "$config" || true)
  if [[ -n "$configured" && "$configured" != "OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=$endpoint" ]]; then
    echo 'The checkout already has a different OTLP endpoint. Review its configuration before rollout.' >&2
    exit 1
  fi
done

if docker inspect "$container" >/dev/null 2>&1; then
  if [[ $(docker inspect --format '{{.Config.Image}}' "$container") != "$image" ]] ||
    ! docker inspect --format '{{json .HostConfig.PortBindings}}' "$container" |
      node -e '
        const bindings = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
        const ports = [4318, 16686];
        if (Object.keys(bindings ?? {}).length !== ports.length) process.exit(1);
        for (const port of ports) {
          const mapping = bindings[port + "/tcp"];
          if (mapping?.length !== 1 ||
              mapping[0].HostIp !== "127.0.0.1" ||
              mapping[0].HostPort !== String(port)) process.exit(1);
        }
      '; then
    echo 'The existing Jaeger container does not match the expected image or local bindings.' >&2
    exit 1
  fi
  docker start "$container" >/dev/null
else
  docker run --detach --name "$container" --restart unless-stopped \
    --memory 384m --pids-limit 96 --cap-drop ALL --security-opt no-new-privileges=true \
    --publish 127.0.0.1:4318:4318 --publish 127.0.0.1:16686:16686 \
    "$image" >/dev/null
fi
curl --fail --silent --show-error --retry 8 --retry-all-errors --retry-delay 2 \
  --max-time 5 "$collector/" >/dev/null

umask 077
if ! grep -Fxq "OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=$endpoint" "$repo/.env" 2>/dev/null; then
  printf '\nOTEL_EXPORTER_OTLP_TRACES_ENDPOINT=%s\n' "$endpoint" >> "$repo/.env"
fi

# The existing release command migrates the configured database before restarting.
bash /home/deploy/deploy-leetkob.sh "$commit"
[[ $(git -C "$repo" rev-parse HEAD) == "$commit" ]]
cd "$repo"
node --import tsx scripts/verify-submission-trace.mjs "$commit"
