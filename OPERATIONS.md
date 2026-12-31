# Umbra 2.0 | Exam runbook

Start with README.md. Windows PowerShell users can invoke npm.cmd for every npm command. Use a clean directory. Node 22.13+ or 24.11+ is required. The offline runtime uses installed dependencies. No live forecast API is needed.

## A five-minute defence

1. After the build and start, open separate browser profiles for director, observer and analyst. Enter the same fresh campaign. In Plan, inspect a station, run Optimise, then exclude Dadu and compare at 14 and 15. Clear exclusions and optimise again. Save, then lock. Exclusions apply to searches only. Score or checking sites never saves.
2. Observe on a phone, submit a signed HIT, refresh and revise. MISS is clear, CLOUD is unavailable. Read the latest revision before resubmitting. Complete all sites and seal as director. In Reconstruct inspect factors, remove a reading, open an earlier decision and export. Use the Network panel's X-Request-Id to locate request in the event and structured API log. One command key survives uncertain delivery. Only an explicit rejection allows a different command.
3. For the reference case run node scripts/field.cjs data/meridian.json meridian on a fresh server. Open /#/evidence?campaign=meridian&at=4 then return to live. For offline review use node scripts/replay.cjs evidence/meridian.json 4 and repeat without 4. The first entry carries the frozen opening inputs. Only entries 1 through 4 are consumed for v4. The operational database retains campaign state and the immutable decision journal with original responses. Forecasts and model are frozen at first save. Contacts, scores and posterior can be derived. A fresh campaign uses new inputs after restart.
4. Rebuild after npm run train if the archive changes. For a panel change edit data/sky.json, for example speed 9 and budget 15. Restart and run npm run smoke with a fresh name generated automatically. Rebuild the image for Compose. Restore the original file for the Meridian fixture.
5. Run node scripts/experiment.cjs to print all second-site options, ordinal winner first. Run node scripts/integration.cjs against the reference server, setting SECOND_URL for a direct second process. Set CHROME to the Chrome binary and run node scripts/browser.cjs. These scripts use BASE_URL and accept node --env-file=.env on the network profile. Only supply DATABASE_URL to integration.cjs for the optional temporary query plan and two-client lock test.

## Contracts and state

POST /login returns a JWT. Send Authorization Bearer on all /api requests. GET /api/sky, /api/search?exclude=Dadu, /api/score?sites=Gul,Dadu and /api/compare?extra=1&exclude=Gul expose calculations. Score and compare accept campaign to select frozen inputs. GET /api/night/:id, /events and /review under that night accept at=N. Review accepts omit=Gul or omit=* for no optical evidence. POST the action with key and version to /api/night/:id. Copy the payload shapes in data/meridian.json. Use a fresh key per intention. Unknown input returns 400, missing authentication 401, wrong role 403 and incompatible state or key reuse 409.

Redux holds preview site names. Context shares campaign, role and dispatch helpers. The URL holds the view and version. React state controls map and comparisons. The remote hook polls current views every three seconds. This adds reads but tolerates process replacement. Old views never poll. Session storage keeps the token, current form and pending command across tab refreshes. Sign-out clears these and the selection. A closed session may lose unsent work. Role accounts identify a console only.

## Storage and recovery

Fresh Compose volumes apply schema.sql then 002.sql. For an existing compatible volume back up first and run the following in bash.

    docker compose exec -T db pg_dump -U sky -Fc sky > private.dump
    docker compose exec -T db psql -v ON_ERROR_STOP=1 -U sky sky < ops/002.sql
    docker compose exec -T db createdb -U sky review
    docker compose exec -T db pg_restore -U sky -d review --no-owner < private.dump
    docker compose exec -T db psql -At -U sky review -c "SELECT json_agg(json_build_object('version',version,'actor',actor,'campaign',campaign,'key',key,'command',command::json,'snapshot',snapshot::json,'response',response::json) ORDER BY version) FROM decision WHERE campaign='meridian'" > restored.json
    node scripts/replay.cjs restored.json

