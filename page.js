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

// Short names for the checklist. The full wording stays in CRITERIA.
const SHORT = { C1: "BMI of 35 or more", C2: "Obesity-related illness", C3: "Earlier treatment failed" };

// Hand-written, so a visitor without a key can see a finished review.
const SAMPLES = {
  "case-101": [["Met", "BMI 43.3"], ["Met", "Type 2 diabetes diagnosed four years ago"], ["Met", "Completed a twelve month supervised diet and exercise program in 2025 and regained the weight lost."]],
  "case-102": [["Met", "BMI 41"], ["Met", "Hypertension, on lisinopril."], ["Not Met", "has not started one"]],
  "case-103": [["Met", "Height 70 in, weight 265 lb."], ["Not Met", "Denies diabetes, denies hypertension, sleep study negative for apnea."], ["Met", "each followed by regain."]],
  "case-104": [["Uncertain", ""], ["Uncertain", ""], ["Uncertain", ""]],
};

/** Where a quote sits in a note, ignoring case and spacing, or null. */
export function findQuote(note, quote) {
  const words = String(quote).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const pattern = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
  const match = new RegExp(pattern, "i").exec(note);
  return match ? [match.index, match.index + match[0].length] : null;
}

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
    this.sample = false;
    this.log = [];
    this.actor = "You";
  }

  note(text, refused = false) {
    this.log = [...this.log, { actor: this.actor, text, refused }].slice(-30);
  }

  /** Label what happens inside `work` as done by `actor`. */
  as(actor, work) {
    const previous = this.actor;
    this.actor = actor;
    try {
      return work();
    } finally {
      this.actor = previous;
    }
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
      this.sample = false;
      this.version += 1;
      this.note(`Opened ${caseId}.`);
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
    const results = quotes.map((quote) => ({ quote, inNote: this.inNote(quote) }));
    const found = results.filter((item) => item.inNote).length;
    this.note(`Checked ${results.length} quotes: ${found} found in the note.`, found < results.length);
    this.render();
    return { caseId: this.caseId, results };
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
      this.note(`Code refused: ${problems.join(" ")}`, true);
      this.render();
      return { ok: false, reason: problems.join(" "), field: "findings" };
    }
    for (const { criterion, status, quote = "" } of findings) {
      this.findings[criterion] = { status, quote };
    }
    this.sample = false;
    this.version += 1;
    this.note(`Recorded ${findings.map(({ criterion, status }) => `${criterion} ${status}`).join(", ")}.`);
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
      this.note(`Send refused: ${check.reason}`, true);
      this.render();
      return check;
    }
    this.note(`Sent ${check.recommendation.replaceAll("_", " ")} for ${check.caseId} after confirmation (simulated).`);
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

  showSample() {
    this.as("Sample", () => this.recordFindings(SAMPLES[this.caseId].map(([status, quote], i) => ({ criterion: CRITERIA[i].id, status, quote }))));
    this.blocked = [];
    this.sample = true;
    this.render();
  }

  renderNote() {
    const note = this.current().note;
    const marks = CRITERIA
      .map(({ id }) => ({ id, range: findQuote(note, this.findings[id]?.quote || "") }))
      .filter((mark) => mark.range);
    // Cut the note wherever any highlight starts or ends, so overlaps stay readable.
    const cuts = [...new Set([0, note.length, ...marks.flatMap((mark) => mark.range)])].sort((a, b) => a - b);
    const parts = cuts.slice(0, -1).map((from, i) => {
      const to = cuts[i + 1];
      const ids = marks.filter(({ range }) => range[0] <= from && range[1] >= to).map(({ id }) => id);
      if (!ids.length) return document.createTextNode(note.slice(from, to));
      const mark = document.createElement("mark");
      mark.textContent = note.slice(from, to);
      mark.dataset.c = ids[0];
      mark.dataset.all = ids.join(" ");
      mark.title = ids.map((id) => `${id}: ${SHORT[id]}`).join(", ");
      if (marks.find(({ id }) => id === ids.at(-1)).range[1] === to) mark.dataset.tag = ids.join(" ");
      return mark;
    });
    // Screen readers do not announce <mark>, so say which criterion each passage supports.
    const spoken = parts.flatMap((part) => {
      if (!part.dataset?.tag) return [part];
      const label = document.createElement("span");
      label.className = "visually-hidden";
      label.textContent = ` (evidence for ${part.dataset.tag}) `;
      return [part, label];
    });
    document.getElementById("note").replaceChildren(...spoken);
  }

  render() {
    if (typeof document === "undefined") {
      return;
    }
    const $ = (id) => document.getElementById(id);
    const make = (tag, className, text) => {
      const element = document.createElement(tag);
      element.className = className;
      element.textContent = text;
      return element;
    };
    for (const button of $("cases").children) {
      button.setAttribute("aria-pressed", String(button.dataset.case === this.caseId));
    }
    $("note-title").textContent = this.current().label.replace(": ", " · ");
    this.renderNote();
    $("findings").replaceChildren(...CRITERIA.map(({ id, text }) => {
      const finding = this.findings[id];
      const row = document.createElement("li");
      row.dataset.c = id;
      row.dataset.status = finding ? finding.status : "";
      const body = make("div", "body", "");
      body.append(make("strong", "", SHORT[id]));
      body.title = text;
      const detail = !finding ? "Waiting for a finding"
        : finding.quote ? `“${finding.quote}”` : "The note does not settle this.";
      body.append(make("span", "quote", detail));
      row.append(make("span", "tag", id), body, make("span", "status", finding ? finding.status : "Not checked"));
      row.tabIndex = 0;
      for (const type of ["mouseenter", "focus"]) row.addEventListener(type, () => { $("note").dataset.focus = id; });
      for (const type of ["mouseleave", "blur"]) row.addEventListener(type, () => { delete $("note").dataset.focus; });
      return row;
    }));
    const verdict = this.verdict();
    $("verdict").textContent = verdict.text;
    $("stamp").textContent = { open: "Unreviewed", pend: "Pend for review", approve: "Approvable" }[verdict.state];
    $("decision").dataset.state = verdict.state;
    const send = $("send");
    send.disabled = verdict.state === "open";
    send.textContent = verdict.state === "approve" ? "Send approval" : "Send for review";
    $("sample-note").hidden = !this.sample;
    $("blocked").replaceChildren(...this.blocked.slice(-3).map(({ criterion, quote }) => {
      const item = document.createElement("li");
      item.append(make("s", "", quote || "(no quote)"), ` is not in the note, so ${criterion} was not recorded.`);
      return item;
    }));
    $("blocked-panel").hidden = this.blocked.length === 0;
    $("activity").replaceChildren(...this.log.map(({ actor, text, refused }) => {
      const item = make("li", refused ? "refused" : "", "");
      item.append(make("b", "", actor), make("span", "", text));
      return item;
    }));
    $("activity-empty").hidden = this.log.length > 0;
    $("activity").scrollTop = $("activity").scrollHeight;
    $("sent").textContent = this.sent.length
      ? "Sent (simulated): " + this.sent.map((item) => `${item.caseId} ${item.recommendation.replaceAll("_", " ")}`).join("; ")
      : "";
  }

  /** Wire the page's own controls to the same methods the agents call. */
  mount() {
    const $ = (id) => document.getElementById(id);
    $("policy-source").href = POLICY.source;
    $("cases").replaceChildren(...CASES.map(({ id, label }) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.case = id;
      const [number, title] = label.split(": ");
      const strong = document.createElement("strong");
      strong.textContent = number;
      button.append(strong, title);
      button.addEventListener("click", () => this.openCase(id));
      return button;
    }));
    $("sample").addEventListener("click", () => this.showSample());
    $("fake-quote").addEventListener("click", () => {
      this.recordFindings([{ criterion: "C2", status: "Met", quote: "History of severe coronary artery disease" }]);
    });
    $("quote-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const form = new FormData(event.target);
      const result = this.recordFindings([{ criterion: form.get("criterion"), status: "Met", quote: form.get("quote") }]);
      $("form-status").textContent = result.ok ? "Found in the note and recorded." : result.reason;
    });
    $("send").addEventListener("click", () => {
      const recommendation = this.verdict().state === "approve" ? "approve" : "pend_for_review";
      const args = { recommendation, expectedVersion: this.version };
      if (this.checkRecommendation(args).ok && window.confirm(`Send "${recommendation.replaceAll("_", " ")}" for ${this.caseId}? (Simulated.)`)) {
        this.sendRecommendation(args);
      }
    });
    for (const chip of document.querySelectorAll("[data-ask]")) {
      chip.addEventListener("click", () => {
        const input = document.querySelector("#ns-input");
        if (!input) return;
        input.value = chip.dataset.ask;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.focus();
      });
    }
    this.render();
  }
}

export class App {
  static page = new CheckDesk();
}

if (typeof document !== "undefined") {
  App.page.mount();
}
