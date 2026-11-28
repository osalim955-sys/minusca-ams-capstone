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
