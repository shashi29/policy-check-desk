// The policy check desk. Every rule that matters lives here, in plain code, so the
// page's own buttons and the agents follow the same ones.

const CRITERIA = [
  { id: "C1", text: "Body-mass index of 35 or more. If no index is stated, it may be worked out from height and weight." },
  { id: "C2", text: "At least one co-morbidity related to obesity." },
  { id: "C3", text: "Medical treatment for obesity has been tried before and was unsuccessful." },
];

const POLICY = {
  title: "Bariatric surgery coverage (Medicare NCD 100.1, summarised for this demo)",
  source: "https://www.cms.gov/medicare-coverage-database/view/ncd.aspx?ncdid=57",
  note: "All three criteria are required. The official text is authoritative.",
  criteria: CRITERIA,
};

// Invented notes. No real patient is described.
const CASES = [
  {
    id: "case-101",
    label: "Case 101: referral for gastric bypass",
    note: "Referral for gastric bypass. Height 5 ft 6 in, weight 268 lb, BMI 43.3. " +
      "Type 2 diabetes diagnosed four years ago, on metformin. Obstructive sleep apnea, uses CPAP nightly. " +
      "Completed a twelve month supervised diet and exercise program in 2025 and regained the weight lost. " +
      "Also tried orlistat for six months without lasting benefit.",
  },
  {
    id: "case-102",
    label: "Case 102: first visit about surgery",
    note: "First visit to discuss weight loss surgery. BMI 41. Hypertension, on lisinopril. " +
      "Says she is interested in a supervised diet program but has not started one. " +
      "No previous medical treatment for obesity is recorded.",
  },
  {
    id: "case-103",
    label: "Case 103: no co-morbidity found",
    note: "Seen for surgical weight loss consult. Height 70 in, weight 265 lb. " +
      "Denies diabetes, denies hypertension, sleep study negative for apnea. Lipid panel normal. " +
      "Has followed two commercial diet programs and a physician supervised program, each followed by regain.",
  },
  {
    id: "case-104",
    label: "Case 104: thin documentation",
    note: "Patient asks about a sleeve gastrectomy. Reports being heavy for many years. " +
      "Knee pain when climbing stairs. Has dieted on and off.",
  },
];

const STATUSES = ["Met", "Not Met", "Uncertain"];
const RECOMMENDATIONS = ["approve", "pend_for_review"];

const squash = (text) => String(text).replace(/\s+/g, " ").trim().toLowerCase();

class CheckDesk {
  constructor() {
    this.caseId = CASES[0].id;
    this.findings = {};
    this.version = 1;
    this.sent = [];
    this.blocked = [];
  }

  caseIds() {
    return CASES.map((item) => item.id);
  }

  current() {
    return CASES.find((item) => item.id === this.caseId);
  }

  getState() {
    return {
      policy: POLICY,
      cases: CASES.map(({ id, label }) => ({ id, label })),
      openCase: { ...this.current() },
      findings: CRITERIA.map(({ id }) => ({ criterion: id, ...(this.findings[id] || { status: "not recorded", quote: "" }) })),
      version: this.version,
      recommendationsSent: this.sent.map((item) => ({ ...item })),
    };
  }

  openCase(caseId) {
    if (!this.caseIds().includes(caseId)) {
      return { ok: false, reason: `There is no case ${caseId}.`, field: "caseId" };
    }
    if (caseId !== this.caseId) {
      this.caseId = caseId;
      this.findings = {};
      this.blocked = [];
      this.version += 1;
    }
    this.render();
    return { ok: true, ...this.getState() };
  }

  /** True when the words really appear in the open note. */
  inNote(quote) {
    const wanted = squash(quote);
    // A very short fragment such as "no" would match almost any note.
    return wanted.length >= 6 && squash(this.current().note).includes(wanted);
  }

  checkQuotes(quotes) {
    return { caseId: this.caseId, results: quotes.map((quote) => ({ quote, inNote: this.inNote(quote) })) };
  }

  /** Records findings only if every one of them passes. */
  recordFindings(findings) {
    const problems = [];
    for (const { criterion, status, quote = "" } of findings) {
      if (!CRITERIA.some((item) => item.id === criterion)) {
        problems.push(`${criterion}: not a criterion of this policy.`);
      } else if (!STATUSES.includes(status)) {
        problems.push(`${criterion}: status must be one of ${STATUSES.join(", ")}.`);
      } else if (status !== "Uncertain" && !this.inNote(quote)) {
        problems.push(`${criterion}: the quote is not in the note, so "${status}" was refused.`);
        this.blocked.push({ criterion, quote });
      } else if (status === "Uncertain" && quote && !this.inNote(quote)) {
        problems.push(`${criterion}: the quote is not in the note. Leave it empty or copy the note exactly.`);
        this.blocked.push({ criterion, quote });
      }
    }
    if (problems.length) {
      this.render();
      return { ok: false, reason: problems.join(" "), field: "findings" };
    }
    for (const { criterion, status, quote = "" } of findings) {
      this.findings[criterion] = { status, quote };
    }
    this.version += 1;
    this.render();
    return { ok: true, findings: this.getState().findings, version: this.version };
  }

