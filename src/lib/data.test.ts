import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Application, TrackerData } from "./types";

// Mock fs/promises before importing data.ts so the module picks up mocks
vi.mock("fs/promises");

import fs from "fs/promises";
import {
  getApplications,
  getApplication,
  addApplication,
  updateApplicationStatus,
  updateApplicationNotes,
  deleteApplication,
  getCompanyDocument,
  saveCompanyDocument,
} from "./data";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeApp(overrides: Partial<Application> = {}): Application {
  return {
    id: overrides.company ?? "acme",
    company: "acme",
    displayName: "Acme Corp",
    role: "Engineer",
    status: "interested",
    dateAdded: "2026-01-01",
    dateApplied: null,
    url: "https://acme.com/jobs/1",
    notes: "",
    ...overrides,
  };
}

function makeTracker(apps: Application[] = []): TrackerData {
  return { applications: apps };
}

function mockTracker(apps: Application[] = []) {
  vi.mocked(fs.readFile).mockResolvedValue(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    JSON.stringify(makeTracker(apps)) as any
  );
  vi.mocked(fs.writeFile).mockResolvedValue(undefined);
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fs.mkdir).mockResolvedValue(undefined);
  vi.mocked(fs.rm).mockResolvedValue(undefined);
  vi.mocked(fs.writeFile).mockResolvedValue(undefined);
  vi.mocked(fs.rename).mockResolvedValue(undefined);
});

// ---------------------------------------------------------------------------
// getApplications
// ---------------------------------------------------------------------------

