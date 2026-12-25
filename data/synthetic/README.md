# Synthetic data

All sample records used for development and testing are **synthetic**. No real MINUSCA staff,
assets or service requests are stored in this repository (risk R5 in the Unit 2 proposal).
Real records are migrated only on the workshop server, without any AI tool involved.

## Demo accounts (synthetic, demo only)

`npm run demo` loads `demo-seed.json`. These accounts exist only in the demo and meet the
15-character password rule (NFR-05). Never reuse them on the workshop server.

| Username | Role | Password |
|----------|------|----------|
| admin.demo | Administrator | river-cedar-lantern-41 |
| supervisor.demo | Administrator (approves write-offs) | granite-orchid-signal-73 |
| tech.demo | Technician | copper-harbor-meadow-27 |
| viewer.demo | Viewer | amber-delta-willow-58 |
