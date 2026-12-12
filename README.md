# Job Application Hub

![Dashboard listing tracked job applications with their statuses](docs/images/dashboard.png)

![Demo: changing a status, opening an application, and previewing its tailored resume and cover letter](docs/images/demo.gif)

*Shown with fictional demo data.*

## What is this?

job-apps is an open-source tool for locally managing and automating your job search.

Instead of juggling spreadsheets, notes, and browser tabs, this aims to provide:

- A centralized job tracker
- Structured application workflows
- (Future) automation for parsing and applying to jobs

---

## What works today

- **Application tracker** — a dashboard of every application with its role, dates, and status, updated inline across eight statuses, including Ghosted for applications that never got a reply
- **AI-assisted tailoring** — share a job posting with your AI assistant and it saves the posting, tailors your resume and cover letter from your templates, and adds the application to the tracker ([docs/workflow.md](docs/workflow.md))
- **Per-application workspace** — the job posting, tailored resume, tailored cover letter, and your notes in one place
- **Print-ready PDF export** — letter-sized previews of each resume and cover letter, plus generic versions not tied to a company
- **Local and private** — your data is Markdown and JSON in a gitignored `data/` directory; the app has no database, no account, and no server beyond `localhost`
- **Tested and checked in CI** — unit tests cover the data layer, server actions, and Markdown parsing; every pull request runs lint, tests, type checking, and a production build

## Roadmap

- Sort, filter, and archive applications so past searches don't crowd the current one
- Automation for sourcing, parsing, and applying to jobs, toward a self-hosted job search command center

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md). For how the app is put together and why, including what was deliberately left out, see [docs/architecture.md](docs/architecture.md).

## Setup

1. **Create your data directory** from the example:

   ```bash
   npm run setup
   ```

   Or manually: `cp -r data-example data`

2. **Replace the templates** with your own content:
   - `data/templates/resume.md` — Your base resume (Markdown)
   - `data/templates/cover-letter.md` — Your base cover letter (Markdown)

   The `data/` directory is gitignored so your personal data stays private.

## Quick Start

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the dashboard.

## Example Workflow

1. **Copy `data-example` to `data`** — Run `npm run setup` (or `cp -r data-example data`).

2. **Replace templates** — Add your resume and cover letter to `data/templates/`.

3. **Share a job posting** — In your AI coding assistant (Claude Code, Cursor, or similar), paste a job URL or description and say: *"Process this job posting for my application hub: [URL or paste]"*. The AI will:
   - Create `data/applications/<application-id>/`
   - Save the job as `job-posting.md`
   - Tailor your resume and cover letter for the role
   - Add the application to the tracker with `npm run tracker`

4. **Review in the dashboard** — See all applications, view tailored documents, update statuses.

5. **Export PDFs** — Use the preview pages and Cmd/Ctrl+P → Save as PDF for print-ready documents.

See [docs/workflow.md](docs/workflow.md) for detailed tailoring instructions when working with the AI.

## How It Works

1. **Upload your base resume and cover letter** — Replace the templates in `data/templates/` with your own content (Markdown format).

2. **Share a job posting** — Paste a job posting link or description into your AI coding assistant. The AI will:
   - Create an application folder under `data/applications/`
   - Save the job description
   - Tailor your resume and cover letter for that specific role
   - Add the application to the tracker

3. **Review and export** — Open the dashboard at `localhost:3000` to:
   - See all your applications and their statuses
   - View tailored documents
   - Export print-ready PDFs (Cmd/Ctrl+P → Save as PDF)

4. **Track progress** — Update application statuses directly from the dashboard as you move through the process.

## Project Structure

```
data-example/            # Example data (committed to repo)
├── templates/           # Placeholder resume and cover letter
├── applications/
│   ├── example-company/ # Example tailored application
│   └── generic/         # Generic resume and cover letter for /preview/generic/*
└── tracker.json

data/                    # Your data (gitignored — copy from data-example)
├── templates/           # Your base resume and cover letter
├── applications/        # One folder per application
│   └── company-name/    # A second role at the same company gets company-name-2
│       ├── job-posting.md
│       ├── resume.md
│       └── cover-letter.md
└── tracker.json         # Application status data

src/app/                 # Next.js pages
├── page.tsx                           # Dashboard
├── applications/[id]/page.tsx         # Application detail
└── preview/[id]/                      # Print-ready previews
    ├── resume/page.tsx
    └── cover-letter/page.tsx
```

## Statuses

| Status | Meaning |
|--------|---------|
| Interested | Saved / considering |
| Applied | Application submitted |
| Phone Screen | Initial screen scheduled |
| Interview | Interview stage |
| Offer | Received offer |
| Rejected | Application rejected |
| Ghosted | Applied, never heard back |
| Withdrawn | You withdrew |

## Command Line

The tracker can be changed from a terminal, which is how the AI assistant does it. The commands go through the same validation as the web app, so a bad status or a duplicate id is refused rather than written.

```bash
npm run tracker -- list
npm run tracker -- add --company acme --name "Acme Corp" --role "Senior Engineer" --url "https://acme.com/jobs/1"
npm run tracker -- set-status acme applied
```

Run `npm run tracker` on its own for the full usage. It needs Node 22.18 or newer, which runs the TypeScript source directly.

## PDF Export

1. Navigate to a company's detail page
2. Click "Preview & Export PDF" on the resume or cover letter tab
3. Click the "Export PDF" button (or press Cmd/Ctrl+P)
4. Choose "Save as PDF" in the print dialog

## Testing

```bash
npm test
```

Tests run on [Vitest](https://vitest.dev) and live next to the code they cover as `*.test.ts` files:

- `src/lib/data.test.ts` — tracker reads and writes: adding, updating status and notes, deleting, and the rule that marking an application Applied stamps the date once
- `src/app/actions/tracker.test.ts` — server actions call the data layer and revalidate the right pages
- `scripts/tracker.test.ts` — runs the real command-line tool against a temporary data folder: adding, numbering a second role, status changes, and rejected input
- `src/lib/markdown.test.ts` — parsing names, contact lines, summaries, and salutations out of resume and cover letter Markdown

`npm run test:watch` re-runs on change, and `npm run test:coverage` prints a coverage report. Pages and React components are not unit tested.

## License

[MIT](LICENSE)