describe("getApplications", () => {
  it("returns all applications", async () => {
    const apps = [makeApp({ company: "acme" }), makeApp({ company: "beta" })];
    mockTracker(apps);
    const result = await getApplications();
    expect(result).toHaveLength(2);
    expect(result[0].company).toBe("acme");
  });

  it("returns empty array when no applications", async () => {
    mockTracker([]);
    const result = await getApplications();
    expect(result).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// getApplication
// ---------------------------------------------------------------------------

describe("getApplication", () => {
  it("returns the matching application by slug", async () => {
    mockTracker([makeApp({ company: "acme" }), makeApp({ company: "beta" })]);
    const result = await getApplication("beta");
    expect(result?.company).toBe("beta");
  });

  it("returns undefined for an unknown slug", async () => {
    mockTracker([makeApp({ company: "acme" })]);
    const result = await getApplication("unknown");
    expect(result).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// addApplication
// ---------------------------------------------------------------------------

describe("addApplication", () => {
  it("appends the new application to the tracker", async () => {
    mockTracker([makeApp({ company: "acme" })]);
    const newApp = makeApp({ company: "beta", displayName: "Beta Inc" });
    await addApplication(newApp);

    const saved = JSON.parse(
      vi.mocked(fs.writeFile).mock.calls[0][1] as string
    ) as TrackerData;
    expect(saved.applications).toHaveLength(2);
    expect(saved.applications[1].company).toBe("beta");
  });
});

// ---------------------------------------------------------------------------
// Application ids
// ---------------------------------------------------------------------------

describe("application ids", () => {
  function newApp(overrides: Partial<Application> = {}) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id, ...rest } = makeApp(overrides);
    return rest;
  }

  function lastSaved() {
    const calls = vi.mocked(fs.writeFile).mock.calls;
    return JSON.parse(calls[calls.length - 1][1] as string) as TrackerData;
  }

  it("uses the company slug as the id for a first application", async () => {
    mockTracker([]);
    const created = await addApplication(newApp());
    expect(created.id).toBe("acme");
    expect(lastSaved().applications[0].id).toBe("acme");
  });

  it("gives a second role at the same company its own id", async () => {
    mockTracker([makeApp({ role: "Engineer" })]);
    const created = await addApplication(newApp({ role: "Staff Engineer" }));
    expect(created.id).toBe("acme-2");
    expect(created.company).toBe("acme");
    expect(lastSaved().applications.map((a) => a.id)).toEqual([
      "acme",
      "acme-2",
    ]);
  });

  it("keeps counting for a reapplication", async () => {
    mockTracker([makeApp(), makeApp({ id: "acme-2" })]);
    const created = await addApplication(newApp());
    expect(created.id).toBe("acme-3");
  });

  it("accepts a chosen id", async () => {
    mockTracker([makeApp()]);
    const created = await addApplication({ ...newApp(), id: "acme-staff" });
    expect(created.id).toBe("acme-staff");
  });

  it("refuses a chosen id that is already in use", async () => {
    mockTracker([makeApp()]);
    await expect(
      addApplication({ ...newApp(), id: "acme" })
    ).rejects.toThrow("Application already exists: acme");
    expect(vi.mocked(fs.writeFile)).not.toHaveBeenCalled();
  });

  it("updates and deletes one of two applications at a company", async () => {
    mockTracker([makeApp(), makeApp({ id: "acme-2" })]);
    await updateApplicationStatus("acme-2", "interview");
    expect(lastSaved().applications.map((a) => a.status)).toEqual([
      "interested",
      "interview",
    ]);

    await deleteApplication("acme-2");
    expect(lastSaved().applications.map((a) => a.id)).toEqual(["acme"]);
    const rmPath = vi.mocked(fs.rm).mock.calls[0][0] as string;
    expect(rmPath.endsWith("/data/applications/acme-2")).toBe(true);
  });

  it("reads a tracker written before ids existed", async () => {
    const legacy = [newApp(), newApp({ company: "beta" })];
    vi.mocked(fs.readFile).mockResolvedValue(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      JSON.stringify({ applications: legacy }) as any
    );

    expect((await getApplications()).map((a) => a.id)).toEqual([
      "acme",
      "beta",
    ]);
    expect((await getApplication("beta"))?.company).toBe("beta");

    await updateApplicationNotes("beta", "hi");
    const saved = lastSaved().applications;
    expect(saved.map((a) => a.id)).toEqual(["acme", "beta"]);
    expect(Object.keys(saved[0])[0]).toBe("id");
    expect(saved[0]).toEqual({ id: "acme", ...legacy[0] });
  });

  it("rejects a tracker with two entries sharing an id", async () => {
    mockTracker([makeApp(), makeApp()]);
    await expect(getApplications()).rejects.toThrow(
      'application 2 has a duplicate id: "acme"'
    );
  });
});

// ---------------------------------------------------------------------------
// updateApplicationStatus
// ---------------------------------------------------------------------------

describe("updateApplicationStatus", () => {
  it("updates the status field", async () => {
    mockTracker([makeApp({ company: "acme", status: "interested" })]);
    await updateApplicationStatus("acme", "phone_screen");

    const saved = JSON.parse(
      vi.mocked(fs.writeFile).mock.calls[0][1] as string
    ) as TrackerData;
    expect(saved.applications[0].status).toBe("phone_screen");
  });

  it("sets dateApplied when transitioning to 'applied'", async () => {
    mockTracker([makeApp({ company: "acme", status: "interested", dateApplied: null })]);
    await updateApplicationStatus("acme", "applied");

    const saved = JSON.parse(
      vi.mocked(fs.writeFile).mock.calls[0][1] as string
    ) as TrackerData;
    expect(saved.applications[0].dateApplied).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("does not overwrite an existing dateApplied", async () => {
    mockTracker([makeApp({ company: "acme", status: "phone_screen", dateApplied: "2026-01-15" })]);
    await updateApplicationStatus("acme", "applied");

    const saved = JSON.parse(
      vi.mocked(fs.writeFile).mock.calls[0][1] as string
    ) as TrackerData;
    expect(saved.applications[0].dateApplied).toBe("2026-01-15");
  });

  it("does not set dateApplied for non-applied statuses", async () => {
    mockTracker([makeApp({ company: "acme", status: "interested", dateApplied: null })]);
    await updateApplicationStatus("acme", "rejected");

    const saved = JSON.parse(
      vi.mocked(fs.writeFile).mock.calls[0][1] as string
    ) as TrackerData;
    expect(saved.applications[0].dateApplied).toBeNull();
  });

  it("throws when company is not found", async () => {
    mockTracker([]);
    await expect(updateApplicationStatus("ghost", "applied")).rejects.toThrow(
      "Application not found: ghost"
    );
  });
});

// ---------------------------------------------------------------------------
// updateApplicationNotes
// ---------------------------------------------------------------------------

describe("updateApplicationNotes", () => {
  it("updates the notes field", async () => {
    mockTracker([makeApp({ company: "acme", notes: "" })]);
    await updateApplicationNotes("acme", "Great company, strong team.");

    const saved = JSON.parse(
      vi.mocked(fs.writeFile).mock.calls[0][1] as string
    ) as TrackerData;
    expect(saved.applications[0].notes).toBe("Great company, strong team.");
  });

  it("throws when company is not found", async () => {
    mockTracker([]);
    await expect(updateApplicationNotes("ghost", "notes")).rejects.toThrow(
      "Application not found: ghost"
    );
  });
});

// ---------------------------------------------------------------------------
// deleteApplication
// ---------------------------------------------------------------------------

describe("deleteApplication", () => {
  it("removes the application from the tracker", async () => {
    mockTracker([makeApp({ company: "acme" }), makeApp({ company: "beta" })]);
    await deleteApplication("acme");

    const saved = JSON.parse(
      vi.mocked(fs.writeFile).mock.calls[0][1] as string
    ) as TrackerData;
    expect(saved.applications).toHaveLength(1);
    expect(saved.applications[0].company).toBe("beta");
  });

  it("calls fs.rm on the company directory", async () => {
    mockTracker([makeApp({ company: "acme" })]);
    await deleteApplication("acme");

    expect(vi.mocked(fs.rm)).toHaveBeenCalledOnce();
    const rmPath = vi.mocked(fs.rm).mock.calls[0][0] as string;
    expect(rmPath).toContain("acme");
  });

  it("tolerates a missing company directory", async () => {
    mockTracker([makeApp({ company: "acme" })]);
    await deleteApplication("acme");
    expect(vi.mocked(fs.rm).mock.calls[0][1]).toEqual({
      recursive: true,
      force: true,
    });
  });

  it("reports a folder that could not be removed", async () => {
    mockTracker([makeApp({ company: "acme" })]);
    vi.mocked(fs.rm).mockRejectedValueOnce(
      Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" })
    );
    await expect(deleteApplication("acme")).rejects.toThrow("EACCES");
  });
});

// ---------------------------------------------------------------------------
// Reading the tracker
// ---------------------------------------------------------------------------

describe("reading the tracker", () => {
  function mockRaw(raw: string) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.mocked(fs.readFile).mockResolvedValue(raw as any);
  }

  it("says how to create a missing tracker", async () => {
    vi.mocked(fs.readFile).mockRejectedValue(
      Object.assign(new Error("ENOENT"), { code: "ENOENT" })
    );
    await expect(getApplications()).rejects.toThrow("npm run setup");
  });

  it("passes other read failures through", async () => {
    vi.mocked(fs.readFile).mockRejectedValue(
      Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" })
    );
    await expect(getApplications()).rejects.toThrow("EACCES");
  });

  it("names the file when the JSON is malformed", async () => {
    mockRaw('{"applications": [');
    await expect(getApplications()).rejects.toThrow(
      "data/tracker.json is not valid JSON"
    );
  });

  it.each(["null", "[]", "{}", '{"applications": {}}'])(
    "rejects a tracker shaped like %s",
    async (raw) => {
      mockRaw(raw);
      await expect(getApplications()).rejects.toThrow('"applications" array');
    }
  );

  it.each([
    ["status", { status: "hired" }],
    ["company", { company: "../.." }],
    ["id", { id: "../.." }],
    ["dateApplied", { dateApplied: 20260101 }],
    ["notes", { notes: null }],
  ])("names the entry and field for an invalid %s", async (field, bad) => {
    mockRaw(
      JSON.stringify({
        applications: [makeApp(), { ...makeApp({ company: "beta" }), ...bad }],
      })
    );
    await expect(getApplications()).rejects.toThrow(
      `application 2 has an invalid ${field}`
    );
  });

  it("keeps fields it does not know about", async () => {
    mockRaw(JSON.stringify({ applications: [{ ...makeApp(), extra: 1 }] }));
    await updateApplicationNotes("acme", "hi");
    const saved = JSON.parse(
      vi.mocked(fs.writeFile).mock.calls[0][1] as string
    );
    expect(saved.applications[0].extra).toBe(1);
  });

  it("refuses to write through a tracker it cannot read", async () => {
    mockRaw("not json");
    await expect(updateApplicationNotes("acme", "hi")).rejects.toThrow(
      "not valid JSON"
    );
    expect(vi.mocked(fs.writeFile)).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Writing the tracker
// ---------------------------------------------------------------------------

describe("writing the tracker", () => {
  it("writes a temporary file and renames it into place", async () => {
    mockTracker([makeApp()]);
    await updateApplicationNotes("acme", "hi");

    const tmpPath = vi.mocked(fs.writeFile).mock.calls[0][0] as string;
    expect(tmpPath).toMatch(/tracker\.json\.\d+\.tmp$/);
    const [from, to] = vi.mocked(fs.rename).mock.calls[0] as [string, string];
    expect(from).toBe(tmpPath);
    expect(to.endsWith("/data/tracker.json")).toBe(true);
  });

  it("leaves the tracker alone when the write fails", async () => {
    mockTracker([makeApp()]);
    vi.mocked(fs.writeFile).mockRejectedValueOnce(new Error("ENOSPC"));
    await expect(updateApplicationNotes("acme", "hi")).rejects.toThrow("ENOSPC");
    expect(vi.mocked(fs.rename)).not.toHaveBeenCalled();
  });

  it("keeps both of two overlapping updates", async () => {
    let disk = JSON.stringify(makeTracker([makeApp()]));
    let pending = "";
    vi.mocked(fs.readFile).mockImplementation(async () => {
      const snapshot = disk;
      await new Promise((resolve) => setTimeout(resolve, 5));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return snapshot as any;
    });
    vi.mocked(fs.writeFile).mockImplementation(async (_path, content) => {
      pending = content as string;
    });
    vi.mocked(fs.rename).mockImplementation(async () => {
      disk = pending;
    });

    await Promise.all([
      updateApplicationStatus("acme", "interview"),
      updateApplicationNotes("acme", "Spoke with the recruiter."),
    ]);

    const saved = (JSON.parse(disk) as TrackerData).applications[0];
    expect(saved.status).toBe("interview");
    expect(saved.notes).toBe("Spoke with the recruiter.");
  });

  it("keeps working after a failed update", async () => {
    mockTracker([makeApp()]);
    await expect(updateApplicationNotes("ghost", "x")).rejects.toThrow(
      "Application not found"
    );
    await expect(updateApplicationNotes("acme", "y")).resolves.toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Input validation
// ---------------------------------------------------------------------------

describe("input validation", () => {
  it("rejects a status that is not in the list", async () => {
    mockTracker([makeApp()]);
    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      updateApplicationStatus("acme", "hired" as any)
    ).rejects.toThrow('Invalid status: "hired"');
    expect(vi.mocked(fs.writeFile)).not.toHaveBeenCalled();
  });

  it("rejects notes that are not text", async () => {
    mockTracker([makeApp()]);
    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      updateApplicationNotes("acme", { a: 1 } as any)
    ).rejects.toThrow("Notes must be text");
    expect(vi.mocked(fs.writeFile)).not.toHaveBeenCalled();
  });

  it("rejects a malformed new application", async () => {
    mockTracker([]);
    await expect(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      addApplication(makeApp({ status: "hired" as any }))
    ).rejects.toThrow("Application has an invalid status");
    expect(vi.mocked(fs.writeFile)).not.toHaveBeenCalled();
  });
});

describe("deleteApplication safety", () => {
  const unsafe = ["../..", "../../..", "..", ".", "", "/etc", "acme/../..", "a\\b", "Acme", "acme "];

  it.each(unsafe)("rejects the slug %j without touching disk", async (slug) => {
    mockTracker([makeApp({ company: "acme" })]);
    await expect(deleteApplication(slug)).rejects.toThrow("Invalid application id");
    expect(vi.mocked(fs.rm)).not.toHaveBeenCalled();
    expect(vi.mocked(fs.writeFile)).not.toHaveBeenCalled();
  });

  it("rejects a non-string slug", async () => {
    mockTracker([makeApp({ company: "acme" })]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await expect(deleteApplication(["acme"] as any)).rejects.toThrow(
      "Invalid application id"
    );
    expect(vi.mocked(fs.rm)).not.toHaveBeenCalled();
  });

  it("deletes nothing when the application is not in the tracker", async () => {
    mockTracker([makeApp({ company: "acme" })]);
    await expect(deleteApplication("templates")).rejects.toThrow(
      "Application not found: templates"
    );
    expect(vi.mocked(fs.rm)).not.toHaveBeenCalled();
    expect(vi.mocked(fs.writeFile)).not.toHaveBeenCalled();
  });

  it("removes only the folder inside data/applications", async () => {
    mockTracker([makeApp({ company: "acme" })]);
    await deleteApplication("acme");
    const rmPath = vi.mocked(fs.rm).mock.calls[0][0] as string;
    expect(rmPath.endsWith("/data/applications/acme")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// getCompanyDocument
// ---------------------------------------------------------------------------

describe("getCompanyDocument", () => {
  it("returns file content when the file exists", async () => {
    vi.mocked(fs.readFile).mockResolvedValueOnce(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      "# Resume content" as any
    );
    const result = await getCompanyDocument("acme", "resume");
    expect(result).toBe("# Resume content");
  });

  it("returns null when the file does not exist (ENOENT)", async () => {
    vi.mocked(fs.readFile).mockRejectedValueOnce(
      Object.assign(new Error("ENOENT"), { code: "ENOENT" })
    );
    const result = await getCompanyDocument("acme", "resume");
    expect(result).toBeNull();
  });

  it("reports a document it could not read", async () => {
    vi.mocked(fs.readFile).mockRejectedValueOnce(
      Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" })
    );
    await expect(getCompanyDocument("acme", "resume")).rejects.toThrow("EACCES");
  });

  it("returns null for an unsafe slug without reading disk", async () => {
    const result = await getCompanyDocument("../templates", "resume");
    expect(result).toBeNull();
    expect(vi.mocked(fs.readFile)).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// saveCompanyDocument
// ---------------------------------------------------------------------------

describe("saveCompanyDocument", () => {
  it("creates the company directory and writes the file", async () => {
    await saveCompanyDocument("acme", "cover-letter", "Dear Hiring Manager,");

    expect(vi.mocked(fs.mkdir)).toHaveBeenCalledOnce();
    const mkdirPath = vi.mocked(fs.mkdir).mock.calls[0][0] as string;
    expect(mkdirPath).toContain("acme");

    expect(vi.mocked(fs.writeFile)).toHaveBeenCalledOnce();
    const [writePath, content] = vi.mocked(fs.writeFile).mock.calls[0] as [string, string];
    expect(writePath).toContain("cover-letter.md");
    expect(content).toBe("Dear Hiring Manager,");
  });

  it("rejects an unsafe slug without writing", async () => {
    await expect(
      saveCompanyDocument("../templates", "resume", "x")
    ).rejects.toThrow("Invalid application id");
    expect(vi.mocked(fs.mkdir)).not.toHaveBeenCalled();
    expect(vi.mocked(fs.writeFile)).not.toHaveBeenCalled();
  });
});
