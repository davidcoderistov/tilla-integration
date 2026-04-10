# Seaport Data Integration

Take-home challenge: sync seaport data from a client-provided Excel file in Azure Blob Storage into a local PostgreSQL database, with a simple dashboard for review.

The client dumps seaport data into an `.xlsx` file in an Azure Blob container about twice a day. This project pulls that file, parses it, upserts the records into Postgres, and shows them on a React dashboard with a manual sync button.

## Architecture

```
┌────────────────┐       ┌──────────────────────────────────────────────┐
│                │       │  Backend (NestJS)                           │
│   React SPA    │──────▶│                                              │
│   (Vite)       │ GQL   │  SeaportResolver ── SeaportService ── Prisma │
│                │       │  SyncResolver ── SyncService ── EtlService   │
└────────────────┘       │       │                │          │          │
                         │       │         SpreadsheetParser  │          │
                         │       │                           │          │
                         │       └───── AzureBlobService ────┘          │
                         │                    │                         │
                         └────────────────────┼─────────────────────────┘
                                              │
                              ┌───────────────┼──────────────┐
                              │  Azure Blob   ▼  PostgreSQL  │
                              │  (xlsx files)    (seaports)  │
                              └──────────────────────────────┘
```

Read queries (`seaports`) go through `SeaportModule`. Sync mutations go through `SyncModule > EtlModule > AzureBlobModule`. The ETL pipeline is decoupled from the GraphQL layer, so it can be called from a resolver, a cron job, or a CLI script.

## Tech Stack

| Layer     | Technology                         |
|-----------|------------------------------------|
| Backend   | NestJS 10, TypeScript              |
| API       | GraphQL (Apollo, code-first)       |
| Database  | PostgreSQL, Prisma ORM             |
| ETL       | @azure/storage-blob, xlsx          |
| Frontend  | React 19, Vite, plain CSS          |

## Prerequisites

- **Node.js** 18+
- **PostgreSQL** running locally
- **npm**

## Environment Variables

The backend reads from `backend/.env`:

| Variable             | Description                                | Default                                              |
|----------------------|--------------------------------------------|------------------------------------------------------|
| `DATABASE_URL`       | PostgreSQL connection string               | `postgresql://postgres:postgres@localhost:5432/tilla_seaports` |
| `AZURE_BLOB_SAS_URL` | Azure Blob container SAS URL (read + list) | Provided in `.env`                                   |

The `.env` file is pre-populated. Adjust `DATABASE_URL` if your local PostgreSQL uses different credentials.

## Setup

### 1. PostgreSQL

Make sure PostgreSQL is running. Create the database:

```bash
psql -U postgres -c "CREATE DATABASE tilla_seaports;"
```

Or use pgAdmin, DBeaver, etc.

### 2. Backend

```bash
cd backend
npm install
npx prisma migrate dev --name init   # creates the seaports table
npm run start:dev                     # starts on http://localhost:3000
```

GraphQL playground is at http://localhost:3000/graphql.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev                           # starts on http://localhost:5173
```

Vite proxies `/graphql` to the backend, so no CORS setup needed in dev.

Or run `bash setup.sh` from the project root to do steps 2 and 3 in one go.

## Using the Dashboard

1. Open http://localhost:5173
2. The page loads any existing seaport records (empty on first run)
3. Click **Sync from Azure** to trigger the ETL pipeline
4. The backend downloads the latest spreadsheet from Azure, parses it, and upserts records
5. A banner shows the result (inserted / updated / skipped counts)
6. The table refreshes with the synced data

## How the Sync Flow Works

```
Sync button clicked
  > mutation: syncSeaports
    > SyncService.triggerSync()
      > EtlService.syncSeaports()
        1. AzureBlobService.listSpreadsheets()
           - lists .xlsx/.xls blobs, sorted by lastModified desc
        2. Pick the most recently modified file
        3. AzureBlobService.downloadBlob()
        4. SpreadsheetParserService.parse()
           - normalize headers, validate mandatory fields, skip invalid rows
           - normalize locode to uppercase
        5. Deduplicate by locode
        6. Prisma upsert per record (keyed on locode)
        7. Return stats: processedCount, insertedCount, updatedCount, skippedCount
      > SyncService wraps with success/error
    > SyncResolver returns SyncResult
  > Frontend refetches seaports query
  > Table updates
