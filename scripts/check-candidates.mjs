// Candidate check for #25. One plain call and one structured-output call per candidate model, through
// AI Gateway on the capped ci-candidates key, each pinned to the hosts the plan allows. It proves the key
// and the routes work before the admission run spends anything real. Never prints the key.
// Usage: CI_CANDIDATES_GATEWAY_KEY=... node scripts/check-candidates.mjs
import { createGateway } from "@ai-sdk/gateway";
import { generateText, jsonSchema, Output } from "ai";

const CANDIDATES = [
  // Vertex is Google's zero-data-retention host for Gemini.
  { id: "google/gemini-3.8-flash", hosts: ["vertex"], effort: "low" },
  // Open weights, served by several zero-data-retention hosts.
  { id: "openai/gpt-oss-120b", hosts: ["groq", "fireworks", "bedrock", "baseten"], effort: "low" },
];

const Card = jsonSchema({
  type: "object",
  properties: { headline: { type: "string" }, priority: { type: "string", enum: ["high", "medium", "low"] } },
  required: ["headline", "priority"],
  additionalProperties: false,
});

// Key hygiene by length and shape only, since double pastes have happened.
const raw = process.env.CI_CANDIDATES_GATEWAY_KEY;
const key = raw
  ? { present: true, length: raw.length, whitespace: /\s/.test(raw), repeated: raw.length % 2 === 0 && raw.slice(0, raw.length / 2) === raw.slice(raw.length / 2) }
  : { present: false };
console.log(JSON.stringify({ key }));
if (!raw) {
  console.error("CI_CANDIDATES_GATEWAY_KEY is not set");
  process.exit(1);
}

const gw = createGateway({ apiKey: raw.trim() });

// Which host served the call, whose credentials paid, and the billed cost, from the gateway's own metadata.
function routing(meta) {
  const g = meta?.gateway ?? {};
  const last = g.routing?.modelAttempts?.at(-1)?.providerAttempts?.at(-1) ?? {};
  return { host: last.provider ?? g.routing?.finalProvider, credential: last.credentialType, costUsd: g.marketCost ?? g.cost };
}

let failures = 0;
for (const m of CANDIDATES) {
  const row = { model: m.id, hosts: m.hosts.join(",") };
  const providerOptions = { gateway: { order: m.hosts, only: m.hosts } };
  try {
    const r = await generateText({ model: gw(m.id), reasoning: m.effort, providerOptions, maxOutputTokens: 200, prompt: "Reply with the single word OK." });
    Object.assign(row, { plain: r.text.trim().slice(0, 20) || "empty", ...routing(r.providerMetadata), out: r.usage.outputTokens });
  } catch (e) {
    failures++;
    Object.assign(row, { plain: "fail", error: String(e?.responseBody ?? e?.message).slice(0, 300) });
  }
  try {
    const r = await generateText({
      model: gw(m.id),
      reasoning: m.effort,
      providerOptions,
      maxOutputTokens: 400,
      output: Output.object({ schema: Card }),
      prompt: "Make a tiny brief card about a dentist appointment moved to Thursday.",
    });
    Object.assign(row, { structured: r.output?.headline ? "ok" : "empty", structuredCostUsd: routing(r.providerMetadata).costUsd });
  } catch (e) {
    failures++;
    Object.assign(row, { structured: "fail", structuredError: String(e?.responseBody ?? e?.message).slice(0, 300) });
  }
  console.log(JSON.stringify(row));
}

if (failures) {
  console.error(`${failures} candidate check(s) failed`);
  process.exit(1);
}
