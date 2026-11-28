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

## 3. Non-functional requirements

| ID | Attribute | Measurable requirement | Design decision it drives |
|----|-----------|------------------------|---------------------------|
| NFR-01 | Performance | 95% of requests complete within 2 s on the workshop LAN with 10 concurrent users; triage suggestions within 0.5 s | Indexed SQLite, server-side paging, lightweight TF-IDF instead of a large language model |
| NFR-02 | Usability | Mean SUS score of 70 or more; median time to log a fault and print a report at least 30% below the baseline; English and French labels | Form keeps the familiar legacy report layout; autocomplete; bilingual interface |
| NFR-03 | Reliability | Nightly backup and a monthly restore test; recovery point 24 h or less, recovery time 4 h or less | Single database file with online backup to the workshop file server |
| NFR-04 | Scalability | 20,000 assets and 50,000 requests without breaching NFR-01 | Stateless API and a repository layer, so storage can move to PostgreSQL later |
| NFR-05 | Security | Deny-by-default RBAC; scrypt password hashes; passwords of at least 15 characters; lockout after 5 failures; no high-severity OWASP ZAP findings | Security middleware runs before every route; parameterized queries; Content-Security-Policy |
| NFR-06 | Maintainability | Each module testable on its own; every change merged by pull request citing a requirement ID; all tests pass before merge | Modular folders, Git branching workflow, automated tests |

## 4. Traceability

Each requirement links to a Unit 2 SMART goal: G1 efficiency (FR-04, FR-07, NFR-02), G2 effectiveness
(FR-03 to FR-05), G3 satisfaction (NFR-02), G4 security (FR-01, FR-02, FR-06, FR-10, NFR-05),
G5 data (FR-11, FR-12). Tests in `tests/` are named after the requirement they verify.
