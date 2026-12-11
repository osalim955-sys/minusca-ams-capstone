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

## Challenges

- Generative-AI tools are blocked on work computers: development runs on a personal device with synthetic data only.
- Approval for the network pilot is still pending (risk R6): fallback is an isolated demonstration.
- Requirements were reconciled across Units 1-3 so the roles, goals and modules match.
- Unit 5: the tests showed that a hash chain cannot detect deletion of its newest entries on its own;
  the newest sequence number and hash are now saved separately and compared (head anchor).
