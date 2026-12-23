# Backups

`pnpm backup` exports the whole Convex deployment (database **and** file storage) to a ZIP and
keeps it forever. Last updated: 2026-12-23.

## Run it

```bash
pnpm backup          # PRODUCTION: asks you to type "yes" first
pnpm backup --dev    # the dev deployment (no question)
pnpm backup --yes    # production without the question (scripts)
```

It runs `npx convex export --include-file-storage` (with `--prod` for production). The Convex CLI
needs Node 22+: if your shell has an older Node, the script uses the newest Node 22+ it finds in
`~/.nvm/versions/node/`, or tells you to `nvm install 22`.

## Where backups go

`~/Documents/personal projects/vano-backup-history/` (created if missing; outside the repo, so
nothing is committed). **Each backup gets its own folder** with two files:

```
vano-backup-history/
  2026-12-22_23-40_prod_ab12cd3/
    backup.zip
    manifest.json
```

Folder name = local date and time, environment (`prod` / `dev`), short git commit; it sorts by
date. A second backup in the same minute gets `-2`, `-3`… **The script never deletes or overwrites a
backup**: prune by hand if you ever want to. The export is first written as `backup.zip.partial`
and renamed only when complete; if it fails, the script removes only that partial file and the empty
folder it just made, so a failed run leaves no fake backup.

## Manifest

`createdAt` (UTC) and `createdAtLocal`, `environment`, `deployment`, `gitBranch`, `gitCommit`,
`gitDirty` (uncommitted changes when it ran), `folder`, `file` (`backup.zip`), `sizeBytes` / `size`, `includesFileStorage`,
`tableCount`, `totalRecords`, `storageFiles` and `tables` (records per table). Counts are read from
the ZIP with the system `unzip`; if it is missing they are `null`.

## What is NOT in a backup

Convex environment variables and secrets (see `docs/deployment.md` §1), the deployed code (it is in
git: check out the commit from the file name) and Vercel settings.

## Restore

A restore overwrites data, so rehearse first on a throwaway deployment.

1. Check the manifest, and that you have the code at that commit deployed (`git checkout <commit>`,
   then `npx convex deploy`), because imported documents must match the schema.
2. Rehearse on dev: `npx convex import --replace-all "<backup folder>/backup.zip"`
3. Production: `npx convex import --replace-all --prod "<backup folder>/backup.zip"`

Options: `--replace-all` makes the deployment equal to the backup (**deletes tables and rows that
are not in it**), `--replace` replaces only the tables in the ZIP, `--append` adds to what exists.
The ZIP holds the `_storage` folder, so uploaded images come back too. Quote the path: it contains
a space.
