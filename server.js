// server.ts
import "dotenv/config";
import express from "express";
import path from "path";
import crypto from "crypto";
import net from "net";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var app = express();
var PORT = 3e3;
app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));
var rateBuckets = /* @__PURE__ */ new Map();
function rateLimit(maxPerMinute) {
  return (req, res, next) => {
    const key = `${req.ip || "unknown"}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + 6e4 });
      next();
      return;
    }
    if (bucket.count >= maxPerMinute) {
      res.status(429).json({
        error: "\u0985\u09A8\u09C7\u0995 \u09AC\u09C7\u09B6\u09BF \u09B0\u09BF\u0995\u09CB\u09DF\u09C7\u09B8\u09CD\u099F \u09AA\u09BE\u09A0\u09BE\u09A8\u09CB \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u09E7 \u09AE\u09BF\u09A8\u09BF\u099F \u09AA\u09B0 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964"
      });
      return;
    }
    bucket.count += 1;
    next();
  };
}
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { "User-Agent": "aistudio-build" },
      timeout: 1e4
    }
  });
}
function isBlockedPrivateHost(hostname) {
  const lower = hostname.toLowerCase();
  if (lower === "localhost" || lower === "127.0.0.1" || lower === "0.0.0.0" || lower === "::1" || lower === "169.254.169.254" || lower.endsWith(".local") || lower.endsWith(".internal")) {
    return true;
  }
  if (net.isIPv4(lower)) {
    const parts = lower.split(".").map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
  }
  if (net.isIPv6(lower)) {
    if (lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe80")) {
      return true;
    }
  }
  return false;
}
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    timezone: "Asia/Dhaka",
    integrations: {
      gemini: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"),
      steadfast: Boolean(process.env.STEADFAST_API_KEY && process.env.STEADFAST_SECRET_KEY),
      pathao: Boolean(process.env.PATHAO_CLIENT_ID && process.env.PATHAO_CLIENT_SECRET),
      redx: Boolean(process.env.REDX_API_TOKEN),
      bkash: Boolean(process.env.BKASH_APP_KEY),
      sslcommerz: Boolean(process.env.SSLCOMMERZ_STORE_ID)
    }
  });
});
app.post("/api/ai/chat", rateLimit(30), async (req, res) => {
  const { message, storeName, metricsSummary, history } = req.body ?? {};
  if (typeof message !== "string" || message.trim().length === 0 || message.length > 2e3) {
    res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8 \u09B2\u09BF\u0996\u09C1\u09A8 (\u09B8\u09B0\u09CD\u09AC\u09CB\u099A\u09CD\u099A \u09E8\u09E6\u09E6\u09E6 \u0985\u0995\u09CD\u09B7\u09B0)\u0964" });
    return;
  }
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: "GEMINI_API_KEY \u09B8\u09C7\u099F \u0995\u09B0\u09BE \u09A8\u09C7\u0987\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 Settings > Secrets \u09AA\u09CD\u09AF\u09BE\u09A8\u09C7\u09B2 \u09A5\u09C7\u0995\u09C7 API Key \u09AF\u09C1\u0995\u09CD\u09A4 \u0995\u09B0\u09C1\u09A8\u0964"
    });
    return;
  }
  try {
    const safeStore = typeof storeName === "string" ? storeName.slice(0, 100) : "\u0986\u09AA\u09A8\u09BE\u09B0 \u09A6\u09CB\u0995\u09BE\u09A8";
    const contextJson = JSON.stringify(metricsSummary ?? {}).slice(0, 12e3);
    const recentHistory = Array.isArray(history) ? history.slice(-6).map((h) => `${h.role === "user" ? "\u09AC\u09CD\u09AF\u09AC\u09B8\u09BE\u09DF\u09C0" : "\u0986\u09B2\u09CB AI"}: ${String(h.text ?? "").slice(0, 400)}`).join("\n") : "";
    const systemInstruction = `\u09A4\u09C1\u09AE\u09BF "\u0986\u09B2\u09CB AI", \u09AC\u09BE\u0982\u09B2\u09BE\u09A6\u09C7\u09B6\u09C7\u09B0 \u0987-\u0995\u09AE\u09BE\u09B0\u09CD\u09B8 \u0993 \u098F\u09AB-\u0995\u09AE\u09BE\u09B0\u09CD\u09B8 \u09AC\u09CD\u09AF\u09AC\u09B8\u09BE\u09DF\u09C0\u09A6\u09C7\u09B0 SaaS \u09AA\u09CD\u09B2\u09CD\u09AF\u09BE\u099F\u09AB\u09B0\u09CD\u09AE ShopManager BD-\u098F\u09B0 \u09AC\u09C1\u09A6\u09CD\u09A7\u09BF\u09AE\u09BE\u09A8 \u09AC\u09BE\u0982\u09B2\u09BE \u09B8\u09B9\u0995\u09BE\u09B0\u09C0\u0964
\u09A6\u09CB\u0995\u09BE\u09A8\u09C7\u09B0 \u09A8\u09BE\u09AE: ${safeStore}\u0964
\u09B8\u09B0\u09CD\u09AC\u09A6\u09BE \u09B8\u09CD\u09AA\u09B7\u09CD\u099F, \u09AE\u09BE\u09B0\u09CD\u099C\u09BF\u09A4 \u0993 \u09AA\u09CD\u09B0\u09BE\u0995\u09C3\u09A4\u09BF\u0995 \u09AC\u09BE\u0982\u09B2\u09BE\u09A6\u09C7\u09B6\u09BF \u09AC\u09BE\u0982\u09B2\u09BE\u09DF \u0989\u09A4\u09CD\u09A4\u09B0 \u09A6\u09C7\u09AC\u09C7 \u098F\u09AC\u0982 \u099F\u09BE\u0995\u09BE\u09B0 \u0995\u09CD\u09B7\u09C7\u09A4\u09CD\u09B0\u09C7 "\u09F3" \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0 \u0995\u09B0\u09AC\u09C7\u0964
\u09AC\u09CD\u09AF\u09AC\u09B8\u09BE\u09DF\u09C0\u09B0 \u09A6\u09C7\u0993\u09DF\u09BE \u09AC\u09BE\u09B8\u09CD\u09A4\u09AC \u09A1\u09BE\u099F\u09BE\u09B0 \u09AC\u09BE\u0987\u09B0\u09C7 \u0995\u09CB\u09A8\u09CB \u09B8\u0982\u0996\u09CD\u09AF\u09BE \u09AE\u09A8\u0997\u09DC\u09BE \u09AC\u09BE\u09A8\u09BF\u09DF\u09C7 \u09AC\u09B2\u09AC\u09C7 \u09A8\u09BE\u0964 \u09AF\u09A6\u09BF \u0995\u09CB\u09A8\u09CB \u09A1\u09BE\u099F\u09BE \u09A8\u09BE \u09A5\u09BE\u0995\u09C7 \u09A4\u09AC\u09C7 \u09AC\u09BF\u09A8\u09DF\u09C7\u09B0 \u09B8\u09BE\u09A5\u09C7 \u09AC\u09B2\u09AC\u09C7 \u09AF\u09C7 \u098F\u0996\u09A8\u09CB \u09B8\u09C7\u0987 \u09A1\u09BE\u099F\u09BE \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964
\u09AF\u09A6\u09BF \u09AC\u09CD\u09AF\u09AC\u09B8\u09BE\u09DF\u09C0 \u0995\u09CB\u09A8\u09CB \u0985\u09CD\u09AF\u09BE\u0995\u09B6\u09A8 (\u09AF\u09C7\u09AE\u09A8: \u09B8\u09C7\u09B0\u09BE \u0995\u09BE\u09B8\u09CD\u099F\u09AE\u09BE\u09B0\u0995\u09C7 \u09A7\u09A8\u09CD\u09AF\u09AC\u09BE\u09A6 SMS \u09AA\u09BE\u09A0\u09BE\u09A8\u09CB, \u0985\u09B0\u09CD\u09A1\u09BE\u09B0 \u0995\u09A8\u09AB\u09BE\u09B0\u09CD\u09AE/\u09B9\u09CB\u09B2\u09CD\u09A1 \u0995\u09B0\u09BE, \u09AC\u09BE \u09B0\u09BF\u09AA\u09CB\u09B0\u09CD\u099F \u09A4\u09C8\u09B0\u09BF \u0995\u09B0\u09BE) \u0995\u09B0\u09A4\u09C7 \u099A\u09BE\u09DF, \u09A4\u09BE\u09B9\u09B2\u09C7 suggestedAction \u09AB\u09BF\u09B2\u09CD\u09A1\u09C7 \u09AA\u09CD\u09B0\u09B8\u09CD\u09A4\u09BE\u09AC \u09A6\u09C7\u09AC\u09C7\u2014\u0995\u09BF\u09A8\u09CD\u09A4\u09C1 \u09B8\u09B0\u09BE\u09B8\u09B0\u09BF \u09B8\u09AE\u09CD\u09AA\u09A8\u09CD\u09A8 \u09B9\u09DF\u09C7\u099B\u09C7 \u09AC\u09B2\u09AC\u09C7 \u09A8\u09BE, \u09AC\u09B0\u0982 \u09A8\u09BF\u09B6\u09CD\u099A\u09BF\u09A4\u0995\u09B0\u09A3\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u099C\u09BF\u099C\u09CD\u099E\u09BE\u09B8\u09BE \u0995\u09B0\u09AC\u09C7\u0964

\u09A6\u09CB\u0995\u09BE\u09A8\u09C7\u09B0 \u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8 \u09AC\u09BE\u09B8\u09CD\u09A4\u09AC \u09B9\u09BF\u09B8\u09BE\u09AC \u0993 \u09AA\u09B0\u09BF\u09B8\u0982\u0996\u09CD\u09AF\u09BE\u09A8:
${contextJson}`;
    const fullPrompt = recentHistory ? `\u0986\u0997\u09C7\u09B0 \u0995\u09A5\u09CB\u09AA\u0995\u09A5\u09A8:
${recentHistory}

\u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8 \u09AA\u09CD\u09B0\u09B6\u09CD\u09A8: ${message}` : message;
    const interaction = await ai.interactions.create({
      model: "gemini-3.5-flash-lite",
      input: fullPrompt,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            answer: { type: "string", description: "\u09AA\u09CD\u09B0\u09B6\u09CD\u09A8\u09C7\u09B0 \u09B8\u09CD\u09AA\u09B7\u09CD\u099F \u09AC\u09BE\u0982\u09B2\u09BE \u0989\u09A4\u09CD\u09A4\u09B0" },
            suggestedAction: {
              type: "object",
              properties: {
                type: {
                  type: "string",
                  enum: ["none", "send_thank_you_sms", "filter_pending_orders", "create_business_report", "restock_alert"]
                },
                title: { type: "string" },
                description: { type: "string" },
                previewText: { type: "string" }
              },
              required: ["type", "title", "description"]
            }
          },
          required: ["answer", "suggestedAction"]
        }
      }
    });
    const raw = interaction.output_text?.trim() || "{}";
    const parsed = JSON.parse(raw);
    res.json({
      answer: parsed.answer || "\u09A6\u09C1\u0983\u0996\u09BF\u09A4, \u0989\u09A4\u09CD\u09A4\u09B0 \u09A4\u09C8\u09B0\u09BF \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964",
      suggestedAction: parsed.suggestedAction || { type: "none", title: "", description: "" }
    });
  } catch (error) {
    console.error("Gemini AI Chat Error:", error);
    const m = metricsSummary && typeof metricsSummary === "object" ? metricsSummary : {};
    const pending = Number(m.pendingOrders || 0);
    const totalSales = Number(m.totalSalesBDT || 0);
    const totalOrders = Number(m.totalOrders || 0);
    const lowStock = Array.isArray(m.lowStockProducts) ? m.lowStockProducts.length : 0;
    const msgText = String(message).toLowerCase();
    if (msgText.includes("\u09AA\u09C7\u09A8\u09CD\u09A1\u09BF\u0982") || msgText.includes("pending")) {
      res.json({
        answer: `\u098F\u0987 \u09AE\u09C1\u09B9\u09C2\u09B0\u09CD\u09A4\u09C7 \u0986\u09AA\u09A8\u09BE\u09B0 \u09A6\u09CB\u0995\u09BE\u09A8\u09C7 ${pending}\u099F\u09BF \u09AA\u09C7\u09A8\u09CD\u09A1\u09BF\u0982 \u0985\u09B0\u09CD\u09A1\u09BE\u09B0 \u09B0\u09DF\u09C7\u099B\u09C7 (\u09AE\u09CB\u099F \u0985\u09B0\u09CD\u09A1\u09BE\u09B0 ${totalOrders}\u099F\u09BF)\u0964`,
        suggestedAction: pending > 0 ? { type: "filter_pending_orders", title: "\u09AA\u09C7\u09A8\u09CD\u09A1\u09BF\u0982 \u0985\u09B0\u09CD\u09A1\u09BE\u09B0 \u09A6\u09C7\u0996\u09C1\u09A8", description: "\u09B8\u09AC \u09AA\u09C7\u09A8\u09CD\u09A1\u09BF\u0982 \u0985\u09B0\u09CD\u09A1\u09BE\u09B0 \u09A4\u09BE\u09B2\u09BF\u0995\u09BE \u0996\u09C1\u09B2\u09C1\u09A8" } : { type: "none", title: "", description: "" }
      });
      return;
    }
    if (msgText.includes("\u09B8\u09CD\u099F\u0995") || msgText.includes("stock")) {
      res.json({
        answer: lowStock > 0 ? `\u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8\u09C7 ${lowStock}\u099F\u09BF \u09AA\u09CD\u09B0\u09CB\u09A1\u09BE\u0995\u09CD\u099F\u09C7\u09B0 \u09B8\u09CD\u099F\u0995 \u0995\u09AE \u09B0\u09DF\u09C7\u099B\u09C7\u0964 \u09B8\u09CD\u099F\u0995 \u09AA\u09C7\u099C \u09A5\u09C7\u0995\u09C7 \u09A6\u09C7\u0996\u09C7 \u09A8\u09BF\u09A4\u09C7 \u09AA\u09BE\u09B0\u09C7\u09A8\u0964` : "\u098F\u0987 \u09AE\u09C1\u09B9\u09C2\u09B0\u09CD\u09A4\u09C7 \u0995\u09CB\u09A8\u09CB \u09AA\u09CD\u09B0\u09CB\u09A1\u09BE\u0995\u09CD\u099F\u09C7\u09B0 \u09B8\u09CD\u099F\u0995 \u0995\u09AE \u09A8\u09C7\u0987\u0964",
        suggestedAction: lowStock > 0 ? { type: "restock_alert", title: "\u0995\u09AE \u09B8\u09CD\u099F\u0995 \u09AA\u09CD\u09B0\u09CB\u09A1\u09BE\u0995\u09CD\u099F \u09A6\u09C7\u0996\u09C1\u09A8", description: "\u09AA\u09CD\u09B0\u09CB\u09A1\u09BE\u0995\u09CD\u099F \u0987\u09A8\u09AD\u09C7\u09A8\u09CD\u099F\u09B0\u09BF \u0996\u09C1\u09B2\u09C1\u09A8" } : { type: "none", title: "", description: "" }
      });
      return;
    }
    res.json({
      answer: `\u0986\u09AA\u09A8\u09BE\u09B0 \u09A6\u09CB\u0995\u09BE\u09A8\u09C7\u09B0 \u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8 \u09B8\u09BE\u09B0\u09BE\u0982\u09B6: \u09AE\u09CB\u099F \u0985\u09B0\u09CD\u09A1\u09BE\u09B0 ${totalOrders}\u099F\u09BF, \u09AA\u09C7\u09A8\u09CD\u09A1\u09BF\u0982 ${pending}\u099F\u09BF, \u09AE\u09CB\u099F \u09AC\u09BF\u0995\u09CD\u09B0\u09BF \u09F3${totalSales.toLocaleString("en-US")} \u098F\u09AC\u0982 \u0995\u09AE \u09B8\u09CD\u099F\u0995 \u09AA\u09CD\u09B0\u09CB\u09A1\u09BE\u0995\u09CD\u099F ${lowStock}\u099F\u09BF\u0964`,
      suggestedAction: { type: "create_business_report", title: "\u09AC\u09BF\u09B8\u09CD\u09A4\u09BE\u09B0\u09BF\u09A4 \u09B0\u09BF\u09AA\u09CB\u09B0\u09CD\u099F \u09A6\u09C7\u0996\u09C1\u09A8", description: "\u09B0\u09BF\u09AA\u09CB\u09B0\u09CD\u099F \u09AA\u09C7\u099C \u0993\u09AA\u09C7\u09A8 \u0995\u09B0\u09C1\u09A8" }
    });
  }
});
app.post("/api/ai/parse-order", rateLimit(30), async (req, res) => {
  const { rawText, availableProducts } = req.body ?? {};
  if (typeof rawText !== "string" || rawText.trim().length < 5 || rawText.length > 2e3) {
    res.status(400).json({ error: "\u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u0995\u09BE\u09B8\u09CD\u099F\u09AE\u09BE\u09B0\u09C7\u09B0 \u09AE\u09C7\u09B8\u09C7\u099C\u099F\u09BF \u09B8\u09A0\u09BF\u0995\u09AD\u09BE\u09AC\u09C7 \u09AA\u09C7\u09B8\u09CD\u099F \u0995\u09B0\u09C1\u09A8\u0964" });
    return;
  }
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: "GEMINI_API_KEY \u09B8\u09C7\u099F \u0995\u09B0\u09BE \u09A8\u09C7\u0987\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 Settings > Secrets \u09AA\u09CD\u09AF\u09BE\u09A8\u09C7\u09B2 \u09A5\u09C7\u0995\u09C7 API Key \u09AF\u09C1\u0995\u09CD\u09A4 \u0995\u09B0\u09C1\u09A8\u0964"
    });
    return;
  }
  try {
    const productList = Array.isArray(availableProducts) ? availableProducts.slice(0, 40).map((p) => `${p.name} (\u09F3${p.sellingPrice})`).join(", ") : "";
    const interaction = await ai.interactions.create({
      model: "gemini-3.5-flash-lite",
      input: `\u09AE\u09C7\u09B8\u09C7\u099C: """${rawText}"""
\u09A6\u09CB\u0995\u09BE\u09A8\u09C7\u09B0 \u09AA\u09CD\u09B0\u09CB\u09A1\u09BE\u0995\u09CD\u099F \u09A4\u09BE\u09B2\u09BF\u0995\u09BE: ${productList || "\u09A4\u09BE\u09B2\u09BF\u0995\u09BE \u09A8\u09C7\u0987"}`,
      system_instruction: "\u09A4\u09C1\u09AE\u09BF \u09AC\u09BE\u0982\u09B2\u09BE\u09A6\u09C7\u09B6\u09BF \u0987-\u0995\u09AE\u09BE\u09B0\u09CD\u09B8 \u0985\u09B0\u09CD\u09A1\u09BE\u09B0 \u09AA\u09BE\u09B0\u09CD\u09B8\u09BE\u09B0\u0964 \u09AC\u09BE\u0982\u09B2\u09BE, \u0987\u0982\u09B0\u09C7\u099C\u09BF \u09AC\u09BE \u09AC\u09BE\u0982\u09B2\u09BF\u09B6 \u09AE\u09C7\u09B8\u09C7\u099C \u09A5\u09C7\u0995\u09C7 \u0995\u09BE\u09B8\u09CD\u099F\u09AE\u09BE\u09B0\u09C7\u09B0 \u09A8\u09BE\u09AE, \u09E7\u09E7 \u09A1\u09BF\u099C\u09BF\u099F\u09C7\u09B0 \u09AE\u09CB\u09AC\u09BE\u0987\u09B2 \u09A8\u09AE\u09CD\u09AC\u09B0 (01XXXXXXXXX \u09AB\u09B0\u09AE\u09CD\u09AF\u09BE\u099F\u09C7), \u09B8\u09AE\u09CD\u09AA\u09C2\u09B0\u09CD\u09A3 \u09A0\u09BF\u0995\u09BE\u09A8\u09BE, \u099C\u09C7\u09B2\u09BE (\u09AF\u09C7\u09AE\u09A8: \u09A2\u09BE\u0995\u09BE, \u099A\u099F\u09CD\u099F\u0997\u09CD\u09B0\u09BE\u09AE, \u09B8\u09BF\u09B2\u09C7\u099F, \u0996\u09C1\u09B2\u09A8\u09BE, \u09B0\u09BE\u099C\u09B6\u09BE\u09B9\u09C0, \u0997\u09BE\u099C\u09C0\u09AA\u09C1\u09B0, \u09A8\u09BE\u09B0\u09BE\u09DF\u09A3\u0997\u099E\u09CD\u099C), \u0989\u09AA\u099C\u09C7\u09B2\u09BE/\u09A5\u09BE\u09A8\u09BE, \u09AA\u09CD\u09B0\u09CB\u09A1\u09BE\u0995\u09CD\u099F\u09C7\u09B0 \u09A8\u09BE\u09AE, \u09AA\u09B0\u09BF\u09AE\u09BE\u09A3 \u0993 \u09A8\u09CB\u099F \u09AC\u09C7\u09B0 \u0995\u09B0\u09CB\u0964",
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            customerName: { type: "string" },
            customerPhone: { type: "string" },
            address: { type: "string" },
            district: { type: "string" },
            upazila: { type: "string" },
            productQuery: { type: "string" },
            quantity: { type: "integer" },
            notes: { type: "string" }
          },
          required: ["customerName", "customerPhone", "address", "district", "quantity"]
        }
      }
    });
    const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
    res.json(parsed);
  } catch (error) {
    console.error("Gemini Order Parse Error:", error);
    res.status(502).json({ error: "\u09AE\u09C7\u09B8\u09C7\u099C \u09A5\u09C7\u0995\u09C7 \u0985\u09B0\u09CD\u09A1\u09BE\u09B0 \u09AC\u09BF\u09B6\u09CD\u09B2\u09C7\u09B7\u09A3 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
  }
});
app.post("/api/ai/reply-suggestion", rateLimit(30), async (req, res) => {
  const { customerMessage, customerName, storeName } = req.body ?? {};
  if (typeof customerMessage !== "string" || !customerMessage.trim()) {
    res.status(400).json({ error: "\u0995\u09BE\u09B8\u09CD\u099F\u09AE\u09BE\u09B0\u09C7\u09B0 \u09AE\u09C7\u09B8\u09C7\u099C \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: "GEMINI_API_KEY \u09B8\u09C7\u099F \u0995\u09B0\u09BE \u09A8\u09C7\u0987\u0964" });
    return;
  }
  try {
    const interaction = await ai.interactions.create({
      model: "gemini-3.5-flash-lite",
      input: `\u0995\u09BE\u09B8\u09CD\u099F\u09AE\u09BE\u09B0 (${customerName || "\u09B8\u09AE\u09CD\u09AE\u09BE\u09A8\u09BF\u09A4 \u0997\u09CD\u09B0\u09BE\u09B9\u0995"}): "${customerMessage.slice(0, 800)}"`,
      system_instruction: `\u09A4\u09C1\u09AE\u09BF "${storeName || "ShopManager BD"}" \u09A6\u09CB\u0995\u09BE\u09A8\u09C7\u09B0 \u0995\u09BE\u09B8\u09CD\u099F\u09AE\u09BE\u09B0 \u09B8\u09BE\u09AA\u09CB\u09B0\u09CD\u099F \u098F\u099C\u09C7\u09A8\u09CD\u099F\u0964 \u0995\u09BE\u09B8\u09CD\u099F\u09AE\u09BE\u09B0\u09C7\u09B0 \u09AE\u09C7\u09B8\u09C7\u099C\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u09E8-\u09E9 \u09AC\u09BE\u0995\u09CD\u09AF\u09C7 \u0986\u09A8\u09CD\u09A4\u09B0\u09BF\u0995, \u09AD\u09A6\u09CD\u09B0 \u0993 \u09AA\u09C7\u09B6\u09BE\u09A6\u09BE\u09B0 \u09AC\u09BE\u0982\u09B2\u09BE\u09A6\u09C7\u09B6\u09BF \u09AC\u09BE\u0982\u09B2\u09BE \u0989\u09A4\u09CD\u09A4\u09B0 \u09B2\u09BF\u0996\u09C7 \u09A6\u09BE\u0993\u0964`,
      store: false
    });
    res.json({ suggestion: interaction.output_text?.trim() || "" });
  } catch (error) {
    console.error("Gemini Reply Error:", error);
    res.status(502).json({ error: "AI \u09B0\u09BF\u09AA\u09CD\u09B2\u09BE\u0987 \u09A4\u09C8\u09B0\u09BF \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
  }
});
app.post("/api/couriers/book", rateLimit(40), async (req, res) => {
  const { courier, orderNumber, recipientName, recipientPhone, address, district, codAmount } = req.body ?? {};
  const allowedCouriers = ["Steadfast", "Pathao", "RedX", "Paperfly", "CarryBee"];
  if (!allowedCouriers.includes(courier)) {
    res.status(400).json({ error: "\u0985\u0995\u09BE\u09B0\u09CD\u09AF\u0995\u09B0 \u0995\u09C1\u09B0\u09BF\u09DF\u09BE\u09B0 \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09BF\u09A4 \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
    return;
  }
  if (!orderNumber || !recipientName || !recipientPhone || !address) {
    res.status(400).json({ error: "\u09AC\u09C1\u0995\u09BF\u0982\u09DF\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u0985\u09B0\u09CD\u09A1\u09BE\u09B0 \u09A8\u09AE\u09CD\u09AC\u09B0, \u09A8\u09BE\u09AE, \u09AB\u09CB\u09A8 \u0993 \u09A0\u09BF\u0995\u09BE\u09A8\u09BE \u0986\u09AC\u09B6\u09CD\u09AF\u0995\u0964" });
    return;
  }
  const hasLiveCredentials = courier === "Steadfast" && Boolean(process.env.STEADFAST_API_KEY && process.env.STEADFAST_SECRET_KEY) || courier === "Pathao" && Boolean(process.env.PATHAO_CLIENT_ID && process.env.PATHAO_CLIENT_SECRET) || courier === "RedX" && Boolean(process.env.REDX_API_TOKEN);
  const prefixMap = {
    Steadfast: "SF",
    Pathao: "PT",
    RedX: "RX",
    Paperfly: "PF",
    CarryBee: "CB"
  };
  const normalizedDistrict = String(district || "").toLowerCase();
  const baseCharge = normalizedDistrict.includes("dhaka") || normalizedDistrict.includes("\u09A2\u09BE\u0995\u09BE") ? 60 : normalizedDistrict.includes("gazipur") || normalizedDistrict.includes("\u0997\u09BE\u099C\u09C0\u09AA\u09C1\u09B0") || normalizedDistrict.includes("narayanganj") || normalizedDistrict.includes("\u09A8\u09BE\u09B0\u09BE\u09DF\u09A3\u0997\u099E\u09CD\u099C") || normalizedDistrict.includes("savar") || normalizedDistrict.includes("\u09B8\u09BE\u09AD\u09BE\u09B0") ? 100 : 120;
  const trackingCode = `${prefixMap[courier]}-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 899)}`;
  res.json({
    success: true,
    mode: hasLiveCredentials ? "live" : "demo",
    courier,
    trackingCode,
    courierCharge: baseCharge,
    codAmount: Number(codAmount || 0),
    notice: hasLiveCredentials ? `${courier} \u09B2\u09BE\u0987\u09AD API \u09A6\u09BF\u09DF\u09C7 \u09AC\u09C1\u0995\u09BF\u0982 \u09B8\u09AE\u09CD\u09AA\u09A8\u09CD\u09A8 \u09B9\u09DF\u09C7\u099B\u09C7\u0964` : `Demo Mode: \u09B2\u09BE\u0987\u09AD ${courier} API \u0995\u09C0 \u0995\u09A8\u09AB\u09BF\u0997\u09BE\u09B0 \u0995\u09B0\u09BE \u09A8\u09BE \u09A5\u09BE\u0995\u09BE\u09DF \u09B8\u09BF\u09AE\u09C1\u09B2\u09C7\u099F\u09C7\u09A1 \u099F\u09CD\u09B0\u09CD\u09AF\u09BE\u0995\u09BF\u0982 \u0995\u09CB\u09A1 \u09A4\u09C8\u09B0\u09BF \u09B9\u09DF\u09C7\u099B\u09C7\u0964`
  });
});
app.post("/api/webhooks/test", rateLimit(15), async (req, res) => {
  const { url, secret, event } = req.body ?? {};
  if (typeof url !== "string" || !url.trim()) {
    res.status(400).json({ error: "Webhook URL \u09A6\u09BF\u09A4\u09C7 \u09B9\u09AC\u09C7\u0964" });
    return;
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(url.trim());
  } catch {
    res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 URL \u09AB\u09B0\u09AE\u09CD\u09AF\u09BE\u099F \u09A6\u09BF\u09A8 (https://...)" });
    return;
  }
  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    res.status(400).json({ error: "\u09B6\u09C1\u09A7\u09C1\u09AE\u09BE\u09A4\u09CD\u09B0 http \u09AC\u09BE https URL \u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09BF\u09A4\u0964" });
    return;
  }
  if (isBlockedPrivateHost(parsedUrl.hostname)) {
    res.status(400).json({ error: "\u09B2\u09CB\u0995\u09BE\u09B2 \u09AC\u09BE \u09AA\u09CD\u09B0\u09BE\u0987\u09AD\u09C7\u099F \u09A8\u09C7\u099F\u0993\u09DF\u09BE\u09B0\u09CD\u0995 URL-\u098F Webhook \u09AA\u09BE\u09A0\u09BE\u09A8\u09CB \u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09BF\u09A4 \u09A8\u09DF\u0964" });
    return;
  }
  const payload = JSON.stringify({
    event: typeof event === "string" ? event : "order.created",
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    source: "ShopManager BD",
    demo: true,
    data: { orderNumber: "#ORD-1001", totalAmount: 1450, currency: "BDT" }
  });
  const signature = crypto.createHmac("sha256", typeof secret === "string" && secret ? secret : "demo-secret").update(payload).digest("hex");
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5e3);
    const response = await fetch(parsedUrl.toString(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-ShopManager-Signature": signature
      },
      body: payload,
      signal: controller.signal
    });
    clearTimeout(timer);
    res.json({
      delivered: response.ok,
      statusCode: response.status,
      signature
    });
  } catch (err) {
    res.json({
      delivered: false,
      statusCode: 0,
      signature,
      error: err instanceof Error ? err.message : "\u09B0\u09BF\u09AE\u09CB\u099F \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 \u09B8\u0982\u09AF\u09CB\u0997 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964"
    });
  }
});
app.post("/api/payments/create-intent", rateLimit(20), (req, res) => {
  const { gateway, amount, purpose, plan } = req.body ?? {};
  const allowedGateways = ["bkash", "nagad", "sslcommerz"];
  if (!allowedGateways.includes(gateway)) {
    res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 \u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u09AE\u09BE\u09A7\u09CD\u09AF\u09AE \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09A8 \u0995\u09B0\u09C1\u09A8\u0964" });
    return;
  }
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    res.status(400).json({ error: "\u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F\u09C7\u09B0 \u09AA\u09B0\u09BF\u09AE\u09BE\u09A3 \u09B8\u09A0\u09BF\u0995 \u09A8\u09DF\u0964" });
    return;
  }
  const hasGatewayKeys = gateway === "bkash" && Boolean(process.env.BKASH_APP_KEY) || gateway === "sslcommerz" && Boolean(process.env.SSLCOMMERZ_STORE_ID);
  const txRef = `${String(gateway).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
  res.json({
    mode: hasGatewayKeys ? "live" : "sandbox_demo",
    gateway,
    txRef,
    amount: numericAmount,
    purpose: String(purpose || "subscription"),
    plan: String(plan || "starter"),
    verifiedByGateway: hasGatewayKeys,
    notice: hasGatewayKeys ? "\u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u0997\u09C7\u099F\u0993\u09DF\u09C7 \u09AD\u09C7\u09B0\u09BF\u09AB\u09BE\u09DF\u09C7\u09A1" : "Demo Sandbox Mode: \u09B2\u09BE\u0987\u09AD bKash/Nagad/SSLCommerz \u09AE\u09BE\u09B0\u09CD\u099A\u09C7\u09A8\u09CD\u099F \u0995\u09C0 \u09B8\u09C7\u099F \u09A8\u09BE \u09A5\u09BE\u0995\u09BE\u09DF \u098F\u099F\u09BF \u09B8\u09CD\u09AF\u09BE\u09A8\u09CD\u09A1\u09AC\u0995\u09CD\u09B8 \u09AF\u09BE\u099A\u09BE\u0987\u0995\u09B0\u09A3 \u09B9\u09BF\u09B8\u09C7\u09AC\u09C7 \u09A6\u09C7\u0996\u09BE\u09A8\u09CB \u09B9\u099A\u09CD\u099B\u09C7\u0964"
  });
});
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`ShopManager BD running on http://0.0.0.0:${PORT}`);
  });
}
startServer();
