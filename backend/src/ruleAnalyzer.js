import { Category, categoryFromId } from "./category.js";

const DELIVERABLE =
  /\b(e-?commerce (?:website|site|store)|landing page|web ?site|web app(?:lication)?|mobile app|android app|ios app|app|online store|portfolio|blog|dashboard|logo|chatbot|api)\b/i;

const PAGES =
  /\b(?:\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten)[- ]pages?\b|\b(?:single|one)[- ]page\b/gi;

const FEATURE =
  /\b(log-?in|sign-?up|payments?|checkout|contact form|booking|appointments?|search|admin panel|admin|chat|gallery|newsletter|shopping cart|cart|user accounts?|dark mode|multi-?language|notifications?)\b/gi;

const MON = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
const NUM = "(?:\\d+|one|two|three|four|five|six|seven|ten)";
const DATE = new RegExp(
  "\\b(?:by|before|until|on|due)\\s+(?:\\d{1,2}(?:st|nd|rd|th)?\\s+" +
    MON +
    "(?:\\s+\\d{4})?" +
    "|" +
    MON +
    "\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?" +
    "|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}/\\d{1,2}/\\d{2,4}" +
    "|(?:next|this)\\s+(?:monday|tuesday|wednesday|thursday|friday|week|month)" +
    "|(?:monday|tuesday|wednesday|thursday|friday)|the end of (?:the )?(?:week|month))\\b" +
    "|\\b(?:within|in)\\s+" +
    NUM +
    "\\s+(?:days?|weeks?|months?)\\b",
  "gi"
);

const BUDGET =
  /(?:₹|\$|€|£|\brs\.?|\binr|\busd|\beur)\s?\d[\d,.]*\s?[kK]?(?!\w)|\b\d[\d,.]*\s?(?:rupees|dollars|euros|usd|inr)\b/gi;

const BUDGET_NO_CURRENCY =
  /\bbudget\s*(?:is|:|of|around|about)?\s*\d[\d,.]*\s?[kK]?(?!\w)/gi;

const RESPONSIBILITY =
  /\b(?:i|we|you|the client|client)\s+(?:will|shall|'ll)\s+(?:provide|supply|send|write|handle|host|review|approve|give)[^.;\n]*/gi;

const DONE =
  /\b(?:done when|complete when|accepted when|acceptance criteria|sign-?off|approved by)[^.;\n]*/gi;

// [pattern, categoryId, note]
const VAGUE = [
  [
    "modern|simple|clean|nice|beautiful|professional|sleek|minimal(?:ist)?|user-?friendly|attractive|good-?looking|creative|fancy|intuitive|premium|elegant|catchy|easy to use",
    "design",
    "Subjective style word. Needs examples or a clear description.",
  ],
  [
    "quickly|quick|asap|as soon as possible|soon|urgent(?:ly)?|fast|immediately|right away|at the earliest",
    "deadline",
    "No date given. Needs a specific deadline.",
  ],
  [
    "cheap|affordable|low[- ]cost|reasonable (?:price|budget|cost)|low budget",
    "budget",
    "No amount given. Needs a figure or range.",
  ],
  [
    "etc|and so on|and more|something like|stuff like|things like|similar to|and other things",
    "features",
    "Open-ended wording. The full list is not stated.",
  ],
  [
    "scalable|robust|secure|high[- ]quality|best|responsive|seo[- ]friendly|good",
    "done",
    "Quality word with no measurable target.",
  ],
].map(([pattern, categoryId, note]) => ({
  regex: new RegExp(`\\b(?:${pattern})(?!\\w)`, "gi"),
  category: categoryFromId(categoryId),
  note,
}));

function addAll(out, regex, text, category, prefix) {
  const spans = [];
  for (const m of text.matchAll(regex)) {
    const q = m[0].trim();
    if (q) {
      out.push({
        category,
        status: "Confirmed",
        text: prefix + q,
        quote: q,
        note: "",
      });
      spans.push([m.index, m.index + m[0].length]);
    }
  }
  return spans;
}

function overlapsAny(spans, start, end) {
  for (const [s, e] of spans) {
    if (start < e && end > s) return true;
  }
  return false;
}

/**
 * Rule-based extraction. Every quote is the exact matched text of the request.
 */
export class RuleAnalyzer {
  analyze(text) {
    const out = [];
    const d = DELIVERABLE.exec(text);
    if (d) {
      const q = d[0].trim();
      out.push({
        category: Category.DELIVERABLE,
        status: "Confirmed",
        text: "Requested deliverable: " + q,
        quote: q,
        note: "",
      });
    }

    addAll(out, PAGES, text, Category.PAGES, "Page count stated: ");
    addAll(out, FEATURE, text, Category.FEATURES, "Feature mentioned: ");
    addAll(out, DATE, text, Category.DEADLINE, "Deadline stated: ");

    const confirmedBudgetSpans = addAll(
      out,
      BUDGET,
      text,
      Category.BUDGET,
      "Budget stated: "
    );
    for (const bm of text.matchAll(BUDGET_NO_CURRENCY)) {
      const start = bm.index;
      const end = start + bm[0].length;
      if (overlapsAny(confirmedBudgetSpans, start, end)) continue;
      const q = bm[0].trim();
      out.push({
        category: Category.BUDGET,
        status: "Unclear",
        text: `Budget amount without currency: "${q}"`,
        quote: q,
        note: "No currency specified. Needs currency (e.g. $, ₹, or USD).",
      });
    }

    addAll(
      out,
      RESPONSIBILITY,
      text,
      Category.RESPONSIBILITIES,
      "Responsibility stated: "
    );
    addAll(out, DONE, text, Category.DONE, "Completion condition stated: ");

    for (const v of VAGUE) {
      for (const m of text.matchAll(v.regex)) {
        const q = m[0].trim();
        out.push({
          category: v.category,
          status: "Unclear",
          text: `Vague term: "${q}"`,
          quote: q,
          note: v.note,
        });
      }
    }

    return out;
  }
}
