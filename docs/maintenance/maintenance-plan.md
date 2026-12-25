# Maintenance Plan (Unit 7)

| Type | What it means for the AMS | Trigger | Target |
|------|---------------------------|---------|--------|
| Corrective | Fix faults, starting with a failing test that reproduces them | Fault issue, failed health check, failed chain check | Critical: 1 working day; major: 5; minor: next monthly release |
| Adaptive | Follow changes in Node.js, browsers, Windows, UN rules and the network | Release notes, LTS calendar | Node.js moved to the next LTS before the current one ends support |
| Perfective | Improve functions users ask for, such as more filters or a mobile view | Enhancement issue, usability results | Quarterly review; minor release |
| Preventive | Find weaknesses before they fail: scans, restore drills, index checks | Calendar below | No overdue task |

## Schedule

| When | Task | Evidence |
|------|------|----------|
| Daily | Look at the dashboard and `/api/health`; confirm last night's backup exists | Backup file and anchor |
| Weekly | Verify the audit chain; copy the newest anchor to the file server | Verify result |
| Monthly | Restore drill on a spare folder (target under 4 h, NFR-03); `npm audit`; release window | Drill note, CI log |
| Quarterly | `npm run benchmark` against the NFR-01 baseline; ZAP scan; review users and roles | Results in `docs/progress` |
| Yearly | Node.js LTS upgrade; review of this plan and of data retention | Pull request |

## Change control

1. Every fault or request is a GitHub issue labelled `corrective`, `adaptive`, `perfective` or `preventive`.
2. The change is made on `hotfix/*` (from `main`) or `feature/*` (from `develop`), with a test and the requirement ID.
3. A pull request needs green CI: tests, coverage gate, dependency audit, container health check.
4. The merge is tagged with Semantic Versioning (patch = fix, minor = improvement, major = breaking change).
5. Deployment follows `docs/deployment/configuration.md`: backup, stop, start the new image, health check.
