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
}

const ONBOARDING_SCHEMA = {
  type: 'object',
  properties: {
    startingElo: {
      type: 'integer',
      description: 'Realistic starting Elo rating strictly between 500 and 1300.',
    },
    primaryBottleneck: {
      type: 'string',
      description: 'One direct, blunt sentence summarizing the primary bottleneck with zero sugarcoating.',
    },
    selectedHabitIds: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 5 exact habit IDs chosen strictly from the provided catalog.',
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
        catalog?: CatalogHabitSummary[];
      };

      const answers = body?.answers;
      const catalog = Array.isArray(body?.catalog) ? body.catalog : [];

      if (!answers || !answers.selfDescription?.trim() || catalog.length < 3) {
        res.status(400).json({ error: 'Missing required onboarding answers or habit catalog.' });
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
      }));

      const validIds = new Set(compactCatalog.map((h) => h.id));

      const prompt = [
        'Evaluate this user and calibrate their starting Elo Habit profile.',
        '',
        'USER PROFILE:',
        `Self-description: ${answers.selfDescription.trim()}`,
        `Max strict pushups in one set: ${Number(answers.maxPushups || 0)}`,
        `Current hobbies or skills: ${(answers.hobbiesOrSkills || '').trim() || 'None listed'}`,
        `Strengths: ${(answers.strengths || '').trim() || 'None listed'}`,
        `Weaknesses / daily problems: ${(answers.weaknesses || '').trim() || 'None listed'}`,
        '',
        'AVAILABLE HABIT CATALOG (select ONLY exact IDs from this list):',
        JSON.stringify(compactCatalog),
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are a blunt, precise calibration analyst for a personal Elo habit system. ' +
          '1) Estimate a realistic startingElo strictly between 500 and 1300 based on discipline, consistency, and physical baseline. ' +
          '2) Summarize their primaryBottleneck in 1 direct sentence (zero sugarcoating, no motivational fluff). ' +
          '3) Select 3 to 5 priority habit IDs strictly from the provided catalog that target their weaknesses and match their current Elo level. Never invent IDs outside the catalog.',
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
        : 800;

      const uniqueValidIds = Array.from(
        new Set(
          (Array.isArray(parsed.selectedHabitIds) ? parsed.selectedHabitIds : []).filter(
            (id): id is string => typeof id === 'string' && validIds.has(id)
          )
        )
      ).slice(0, 5);

      if (uniqueValidIds.length < 3) {
        res.status(502).json({ error: 'Model returned fewer than 3 valid catalog habit IDs.' });
        return;
      }

      const primaryBottleneck =
        typeof parsed.primaryBottleneck === 'string' && parsed.primaryBottleneck.trim()
          ? parsed.primaryBottleneck.trim()
          : 'Inconsistent daily execution across priority pillars.';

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
