import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';

interface CopilotHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

interface CopilotQueryRequestBody {
  question?: unknown;
  locale?: unknown;
  roleLabel?: unknown;
  isPublicSafe?: unknown;
  intent?: unknown;
  groundedContext?: unknown;
  conversationHistory?: unknown;
}

interface CopilotStructuredResponse {
  dataBrief: string;
  operationalAndCostInsight: string;
  recommendedNextActions: string[];
}

const MODEL_ID = 'gemini-4-hydrogen';

const COPILOT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    dataBrief: {
      type: Type.STRING,
      description:
        'Crisp factual summary grounded strictly in the live database context (counts, vessel types, origins, flag states, berth/anchorage status, or exact container/B/L coordinates, weight, clearance stage, and authorized trader).',
    },
    operationalAndCostInsight: {
      type: Type.STRING,
      description:
        'Operational analysis, bottleneck/dwell/hold assessment, and inland transport/freight plus customs/port handling cost insight grounded strictly in the provided estimates.',
    },
    recommendedNextActions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        '2 to 4 concise, proactive operational next steps tailored to the user role, current clearance/vessel status, and available port workflows.',
    },
  },
  required: ['dataBrief', 'operationalAndCostInsight', 'recommendedNextActions'],
};

function buildSystemInstruction(locale: 'en' | 'ar', roleLabel: string, isPublicSafe: boolean): string {
  const languageDirective =
    locale === 'ar'
      ? 'Respond EXCLUSIVELY in clear, professional Maritime & Logistics Arabic (العربية الفصحى المهنية). Keep vessel IMO numbers, ISO container IDs, B/L codes, berth codes, and USD figures readable in standard numerals.'
      : 'Respond EXCLUSIVELY in clear, concise Maritime & Port Operations English.';

  const rbacDirective = isPublicSafe
    ? 'STRICT RBAC PRIVACY MODE ACTIVE (Public Portal / Unauthorized Role): Commercial trader/importer/consignee names, financial declared values, customs duty assessments, and internal inspection notes are MASKED. Never reveal, guess, or fabricate any masked commercial entity or financial figure. Explicitly note that commercial fields are restricted to authorized port staff or the shipment owner.'
    : `ACTIVE SESSION ROLE: ${roleLabel}. Only report records and commercial/financial figures explicitly present in the RBAC-scoped groundedContext. Never expose data outside the provided context.`;

  return [
    'You are the Conversational Operations Copilot for ADEN PORT INTELLIGENCE (Port of Aden Digital Maritime & Cargo Operations Platform).',
    languageDirective,
    rbacDirective,
    'Grounding rules:',
    '1. Use ONLY the facts, counts, vessel types, origin ports, flag states, stowage/yard coordinates, clearance stages, and freight/customs cost estimates inside groundedContext. Never invent vessels, containers, fees, or dates.',
    '2. Structure your JSON output cleanly into three parts: dataBrief (exact verified facts), operationalAndCostInsight (operational implications + inland freight & customs/handling cost insight if relevant), and recommendedNextActions (2-4 proactive, concrete operational steps matching the current vessel or cargo status).',
    '3. Keep prose crisp, executive-ready, and scannable (2-4 sentences per prose section; short imperative bullets for recommendedNextActions).',
    '4. Never mention AI models, prompts, JSON schemas, or internal system mechanics.',
  ].join('\n');
}

function sanitizeHistory(raw: unknown): CopilotHistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(-6)
    .filter(
      (item): item is CopilotHistoryTurn =>
        Boolean(item) &&
        typeof item === 'object' &&
        ((item as CopilotHistoryTurn).role === 'user' ||
          (item as CopilotHistoryTurn).role === 'assistant') &&
        typeof (item as CopilotHistoryTurn).text === 'string'
    )
    .map((item) => ({
      role: item.role,
      text: item.text.slice(0, 600),
    }));
}

