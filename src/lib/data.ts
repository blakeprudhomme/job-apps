import fs from "fs/promises";
import path from "path";
import { ALL_STATUSES } from "./types.ts";
import type {
  Application,
  ApplicationStatus,
  NewApplication,
  TrackerData,
} from "./types.ts";

const DATA_DIR = path.join(process.cwd(), "data");
const TRACKER_PATH = path.join(DATA_DIR, "tracker.json");
const TEMPLATES_DIR = path.join(DATA_DIR, "templates");
const APPLICATIONS_DIR = path.join(DATA_DIR, "applications");

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

function applicationDir(id: string): string {
  if (typeof id !== "string" || !SLUG_PATTERN.test(id)) {
    throw new Error(`Invalid application id: ${JSON.stringify(id)}`);
  }
  return path.join(APPLICATIONS_DIR, id);
}

function isNotFound(err: unknown): boolean {
  return (err as NodeJS.ErrnoException | null)?.code === "ENOENT";
}

function assertStatus(status: unknown): asserts status is ApplicationStatus {
  if (!ALL_STATUSES.includes(status as ApplicationStatus)) {
    throw new Error(`Invalid status: ${JSON.stringify(status)}`);
  }
}

function assertApplication(
  value: unknown,
  label: string
): asserts value is Application {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${label} is not an object`);
  }
  const app = value as Record<string, unknown>;
  const fail = (field: string) =>
    new Error(`${label} has an invalid ${field}: ${JSON.stringify(app[field])}`);

  for (const field of ["id", "company"]) {
    const slug = app[field];
    if (typeof slug !== "string" || !SLUG_PATTERN.test(slug)) throw fail(field);
  }
  for (const field of ["displayName", "role", "dateAdded", "url", "notes"]) {
    if (typeof app[field] !== "string") throw fail(field);
  }
  if (app.dateApplied !== null && typeof app.dateApplied !== "string") {
    throw fail("dateApplied");
  }
  if (!ALL_STATUSES.includes(app.status as ApplicationStatus)) {
    throw fail("status");
  }
}

// --- Tracker CRUD ---

export async function getTracker(): Promise<TrackerData> {
  let raw: string;
  try {
    raw = await fs.readFile(TRACKER_PATH, "utf-8");
  } catch (err) {
    if (isNotFound(err)) {
      throw new Error(
        "data/tracker.json not found. Run `npm run setup` to create it."
      );
    }
    throw err;
  }

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `data/tracker.json is not valid JSON: ${(err as Error).message}`
    );
  }

  const applications = (data as { applications?: unknown } | null)
    ?.applications;
  if (!Array.isArray(applications)) {
    throw new Error('data/tracker.json must contain an "applications" array');
  }
  const ids = new Set<string>();
  applications.forEach((entry, i) => {
    const label = `data/tracker.json application ${i + 1}`;
    // Trackers written before ids existed used the company slug as the key.
    const app =
      typeof entry === "object" && entry !== null && !("id" in entry)
        ? { id: entry.company, ...entry }
        : entry;
    assertApplication(app, label);
    if (ids.has(app.id)) {
      throw new Error(`${label} has a duplicate id: "${app.id}"`);
    }
    ids.add(app.id);
    applications[i] = app;
  });
  return data as TrackerData;
}

export async function saveTracker(data: TrackerData): Promise<void> {
  const tmpPath = `${TRACKER_PATH}.${process.pid}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(data, null, 2) + "\n");
  await fs.rename(tmpPath, TRACKER_PATH);
}

let writeQueue: Promise<void> = Promise.resolve();

function updateTracker(change: (tracker: TrackerData) => void): Promise<void> {
  const result = writeQueue.then(async () => {
    const tracker = await getTracker();
    change(tracker);
    await saveTracker(tracker);
  });
  writeQueue = result.catch(() => {});
  return result;
}

export async function getApplications(): Promise<Application[]> {
  const tracker = await getTracker();
  return tracker.applications;
}

export async function getApplication(
  id: string
): Promise<Application | undefined> {
  const tracker = await getTracker();
  return tracker.applications.find((a) => a.id === id);
}

export async function addApplication(
  app: NewApplication
): Promise<Application> {
  const created = { ...app, id: app.id ?? app.company };
  assertApplication(created, "Application");
  await updateTracker((tracker) => {
    const taken = new Set(tracker.applications.map((a) => a.id));
    if (app.id === undefined) {
      for (let n = 2; taken.has(created.id); n++) {
        created.id = `${app.company}-${n}`;
      }
    } else if (taken.has(created.id)) {
      throw new Error(`Application already exists: ${created.id}`);
    }
    tracker.applications.push(created);
  });
  return created;
}

export async function updateApplicationStatus(
  id: string,
  status: ApplicationStatus
): Promise<void> {
  assertStatus(status);
  await updateTracker((tracker) => {
    const app = tracker.applications.find((a) => a.id === id);
    if (!app) throw new Error(`Application not found: ${id}`);
    app.status = status;
    if (status === "applied" && !app.dateApplied) {
      app.dateApplied = new Date().toISOString().split("T")[0];
    }
  });
}

export async function updateApplicationNotes(
  id: string,
  notes: string
): Promise<void> {
  if (typeof notes !== "string") throw new Error("Notes must be text");
  await updateTracker((tracker) => {
    const app = tracker.applications.find((a) => a.id === id);
    if (!app) throw new Error(`Application not found: ${id}`);
    app.notes = notes;
  });
}

export async function deleteApplication(id: string): Promise<void> {
  const dir = applicationDir(id);
  await updateTracker((tracker) => {
    if (!tracker.applications.some((a) => a.id === id)) {
      throw new Error(`Application not found: ${id}`);
    }
    tracker.applications = tracker.applications.filter((a) => a.id !== id);
  });
  await fs.rm(dir, { recursive: true, force: true });
}

// --- Markdown file I/O ---

export async function getTemplateResume(): Promise<string> {
  return fs.readFile(path.join(TEMPLATES_DIR, "resume.md"), "utf-8");
}

export async function getTemplateCoverLetter(): Promise<string> {
  return fs.readFile(path.join(TEMPLATES_DIR, "cover-letter.md"), "utf-8");
}

export async function getCompanyDocument(
  id: string,
  doc: "resume" | "cover-letter" | "job-posting"
): Promise<string | null> {
  if (!SLUG_PATTERN.test(id)) return null;
  try {
    return await fs.readFile(
      path.join(APPLICATIONS_DIR, id, `${doc}.md`),
      "utf-8"
    );
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

export async function saveCompanyDocument(
  id: string,
  doc: "resume" | "cover-letter" | "job-posting",
  content: string
): Promise<void> {
  const dir = applicationDir(id);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, `${doc}.md`), content);
}

export async function getCompanyDocuments(id: string): Promise<{
  jobPosting: string | null;
  resume: string | null;
  coverLetter: string | null;
}> {
  const [jobPosting, resume, coverLetter] = await Promise.all([
    getCompanyDocument(id, "job-posting"),
    getCompanyDocument(id, "resume"),
    getCompanyDocument(id, "cover-letter"),
  ]);
  return { jobPosting, resume, coverLetter };
}
