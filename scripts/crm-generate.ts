// Builds the conference room's fictional CRM from persona/team-sync/crm/params.json and the planted note, and writes
// persona/team-sync/crm/seed.json. Same inputs, same bytes. Usage: pnpm crm:generate [--check]
// With --check it writes nothing and fails if the committed seed differs from a fresh build.
import fs from "node:fs";
import { generateCrm } from "../lib/room/crm";

const DIR = "persona/team-sync/crm";
const params = JSON.parse(fs.readFileSync(`${DIR}/params.json`, "utf8"));
const planted = JSON.parse(fs.readFileSync(`${DIR}/notes/planted.json`, "utf8"));
const out = JSON.stringify(generateCrm(params, planted), null, 1) + "\n";
const file = `${DIR}/seed.json`;

if (process.argv.includes("--check")) {
  const same = fs.existsSync(file) && fs.readFileSync(file, "utf8") === out;
  console.log(same ? "CRM seed matches params.json and the seed." : `${file} is stale. Run pnpm crm:generate.`);
  process.exit(same ? 0 : 1);
}
fs.writeFileSync(file, out);
const crm = JSON.parse(out);
console.log(`Wrote ${file}: ${crm.companies.length} companies, ${crm.contacts.length} contacts, ${crm.deals.length} deals, ${crm.engagements.length} engagements, as of ${crm.asOf.slice(0, 10)}.`);
