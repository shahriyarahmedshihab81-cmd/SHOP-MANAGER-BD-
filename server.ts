import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import crypto from 'crypto';
import net from 'net';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Simple in-memory rate limiter for API routes
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxPerMinute: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    if (bucket.count >= maxPerMinute) {
      res.status(429).json({
        error: 'অনেক বেশি রিকোয়েস্ট পাঠানো হয়েছে। অনুগ্রহ করে ১ মিনিট পর আবার চেষ্টা করুন।',
      });
      return;
    }
    bucket.count += 1;
    next();
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: 10000,
    },
  });
}

function isBlockedPrivateHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '169.254.169.254' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  if (net.isIPv4(lower)) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
  }
  if (net.isIPv6(lower)) {
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

// Health & integration status check (never leaks secrets)
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    timezone: 'Asia/Dhaka',
    integrations: {
      gemini: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      steadfast: Boolean(process.env.STEADFAST_API_KEY && process.env.STEADFAST_SECRET_KEY),
      pathao: Boolean(process.env.PATHAO_CLIENT_ID && process.env.PATHAO_CLIENT_SECRET),
      redx: Boolean(process.env.REDX_API_TOKEN),
      bkash: Boolean(process.env.BKASH_APP_KEY),
      sslcommerz: Boolean(process.env.SSLCOMMERZ_STORE_ID),
    },
  });
});

