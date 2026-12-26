# Deployment and Configuration Guide (Unit 6)

This guide is a configuration item: it changes only through pull requests, like the code,
so the documented settings always match the release they describe.

## 1. Selected deployment approach

| Option | Assessment for the FTS ICT Workshop |
|--------|-------------------------------------|
| Public cloud (PaaS) | Fast to set up, but mission records would leave the mission network, and the system would depend on the internet link in Bangui. Not selected. |
| On-premise, installed directly on the server | No external dependency, but the Node.js version and settings drift between machines, and rollback means reinstalling. Kept as the fallback. |
| **On-premise, Docker container (selected)** | Records stay on the workshop server; the image fixes the Node.js version and dependencies; each release is a tagged image, so rollback is starting the previous tag. |

Release strategy: **recreate during an agreed maintenance window** (stop the old container, start
the new one on the same data volume). With about ten users and one server this is simpler and
safer than blue-green or canary releases; a backup and the previous image tag are the rollback path.

## 2. Prerequisites

| Item | Requirement |
|------|-------------|
| Server | Windows Server or Linux on the workshop LAN; 2 CPU cores, 2 GB RAM, 5 GB free disk (measured: about 250 MB RAM under load, 13 MB of data for 20,000 assets and 50,000 requests) |
| Container runtime | Docker Engine 24+ with Docker Compose v2 (container option) |
| Node.js (direct install or development) | 22.13 LTS or newer — includes `node:sqlite`; no compiler needed |
| Dependencies | Express 4 only, installed by `npm ci` from `package-lock.json` (exact versions) |
| Network | HTTPS reverse proxy (for example IIS ARR or nginx) with the mission certificate; the AMS port is not opened to the LAN directly |
| Clients | Any current browser (Edge, Chrome, Firefox) on the workshop LAN |

## 3. Environment variables

| Variable | Default | Purpose and rules |
|----------|---------|-------------------|
| `NODE_ENV` | `development` | `development`, `test` or `production`. Production refuses demo data and in-memory storage. |
| `HOST` | `127.0.0.1` | Address to listen on. `0.0.0.0` inside the container only. |
| `PORT` | `8080` | Port, 1-65535 (0 = any free port, used by the tests). |
| `AMS_DB_PATH` | `data/live/ams.db` | SQLite database file. `:memory:` = in-memory store (tests and demos only). |
| `AMS_BACKUP_DIR` | `data/backups` | Folder for `npm run backup` (point it at the workshop file server share). |
| `AMS_SESSION_HOURS` | `8` | Sign-in lifetime, 1-24 hours. |
| `AMS_SEED_FILE` | *(empty)* | Synthetic demo data (`data/synthetic/demo-seed.json`). Refused when `NODE_ENV=production`. |

Every value is checked at start-up (`src/server/config.js`); a wrong value stops the system
with a message naming the setting. Secrets are not stored in configuration: accounts are created
at the server console (section 5), and `.env` files are git-ignored.

## 4. Install, build and run

```bash
# Development (any OS with Node.js 22.13+)
git clone https://github.com/osalim955-sys/minusca-ams-capstone.git
cd minusca-ams-capstone/src
npm ci                 # exact dependency versions from package-lock.json
npm test               # 65 requirement-linked tests
npm run coverage       # fails below 90% lines / 80% branches / 90% functions
npm run demo           # synthetic data, in memory: http://127.0.0.1:8080

# Direct install with a .env file
cp .env.example .env   # then edit
npm run start:env

# Container build and start (workshop server, from the repository root)
git checkout v0.7.0-verified
docker compose build               # builds image ams:0.7.0
docker compose up -d               # starts it; data on the ams-data volume
docker compose ps                  # STATUS shows (healthy) once /api/health answers
```

## 5. First start: create the Administrator

```bash
docker compose stop ams
docker compose run --rm ams node server/admin.js create omar.admin "Omar Salim Ahmed"
docker compose start ams
```

The password is typed at a hidden prompt and must have at least 15 characters (NFR-05). The same
command with `reset <username>` is the break-glass procedure for FR-02: it sets a new password,
unlocks the account and writes `PASSWORD_RESET` to the audit log.

## 6. Backup, restore and rollback (NFR-03, FR-12)

```bash
# Nightly (Task Scheduler or cron), while the system runs:
docker compose exec ams node server/backup.js
# -> /var/lib/ams/backups/ams-YYYYMMDD-HHMMSS.db and its .anchor.json (audit head anchor)

# Restore: stop, copy the backup over the database, start, then verify the audit chain
# against the saved anchor: GET /api/audit/verify?seq=<seq>&hash=<hash>  (Administrator)

# Roll back a release (for example from 0.7.0 to 0.6.0): restore the pre-release backup if the
# schema changed, then start the previous image tag on the same volume
docker compose down
docker run -d --name ams --restart unless-stopped -p 127.0.0.1:8080:8080 -v ams-data:/var/lib/ams ams:0.6.0
```

## 7. Checks after every deployment

1. `GET /api/health` returns `{"status":"ok","version":"0.7.0","storage":"sqlite"}`.
2. Sign in as an Administrator; `GET /api/metrics` shows the record counts and memory.
3. Audit log -> **Verify the chain** reports the chain intact.
4. CI on the release pull request is green: tests, coverage gate, dependency audit and the
   container job, which builds this image and waits for its health check.

## 8. Upgrade from v0.6.0 to v0.7.0 (Unit 7)

Schema version 2 adds one column (`users.must_change`). The new release adds it by itself at the
first start, in one transaction. A v0.6.0 image can still open the upgraded file, but the safe
rollback is always the backup taken before the upgrade:

```bash
docker compose exec ams node server/backup.js      # 1. back up
docker compose stop ams                            # 2. stop
git checkout v0.7.0-verified && docker compose build
docker compose up -d                               # 3. start; the schema is upgraded
curl -s http://127.0.0.1:8080/api/health           # 4. "version":"0.7.0"
```

## 9. Import legacy records (FR-11)

Run this once on the workshop server, with the service stopped and a backup taken:

```bash
npm run import -- assets.csv requests.csv           # check only: nothing is saved
npm run import -- assets.csv requests.csv --apply   # import the valid rows
```

`import-report.json` in the backup folder lists every rejected row and the reason.
Asset columns: `barcode, model, category, section`. Request columns: `number, barcode,
description, priority, status, logged_at, resolved_at`.
