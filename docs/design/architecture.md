# System Design - AMS v0.3

![Architecture](../../design/architecture-diagram.png)

## Architecture style

Three-tier, layered client-server architecture:

1. **Presentation tier** - browser single-page interface (HTML, CSS, JavaScript) on workshop PCs.
2. **Application tier** - Node.js / Express REST API on the workshop server, behind the HTTPS
   reverse proxy. Requests pass through a security middleware layer (session, CSRF token, role check,
   rate limit, input validation) before reaching a module, and modules reach data only through a
   repository layer.
3. **Data tier** - SQLite database, attachment and report store, and nightly backups to the
   workshop file server.

External interfaces: the mission SMTP relay (notifications), the workshop network printer (A4
reports) and the legacy sources (interim-tool JSON backup and Access exports) used once for migration.

## Modules

| Module | Inputs | Outputs | Methodology |
|--------|--------|---------|-------------|
| M1 Identity & Access | Username, password, session token | Session, role, 401/403/423 responses | scrypt hashing, NIST SP 800-63B-4 password rules, lockout, deny-by-default RBAC |
| M2 Asset Registry | Barcode, serial, model, category, section | Asset record, search results, repair history | Server-side validation, unique barcode constraint, parameterized SQL |
| M3 Fault Logging & Service Requests | Asset, fault description, actions, parts, status change | SR number, status history, write-off request | Finite-state life cycle checked on the server; per-year counter; segregation of duties |
| M4 Reporting & Dashboard | SR data, filters, print request | A4 report with numbered copy, KPIs, CSV | Server-side templates; print log; median turnaround calculation |
| M5 Triage Advisor | Fault description (EN/FR) | Suggested class and priority, three similar cases | TF-IDF and cosine similarity; advisory only; acceptance recorded |
| M6 Audit, Backup & Migration | Events from all modules; legacy files | Hash-chained log, integrity report, backups, migration report | SHA-256 chaining; online backup; validate, de-duplicate, renumber |

## Main interactions

1. The browser sends an HTTPS request with the session cookie.
2. Middleware authenticates the session, checks the CSRF token and role, and validates input.
3. The module applies its business rules (for example, the SR life cycle) and calls the repository.
4. Every state change is written to the audit log in the same transaction.
5. M4 renders reports and records each print; M5 is called by M3 when a fault is logged.
6. A scheduled job copies the database to the file server every night.
