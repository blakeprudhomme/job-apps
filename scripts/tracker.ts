import { parseArgs } from "node:util";
import {
  addApplication,
  getApplications,
  updateApplicationStatus,
} from "../src/lib/data.ts";
import { ALL_STATUSES } from "../src/lib/types.ts";
import type { ApplicationStatus } from "../src/lib/types.ts";

const USAGE = `Usage: npm run tracker -- <command>

  list [--json]
      Show every application: id, status, company, role.

  add --company <slug> --name <display name> --role <title>
      [--url <posting url>] [--notes <text>] [--id <id>]
      Add an application with status "interested" and print its id.
      The id is the company slug, numbered if that company already has one.

  set-status <id> <status>
      Change an application's status. "applied" also records today's date.

Statuses: ${ALL_STATUSES.join(", ")}`;

async function list(args: string[]) {
  const { values } = parseArgs({ args, options: { json: { type: "boolean" } } });
  const applications = await getApplications();
  if (values.json) {
    console.log(JSON.stringify(applications, null, 2));
    return;
  }
  for (const app of applications) {
    console.log(
      [app.id, app.status, app.displayName, app.role].join("\t")
    );
  }
}

async function add(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      company: { type: "string" },
      name: { type: "string" },
      role: { type: "string" },
      url: { type: "string" },
      notes: { type: "string" },
      id: { type: "string" },
    },
  });
  const { company, name, role } = values;
  if (!company || !name || !role) {
    throw new Error("add needs --company, --name and --role");
  }
  const created = await addApplication({
    id: values.id,
    company,
    displayName: name,
    role,
    status: "interested",
    dateAdded: new Date().toISOString().split("T")[0],
    dateApplied: null,
    url: values.url ?? "",
    notes: values.notes ?? "",
  });
  console.log(`Added ${created.id}`);
  console.log(`Write its documents to data/applications/${created.id}/`);
}

async function setStatus(args: string[]) {
  const { positionals } = parseArgs({ args, allowPositionals: true });
  const [id, status] = positionals;
  if (!id || !status) throw new Error("set-status needs <id> and <status>");
  await updateApplicationStatus(id, status as ApplicationStatus);
  console.log(`${id} is now ${status}`);
}

const commands: Record<string, (args: string[]) => Promise<void>> = {
  list,
  add,
  "set-status": setStatus,
};

const [name, ...args] = process.argv.slice(2);
const command = commands[name];

if (!command) {
  console.error(USAGE);
  process.exitCode = name === undefined || name === "help" ? 0 : 1;
} else {
  command(args).catch((err: Error) => {
    console.error(`Error: ${err.message}`);
    process.exitCode = 1;
  });
}
