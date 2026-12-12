import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const SCRIPT = path.join(import.meta.dirname, "tracker.ts");

let cwd: string;

function tracker(...args: string[]) {
  return run(process.execPath, [SCRIPT, ...args], { cwd });
}

async function readTracker() {
  const raw = await fs.readFile(path.join(cwd, "data/tracker.json"), "utf-8");
  return JSON.parse(raw).applications;
}

const ACME = ["--company", "acme", "--name", "Acme Corp", "--role", "Engineer"];

beforeEach(async () => {
  cwd = await fs.mkdtemp(path.join(os.tmpdir(), "tracker-cli-"));
  await fs.mkdir(path.join(cwd, "data"));
  await fs.writeFile(
    path.join(cwd, "data/tracker.json"),
    JSON.stringify({ applications: [] })
  );
});

afterEach(async () => {
  await fs.rm(cwd, { recursive: true, force: true });
});

describe("tracker add", () => {
  it("adds an application and prints its id", async () => {
    const { stdout } = await tracker(
      "add",
      ...ACME,
      "--url",
      "https://acme.com/jobs/1"
    );
    expect(stdout).toContain("Added acme\n");
    expect(stdout).toContain("data/applications/acme/");

    const [app] = await readTracker();
    expect(app).toEqual({
      id: "acme",
      company: "acme",
      displayName: "Acme Corp",
      role: "Engineer",
      status: "interested",
      dateAdded: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      dateApplied: null,
      url: "https://acme.com/jobs/1",
      notes: "",
    });
  });

  it("numbers a second application at the same company", async () => {
    await tracker("add", ...ACME);
    const { stdout } = await tracker("add", ...ACME);
    expect(stdout).toContain("Added acme-2\n");
    expect((await readTracker()).map((a: { id: string }) => a.id)).toEqual([
      "acme",
      "acme-2",
    ]);
  });

  it("rejects an unsafe company slug and writes nothing", async () => {
    await expect(
      tracker("add", "--company", "../..", "--name", "X", "--role", "Y")
    ).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining("invalid id"),
    });
    expect(await readTracker()).toEqual([]);
  });

  it("says which options are required", async () => {
    await expect(tracker("add", "--company", "acme")).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining("add needs --company, --name and --role"),
    });
  });
});

describe("tracker set-status", () => {
  it("changes the status and stamps the applied date", async () => {
    await tracker("add", ...ACME);
    const { stdout } = await tracker("set-status", "acme", "applied");
    expect(stdout).toContain("acme is now applied");

    const [app] = await readTracker();
    expect(app.status).toBe("applied");
    expect(app.dateApplied).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("rejects a status that is not in the list", async () => {
    await tracker("add", ...ACME);
    await expect(tracker("set-status", "acme", "hired")).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining('Invalid status: "hired"'),
    });
    expect((await readTracker())[0].status).toBe("interested");
  });

  it("rejects an id that does not exist", async () => {
    await expect(
      tracker("set-status", "ghost", "applied")
    ).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining("Application not found: ghost"),
    });
  });
});

describe("tracker list", () => {
  it("prints one line per application", async () => {
    await tracker("add", ...ACME);
    const { stdout } = await tracker("list");
    expect(stdout).toBe("acme\tinterested\tAcme Corp\tEngineer\n");
  });

  it("prints the full records as JSON", async () => {
    await tracker("add", ...ACME);
    const { stdout } = await tracker("list", "--json");
    expect(JSON.parse(stdout)).toEqual(await readTracker());
  });

  it("explains a missing tracker", async () => {
    await fs.rm(path.join(cwd, "data/tracker.json"));
    await expect(tracker("list")).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining("npm run setup"),
    });
  });
});

describe("tracker usage", () => {
  it("prints usage for an unknown command and fails", async () => {
    await expect(tracker("bogus")).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining("Usage: npm run tracker"),
    });
  });
});
