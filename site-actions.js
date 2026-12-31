// The page functions the agents may call. agent-manifest.json loads this module.
import { App } from "./page.js";

const noArguments = { type: "object", properties: {}, additionalProperties: false };

// Anything done through these actions is logged on the page as the agents' doing.
const byAgent = (work) => App.page.as("Agent", work);

export function registerActions(actions) {
  actions.register({
    name: "get_desk",
    description: "Read the policy and its criteria, the list of cases, the open case note, the recorded findings and the current version. Call it before answering about a case.",
    effect: "read",
    inputSchema: noArguments,
    execute: () => App.page.getState(),
  });
  actions.register({
    name: "open_case",
    description: "Open another case on the page. This clears the recorded findings. Returns the new state.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["caseId"],
      properties: { caseId: { type: "string", enum: App.page.caseIds(), description: "Case id from website_get_desk." } },
    },
    execute: (args) => byAgent(() => App.page.openCase(args.caseId)),
  });
  actions.register({
    name: "check_quotes",
    description: "Check by exact text match whether each quote is in the open note. Changes nothing.",
    effect: "read",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["quotes"],
      properties: {
        quotes: { type: "array", minItems: 1, maxItems: 12, items: { type: "string", maxLength: 400 }, description: "Words copied from the note." },
      },
    },
    execute: (args) => byAgent(() => App.page.checkQuotes(args.quotes)),
  });
  actions.register({
    name: "record_findings",
    description: "Record findings for the open case on the page. Met and Not Met need a quote copied exactly from the note; page code refuses any other. All findings are recorded or none.",
    effect: "write",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["findings"],
      properties: {
        findings: {
          type: "array",
          minItems: 1,
          maxItems: 3,
          items: {
            type: "object",
            additionalProperties: false,
            required: ["criterion", "status"],
            properties: {
              criterion: { type: "string", enum: ["C1", "C2", "C3"] },
              status: { type: "string", enum: ["Met", "Not Met", "Uncertain"] },
              quote: { type: "string", maxLength: 400, description: "Exact words from the note; empty for Uncertain." },
            },
          },
        },
      },
    },
    execute: (args) => byAgent(() => App.page.recordFindings(args.findings)),
  });
  actions.register({
    name: "send_recommendation",
    description: "Send the recommendation for the open case (simulated). Needs a finding for all three criteria. The browser asks the visitor to confirm. First call website_get_desk for the current version.",
    effect: "irreversible",
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["recommendation", "expectedVersion"],
      properties: {
        recommendation: { type: "string", enum: ["approve", "pend_for_review"] },
        expectedVersion: { type: "integer", minimum: 0, description: "Latest version from website_get_desk." },
      },
    },
    execute: (args) => byAgent(() => App.page.sendRecommendation(args)),
  });
}
