# Version Control and Branching Strategy

## Branches

| Branch | Purpose | Rules |
|--------|---------|-------|
| `main` | Stable, submitted state of the project. Each unit's submission is tagged here. | Changed only by merging `develop`; never committed to directly |
| `develop` | Integration branch for work in progress | Receives finished feature branches through merge commits |
| `feature/<topic>` | One requirement group or design task, for example `feature/requirements-spec` | Branched from `develop`; merged back with `--no-ff` so the history shows each feature |
| `docs/<topic>` | Documentation-only work | Same as feature branches |
| `hotfix/<topic>` | Urgent fix to `main` | Merged into both `main` and `develop` |

## Commit messages

Format: `type(scope): summary (requirement IDs)`

Types: `feat`, `fix`, `docs`, `design`, `test`, `chore`. Example:
`feat(faults): add SR lifecycle rules and segregation of duties (FR-04-FR-06)`

## Traceability

- Every commit and pull request names the requirement IDs it addresses.
- Tests are named after requirements, so `git log --grep "FR-06"` shows the design, code and tests for one requirement.
- Tags mark each unit's submission (for example `v0.3.0-design`), so any submitted state can be restored with `git checkout <tag>`.
- Comparing two unit tags (for example `git diff v0.3.0-design v0.4.0-build -- docs/`) shows exactly how the documentation changed between units.

## Collaboration

Reviewers (the instructor, the supervisor or classmates) are added as collaborators with read access.
Changes from others arrive as pull requests into `develop` and are reviewed against the checklist in
`.github/pull_request_template.md`.

## Tags and releases

Each milestone is an annotated tag on `main`, named `v<major>.<minor>.<patch>-<milestone>`, and
published as a GitHub Release with generated notes, so the instructor can download that exact state.

| Tag | Milestone | Content |
|-----|-----------|---------|
| `v0.3.0-design` | Unit 3: design complete | Requirements, architecture, core scaffold, 8 tests |
| `v0.4.0-build` | Unit 4: initial development | CI pipeline, bilingual screens, API endpoints, 13 tests |
| `v0.5.0-tested` | Unit 5: testing complete | 34 unit and API tests, coverage gate, three defect fixes |
| `v0.6.0-integrated` | Unit 6: system integrated | SQLite storage, dashboard, numbered report printing, configuration, Docker image, 50 tests |
| `v0.7.0-verified` | Unit 7: system testing | 15 system tests, 12 acceptance scripts, ZAP scan, fixes for every defect found, legacy import, 65 tests |
| `v1.0.0` | Unit 8: final release | Final report and presentation |

Release steps: merge `develop` into `main` through a pull request with green CI, tag the merge commit
(`git tag -a v0.5.0-tested -m "..."`), push the tag (`git push origin v0.5.0-tested`), then publish the
release from the tag on GitHub (Releases, Draft a new release, Generate release notes).
Version numbers follow Semantic Versioning: the minor number rises with each unit while the project is pre-1.0.
