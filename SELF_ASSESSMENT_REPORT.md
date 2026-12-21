# Self-assessment — PA#5

Submitted by 23120272 — Lê Quốc Huy

Total claimed **75 / 100**

| Criterion                                  | Maximum | Claimed | Evidence                                                                                                                                                                                                                                                                            |
| ------------------------------------------ | ------: | ------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public deployment                          |      10 |       9 | [HTTPS](https://labgrader.pro.vn/), [version](https://labgrader.pro.vn/api/version), [deploy and rollback](PA5.md#deploy), dedicated marking accounts in the private zip.                                                                                                           |
| Publishing, appeals and real-time results  |      20 |      18 | [Publication tests](apps/backend/tests/publish.contract.test.mjs), [appeal intake](docs/contract/submission-appeals.md), [TA decisions](docs/contract/appeal-decisions.md), [walkthrough](PA5.md#walkthrough-recording).                                                            |
| Logs, metrics and traces                   |      20 |       4 | [Submission observability](docs/observability.md), [dashboard configuration](docker/observability/grafana/dashboards/queue.json), [firing SLO alert](load/RESULT.md#four-worker-rerun-with-docker-cleanup-step-timings). Marker access to private tools is pending.                 |
| Load test with 80 simultaneous submissions |      20 |      17 | [Container and command](PA5.md#load-test), [baseline screenshot and bottleneck](load/RESULT.md#queue-and-slo-timeline), [four-worker result](load/RESULT.md#four-worker-rerun-with-docker-cleanup-step-timings).                                                                    |
| Incident post-mortem                       |      20 |      19 | [Incident report](docs/postmortem/2026-12-21-offline-checker-import.md), [failed job](https://github.com/QuocHuy615/Lab-Grader/actions/runs/50715376401/job/156495202946) and [passing repair](https://github.com/QuocHuy615/Lab-Grader/actions/runs/50715992315/job/156497173529). |
| AI log                                     |      10 |       8 | [PA5 entries](AI-LOG.md#2026-12-14--pa5-publication-and-counted-submissions), including the failed offline runtime check and its repair.                                                                                                                                            |
| **Total**                                  | **100** |  **75** |                                                                                                                                                                                                                                                                                     |

## What we did not manage

- Four workers stored 71 of 80 verdicts within 60 seconds, below the 76 required for the SLO. All 80 reached a final result.
- The production provider reports tokens for some calls. We lack verified itemized monetary charges for a lab that used the model.
- Marker access to the private observability tools is pending. The submitted Grafana screenshot is from the one-worker baseline. The four-worker run has its own timestamped Prometheus and Jaeger evidence.
