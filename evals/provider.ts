// promptfoo provider: writes the brief for one case's day with one pinned model, through our engine.
// The output carries the brief and the model, so the assertions know which vendor's judge to use.
import { runBrief } from "../lib/engine/brief";
import type { Effort } from "../lib/engine/contracts";
import { RunFailed } from "../lib/engine/run";
import { loadDay, openBefore } from "./lib";

type Ctx = { vars: Record<string, string> };

export default class BriefProvider {
  private model: string;
  private effort?: Effort;
  private maxOutput?: number;
  // effort and max_output set a candidate's own settings, where the brief's would cut its output off.
  constructor(options: { id?: string; config?: { model?: string; effort?: Effort; max_output?: number } } = {}) {
    this.model = options.config?.model ?? "claude-sonnet-5-5";
    this.effort = options.config?.effort;
    this.maxOutput = options.config?.max_output;
  }
  id() {
    return `corner-office:${this.model}`;
  }
  async callApi(_prompt: string, context: Ctx) {
    const caseId = context.vars.case_id!;
    try {
      const { output, receipt } = await runBrief(loadDay(caseId), { client: "ci", runKind: "precomputed", model: this.model, effort: this.effort, maxOutput: this.maxOutput, openBefore: openBefore(caseId) });
      return {
        output: JSON.stringify({ model: this.model, brief: output }),
        cost: receipt.costMicroUsd / 1e6,
        tokenUsage: { prompt: receipt.usage.input, completion: receipt.usage.output, total: receipt.usage.input + receipt.usage.output },
        metadata: { traceId: receipt.traceId, latencyMs: receipt.latencyMs.total },
      };
    } catch (e) {
      const why = e instanceof RunFailed ? e.message : String(e);
      return { error: `${caseId} on ${this.model}: ${why}` };
    }
  }
}