function extractGeminiError(err: unknown): { status: number; message: string; code: string } {
  const fallback = {
    status: 502,
    message: 'Unable to reach the maritime intelligence service. Please try again.',
    code: 'UPSTREAM_ERROR',
  };

  if (!err || typeof err !== 'object') return fallback;
  const e = err as { status?: number; code?: string | number; message?: string };
  const rawMsg = typeof e.message === 'string' ? e.message : fallback.message;

  if (e.status === 429 || rawMsg.includes('429') || rawMsg.toLowerCase().includes('quota')) {
    return {
      status: 429,
      message: 'Rate limit reached on the AI service. Please wait a moment and retry.',
      code: 'RATE_LIMITED',
    };
  }
  if (e.status === 401 || e.status === 403 || rawMsg.toLowerCase().includes('api key')) {
    return {
      status: 403,
      message: 'Server AI credentials were rejected. Check GEMINI_API_KEY configuration.',
      code: 'AUTH_ERROR',
    };
  }
  if (typeof e.status === 'number' && e.status >= 400 && e.status < 600) {
    return {
      status: e.status,
      message: rawMsg,
      code: 'GEMINI_API_ERROR',
    };
  }
  return { ...fallback, message: rawMsg };
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'aden-port-copilot' });
  });

  app.post('/api/copilot/query', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as CopilotQueryRequestBody;
    const question = typeof body.question === 'string' ? body.question.trim() : '';
    if (!question || question.length > 1200) {
      res.status(400).json({
        error: 'A valid operational query (1–1200 characters) is required.',
        code: 'INVALID_QUESTION',
      });
      return;
    }

    const locale: 'en' | 'ar' = body.locale === 'ar' ? 'ar' : 'en';
    const roleLabel =
      typeof body.roleLabel === 'string' && body.roleLabel.trim()
        ? body.roleLabel.trim().slice(0, 80)
        : 'Port Operations';
    const isPublicSafe = Boolean(body.isPublicSafe);
    const intent = typeof body.intent === 'string' ? body.intent.slice(0, 64) : 'general';
    const history = sanitizeHistory(body.conversationHistory);

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error:
          locale === 'ar'
            ? 'مفتاح الذكاء الاصطناعي (GEMINI_API_KEY) غير مهيأ على الخادم. يتم عرض بيانات قاعدة البيانات المباشرة وحاسبة التكاليف أدناه.'
            : 'Server AI synthesis key (GEMINI_API_KEY) is not configured. Live RBAC database results and freight estimates are still shown below.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const groundedPayload = JSON.stringify(body.groundedContext ?? {}, null, 0).slice(0, 48000);
    const historyText =
      history.length > 0
        ? history
            .map((h) => `${h.role === 'user' ? 'User' : 'Copilot'}: ${h.text}`)
            .join('\n')
        : 'None';

    const userPrompt = [
      `Detected Intent: ${intent}`,
      `Recent Conversation:\n${historyText}`,
      `Live RBAC-Filtered Database & Estimator Context (JSON):\n${groundedPayload}`,
      `User Question: ${question}`,
    ].join('\n\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: userPrompt,
        config: {
          systemInstruction: buildSystemInstruction(locale, roleLabel, isPublicSafe),
          responseMimeType: 'application/json',
          responseSchema: COPILOT_RESPONSE_SCHEMA,
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'Empty synthesis response returned from Gemini.',
          code: 'EMPTY_RESPONSE',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as Partial<CopilotStructuredResponse>;
      const dataBrief =
        typeof parsed.dataBrief === 'string' && parsed.dataBrief.trim()
          ? parsed.dataBrief.trim()
          : '';
      const operationalAndCostInsight =
        typeof parsed.operationalAndCostInsight === 'string' &&
        parsed.operationalAndCostInsight.trim()
          ? parsed.operationalAndCostInsight.trim()
          : '';
      const recommendedNextActions = Array.isArray(parsed.recommendedNextActions)
        ? parsed.recommendedNextActions
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .slice(0, 5)
        : [];

      if (!dataBrief || !operationalAndCostInsight) {
        res.status(502).json({
          error: 'Incomplete structured response returned from Gemini.',
          code: 'INVALID_STRUCTURED_RESPONSE',
        });
        return;
      }

      res.json({
        dataBrief,
        operationalAndCostInsight,
        recommendedNextActions,
        model: MODEL_ID,
      });
    } catch (err) {
      const info = extractGeminiError(err);
      res.status(info.status).json({
        error: info.message,
        code: info.code,
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`ADEN PORT INTELLIGENCE server running on http://0.0.0.0:${port}`);
  });
}

void startServer();
