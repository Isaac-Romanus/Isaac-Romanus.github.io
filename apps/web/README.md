# Pathology Notebook web app

Next.js App Router application for the logged-in Pathology Notebook. The Jekyll site stays at the repository root so GitHub Pages can keep building until cutover.

This directory is launch preparation. Do not deploy, register a domain, or spend money from this change.

## Local run

From the repository root:

```bash
cd apps/web
npm install
export DATABASE_PATH="$PWD/data/notebook.sqlite"
export CONTENT_ROOT="$(cd ../.. && pwd)"
export OWNER_USERNAME="isaac"
export OWNER_PASSWORD="choose-a-password-of-10+"
npm run migrate
npm run import-questions
npm run dev
```

Open http://localhost:3000/login/ and sign in with `OWNER_USERNAME` and `OWNER_PASSWORD`.

The first boot creates the owner account when no owner exists and hashes the password with Argon2id. It writes the recovery code once to `owner-recovery-code.txt` beside the database, with mode `0600`, and logs only that file path. After that, unset `OWNER_PASSWORD` in any hosted environment. Do not reuse the old public passphrase from the Jekyll README.

Import reads committed JSON and the local GI CSV. It does not contact PathologyOutlines. Re-running import updates question text and topic URLs by id and leaves attempts in place.

Import the stored question bank for personal study only after confirming that continued use is permitted.

## Tests

```bash
cd apps/web
npm test
npm run typecheck
```

## Later .se cutover

The domain is still undecided. Use `https://chosen-name.se` as the placeholder until Isaac chooses and registers a name.

1. Confirm continued personal use of the stored question bank.
2. Create one Fly.io machine in Stockholm (`arn`) with a volume mounted at `/data`. Keep the machine count at 1 with `fly scale count 1 --max-per-region 1`. Do not scale above one machine.
3. Set `DATABASE_PATH=/data/notebook.sqlite`, `OWNER_USERNAME`, and `OWNER_PASSWORD`, then deploy. The release command runs migrations.
4. Import question banks after the permission check.
5. Export progress from the GitHub Pages dashboard while that site is still available.
6. Sign in on the Fly hostname and import one profile from that export.
7. Isaac registers the chosen `.se` name and points DNS at Fly. Suggested names to check later: `pathologynotebook.se`, `patologianteckningar.se`, `isaacromanus.se`.
8. Attach the apex and `www` to the Fly app, create only the `A`, `AAAA`, and `CNAME` records Fly shows, and redirect `www` to the apex.
9. Confirm HTTPS on `https://chosen-name.se` after the real name replaces the placeholder.
10. Leave GitHub Pages, including progress export, available until the new site is accepted.

Hosting notes, not actions taken here: one 1 GB machine and one volume. Recheck prices before any purchase. Do not enable HSTS until the domain has worked for a week.

## Backups

```bash
cd apps/web
npm run backup
```

This copies the SQLite database into `backups/` beside the database file, checks that the copy opens, and keeps 7 copies. Backup files contain the question bank and study progress and should stay private.

Until the app is deployed, run the same command locally whenever a copy is needed:

```bash
cd apps/web
npm run backup
npm run backup:restore-check
```

After launch, schedule a daily copy on the single machine without changing this repository's deploy state:

```bash
15 3 * * * /app/apps/web/scripts/backup-daily.sh
```

Once a week, download the newest file from the volume and run `npm run backup:restore-check` against a restored copy before relying on it. A restore trial belongs with the later cutover, not with this change.

## Owner reset

If both the password and the recovery code are lost:

```bash
cd apps/web
OWNER_PASSWORD="new-password-of-10+" npm run reset-owner
```

This writes a new password hash and writes the new recovery code once to `owner-recovery-code.txt` beside the database. It cannot print the old password.