```

## Assumptions About the Spreadsheet

The actual file in the blob container is `seaport_data_extract.xlsx` with a single sheet called `SeaportData` (1173 rows, 18 columns).

The parser maps these real columns to our canonical schema:

| Spreadsheet column | Normalized key | Maps to         | Notes |
|--------------------|---------------|-----------------|-------|
| `portName`         | `portname`    | `portName`      | Has leading spaces and `{LOCODE}` suffixes in the raw data; trimmed on read |
| `unLocCode`        | `unloccode`   | `locode`        | Primary source for UN/LOCODE |
| `portCode`         | `portcode`    | `locode`        | Fallback when `unLocCode` is empty |
| `latitude`         | `latitude`    | `latitude`      | Numeric; empty for ~515 rows (those rows are skipped) |
| `longitude`        | `longitude`   | `longitude`     | Same as latitude |
| `appTimeZone`      | `apptimezone` | `timezoneOlson` | Empty for all rows in current data |
| `country`          | `country`     | `countryIso`    | Contains full country names ("Germany"), not ISO codes |

The parser normalizes headers to lowercase with no spaces/underscores, so it tolerates casing and spacing variations. There is a duplicate column (`unLocCode` and `unloccode`) that collapses to the same normalized key; the parser keeps the first non-empty value.

`locode` is the unique key for upserts. Rows missing portName, locode, latitude, or longitude are skipped. On first sync, expect ~658 inserted and ~515 skipped (missing coordinates).

## Trade-offs

- **No deletes.** If a seaport disappears from the spreadsheet, it stays in the DB. A production version would diff and soft-delete stale records.
- **No pagination.** All rows render at once. Fine for ~658 records. Would need cursor pagination for larger datasets.
- **Sequential upserts.** One Prisma upsert per record. Batching with `INSERT ... ON CONFLICT` would be faster at scale.
- **Manual sync only.** No scheduler. A cron trigger could call the same `EtlService.syncSeaports()` method.
- **No auth.** The sync mutation is open. Would need protection in production.
- **Plain fetch, no Apollo Client.** The frontend uses a fetch wrapper to keep dependencies minimal.
- **No retry on Azure calls.** Would add retry/backoff for transient failures in production.
- **`countryIso` contains full names.** The spreadsheet doesn't have ISO codes. We map what's available. Could derive the 2-letter code from the locode prefix (e.g. "DE" from "DEBUL") as a future improvement.

## What I'd Improve With More Time

- **Auto-sync on a schedule** via `@nestjs/schedule`
- **Batch upserts** in a single transaction
- **Stale record detection** and soft-delete
- **Incremental sync** using blob ETags or lastModified to skip unchanged files
- **Derive `countryIso`** from the locode prefix instead of using the full country name
- **Structured error codes** instead of raw error messages
- **Logging and health checks** for production observability
- **End-to-end tests** against a test blob container
- **Pagination and search** on the dashboard

## Challenge Questions

### What are some edge cases you would take care of before shipping this to production?

- **Concurrent syncs.** Two sync requests at the same time (overlapping cron runs, double-click) could race on upserts. I'd use a Postgres advisory lock or a simple `isSyncing` guard so only one runs at a time.
- **Corrupt files.** The parser skips invalid rows, but a completely broken file would throw. I'd validate the buffer (check file signature, size) before trying to parse.
- **Schema changes.** If the client renames columns or changes the sheet layout, the parser could silently produce zero valid rows. I'd log a warning when a non-empty file yields no results, so the issue surfaces quickly.
- **Stale data.** If the client stops uploading, the system quietly serves old data. I'd track the last sync time and show a warning if it's older than expected.
- **Memory on large files.** The whole file is buffered in memory. For very large spreadsheets, a streaming approach would avoid OOM.
- **SAS token expiry.** The URL expires on a fixed date. I'd monitor for 403s and alert before it expires.

### How would you scale this to handle high amounts of traffic?

- **Cache reads.** Seaport data changes ~2x/day. A Redis cache or in-memory TTL cache in front of the query, invalidated after each sync, would handle most read traffic without hitting the DB.
- **Read replicas.** Write volume is low (only during sync), so the primary handles writes and replicas serve reads.
- **Batch writes.** Replace per-row upserts with a single `INSERT ... ON CONFLICT` transaction.
- **Horizontal scaling.** The backend is stateless and can run behind a load balancer. Sync needs a distributed lock to prevent concurrent runs across instances.
- **CDN.** Serve the static React build from a CDN.

### What's important for you to work well in a fully remote team?

- **Writing well.** In an async team, writing replaces hallway conversations. I put effort into PR descriptions, design docs, and Slack messages that give enough context for someone to engage without a meeting.
- **Small PRs.** I'd rather open 3 focused PRs than 1 large one. Easier to review, faster to merge, less risk.
- **Sharing status early.** I share progress and blockers before being asked. A short async standup each day keeps everyone aligned without requiring synchronous time.
- **Overlap hours.** I make sure there are a few shared hours for pairing and design discussions, while keeping deep work blocks protected.
- **Following through.** I own my work from understanding the requirement through to shipping and monitoring. Teammates shouldn't have to chase me for updates.