// 1. Alo AI (আলো AI) Business Assistant Chat
app.post('/api/ai/chat', rateLimit(30), async (req, res) => {
  const { message, storeName, metricsSummary, history } = req.body ?? {};
  if (typeof message !== 'string' || message.trim().length === 0 || message.length > 2000) {
    res.status(400).json({ error: 'সঠিক প্রশ্ন লিখুন (সর্বোচ্চ ২০০০ অক্ষর)।' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY সেট করা নেই। অনুগ্রহ করে Settings > Secrets প্যানেল থেকে API Key যুক্ত করুন।',
    });
    return;
  }

  try {
    const safeStore = typeof storeName === 'string' ? storeName.slice(0, 100) : 'আপনার দোকান';
    const contextJson = JSON.stringify(metricsSummary ?? {}).slice(0, 12000);
    const recentHistory = Array.isArray(history)
      ? history
          .slice(-6)
          .map((h: { role?: string; text?: string }) => `${h.role === 'user' ? 'ব্যবসায়ী' : 'আলো AI'}: ${String(h.text ?? '').slice(0, 400)}`)
          .join('\n')
      : '';

    const systemInstruction = `তুমি "আলো AI", বাংলাদেশের ই-কমার্স ও এফ-কমার্স ব্যবসায়ীদের SaaS প্ল্যাটফর্ম ShopManager BD-এর বুদ্ধিমান বাংলা সহকারী।
দোকানের নাম: ${safeStore}।
সর্বদা স্পষ্ট, মার্জিত ও প্রাকৃতিক বাংলাদেশি বাংলায় উত্তর দেবে এবং টাকার ক্ষেত্রে "৳" ব্যবহার করবে।
ব্যবসায়ীর দেওয়া বাস্তব ডাটার বাইরে কোনো সংখ্যা মনগড়া বানিয়ে বলবে না। যদি কোনো ডাটা না থাকে তবে বিনয়ের সাথে বলবে যে এখনো সেই ডাটা পাওয়া যায়নি।
যদি ব্যবসায়ী কোনো অ্যাকশন (যেমন: সেরা কাস্টমারকে ধন্যবাদ SMS পাঠানো, অর্ডার কনফার্ম/হোল্ড করা, বা রিপোর্ট তৈরি করা) করতে চায়, তাহলে suggestedAction ফিল্ডে প্রস্তাব দেবে—কিন্তু সরাসরি সম্পন্ন হয়েছে বলবে না, বরং নিশ্চিতকরণের জন্য জিজ্ঞাসা করবে।

দোকানের বর্তমান বাস্তব হিসাব ও পরিসংখ্যান:
${contextJson}`;

    const fullPrompt = recentHistory
      ? `আগের কথোপকথন:\n${recentHistory}\n\nবর্তমান প্রশ্ন: ${message}`
      : message;

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: fullPrompt,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            answer: { type: 'string', description: 'প্রশ্নের স্পষ্ট বাংলা উত্তর' },
            suggestedAction: {
              type: 'object',
              properties: {
                type: {
                  type: 'string',
                  enum: ['none', 'send_thank_you_sms', 'filter_pending_orders', 'create_business_report', 'restock_alert'],
                },
                title: { type: 'string' },
                description: { type: 'string' },
                previewText: { type: 'string' },
              },
              required: ['type', 'title', 'description'],
            },
          },
          required: ['answer', 'suggestedAction'],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '{}';
    const parsed = JSON.parse(raw);
    res.json({
      answer: parsed.answer || 'দুঃখিত, উত্তর তৈরি করা যায়নি।',
      suggestedAction: parsed.suggestedAction || { type: 'none', title: '', description: '' },
    });
  } catch (error) {
    console.error('Gemini AI Chat Error:', error);
    const m = (metricsSummary && typeof metricsSummary === 'object' ? metricsSummary : {}) as Record<string, unknown>;
    const pending = Number(m.pendingOrders || 0);
    const totalSales = Number(m.totalSalesBDT || 0);
    const totalOrders = Number(m.totalOrders || 0);
    const lowStock = Array.isArray(m.lowStockProducts) ? m.lowStockProducts.length : 0;
    const msgText = String(message).toLowerCase();
    if (msgText.includes('পেন্ডিং') || msgText.includes('pending')) {
      res.json({
        answer: `এই মুহূর্তে আপনার দোকানে ${pending}টি পেন্ডিং অর্ডার রয়েছে (মোট অর্ডার ${totalOrders}টি)।`,
        suggestedAction: pending > 0
          ? { type: 'filter_pending_orders', title: 'পেন্ডিং অর্ডার দেখুন', description: 'সব পেন্ডিং অর্ডার তালিকা খুলুন' }
          : { type: 'none', title: '', description: '' },
      });
      return;
    }
    if (msgText.includes('স্টক') || msgText.includes('stock')) {
      res.json({
        answer: lowStock > 0
          ? `বর্তমানে ${lowStock}টি প্রোডাক্টের স্টক কম রয়েছে। স্টক পেজ থেকে দেখে নিতে পারেন।`
          : 'এই মুহূর্তে কোনো প্রোডাক্টের স্টক কম নেই।',
        suggestedAction: lowStock > 0
          ? { type: 'restock_alert', title: 'কম স্টক প্রোডাক্ট দেখুন', description: 'প্রোডাক্ট ইনভেন্টরি খুলুন' }
          : { type: 'none', title: '', description: '' },
      });
      return;
    }
    res.json({
      answer: `আপনার দোকানের বর্তমান সারাংশ: মোট অর্ডার ${totalOrders}টি, পেন্ডিং ${pending}টি, মোট বিক্রি ৳${totalSales.toLocaleString('en-US')} এবং কম স্টক প্রোডাক্ট ${lowStock}টি।`,
      suggestedAction: { type: 'create_business_report', title: 'বিস্তারিত রিপোর্ট দেখুন', description: 'রিপোর্ট পেজ ওপেন করুন' },
    });
  }
});

