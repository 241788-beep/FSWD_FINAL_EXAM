# Work record | 241788 | umbra-2.0

The package includes local Git history in history.bundle. Clone with git clone history.bundle review and run git -C review log --oneline --all. The starter tag identifies the supplied baseline at 4389baf. This is a local work record. No external PR or human review is represented.

| Story | Acceptance | Depends on | Implementation | Review |
|---|---|---|---|---|
| U1 Director chooses a network | Exact score matches independent enumeration | starter | 92e65ad | automated pass |
| U2 Observer preserves evidence | Reject skipped revisions and replay the original response | U1 | 92e65ad | API and race pass |
| U3 Analyst inspects an earlier result | Later seal leaves historical link unchanged | U2 | e7cdf4f | Chromium pass |
| U4 Operator recovers service | Restore journal and reconcile keys | U2 | e7cdf4f | process drill passed, Compose pending |
| U5 Reviewer verifies contact plot and report | Recompute v4 and v9 offline | U3 | umbra-2.0 | independent arithmetic passed |

Implementation and initial review were AI-assisted for Abuzar Ghafari. Student review, explanation and external submission remain with the student. Done requires an implemented story, independent check, reviewed diff, no credentials, deployment health and a campaign rehearsal. External review and deployment remain open.

## Decisions and self-review

- The inherited geometry accepted zero length as a HIT. A radius-one disk at y=1 now returns MISS. A tiny interior crossing remains a HIT despite identical rounded endpoints. Keep geometry separate from the integer contact contract. Revisit if instruments impose minimum exposure. Run npm test.
- The starter multiplied independent site failures. Two sites at q=0.6 in one zone would give 0.84 instead of 0.6. Use a common threshold as specified. Revisit with measured joint weather observations. Check the shared-zone test and scripts/experiment.cjs.
- A cached latest object could outlive a write. Use a database head check and versioned keys instead of deletion alone. Reconsider if the read load saturates PostgreSQL. See scripts/integration.cjs for history across replicas.
- Model training and serving used different wind divisors. The selected implementation uses 25 in both. Verify via npm run train and compare data/model.json. Allow 1e-12 for double precision sums and require exact sites. Ten seeded examples compare a mask enumerator and depth-first search.
- AI supplied implementation, test cases and report drafts. The proposed results were checked with actual browser sessions, an independently coded Meridian calculation, a real PostgreSQL lock race and a restored copy. A timer-based shutdown initially missed the workload. Triggering at operation 250 gave a measurable shift. Do not infer an outage from a scheduled stop alone.
- A human usability session has not been performed. Suggested task for an independent observer is to enter negative contacts, reload, and distinguish the saved revision from an unsent draft. Record their actual difficulty, change and retest before claiming this evidence.

## Release record

Local tag umbra-2.0 on feature/campaign. See evidence/tests.txt, browser.txt, service.txt, changed.txt and the original raw load samples. No remote URL, published digest or approval was available. The manifest covers all delivered files except itself. The bundle preserves the tagged source and excludes the bundle and packaging manifest.

## Verification revision | umbra-2.1

The supplied starter tree matched the starter tag. A clean installation of the first release passed 36 tests. The follow-up review found that the scripted rehearsal could send invalid HITs for a sub-millisecond crossing. The alternate fixture now seals successfully. The threshold policy now explicitly reports no deployment, and an all-cloud preview preserves station identities. Export uses a Blob and includes the campaign even at v0. A browser test downloads v2 and runs the offline replay after the live state changes. Scientific checks also cover duplicate predictions, extreme prior weights and sealing. All 42 tests passed. The earlier journal still replays. TypeORM was upgraded to 1.1.4 after three moderate production dependency findings. The revised production audit reports zero known advisories. This is a point-in-time result.

The reviewed tag contains the revised code, lockfile and evidence. Use git show umbra-2.1 and git diff starter umbra-2.1. The two-replica NGINX run and the Grafana and Prometheus checks used local processes. Docker, CI publication, deployment approvals, image rollback and an independent usability review remain unverified.
