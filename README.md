# MINUSCA ICT Asset Management and Service Reporting System (AMS)

MSIT 5910 Capstone Project - University of the People
**AI-Assisted User-Centered Design of an ICT Asset Management and Service Reporting System: An HCI Case Study**
Author: Omar Salim Ahmed, FTS ICT Workshop, MINUSCA, Bangui

The AMS replaces the workshop's inaccessible Microsoft Access database and its interim browser-only
tool with a central, secure web application for asset registration, fault logging, repair tracking and
service reporting.

> All data in this repository is synthetic. No real mission staff, assets or service requests are stored here.
> Code is produced with an AI assistant under the author's direction and reviewed before merging.

## Repository layout

```
src/            Application source code
  server/       Node.js / Express API (middleware + modules M1-M6, repository, config)
  client/       Browser interface
  bench/        Performance evaluation script (Unit 6)
tests/          Automated tests, named after requirement IDs
docs/
  deployment/   Deployment and configuration guide (Unit 6)
  requirements/ Software Requirements Specification (FR / NFR)
  design/       Architecture and module design
  version-control/ Branching strategy and commit conventions
  progress/     Milestones and challenges
  maintenance/  Maintenance plan (Unit 7)
design/         Diagrams (PNG) and diagram sources (Mermaid)
data/synthetic/ Synthetic test data only
```

## Run the demo (synthetic data)

```bash
cd src
npm install
npm run demo
```

Open http://127.0.0.1:8080 (in GitHub Codespaces, open the forwarded port 8080) and sign in with a
demo account from `data/synthetic/README.md`. The demo shows the integrated system: sign-in (M1),
the workshop dashboard (M4), asset register (M2), service requests with the triage advisor (M3, M5)
and the numbered, logged service report (M4), write-offs, users and the audit log (M6), in English and French.
The demo keeps its synthetic data in memory, so every demo starts fresh.

`npm start` runs the system on its SQLite database (`data/live/ams.db`, never committed) without
demo data. Node.js 22.13 or newer is required.

## Deploy (Unit 6)

The selected deployment is a Docker container on the workshop server behind the HTTPS reverse
proxy. Settings, prerequisites, first-start, backup, restore and rollback commands are in
[`docs/deployment/configuration.md`](docs/deployment/configuration.md).

```bash
docker compose build && docker compose up -d     # from the repository root
cd src && npm run backup                         # online backup with audit head anchor
cd src && npm run benchmark                      # performance evaluation (synthetic data)
```

## Run the tests

```bash
cd src
npm install
npm test                 # 65 unit, integration and system tests
npm run coverage
```

Scripted browser acceptance tests, one per functional requirement, are in `tests/acceptance/`.

## Branches

`main` holds submitted states (tagged per unit), `develop` integrates work, and `feature/*` or
`docs/*` branches hold individual tasks. See `docs/version-control/branching-strategy.md`.