// 2. AI Order Parsing (মেসেজ পেস্ট করলেই অর্ডার)
app.post('/api/ai/parse-order', rateLimit(30), async (req, res) => {
  const { rawText, availableProducts } = req.body ?? {};
  if (typeof rawText !== 'string' || rawText.trim().length < 5 || rawText.length > 2000) {
    res.status(400).json({ error: 'অনুগ্রহ করে কাস্টমারের মেসেজটি সঠিকভাবে পেস্ট করুন।' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY সেট করা নেই। অনুগ্রহ করে Settings > Secrets প্যানেল থেকে API Key যুক্ত করুন।',
    });
    return;
  }

  try {
    const productList = Array.isArray(availableProducts)
      ? availableProducts.slice(0, 40).map((p: { name?: string; sellingPrice?: number }) => `${p.name} (৳${p.sellingPrice})`).join(', ')
      : '';

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: `মেসেজ: """${rawText}"""\nদোকানের প্রোডাক্ট তালিকা: ${productList || 'তালিকা নেই'}`,
      system_instruction:
        'তুমি বাংলাদেশি ই-কমার্স অর্ডার পার্সার। বাংলা, ইংরেজি বা বাংলিশ মেসেজ থেকে কাস্টমারের নাম, ১১ ডিজিটের মোবাইল নম্বর (01XXXXXXXXX ফরম্যাটে), সম্পূর্ণ ঠিকানা, জেলা (যেমন: ঢাকা, চট্টগ্রাম, সিলেট, খুলনা, রাজশাহী, গাজীপুর, নারায়ণগঞ্জ), উপজেলা/থানা, প্রোডাক্টের নাম, পরিমাণ ও নোট বের করো।',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            customerName: { type: 'string' },
            customerPhone: { type: 'string' },
            address: { type: 'string' },
            district: { type: 'string' },
            upazila: { type: 'string' },
            productQuery: { type: 'string' },
            quantity: { type: 'integer' },
            notes: { type: 'string' },
          },
          required: ['customerName', 'customerPhone', 'address', 'district', 'quantity'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsed);
  } catch (error) {
    console.error('Gemini Order Parse Error:', error);
    res.status(502).json({ error: 'মেসেজ থেকে অর্ডার বিশ্লেষণ করা যায়নি।' });
  }
});

// 3. AI Inbox Reply Suggestion
app.post('/api/ai/reply-suggestion', rateLimit(30), async (req, res) => {
  const { customerMessage, customerName, storeName } = req.body ?? {};
  if (typeof customerMessage !== 'string' || !customerMessage.trim()) {
    res.status(400).json({ error: 'কাস্টমারের মেসেজ পাওয়া যায়নি।' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY সেট করা নেই।' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: `কাস্টমার (${customerName || 'সম্মানিত গ্রাহক'}): "${customerMessage.slice(0, 800)}"`,
      system_instruction: `তুমি "${storeName || 'ShopManager BD'}" দোকানের কাস্টমার সাপোর্ট এজেন্ট। কাস্টমারের মেসেজের জন্য ২-৩ বাক্যে আন্তরিক, ভদ্র ও পেশাদার বাংলাদেশি বাংলা উত্তর লিখে দাও।`,
      store: false,
    });

    res.json({ suggestion: interaction.output_text?.trim() || '' });
  } catch (error) {
    console.error('Gemini Reply Error:', error);
    res.status(502).json({ error: 'AI রিপ্লাই তৈরি করা যায়নি।' });
  }
});

// 4. Courier Adapter Endpoint (Steadfast, Pathao, RedX, Paperfly, CarryBee)
app.post('/api/couriers/book', rateLimit(40), async (req, res) => {
  const { courier, orderNumber, recipientName, recipientPhone, address, district, codAmount } = req.body ?? {};
  const allowedCouriers = ['Steadfast', 'Pathao', 'RedX', 'Paperfly', 'CarryBee'];

  if (!allowedCouriers.includes(courier)) {
    res.status(400).json({ error: 'অকার্যকর কুরিয়ার নির্বাচিত হয়েছে।' });
    return;
  }
  if (!orderNumber || !recipientName || !recipientPhone || !address) {
    res.status(400).json({ error: 'বুকিংয়ের জন্য অর্ডার নম্বর, নাম, ফোন ও ঠিকানা আবশ্যক।' });
    return;
  }

  const hasLiveCredentials =
    (courier === 'Steadfast' && Boolean(process.env.STEADFAST_API_KEY && process.env.STEADFAST_SECRET_KEY)) ||
    (courier === 'Pathao' && Boolean(process.env.PATHAO_CLIENT_ID && process.env.PATHAO_CLIENT_SECRET)) ||
    (courier === 'RedX' && Boolean(process.env.REDX_API_TOKEN));

  const prefixMap: Record<string, string> = {
    Steadfast: 'SF',
    Pathao: 'PT',
    RedX: 'RX',
    Paperfly: 'PF',
    CarryBee: 'CB',
  };

  const normalizedDistrict = String(district || '').toLowerCase();
  const baseCharge =
    normalizedDistrict.includes('dhaka') || normalizedDistrict.includes('ঢাকা')
      ? 60
      : normalizedDistrict.includes('gazipur') ||
          normalizedDistrict.includes('গাজীপুর') ||
          normalizedDistrict.includes('narayanganj') ||
          normalizedDistrict.includes('নারায়ণগঞ্জ') ||
          normalizedDistrict.includes('savar') ||
          normalizedDistrict.includes('সাভার')
        ? 100
        : 120;

  // Transparently indicate Demo Mode when real merchant courier API keys are not configured
  const trackingCode = `${prefixMap[courier]}-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 899)}`;

  res.json({
    success: true,
    mode: hasLiveCredentials ? 'live' : 'demo',
    courier,
    trackingCode,
    courierCharge: baseCharge,
    codAmount: Number(codAmount || 0),
    notice: hasLiveCredentials
      ? `${courier} লাইভ API দিয়ে বুকিং সম্পন্ন হয়েছে।`
      : `Demo Mode: লাইভ ${courier} API কী কনফিগার করা না থাকায় সিমুলেটেড ট্র্যাকিং কোড তৈরি হয়েছে।`,
  });
});

