import { describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { AiAnalyzer, Provider } from "../src/aiAnalyzer.js";
import { AnalysisService } from "../src/analysisService.js";
import { createApp } from "../src/app.js";
import { Category } from "../src/category.js";
import vercelHandler from "../../api/index.js";

function findPoint(result, category, status) {
  return (
    result.points.find(
      (p) => p.category === category && p.status === status
    ) ?? null
  );
}

async function withServer(app, fn) {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
}

describe("AnalysisService", () => {
  const service = new AnalysisService(null);

  it("vagueExampleIsSeparatedCorrectly", async () => {
    const r = await service.analyze("Build a modern website quickly");
    assert.equal(findPoint(r, "deliverable", "Confirmed")?.quote, "website");
    assert.equal(findPoint(r, "design", "Unclear")?.quote, "modern");
    assert.equal(findPoint(r, "deadline", "Unclear")?.quote, "quickly");
    assert.ok(findPoint(r, "pages", "Missing"));
    assert.ok(findPoint(r, "content", "Missing"));
    assert.ok(findPoint(r, "done", "Missing"));
  });

  it("statedDetailsAreConfirmed", async () => {
    const r = await service.analyze(
      "We need a 5-page website with a contact form by 20 January 2027. Budget $800. We will provide the content."
    );
    assert.ok(findPoint(r, "pages", "Confirmed"));
    assert.ok(findPoint(r, "features", "Confirmed"));
    assert.ok(findPoint(r, "deadline", "Confirmed"));
    assert.ok(findPoint(r, "budget", "Confirmed"));
    assert.ok(findPoint(r, "responsibilities", "Confirmed"));
  });

  it("everyQuotedPointExistsInOriginal", async () => {
    const text = "Build a simple app ASAP, login etc.";
    const r = await service.analyze(text);
    for (const p of r.points) {
      if (p.quote !== null) {
        assert.equal(p.quote, text.slice(p.start, p.end));
      }
    }
  });

  it("inventedQuoteIsRejectedAndNeverConfirmed", () => {
    const raw = [
      {
        category: Category.PAGES,
        status: "Confirmed",
        text: "10 pages",
        quote: "ten pages needed",
        note: "",
      },
      {
        category: Category.DELIVERABLE,
        status: "Confirmed",
        text: "website",
        quote: "website",
        note: "",
      },
    ];
    const r = service.build("Build a website", raw, "ai", "");
    assert.equal(r.rejectedPoints, 1);
    assert.equal(findPoint(r, "pages", "Confirmed"), null);
    assert.ok(findPoint(r, "pages", "Missing"));
  });

  it("questionsAreRankedAndMentionQuotes", async () => {
    const r = await service.analyze("Build a modern website quickly");
    assert.equal(r.questions[0].priority, "High");
    assert.ok(r.questions.some((q) => q.text.includes('"quickly"')));
    for (let i = 0; i < r.questions.length; i++) {
      assert.equal(r.questions[i].number, i + 1);
    }
  });

  it("aiReplyWithExtraTextIsParsed", () => {
    const ai = new AiAnalyzer("x", "m");
    const raw = ai.parse(
      'Sure! {"points":[{"category":"deadline","status":"Unclear","text":"t","quote":"ASAP","note":"n"},{"category":"bogus","status":"Confirmed","quote":"x"}]} done'
    );
    assert.equal(raw.length, 1);
    assert.equal(raw[0].category.id, "deadline");
    assert.equal(raw[0].quote, "ASAP");
  });

  it("budgetWithoutCurrencyIsMarkedUnclear", async () => {
    const r = await service.analyze(
      "Build a modern website quickly budget 600"
    );
    const budget = findPoint(r, "budget", "Unclear");
    assert.ok(budget);
    assert.equal(budget.quote, "budget 600");
    assert.equal(findPoint(r, "budget", "Missing"), null);

    const withCurrency = await service.analyze(
      "Build a website budget 800 USD"
    );
    assert.ok(findPoint(withCurrency, "budget", "Confirmed"));
    assert.equal(findPoint(withCurrency, "budget", "Unclear"), null);
  });

  it("providerEnumIsConfigurable", () => {
    const groq = new AiAnalyzer(
      Provider.GROQ,
      "k",
      "llama-3.3-70b-versatile"
    );
    const gemini = new AiAnalyzer(Provider.GEMINI, "k", "gemini-2.5-flash");
    assert.equal(groq.isEnabled(), true);
    assert.equal(groq.provider(), Provider.GROQ);
    assert.equal(gemini.isEnabled(), true);
    assert.equal(gemini.provider(), Provider.GEMINI);
  });
});

describe("HTTP API", () => {
  it("GET /api/health returns ok", async () => {
    const app = createApp({ ai: null });
    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/health`);
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { status: "ok" });
      assert.equal(res.headers.get("access-control-allow-origin"), "*");
    });
  });

  it("POST /api/analyze validates empty, too long, and malformed input", async () => {
    const app = createApp({ ai: null, maxChars: 20 });
    await withServer(app, async (baseUrl) => {
      const emptyRes = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "   " }),
      });
      assert.equal(emptyRes.status, 400);
      assert.deepEqual(await emptyRes.json(), {
        error: "Please paste a project request.",
      });

      const longRes = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "a".repeat(21) }),
      });
      assert.equal(longRes.status, 400);
      assert.deepEqual(await longRes.json(), {
        error: "Request is too long. Limit: 20 characters.",
      });

      const badJsonRes = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{bad",
      });
      assert.equal(badJsonRes.status, 400);
    });
  });

  it("POST /api/analyze enforces per-minute rate limit", async () => {
    const app = createApp({ ai: null, perMinute: 2 });
    await withServer(app, async (baseUrl) => {
      for (let i = 0; i < 2; i++) {
        const res = await fetch(`${baseUrl}/api/analyze`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: "Build a website" }),
        });
        assert.equal(res.status, 200);
      }

      const limited = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Build a website" }),
      });
      assert.equal(limited.status, 429);
      assert.deepEqual(await limited.json(), {
        error: "Too many requests. Please wait a minute.",
      });
    });
  });

  it("POST /api/analyze falls back to rules when AI errors and verifies AI quotes", async () => {
    const failingAi = {
      isEnabled: () => true,
      provider: () => Provider.OPENAI,
      analyze: async () => {
        throw new Error("AI status 503");
      },
    };
    const fallbackApp = createApp({ ai: failingAi });
    await withServer(fallbackApp, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Build a modern website quickly" }),
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.mode, "rules");
      assert.match(data.notice, /AI was unavailable \(AI status 503\)/);
      assert.ok(findPoint(data, "deliverable", "Confirmed"));
    });

    const mockAi = {
      isEnabled: () => true,
      provider: () => Provider.GROQ,
      analyze: async () => [
        {
          category: Category.DELIVERABLE,
          status: "Confirmed",
          text: "Website",
          quote: "website",
          note: "",
        },
        {
          category: Category.BUDGET,
          status: "Confirmed",
          text: "Fake budget",
          quote: "$9999",
          note: "",
        },
      ],
    };
    const aiApp = createApp({ ai: mockAi });
    await withServer(aiApp, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Build a website" }),
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.mode, "ai");
      assert.equal(data.rejectedPoints, 1);
      assert.match(data.notice, /^AI draft \(groq\), verified:/);
      assert.ok(findPoint(data, "budget", "Missing"));
    });
  });

  it("Vercel serverless handler (api/index.js) serves /api/health and /api/analyze", async () => {
    const server = await new Promise((resolve) => {
      const s = http.createServer(vercelHandler).listen(0, "127.0.0.1", () => resolve(s));
    });
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;
    try {
      const health = await fetch(`${baseUrl}/api/health`);
      assert.equal(health.status, 200);
      assert.deepEqual(await health.json(), { status: "ok" });

      const analyze = await fetch(`${baseUrl}/api/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Build a modern website quickly" }),
      });
      assert.equal(analyze.status, 200);
      const data = await analyze.json();
      assert.equal(data.mode, "rules");
      assert.ok(findPoint(data, "deliverable", "Confirmed"));
    } finally {
      await new Promise((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
    }
  });
});
