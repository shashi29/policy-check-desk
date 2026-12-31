# Policy Check Desk

**Live site:** https://shashi29.github.io/policy-check-desk/

An open agentic website. Agents running in the visitor's browser check a case
note against a coverage policy. The page's own code, not the model, refuses a
"Met" or "Not Met" finding whose quote is not in the note.

All case notes are invented. Nothing is sent anywhere as a real decision.

## Try it

Without a key: open "Try the check yourself" and record a made-up quote.

With agents: add your own provider key under "AI model settings" and ask
"Check the open case against the policy."

## Run locally

Use `serve_site.mjs` from
[agentic-web](https://github.com/cognizant-ai-labs/agentic-web), which sends the
CORS headers, and run `node --test tests/page.test.mjs` for the rule tests.

## Licence

Apache-2.0. `runtime/` is copied unchanged from agentic-web (see
`runtime/LICENSE.txt`).