The schema upgrade is additive. Raw starter snapshots omit provenance. Do not infer an old model or overwrite those records. Archive legacy volumes separately and start fresh if original inputs cannot be verified. The tested restore used a stopped physical PostgreSQL cluster copied into another directory, started on a separate port, then re-applied 002 and replayed Meridian. Never copy live database files this way.

Each transaction takes a campaign hash advisory lock before a row lock, including on first use. The four second timeout bounds waiting. A hash collision may delay another campaign. Unique campaign/version and campaign/key constraints backstop the lock. Inserts maintain two indexes and retain snapshots, trading space for reproducible retries. Ordinary SQL updates and deletes on decisions are blocked. Restrict owner access. The measured history index scan used a 100,000-row temporary analogue. See evidence/service.txt.

Redis keys umbra2:campaign:catalogueHash:model:release:version expire in 20 seconds. Every read checks the SQL head first. New versions bypass old keys immediately. Cache loss adds reconstruction and historical lookups. SQL failure returns an error. Flush the isolated cache before restoring an earlier database. Do not expose internal ports.

## Incident drill

Run node --env-file=.env scripts/load.cjs after setting BASE_URL as in README. Set RESULT to a different output filename on each run. The operation schedule is fixed. For a controlled interruption set SIGNAL_FILE to an unused local path and run a second shell waiting for it to appear at operation 250. Stop west using docker compose kill west. Keep it down for 35 seconds for the alert. Restart with docker compose up -d --wait west then docker compose exec edge nginx -s reload. Check both X-Node values and the same historical publication. For a faster workload the kill can arrive too late. Check raw timestamps and replica counts before describing it as interrupted.

ReplicaDown requires fewer than two targets for 15 seconds. Check Prometheus targets, service logs and /health. Restore the failed process and confirm two healthy targets. SlowConsole requires p95 above 0.5 s over two minutes for one minute. Inspect cache misses, request logs and database lock waits. Restore cache or remove excess load. Confirm latency stays below target for another window. ReplicaDown fired and cleared in the local process drill. No external notifications were sent.

## Promotion

Use two isolated self-hosted runners with labels umbra-stage and umbra and separate RELEASE_DIR settings. Require protected environment review for observatory and a private repository. The workflow scans and transfers the tested image, pushes its commit tag and promotes by digest. Retain the workflow URL, scan, approval, digest and health result. In isolated staging record Meridian v9, attempt a deliberately unhealthy image with bash ops/release.sh, then verify the prior digest in /health and replay v9. A pull failure leaves the running image untouched. No registry publication, external approval, deployment or rollback is asserted by this local package.

## Verified local release 2.1

The final NGINX process drill used the real service binaries with local loopback addresses replacing Compose hostnames. Read evidence/network.txt, nginx-healthy.json, nginx-outage.json, alert.json, recovery.json and dashboard.png together. Earlier service.txt, healthy.json and interrupted.json refer to the preliminary Node proxy run. The 08:27 UTC interval includes Meridian request 4b5b7d8a-9024-416e-aef6-a2dcad0d4bfb in trace.jsonl and decision 1 in meridian.json. Metrics are aggregated, so the request ID is needed to attribute a write. The physical backup replay is in restored.json. The cache drill sampled 5.72 ms cold and 2.96 ms warm and sealed a new campaign with Redis stopped. These are individual samples.

Run the alternative input with a free local port after building. In a new PowerShell session use the following and run npm.cmd run smoke from a second window. The default input remains data/sky.json when the variable is unset.

    $env:UMBRA_SKY_FILE="tests/fixtures/short.json"
    npm.cmd start

The input is intentionally very fast. A geometrically positive pass can round to identical milliseconds. The rehearsal uses CLOUD when no valid integer HIT can be sent. The server still rejects equal contacts. Reference tests load tests/fixtures/sky.json. The active-catalogue test always uses the selected input.
