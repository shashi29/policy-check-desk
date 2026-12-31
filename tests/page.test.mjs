import { test } from "node:test";
import assert from "node:assert/strict";
import { App } from "../page.js";

const desk = () => new App.page.constructor();
const met = (criterion, quote) => ({ criterion, status: "Met", quote });
const ALL_MET = [
  met("C1", "BMI 43.3"),
  met("C2", "Type 2 diabetes diagnosed four years ago"),
  met("C3", "supervised diet and exercise program in 2025 and regained the weight"),
];

test("a made-up quote is refused and nothing is recorded", () => {
  const page = desk();
  const result = page.recordFindings([ALL_MET[0], met("C2", "severe coronary artery disease")]);
  assert.equal(result.ok, false);
  assert.ok(page.getState().findings.every((item) => item.status === "not recorded"));
  assert.equal(page.blocked.length, 1);
});

test("Met needs a quote, and a tiny fragment does not count", () => {
  assert.equal(desk().recordFindings([met("C1", "")]).ok, false);
  assert.equal(desk().recordFindings([met("C1", "BMI")]).ok, false);
});

test("Uncertain may have an empty quote", () => {
  assert.equal(desk().recordFindings([{ criterion: "C3", status: "Uncertain" }]).ok, true);
});

test("approval needs all three criteria to be Met", () => {
  const page = desk();
  page.recordFindings(ALL_MET.slice(0, 2));
  const early = page.sendRecommendation({ recommendation: "approve", expectedVersion: page.version });
  assert.equal(early.ok, false);
  page.recordFindings([{ criterion: "C3", status: "Uncertain" }]);
  assert.equal(page.sendRecommendation({ recommendation: "approve", expectedVersion: page.version }).ok, false);
  assert.equal(page.sendRecommendation({ recommendation: "pend_for_review", expectedVersion: page.version }).ok, true);
});

test("a complete case can be approved once; a stale version and denial are refused", () => {
  const page = desk();
  page.recordFindings(ALL_MET);
  const version = page.version;
  assert.equal(page.sendRecommendation({ recommendation: "deny", expectedVersion: version }).ok, false);
  assert.equal(page.sendRecommendation({ recommendation: "approve", expectedVersion: version - 1 }).ok, false);
  assert.equal(page.sendRecommendation({ recommendation: "approve", expectedVersion: version }).ok, true);
  assert.equal(page.sent.length, 1);
});

test("opening another case clears the findings", () => {
  const page = desk();
  page.recordFindings(ALL_MET);
  page.openCase("case-102");
  assert.ok(page.getState().findings.every((item) => item.status === "not recorded"));
  assert.equal(page.recordFindings([ALL_MET[0]]).ok, false);
});