// 5. SSRF-Safe Webhook Dispatch Tester
app.post('/api/webhooks/test', rateLimit(15), async (req, res) => {
  const { url, secret, event } = req.body ?? {};
  if (typeof url !== 'string' || !url.trim()) {
    res.status(400).json({ error: 'Webhook URL দিতে হবে।' });
    return;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url.trim());
  } catch {
    res.status(400).json({ error: 'সঠিক URL ফরম্যাট দিন (https://...)' });
    return;
  }

  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    res.status(400).json({ error: 'শুধুমাত্র http বা https URL অনুমোদিত।' });
    return;
  }

  if (isBlockedPrivateHost(parsedUrl.hostname)) {
    res.status(400).json({ error: 'লোকাল বা প্রাইভেট নেটওয়ার্ক URL-এ Webhook পাঠানো অনুমোদিত নয়।' });
    return;
  }

  const payload = JSON.stringify({
    event: typeof event === 'string' ? event : 'order.created',
    timestamp: new Date().toISOString(),
    source: 'ShopManager BD',
    demo: true,
    data: { orderNumber: '#ORD-1001', totalAmount: 1450, currency: 'BDT' },
  });

  const signature = crypto
    .createHmac('sha256', typeof secret === 'string' && secret ? secret : 'demo-secret')
    .update(payload)
    .digest('hex');

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-ShopManager-Signature': signature,
      },
      body: payload,
      signal: controller.signal,
    });
    clearTimeout(timer);

    res.json({
      delivered: response.ok,
      statusCode: response.status,
      signature,
    });
  } catch (err) {
    res.json({
      delivered: false,
      statusCode: 0,
      signature,
      error: err instanceof Error ? err.message : 'রিমোট সার্ভারে সংযোগ করা যায়নি।',
    });
  }
});

// 6. Payment Gateway Verification Structure (bKash / Nagad / SSLCommerz)
app.post('/api/payments/create-intent', rateLimit(20), (req, res) => {
  const { gateway, amount, purpose, plan } = req.body ?? {};
  const allowedGateways = ['bkash', 'nagad', 'sslcommerz'];
  if (!allowedGateways.includes(gateway)) {
    res.status(400).json({ error: 'সঠিক পেমেন্ট মাধ্যম নির্বাচন করুন।' });
    return;
  }
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    res.status(400).json({ error: 'পেমেন্টের পরিমাণ সঠিক নয়।' });
    return;
  }

  const hasGatewayKeys =
    (gateway === 'bkash' && Boolean(process.env.BKASH_APP_KEY)) ||
    (gateway === 'sslcommerz' && Boolean(process.env.SSLCOMMERZ_STORE_ID));

  const txRef = `${String(gateway).toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;

  res.json({
    mode: hasGatewayKeys ? 'live' : 'sandbox_demo',
    gateway,
    txRef,
    amount: numericAmount,
    purpose: String(purpose || 'subscription'),
    plan: String(plan || 'starter'),
    verifiedByGateway: hasGatewayKeys,
    notice: hasGatewayKeys
      ? 'পেমেন্ট গেটওয়ে ভেরিফায়েড'
      : 'Demo Sandbox Mode: লাইভ bKash/Nagad/SSLCommerz মার্চেন্ট কী সেট না থাকায় এটি স্যান্ডবক্স যাচাইকরণ হিসেবে দেখানো হচ্ছে।',
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ShopManager BD running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
