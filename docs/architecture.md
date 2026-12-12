# Architecture and decisions

This is a local, single-user tool. One person runs it on their own machine, with an AI coding assistant working in the same folder. The decisions below follow from that, and several of them are decisions not to build something.

## How the pieces fit

```
web app (pages, server actions) ─┐
                                 ├─> src/lib/data.ts ─> data/tracker.json
npm run tracker (scripts/)  ─────┘                      data/applications/<id>/*.md
```

- `data/tracker.json` holds one record per application. `data/applications/<id>/` holds that application's Markdown documents.
- `src/lib/data.ts` is the only code that reads or writes the tracker. It validates, assigns ids, and writes safely.
- It has two callers: the web app's server actions, and the command-line tool the AI assistant uses. Neither has rules of its own.
- Markdown documents are plain files. The assistant writes them directly; the app only reads them.

## Decisions

### Files, not a database

The data is JSON and Markdown in a gitignored folder. It can be read, edited, diffed and backed up with ordinary tools, and an AI assistant can work with it without an API. At the scale of one person's job search, a database would add setup and a migration story and solve nothing.

**Trade-off:** no transactions and no queries. The sections on writes and locking are the cost of this choice.

### One write path

The assistant creates almost every application, so its path matters more than the web app's. It used to edit `tracker.json` by hand, which skipped every check and meant the workflow doc had to restate the record shape and its rules. Now it runs `npm run tracker`, which calls the same functions as the web app.

The tool runs the TypeScript source directly with Node, with no build step and no added dependency. That is why the files it reaches import each other with explicit `.ts` extensions, why `package.json` sets `"type": "module"`, and why Node 22.18 or newer is required.

**Trade-off:** nothing stops someone editing the tracker by hand. If they get it wrong, the next read reports the entry and field instead of rendering bad data.

### Application ids are readable slugs

Each application has an `id` that is its tracker key, its folder name and its URL. `company` is separate, so two roles at one company, or a reapplication, can coexist. The id is the company slug, numbered on collision: `acme`, `acme-2`.

UUIDs were rejected because the folders are browsed by a person and read by an assistant, and `data/applications/acme-2/` says what it is.

**Migration:** records written before ids existed are read as `id = company`, and the id is written the next time the tracker is saved. No folders move and no URLs change. An older checkout of the app would ignore the field.

### Ids are validated before they touch the filesystem

An id must match `^[a-z0-9][a-z0-9-]*$` before any path is built from it, and an application must exist in the tracker before its folder is deleted. Ids arrive from URLs and server actions, so they are untrusted input; without the check, a value like `../..` reached a recursive delete.

There is no second "is the resolved path inside the data folder" check, because the pattern allows no dots or separators and such a check could never fire.

### Writes are atomic and queued, but not locked

The tracker is written to a temporary file and renamed into place, so an interrupted write cannot leave a truncated file. Within one process, changes run one at a time, so two overlapping updates both survive.

There is no lock between processes. If the web app and the command-line tool write within the same few milliseconds, one change can be lost.

**Why not a lock file:** it only helps if every writer honours it, and its failure mode is worse than the problem. A lock left behind by a crash blocks every write until someone removes it by hand, in exchange for preventing a rare lost update that one person would notice and redo. If this ever serves more than one user, that is the point to move to SQLite rather than add locking to JSON.

### Validation is hand-written

The record has nine fields. Checking them takes about thirty lines in `data.ts`, with error messages that name the entry and field. A schema library would be a dependency to save those lines.

**Trade-off:** adding a field means updating the type and the check. The statuses are the exception: they live once, in `ALL_STATUSES`.

### Errors are specific or they propagate

A missing document reads as "no document". Every other failure, such as a permission error or malformed JSON, is raised with a message naming the file, and shown on the app's error page or printed by the command-line tool. Nothing is caught and ignored.

**Trade-off:** one invalid tracker entry stops every page until it is fixed. For a file a person might hand-edit, a clear stop is safer than showing a partial list and saving over the problem.

### The server listens on localhost only

`npm run dev` and `npm run start` bind to `127.0.0.1`. The app has no accounts or authentication, which is acceptable only while nothing else on the network can reach it.

## Known limits

- No cross-process lock, as described above.
- Dates are taken from UTC, so an entry made in the evening in US time zones is stamped with the next day's date.
- The command-line tool can add, list and change status. Notes and deletion are web-app only.
- Pages and React components are not unit tested.
