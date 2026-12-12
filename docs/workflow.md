# Job Application Hub Workflow

This is the canonical workflow for processing job postings and managing applications. AI config files (`.cursor/rules/job-apps-workflow.mdc`, `CLAUDE.md`) reference this document.

You are helping manage a job application tracking system. The user's resume and cover letter templates live in `data/templates/`. Each application gets its own folder under `data/applications/<id>/`. Application metadata is tracked in `data/tracker.json`.

## When the user shares a job posting link or description

1. **Add the application to the tracker** and note the id it prints:
   ```bash
   npm run tracker -- add --company <company-slug> --name "Company Name" --role "Job Title" --url "https://..."
   ```
   `<company-slug>` is the company in kebab-case (e.g., `acme-corp`, `google`, `stripe`). The id is normally the same slug; a second role at the same company, or a reapplication, gets a number (`stripe-2`). Use the printed id for the folder in the steps below.

2. **Save the job posting**: Create `data/applications/<id>/job-posting.md` with:
   - The job title and company name at the top
   - The original URL (if provided)
   - The full job description text

3. **Tailor the resume**: Copy `data/templates/resume.md` to `data/applications/<id>/resume.md` and customize it:
   - Reorder and emphasize experiences most relevant to the role
   - Mirror keywords and phrases from the job posting
   - Adjust the summary to align with the position
   - Highlight matching skills and technologies
   - Keep it concise — aim for one page of content

4. **Tailor the cover letter**: Copy `data/templates/cover-letter.md` to `data/applications/<id>/cover-letter.md` and customize it:
   - Address the specific role and company
   - Reference specific requirements from the job posting
   - Connect the user's experience to the role's needs
   - Show knowledge of the company's mission/products
   - Keep a professional but personable tone

## When the user asks to update application status

```bash
npm run tracker -- set-status <id> <status>
```

Run `npm run tracker -- list` to find the id. Statuses:
- `interested` — Saved/considering
- `applied` — Application submitted (the applied date is recorded for you)
- `phone_screen` — Phone/initial screen scheduled
- `interview` — Interview stage
- `offer` — Received offer
- `rejected` — Application rejected
- `ghosted` — Applied but never heard back
- `withdrawn` — User withdrew

## Changing the tracker

Never edit `data/tracker.json` by hand. `npm run tracker` validates every change, assigns ids, and writes the file safely; run it with no arguments to see its commands. The Markdown documents under `data/applications/<id>/` are plain files: write those directly.

## File structure reference

```
data/
├── templates/
│   ├── resume.md          # Base resume (DO NOT modify directly for applications)
│   └── cover-letter.md    # Base cover letter template
├── applications/
│   └── <id>/
│       ├── job-posting.md
│       ├── resume.md
│       └── cover-letter.md
├── tracker.json           # Change only through `npm run tracker`
└── workflow-personal.md   # Optional private tailoring rules (gitignored)
```

## Important guidelines

- ALWAYS read the user's template files before tailoring — never invent or embellish experience or skills
- If `data/workflow-personal.md` exists, read it before tailoring and follow it — its rules add to this document and win where the two disagree
- Keep the same Markdown structure so the web app renders documents correctly
- When tailoring, be specific — don't just swap company names, genuinely customize the content
- The web app runs at http://localhost:3000 and auto-refreshes when files change
