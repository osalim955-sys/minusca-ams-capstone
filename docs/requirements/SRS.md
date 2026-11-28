# Software Requirements Specification (SRS) - AMS v0.3

Project: AI-Assisted User-Centered Design of an ICT Asset Management and Service Reporting System
Owner: Omar Salim Ahmed - MSIT 5910 Capstone, University of the People
Status: Baseline for Unit 3 (design). Changes are made only through pull requests that cite the IDs below.

## 1. Purpose and scope

The system replaces the FTS ICT Workshop's inaccessible Microsoft Access database and interim
browser-only tool with a central, secure web application for registering assets, logging faults,
tracking repairs and producing service reports. Out of scope: Umoja integration, mobile apps,
mission-wide rollout, hardware procurement.

Users and roles: **Administrator** (team leader or supervisor), **Technician**, **Viewer** (read-only,
for example property or ICT management).

## 2. Functional requirements

| ID | Requirement | Module | Priority |
|----|-------------|--------|----------|
| FR-01 | Authenticate users on the server and enforce the Administrator, Technician and Viewer roles on every endpoint | M1 | Must |
| FR-02 | An Administrator resets a forgotten password with a one-time temporary password; a documented break-glass procedure restores access if no Administrator can sign in | M1 | Must |
| FR-03 | Register, edit and search assets; barcodes are unique | M2 | Must |
| FR-04 | Log a fault against a registered asset and issue a unique, never-reused number (SR-YYYY-NNNNN) | M3 | Must |
| FR-05 | Track the life cycle Open -> In Progress <-> Awaiting Parts -> Resolved -> Closed with history; reject illegal transitions | M3 | Must |
| FR-06 | A Technician recommends a write-off; a different Administrator approves it | M3 | Must |
| FR-07 | Produce a printable A4 service report; every print is numbered and logged | M4 | Must |
| FR-08 | Show a dashboard of open requests by priority, median turnaround and pending write-offs | M4 | Should |
| FR-09 | Suggest a fault class, priority and three similar past cases; the Technician accepts or overrides | M5 | Should |
| FR-10 | Record every create, update, approval and print in a tamper-evident audit log | M6 | Must |
| FR-11 | Import legacy records and produce a validation report | M6 | Must |
| FR-12 | Back up the database nightly and support a tested restore | M6 | Must |

