import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

interface CatalogHabitSummary {
  id: string;
  pillar: string;
  tier: number;
  habitElo: number;
  name: string;
  fixesProblem: string;
  timeNeeded: string;
  timeWindow?: string;
}

const ONBOARDING_SCHEMA = {
  type: 'object',
  properties: {
    startingElo: {
      type: 'integer',
      description: 'Realistic starting score strictly between 500 and 1300 based on daily rhythm, consistency, strengths, and friction (NOT max pushups alone).',
    },
    primaryBottleneck: {
      type: 'string',
      description: 'Short, warm, human 1-line focus summary strictly under 9 words (no "inconsistent execution", "baseline", or corporate jargon). Example: "Build steady mornings and protect your focus."',
    },
    selectedHabitIds: {
      type: 'array',
      items: { type: 'string' },
      description: '4 exact habit IDs spanning at least 3 distinct pillars. At least 2 MUST have timeWindow "anytime" (or "evening" if localHour >= 12).',
    },
  },
  required: ['startingElo', 'primaryBottleneck', 'selectedHabitIds'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.post('/api/onboarding', async (req, res) => {
    try {
      const body = req.body as {
        answers?: {
          selfDescription?: string;
          maxPushups?: number;
          hobbiesOrSkills?: string;
          strengths?: string;
          weaknesses?: string;
        };
        localHour?: number;
        targetCount?: number;
        chronotype?: string;
        culprits?: string[];
        identityHypothesis?: string;
        catalog?: CatalogHabitSummary[];
      };

      const answers = body?.answers ?? {};
      const catalog = Array.isArray(body?.catalog) ? body.catalog : [];
      const targetCount = body?.targetCount === 6 ? 6 : 4;
      const localHour =
        typeof body?.localHour === 'number' && Number.isFinite(body.localHour)
          ? body.localHour
          : new Date().getHours();
      const isAfterNoon = localHour >= 12;

      if (catalog.length < 3) {
        res.status(400).json({ error: 'Missing required habit catalog.' });
        return;
      }

      if (!ai) {
        res.status(503).json({
          error: 'NO_API_KEY',
          message: 'GEMINI_API_KEY is not configured on the server.',
        });
        return;
      }

      const compactCatalog = catalog.slice(0, 220).map((h) => ({
        id: String(h.id),
        pillar: String(h.pillar),
        tier: Number(h.tier),
        habitElo: Number(h.habitElo),
        name: String(h.name),
        fixesProblem: String(h.fixesProblem || ''),
        timeNeeded: String(h.timeNeeded || ''),
        timeWindow:
          h.timeWindow === 'morning' || h.timeWindow === 'evening' ? h.timeWindow : 'anytime',
      }));

      const catalogById = new Map(compactCatalog.map((h) => [h.id, h]));
      const validIds = new Set(compactCatalog.map((h) => h.id));
      const culpritsText = Array.isArray(body?.culprits) && body.culprits.length > 0
        ? body.culprits.slice(0, 6).map(String).join(', ')
        : 'Not specified';

      const prompt = [
        `Build a calm ${targetCount}-habit starter calibration plan from the catalog below.`,
        '',
        'USER DIAGNOSTIC:',
        `Daily rhythm: ${(answers.selfDescription || '').trim() || 'Not specified'}`,
        `Chronotype: ${String(body?.chronotype || 'biphasic')}`,
        `Main phone culprits: ${culpritsText}`,
        `Identity hypothesis: ${String(body?.identityHypothesis || '').trim() || 'Not specified'}`,
        `Max pushups (physical habits ONLY): ${Number(answers.maxPushups || 0)}`,
        `Current focus areas: ${(answers.hobbiesOrSkills || '').trim() || 'Skipped'}`,
        `Strengths: ${(answers.strengths || '').trim() || 'Skipped'}`,
        `Main obstacles: ${(answers.weaknesses || '').trim() || 'Skipped'}`,
        `Local hour (0-23): ${localHour} (${isAfterNoon ? 'AFTER NOON - prefer anytime/evening' : 'MORNING'})`,
        '',
        'AVAILABLE HABIT CATALOG (select ONLY exact IDs from this list):',
        JSON.stringify(compactCatalog),
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are a grounded, calm habit calibration tool. Follow these strict rules: ' +
          '1) NO sycophancy, NO hype, NO cheerleading, NO guilt-tripping, and NO medical, psychological, or clinical claims (never say cure, diagnose, treat, disorder, addiction therapy, unstoppable, or miracle). ' +
          '2) Set startingElo between 500 and 1300 based on rhythm and obstacles. Max pushups must ONLY tune Body & Energy habits — never inflate mental focus score. ' +
          '3) Write primaryBottleneck as one plain, matter-of-fact sentence strictly under 9 words (no "inconsistent execution", "baseline", "fragmented", or "optimization"). ' +
          `4) Select exactly ${targetCount} distinct habit IDs strictly from the catalog spanning at least 3 pillars, mixing high-friction morning/peak focus (including 1 discomfort/micro-suck habit if picking 6), calm/connection habits, and at least 1 evening bedtime boundary habit. ` +
          '5) Handle empty fields neutrally without commenting on them.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ONBOARDING_SCHEMA,
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Empty response from Gemini.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        startingElo?: number;
        primaryBottleneck?: string;
        selectedHabitIds?: string[];
      };

      const rawElo = Number(parsed.startingElo);
      const startingElo = Number.isFinite(rawElo)
        ? Math.min(1300, Math.max(500, Math.round(rawElo)))
        : 1000;

      const uniqueValidIds = Array.from(
        new Set(
          (Array.isArray(parsed.selectedHabitIds) ? parsed.selectedHabitIds : []).filter(
            (id): id is string => typeof id === 'string' && validIds.has(id)
          )
        )
      ).slice(0, targetCount);

      if (uniqueValidIds.length < 3) {
        res.status(502).json({ error: 'Model returned fewer than 3 valid catalog habit IDs.' });
        return;
      }

      // Guarantee at least 2 doable habits (anytime, or anytime/evening after noon)
      const isDoable = (id: string) => {
        const w = catalogById.get(id)?.timeWindow ?? 'anytime';
        return isAfterNoon ? w === 'anytime' || w === 'evening' : w === 'anytime';
      };
      let doableCount = uniqueValidIds.filter(isDoable).length;
      if (doableCount < 2) {
        for (let i = uniqueValidIds.length - 1; i >= 0 && doableCount < 2; i--) {
          if (isDoable(uniqueValidIds[i])) continue;
          const current = catalogById.get(uniqueValidIds[i]);
          const replacement =
            compactCatalog.find(
              (c) =>
                !uniqueValidIds.includes(c.id) &&
                c.pillar === current?.pillar &&
                isDoable(c.id)
            ) ||
            compactCatalog.find((c) => !uniqueValidIds.includes(c.id) && isDoable(c.id));
          if (replacement) {
            uniqueValidIds[i] = replacement.id;
            doableCount++;
          }
        }
      }

      const rawSummary =
        typeof parsed.primaryBottleneck === 'string' && parsed.primaryBottleneck.trim()
          ? parsed.primaryBottleneck.trim().replace(/\s+/g, ' ')
          : '';
      const wordCount = rawSummary ? rawSummary.split(' ').length : 0;
      const hasBadTone = /inconsistent execution|baseline|fragmented|willpower battles|cure|diagnos|clinical|disorder|miracle|unstoppable/i.test(
        rawSummary
      );
      const primaryBottleneck =
        rawSummary && wordCount < 9 && !hasBadTone
          ? rawSummary
          : 'Build steady mornings and protect your focus.';

      res.json({
        startingElo,
        primaryBottleneck,
        selectedHabitIds: uniqueValidIds,
        source: 'gemini',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected server error';
      res.status(502).json({ error: msg });
    }
  });

  const ALLOWED_ROOT_FILES = [
    'index.html',
    'metadata.json',
    'package.json',
    'server.ts',
    'tsconfig.json',
    'vite.config.ts',
  ];
  const ALLOWED_SRC_EXTS = new Set(['.ts', '.tsx', '.css', '.json']);

  function collectSourceFiles(dirAbs: string, relPrefix: string, out: { path: string; content: string; mimeType: string }[]) {
    if (!fs.existsSync(dirAbs)) return;
    const entries = fs.readdirSync(dirAbs, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const full = path.join(dirAbs, entry.name);
      const rel = `${relPrefix}/${entry.name}`;
      if (entry.isDirectory()) {
        collectSourceFiles(full, rel, out);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (!ALLOWED_SRC_EXTS.has(ext)) continue;
        const stat = fs.statSync(full);
        if (stat.size > 512_000) continue;
        const content = fs.readFileSync(full, 'utf-8');
        const mimeType = ext === '.json' ? 'application/json' : ext === '.css' ? 'text/css' : 'text/plain';
        out.push({ path: rel, content, mimeType });
      }
    }
  }

  app.get('/api/export-source', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Google access token.' });
      return;
    }
    const accessToken = authHeader.slice('Bearer '.length).trim();
    if (!accessToken) {
      res.status(401).json({ error: 'Empty access token.' });
      return;
    }

    try {
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
      );
      if (!verifyRes.ok) {
        res.status(401).json({ error: 'Google access token expired or invalid.' });
        return;
      }

      const files: { path: string; content: string; mimeType: string }[] = [];
      for (const fileName of ALLOWED_ROOT_FILES) {
        const full = path.resolve(__dirname, fileName);
        if (fs.existsSync(full) && fs.statSync(full).isFile()) {
          const ext = path.extname(fileName).toLowerCase();
          files.push({
            path: fileName,
            content: fs.readFileSync(full, 'utf-8'),
            mimeType: ext === '.json' ? 'application/json' : ext === '.html' ? 'text/html' : 'text/plain',
          });
        }
      }
      collectSourceFiles(path.resolve(__dirname, 'src'), 'src', files);
      res.json({ files });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to read source files.';
      res.status(500).json({ error: msg });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EloHabit server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
