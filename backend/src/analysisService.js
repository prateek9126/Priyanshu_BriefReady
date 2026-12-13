import { CATEGORIES, categoryFromId } from "./category.js";
import { RuleAnalyzer } from "./ruleAnalyzer.js";

/** Combines AI/rule findings, verifies every quote, adds Missing points and ranks questions. */
export class AnalysisService {
  constructor(ai = null) {
    this.rules = new RuleAnalyzer();
    this.ai = ai;
  }

  async analyze(text) {
    let mode = "rules";
    let notice =
      "Rules-only mode: no AI key is configured, so only clear patterns are detected.";
    let raw = null;

    if (this.ai && this.ai.isEnabled()) {
      try {
        raw = await this.ai.analyze(text);
        mode = "ai";
        notice = `AI draft (${this.ai.provider().toLowerCase()}), verified: every quote was checked against your original text.`;
      } catch (err) {
        const reason =
          err?.message && err.message.trim() ? ` (${err.message})` : "";
        notice = `AI was unavailable${reason}, so rules-only mode was used.`;
      }
    }

    if (raw === null) {
      raw = this.rules.analyze(text);
    }

    return this.build(text, raw, mode, notice);
  }

  /** Exposed directly for tests. */
  build(text, raw, mode, notice) {
    const lower = text.toLowerCase();
    const points = [];
    const seen = new Set();
    let rejected = 0;
    let n = 1;

    for (const r of raw) {
      const q = (r.quote ?? "").trim();
      const statusOk = r.status === "Confirmed" || r.status === "Unclear";
      const idx = q === "" ? -1 : lower.indexOf(q.toLowerCase());
      // QUOTE CHECK: a point whose quote is not in the original is never shown.
      if (!statusOk || idx < 0) {
        rejected++;
        continue;
      }
      const key = `${r.category.id}|${r.status}|${q.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      points.push({
        id: `p${n++}`,
        category: r.category.id,
        categoryLabel: r.category.label,
        status: r.status,
        text: r.text,
        quote: text.slice(idx, idx + q.length),
        start: idx,
        end: idx + q.length,
        note: r.note,
      });
    }

    for (const c of CATEGORIES) {
      const has = points.some((p) => p.category === c.id);
      if (!has) {
        points.push({
          id: `p${n++}`,
          category: c.id,
          categoryLabel: c.label,
          status: "Missing",
          text: "Not stated in the request",
          quote: null,
          start: null,
          end: null,
          note: "To be confirmed",
        });
      }
    }

    points.sort((a, b) => {
      const catDiff =
        categoryFromId(a.category).ordinal - categoryFromId(b.category).ordinal;
      if (catDiff !== 0) return catDiff;
      const aStart = a.start === null ? Number.MAX_SAFE_INTEGER : a.start;
      const bStart = b.start === null ? Number.MAX_SAFE_INTEGER : b.start;
      return aStart - bStart;
    });

    return {
      mode,
      notice,
      rejectedPoints: rejected,
      points,
      questions: this.buildQuestions(points),
    };
  }

  /** One question for every category that is not fully Confirmed, in priority order. */
  buildQuestions(points) {
    const qs = [];
    let num = 1;
    for (const c of CATEGORIES) {
      const ps = points.filter((p) => p.category === c.id);
      const confirmed = ps.some((p) => p.status === "Confirmed");
      const unclear = ps.filter((p) => p.status === "Unclear");
      if (confirmed && unclear.length === 0) continue;
      let text = c.question;
      if (unclear.length > 0) {
        const quoted = [...new Set(unclear.map((p) => `"${p.quote}"`))].join(", ");
        text = `You wrote ${quoted}. ${c.question}`;
      }
      qs.push({
        number: num++,
        priority: c.priority,
        category: c.id,
        text,
      });
    }
    return qs;
  }
}
