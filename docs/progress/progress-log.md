# Progress Log

| Unit | Milestone | Status |
|------|-----------|--------|
| 1 | Topic selected; literature survey and preliminary problem statement | Done |
| 2 | Project proposal: problem statement, SMART goals, risk register, Gantt chart (M1, Nov 25) | Done |
| 2 | Instructor feedback addressed: usability measured by effectiveness, efficiency and satisfaction (ISO 9241-11) | Done |
| 3 | Requirements specified (FR-01 to FR-12, NFR-01 to NFR-06) | Done |
| 3 | Architecture and module design; repository and branching workflow set up | Done |
| 3 | Core scaffold with 8 requirement-linked tests passing | Done |
| 3 | Baseline timings of the current process (activity B) | In progress - due Dec 2 |
| 4 | CI pipeline: GitHub Actions runs the tests and dependency audit on every push (PR #1) | Done |
| 4 | Initial build: bilingual sign-in, asset register, service requests with triage, audit log (v0.4.0) | Done |
| 4 | Design approval (M2, Dec 9) and system demonstration video | Done |
| 5 | Core-logic demonstration (`npm run core-demo`) for triage, lifecycle, audit chain and sign-in | Done |
| 5 | 21 black-box and white-box unit tests (TC-01 to TC-21); 34 tests in total, all passing | Done |
| 5 | Three defects found by the tests and fixed (TC-10, TC-16, TC-19) | Done |
| 5 | Coverage gate in CI: 97.98% lines, 83.55% branches; core modules 100% lines (v0.5.0) | Done |
| 6 | Modules integrated through a repository layer on SQLite (`node:sqlite`); data survives restarts | Done |
| 6 | FR-07 numbered, logged service-report printing and FR-08 workshop dashboard completed | Done |
| 6 | Configuration by environment variables, health check, metrics, backup and admin console commands | Done |
| 6 | Docker image and Compose file; CI builds the image and checks its health on every pull request | Done |
| 6 | 14 integration tests (TC-22 to TC-35); 50 tests in total, all passing | Done |
| 6 | Performance evaluation at NFR-04 scale; dashboard median moved to an index after measurement (v0.6.0) | Done |
| 7 | System tests written first and run on v0.6.0: 5 of 13 passed; the 8 failures were fixed and all 13 pass | Done |
| 7 | 65 automated tests (TC-01 to TC-50; some run on both stores), all passing; coverage 97.7% lines, 88.4% branches | Done |
| 7 | 12 scripted acceptance tests in a browser, one per functional requirement: 6 of 12 on v0.6.0, 12 of 12 on v0.7.0 | Done |
| 7 | OWASP ZAP 2.16.1 scan: Content-Security-Policy completed; one High alert investigated and shown to be a false positive | Done |
| 7 | FR-02, FR-03, FR-06 and FR-11 completed; usability problems U1 to U5 fixed (v0.7.0) | Done |
| 7 | Maintenance plan (docs/maintenance/maintenance-plan.md) | Done |
| 7 | Usability test with five technicians (task times, completion, SUS) | Pending: needs participants |

## Challenges

- Generative-AI tools are blocked on work computers: development runs on a personal device with synthetic data only.
- Approval for the network pilot is still pending (risk R6): fallback is an isolated demonstration.
- Requirements were reconciled across Units 1-3 so the roles, goals and modules match.
- Unit 5: the tests showed that a hash chain cannot detect deletion of its newest entries on its own;
  the newest sequence number and hash are now saved separately and compared (head anchor).
- Unit 6: Docker Hub was unreachable from the development environment, so the container image is
  built and health-checked by the CI pipeline instead of locally.
- Unit 6: the first measurement showed the dashboard sorting every resolved request to find the
  median turnaround (44 ms per call); storing and indexing the turnaround cut it to about 10 ms.
- Unit 7: 50 passing tests had hidden four incomplete requirements, because every test checked what
  had been built, not what the SRS asked for. The acceptance tests are now one per requirement.
