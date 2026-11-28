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
  server/       Node.js / Express API (middleware + modules M1-M6)
  client/       Browser interface
tests/          Automated tests, named after requirement IDs
docs/
  requirements/ Software Requirements Specification (FR / NFR)
  design/       Architecture and module design
  version-control/ Branching strategy and commit conventions
  progress/     Milestones and challenges
design/         Diagrams (PNG) and diagram sources (Mermaid)
data/synthetic/ Synthetic test data only
```

## Run the tests

```bash
cd src
npm install
npm test
```

## Branches

`main` holds submitted states (tagged per unit), `develop` integrates work, and `feature/*` or
`docs/*` branches hold individual tasks. See `docs/version-control/branching-strategy.md`.