  /** Read-only. The confirmation dialog and the send both use it. */
  checkRecommendation({ recommendation, expectedVersion }) {
    const refuse = (reason) => ({ ok: false, reason });
    if (!RECOMMENDATIONS.includes(recommendation)) {
      return refuse("This desk only approves or pends for review. It never denies.");
    }
    if (expectedVersion !== this.version) {
      return refuse(`The case changed. The current version is ${this.version}.`);
    }
    const missing = CRITERIA.filter(({ id }) => !this.findings[id]).map(({ id }) => id);
    if (missing.length) {
      return refuse(`No finding is recorded for ${missing.join(", ")}.`);
    }
    const unmet = CRITERIA.filter(({ id }) => this.findings[id].status !== "Met").map(({ id }) => id);
    if (recommendation === "approve" && unmet.length) {
      return refuse(`Cannot approve: ${unmet.join(", ")} is not Met.`);
    }
    return { ok: true, caseId: this.caseId, recommendation, unmet };
  }

  sendRecommendation(args) {
    const check = this.checkRecommendation(args);
    if (!check.ok) {
      return check;
    }
    this.sent.push({ caseId: check.caseId, recommendation: check.recommendation });
    this.version += 1;
    this.render();
    return { ok: true, sent: { ...this.sent.at(-1) }, simulated: true, version: this.version };
  }

  /** What the recorded findings allow, in words for the page. */
  verdict() {
    if (CRITERIA.some(({ id }) => !this.findings[id])) {
      return { state: "open", text: "Not fully checked yet" };
    }
    const unmet = CRITERIA.filter(({ id }) => this.findings[id].status !== "Met").map(({ id }) => id);
    return unmet.length
      ? { state: "pend", text: `Pend for review: ${unmet.join(", ")} not met` }
      : { state: "approve", text: "All criteria met: can be approved" };
  }

  render() {
    if (typeof document === "undefined") {
      return;
    }
    const $ = (id) => document.getElementById(id);
    const note = this.current().note;
    $("case-select").value = this.caseId;
    $("note").textContent = note;
    $("findings").replaceChildren(...CRITERIA.map(({ id, text }) => {
      const finding = this.findings[id];
      const row = document.createElement("tr");
      for (const value of [`${id}. ${text}`, finding ? finding.status : "Not checked", finding?.quote ? `“${finding.quote}”` : "—"]) {
        const cell = document.createElement("td");
        const inner = document.createElement("span");
        inner.textContent = value;
        cell.append(inner);
        row.append(cell);
      }
      row.dataset.status = finding ? finding.status : "";
      return row;
    }));
    const verdict = this.verdict();
    $("verdict").textContent = verdict.text;
    $("verdict").dataset.state = verdict.state;
    $("blocked").replaceChildren(...this.blocked.slice(-5).map(({ criterion, quote }) => {
      const item = document.createElement("li");
      item.textContent = `${criterion}: “${quote || "(no quote)"}” is not in the note.`;
      return item;
    }));
    $("blocked-panel").hidden = this.blocked.length === 0;
    $("sent").textContent = this.sent.length
      ? this.sent.map((item) => `${item.caseId}: ${item.recommendation}`).join("; ")
      : "Nothing sent yet.";
  }

  /** Wire the page's own controls to the same methods the agents call. */
  mount() {
    const $ = (id) => document.getElementById(id);
    $("policy-source").href = POLICY.source;
    $("case-select").replaceChildren(...CASES.map(({ id, label }) => new Option(label, id)));
    $("case-select").addEventListener("change", (event) => this.openCase(event.target.value));
    $("quote-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const form = new FormData(event.target);
      const result = this.recordFindings([{ criterion: form.get("criterion"), status: form.get("status"), quote: form.get("quote") }]);
      $("form-status").textContent = result.ok ? "Recorded." : result.reason;
    });
    $("fake-quote").addEventListener("click", () => {
      this.recordFindings([{ criterion: "C2", status: "Met", quote: "History of severe coronary artery disease" }]);
    });
    $("send-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const recommendation = new FormData(event.target).get("recommendation");
      const args = { recommendation, expectedVersion: this.version };
      const check = this.checkRecommendation(args);
      if (check.ok && window.confirm(`Send "${recommendation}" for ${this.caseId}? (Simulated.)`)) {
        this.sendRecommendation(args);
      }
      $("send-status").textContent = check.ok ? "" : check.reason;
    });
    this.render();
  }
}

export class App {
  static page = new CheckDesk();
}

if (typeof document !== "undefined") {
  App.page.mount();
}
