/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  BRAND_CONFIG,
  detectArabicText,
  STUDIO_VISUAL_GALLERY,
  type DeckLanguage,
  type Presentation,
  type Slide,
  type SlideLayout,
} from './src/types/presentation';
import {
  applyWatermarkToAllPresentations,
  consumePasswordResetCode,
  createPasswordResetCode,
  createPersistentSession,
  createUser,
  deletePresentationForUser,
  deleteSessionByToken,
  ensureEnvOwnerUser,
  findUserByEmail,
  findUserById,
  getDb,
  getOwnerUser,
  getPresentationForUser,
  getSessionByToken,
  getWorkspaceSettings,
  listAllUsersForOwner,
  listPresentationsForUser,
  savePresentationForUser,
  timingSafeCompare,
  updateUserPassword,
  updateWorkspaceSettings,
  verifyUserPasscode,
  type SessionWithUser,
} from './server/db';
import {
  completeOcrExtraction,
  inspectAndExtractLocal,
  type ExtractedDocumentResult,
} from './server/documentParser';
import {
  fetchTopicImageForSlide,
  getSlideImagesDirectory,
  isValidCachedImageName,
  searchTopicImagesGallery,
} from './server/imageResolver';
import { fetchWikipediaContext, resolveIconifyPng } from './server/externalServices';
import { generatePptxBuffer, sanitizePptxFilename } from './server/exportPptxServer';
import { generatePdfBuffer, sanitizePdfFilename } from './server/exportPdfServer';

const PORT = 3000;
const ALLOWED_EMAIL_MAX = 160;
const MAX_SOURCE_TEXT_LEN = 45000;
const MAX_INSTRUCTION_LEN = 500;
const VALID_LAYOUTS = new Set<SlideLayout>([
  'cover',
  'agenda',
  'two-column',
  'metrics',
  'timeline',
  'flowchart',
  'chart',
  'infographic',
  'visual-split',
  'closing',
]);

interface AuthenticatedRequest extends Request {
  session?: SessionWithUser;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024, // 20 MB max document size (supports scanned PDFs)
    files: 1,
  },
});

interface OcrJobRecord {
  id: string;
  userId: string;
  fileName: string;
  pageCount?: number;
  status: 'processing' | 'done' | 'error';
  result?: ExtractedDocumentResult;
  error?: string;
  createdAt: number;
}

const ocrJobs = new Map<string, OcrJobRecord>();
const OCR_JOB_TTL_MS = 10 * 60 * 1000;

function pruneExpiredOcrJobs(): void {
  const cutoff = Date.now() - OCR_JOB_TTL_MS;
  for (const [id, job] of ocrJobs.entries()) {
    if (job.createdAt < cutoff) {
      ocrJobs.delete(id);
    }
  }
}

function getEnvPasscode(): string {
  return (process.env.FASTCODE_OWNER_PASSCODE ?? '').trim();
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in to FAST CODE.' });
    return;
  }
  const session = getSessionByToken(token);
  if (!session) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  req.session = session;
  next();
}

function requireOwner(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.session) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.session.role !== 'owner') {
    res.status(403).json({
      error: 'Owner authorization required. Standard members cannot access owner-only controls.',
    });
    return;
  }
  next();
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: unknown) {
      lastError = error;
      const status =
        typeof error === 'object' && error !== null && 'status' in error
          ? Number((error as { status?: number }).status)
          : 0;
      if (status === 400 || status === 401 || status === 403 || status === 404) {
        throw error;
      }
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 650 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastError;
}

function mapGeminiError(error: unknown): { status: number; message: string } {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: number }).status)
      : 500;

  if (status === 403 || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'The server AI credential was rejected. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'AI generation quota limit reached. Please retry shortly or verify your API tier.',
    };
  }
  if (status === 404 || rawMessage.includes('NOT_FOUND')) {
    return {
      status: 404,
      message: 'The configured AI model is unavailable. Please verify backend model configuration.',
    };
  }
  return {
    status: 502,
    message: 'Unable to complete AI generation right now. Please try again.',
  };
}

function seedStarterDecksForUser(userId: string): Presentation[] {
  return listPresentationsForUser(userId);
}

function normalizeAiSlide(raw: Record<string, unknown>, idx: number, total: number): Slide {
  const rawLayout = typeof raw.layout === 'string' ? (raw.layout as SlideLayout) : 'agenda';
  const layout: SlideLayout = VALID_LAYOUTS.has(rawLayout)
    ? rawLayout
    : idx === 0
      ? 'cover'
      : idx === total - 1
        ? 'closing'
        : 'agenda';

  const slide: Slide = {
    id: `slide-${Date.now()}-${idx}-${crypto.randomBytes(2).toString('hex')}`,
    layout,
    kicker: typeof raw.kicker === 'string' ? raw.kicker.trim() : idx === 0 ? 'Executive Briefing' : `Section 0${idx}`,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : `Slide ${idx + 1}`,
    subtitle: typeof raw.subtitle === 'string' ? raw.subtitle.trim() : '',
    bullets: Array.isArray(raw.bullets)
      ? raw.bullets.filter((b): b is string => typeof b === 'string' && b.trim().length > 0).slice(0, 6)
      : [],
    speakerNotes: typeof raw.speakerNotes === 'string' ? raw.speakerNotes.trim() : '',
  };

  if (typeof raw.leftHeading === 'string') slide.leftHeading = raw.leftHeading.trim();
  if (Array.isArray(raw.leftPoints)) {
    slide.leftPoints = raw.leftPoints.filter((b): b is string => typeof b === 'string' && b.trim().length > 0).slice(0, 5);
  }
  if (typeof raw.rightHeading === 'string') slide.rightHeading = raw.rightHeading.trim();
  if (Array.isArray(raw.rightPoints)) {
    slide.rightPoints = raw.rightPoints.filter((b): b is string => typeof b === 'string' && b.trim().length > 0).slice(0, 5);
  }

  if (Array.isArray(raw.metrics) && raw.metrics.length > 0) {
    slide.metrics = raw.metrics.slice(0, 3).map((m: Record<string, unknown>) => ({
      value: typeof m.value === 'string' ? m.value.trim() : '—',
      label: typeof m.label === 'string' ? m.label.trim() : 'Metric',
      detail: typeof m.detail === 'string' ? m.detail.trim() : '',
      iconQuery: typeof m.iconQuery === 'string' && m.iconQuery.trim() ? m.iconQuery.trim().slice(0, 40) : undefined,
    }));
  }

  if (Array.isArray(raw.steps) && raw.steps.length > 0) {
    slide.steps = raw.steps.slice(0, 4).map((st: Record<string, unknown>, sIdx: number) => ({
      phase: typeof st.phase === 'string' ? st.phase.trim() : `Phase 0${sIdx + 1}`,
      title: typeof st.title === 'string' ? st.title.trim() : 'Milestone',
      description: typeof st.description === 'string' ? st.description.trim() : '',
    }));
  }

  if (Array.isArray(raw.flowNodes) && raw.flowNodes.length > 0) {
    slide.flowNodes = raw.flowNodes.slice(0, 4).map((fn: Record<string, unknown>, fIdx: number) => ({
      id: `fn-${idx}-${fIdx}`,
      role: typeof fn.role === 'string' ? fn.role.trim() : `Stage 0${fIdx + 1}`,
      label: typeof fn.label === 'string' ? fn.label.trim() : 'Process Node',
      detail: typeof fn.detail === 'string' ? fn.detail.trim() : '',
      iconQuery: typeof fn.iconQuery === 'string' && fn.iconQuery.trim() ? fn.iconQuery.trim().slice(0, 40) : undefined,
    }));
  }

  if (Array.isArray(raw.chartData) && raw.chartData.length > 0) {
    const validChartTypes = new Set(['bar', 'horizontal-bar', 'donut']);
    slide.chartType =
      typeof raw.chartType === 'string' && validChartTypes.has(raw.chartType)
        ? (raw.chartType as 'bar' | 'horizontal-bar' | 'donut')
        : 'horizontal-bar';
    slide.chartUnit = typeof raw.chartUnit === 'string' ? raw.chartUnit.trim().slice(0, 12) : '';
    slide.chartTakeaway = typeof raw.chartTakeaway === 'string' ? raw.chartTakeaway.trim() : '';
    slide.chartData = raw.chartData.slice(0, 6).map((d: Record<string, unknown>) => ({
      label: typeof d.label === 'string' ? d.label.trim() : 'Item',
      value: Number.isFinite(Number(d.value)) ? Number(d.value) : 0,
      unit: typeof d.unit === 'string' ? d.unit.trim() : undefined,
    }));
  }

  if (Array.isArray(raw.infographicBlocks) && raw.infographicBlocks.length > 0) {
    slide.infographicBlocks = raw.infographicBlocks.slice(0, 4).map((blk: Record<string, unknown>, bIdx: number) => ({
      badge: typeof blk.badge === 'string' ? blk.badge.trim() : `0${bIdx + 1}`,
      highlight: typeof blk.highlight === 'string' ? blk.highlight.trim() : '',
      title: typeof blk.title === 'string' ? blk.title.trim() : 'Pillar',
      description: typeof blk.description === 'string' ? blk.description.trim() : '',
      iconQuery: typeof blk.iconQuery === 'string' && blk.iconQuery.trim() ? blk.iconQuery.trim().slice(0, 40) : undefined,
    }));
  }

  if (typeof raw.imageQuery === 'string' && raw.imageQuery.trim()) {
    slide.imageQuery = raw.imageQuery.trim().slice(0, 100);
  }
  if (typeof raw.imageCaption === 'string' && raw.imageCaption.trim()) {
    slide.imageCaption = raw.imageCaption.trim().slice(0, 140);
  }

  if (layout === 'visual-split') {
    const galleryItem = STUDIO_VISUAL_GALLERY[idx % STUDIO_VISUAL_GALLERY.length];
    slide.imageUrl = galleryItem.url;
    if (!slide.imageCaption) {
      slide.imageCaption = galleryItem.label;
    }
  }

  return slide;
}

async function translateQueryToEnglishSearch(
  rawQuery: string,
  aiClient: GoogleGenAI | null,
): Promise<string> {
  const trimmed = rawQuery.trim();
  if (!trimmed) return '';
  if (!detectArabicText(trimmed) || !aiClient) {
    return trimmed;
  }
  try {
    const resp = await aiClient.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: `Translate this presentation topic into 2 to 4 simple, concrete English photography search keywords for finding a clear real-world illustrative photo on Wikimedia Commons. Return ONLY the 2-4 English keywords with no quotes, punctuation, or explanation.\n\nTopic: ${trimmed}`,
    });
    const out = (resp.text ?? '')
      .replace(/[^A-Za-z0-9\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60);
    return out || trimmed;
  } catch {
    return trimmed;
  }
}

async function enrichSlidesWithIllustrativeImages(
  slides: Slide[],
  deckTitle: string,
  aiClient: GoogleGenAI | null,
): Promise<Slide[]> {
  const usedRemoteUrls = new Set<string>();
  const englishDeckTopic = await translateQueryToEnglishSearch(deckTitle, aiClient);

  const enriched = await Promise.all(
    slides.map(async (slide, idx) => {
      let nextSlide: Slide = { ...slide };

      // 1. Enrich structured visual slides (metrics, flowchart, infographic) with crisp Iconify PNG icons
      if (nextSlide.layout === 'metrics' && nextSlide.metrics?.length) {
        const defaultMetricIcons = ['trending-up', 'target', 'award'];
        nextSlide.metrics = await Promise.all(
          nextSlide.metrics.map(async (m, mIdx) => {
            const q = m.iconQuery || defaultMetricIcons[mIdx % defaultMetricIcons.length];
            const iconUrl = await resolveIconifyPng(q, '#5A2D82');
            return iconUrl ? { ...m, iconUrl } : m;
          }),
        );
      }

      if (nextSlide.layout === 'flowchart' && nextSlide.flowNodes?.length) {
        const defaultFlowIcons = ['compass', 'cpu', 'layers', 'check-circle'];
        const totalNodes = nextSlide.flowNodes.length;
        nextSlide.flowNodes = await Promise.all(
          nextSlide.flowNodes.map(async (fn, fIdx) => {
            const q = fn.iconQuery || defaultFlowIcons[fIdx % defaultFlowIcons.length];
            const isDarkCard = fIdx === 0 || fIdx === totalNodes - 1;
            const iconUrl = await resolveIconifyPng(q, isDarkCard ? '#FFFFFF' : '#5A2D82');
            return iconUrl ? { ...fn, iconUrl } : fn;
          }),
        );
      }

      if (nextSlide.layout === 'infographic' && nextSlide.infographicBlocks?.length) {
        const defaultBlockIcons = ['sparkles', 'shield', 'bar-chart', 'globe'];
        nextSlide.infographicBlocks = await Promise.all(
          nextSlide.infographicBlocks.map(async (blk, bIdx) => {
            const q = blk.iconQuery || defaultBlockIcons[bIdx % defaultBlockIcons.length];
            const iconUrl = await resolveIconifyPng(q, '#5A2D82');
            return iconUrl ? { ...blk, iconUrl } : blk;
          }),
        );
      }

      // 2. Enrich cover, visual-split, and agenda slides with topic photos (Openverse + Wikimedia)
      if (nextSlide.layout !== 'cover' && nextSlide.layout !== 'visual-split' && nextSlide.layout !== 'agenda') {
        return nextSlide;
      }

      let searchQuery = nextSlide.imageQuery?.trim() || '';
      if (!searchQuery || detectArabicText(searchQuery)) {
        const candidateText = searchQuery || nextSlide.title || deckTitle;
        searchQuery = (await translateQueryToEnglishSearch(candidateText, aiClient)) || englishDeckTopic;
      }
      if (!searchQuery) {
        searchQuery = englishDeckTopic;
      }
      if (!searchQuery) return nextSlide;

      const resolved = await fetchTopicImageForSlide(searchQuery, usedRemoteUrls);
      if (resolved) {
        return {
          ...nextSlide,
          imageUrl: resolved.url,
          imageQuery: searchQuery,
          imageCaption: nextSlide.imageCaption || (nextSlide.layout === 'cover' ? undefined : nextSlide.title),
        };
      }

      if (nextSlide.layout === 'visual-split' && !nextSlide.imageUrl) {
        const fallback = STUDIO_VISUAL_GALLERY[idx % STUDIO_VISUAL_GALLERY.length];
        return {
          ...nextSlide,
          imageUrl: fallback.url,
          imageCaption: nextSlide.imageCaption || fallback.label,
        };
      }

      return nextSlide;
    }),
  );

  return enriched;
}

const SLIDE_RESPONSE_PROPERTIES = {
  layout: {
    type: Type.STRING,
    description:
      'One of: cover, agenda, two-column, metrics, timeline, flowchart, chart, infographic, visual-split, closing',
  },
  kicker: { type: Type.STRING },
  title: { type: Type.STRING },
  subtitle: { type: Type.STRING },
  bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
  leftHeading: { type: Type.STRING },
  leftPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
  rightHeading: { type: Type.STRING },
  rightPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
  metrics: {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        value: { type: Type.STRING },
        label: { type: Type.STRING },
        detail: { type: Type.STRING },
        iconQuery: { type: Type.STRING, description: '1-2 word English icon name (e.g. trending-up, dollar-sign, users, shield, zap)' },
      },
    },
  },
  steps: {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        phase: { type: Type.STRING },
        title: { type: Type.STRING },
        description: { type: Type.STRING },
      },
    },
  },
  flowNodes: {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        role: { type: Type.STRING },
        label: { type: Type.STRING },
        detail: { type: Type.STRING },
        iconQuery: { type: Type.STRING, description: '1-2 word English icon name (e.g. database, cpu, rocket, shield, check-circle)' },
      },
    },
  },
  chartType: { type: Type.STRING, description: 'One of: horizontal-bar, bar, donut' },
  chartUnit: { type: Type.STRING },
  chartTakeaway: { type: Type.STRING },
  chartData: {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        label: { type: Type.STRING },
        value: { type: Type.NUMBER },
        unit: { type: Type.STRING },
      },
    },
  },
  infographicBlocks: {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        badge: { type: Type.STRING },
        highlight: { type: Type.STRING },
        title: { type: Type.STRING },
        description: { type: Type.STRING },
        iconQuery: { type: Type.STRING, description: '1-2 word English icon name (e.g. globe, brain, sun, lock, layers, heart)' },
      },
    },
  },
  imageCaption: { type: Type.STRING },
  imageQuery: {
    type: Type.STRING,
    description:
      'Short 2-4 word English photography search query describing a real photo that visually explains this slide content (e.g., "solar power plant panels", "modern hospital doctor team", "server room data center"). Required on cover, visual-split, and agenda slides.',
  },
  speakerNotes: { type: Type.STRING },
};

async function startServer(): Promise<void> {
  // Initialize SQLite database schema on startup
  getDb();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '6mb' })); // Supports embedded user slide image data URLs

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // ============================================================================
  // 1. PERSISTENT AUTHENTICATION, RBAC & PASSWORD RESET
  // ============================================================================

  app.get('/api/auth/status', (_req, res) => {
    const hasEnvPasscode = getEnvPasscode().length > 0;
    const owner = getOwnerUser();
    const isClaimed = hasEnvPasscode || owner !== null;
    res.json({
      isClaimed,
      mode: hasEnvPasscode ? 'env' : owner ? 'claimed' : 'first-run',
      ownerEmail: owner?.email ?? BRAND_CONFIG.email,
    });
  });

  // One-time Owner Claim (first run when no env passcode and no owner exists yet)
  app.post('/api/auth/claim', (req, res) => {
    const hasEnvPasscode = getEnvPasscode().length > 0;
    const existingOwner = getOwnerUser();
    if (hasEnvPasscode || existingOwner !== null) {
      res.status(409).json({ error: 'Workspace owner account is already configured. Please sign in.' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const name =
      typeof req.body?.name === 'string' && req.body.name.trim()
        ? req.body.name.trim().slice(0, 100)
        : BRAND_CONFIG.developer;
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';

    if (!email || email.length > ALLOWED_EMAIL_MAX || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid owner email address.' });
      return;
    }
    if (passcode.length < 6 || passcode.length > 128) {
      res.status(400).json({ error: 'Owner passcode must be between 6 and 128 characters.' });
      return;
    }

    const owner = createUser({ email, name, role: 'owner', passcode });
    seedStarterDecksForUser(owner.id);
    const { token, expiresAt } = createPersistentSession(owner);

    res.status(201).json({
      token,
      user: {
        id: owner.id,
        email: owner.email,
        name: owner.name,
        role: owner.role,
        sessionExpiresAt: expiresAt,
      },
    });
  });

  // Member Self-Registration (strictly assigns role = 'member' — never escalates to 'owner')
  app.post('/api/auth/register', (req, res) => {
    const hasEnvPasscode = getEnvPasscode().length > 0;
    if (!hasEnvPasscode && !getOwnerUser()) {
      res.status(403).json({
        error: 'The workspace owner must complete initial setup before member accounts can register.',
      });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 100) : '';
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';

    if (!email || email.length > ALLOWED_EMAIL_MAX || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (passcode.length < 6 || passcode.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }
    if (findUserByEmail(email)) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const member = createUser({ email, name, role: 'member', passcode });
    seedStarterDecksForUser(member.id);
    const { token, expiresAt } = createPersistentSession(member);

    res.status(201).json({
      token,
      user: {
        id: member.id,
        email: member.email,
        name: member.name,
        role: member.role,
        sessionExpiresAt: expiresAt,
      },
    });
  });

  // Sign In (Owner or Member)
  app.post('/api/auth/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';

    if (!email || !passcode) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const envPasscode = getEnvPasscode();
    let user = findUserByEmail(email);

    // If server env passcode is set and matches owner login, grant owner access & ensure persistent user row
    if (envPasscode.length > 0 && timingSafeCompare(passcode, envPasscode)) {
      if (!user) {
        const existingOwner = getOwnerUser();
        if (!existingOwner) {
          user = ensureEnvOwnerUser(email, envPasscode);
        }
      }
      if (user && user.role === 'owner') {
        seedStarterDecksForUser(user.id);
        const { token, expiresAt } = createPersistentSession(user);
        res.json({
          token,
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            sessionExpiresAt: expiresAt,
          },
        });
        return;
      }
    }

    if (!user || !verifyUserPasscode(user, passcode)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    seedStarterDecksForUser(user.id);
    const { token, expiresAt } = createPersistentSession(user);
    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        sessionExpiresAt: expiresAt,
      },
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({
      user: {
        id: req.session!.userId,
        email: req.session!.email,
        name: req.session!.name,
        role: req.session!.role,
        sessionExpiresAt: req.session!.expiresAt,
      },
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      deleteSessionByToken(token);
    }
    res.json({ ok: true });
  });

  // Authenticated password change (revokes prior sessions and returns a fresh session token)
  app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
    const currentPasscode = typeof req.body?.currentPasscode === 'string' ? req.body.currentPasscode : '';
    const newPasscode = typeof req.body?.newPasscode === 'string' ? req.body.newPasscode : '';

    if (newPasscode.length < 6 || newPasscode.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
      return;
    }

    const user = findUserById(req.session!.userId);
    if (!user || !verifyUserPasscode(user, currentPasscode)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    updateUserPassword(user.id, newPasscode);
    const { token, expiresAt } = createPersistentSession(user);
    res.json({
      ok: true,
      token,
      sessionExpiresAt: expiresAt,
      message: 'Password updated successfully. Previous sessions have been revoked.',
    });
  });

  // Redeem one-time password reset code (issued by Owner Governance)
  app.post('/api/auth/reset-password', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const resetCode = typeof req.body?.resetCode === 'string' ? req.body.resetCode.trim() : '';
    const newPasscode = typeof req.body?.newPasscode === 'string' ? req.body.newPasscode : '';

    if (!email || !resetCode) {
      res.status(400).json({ error: 'Email and reset code are required.' });
      return;
    }
    if (newPasscode.length < 6 || newPasscode.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
      return;
    }

    const result = consumePasswordResetCode(email, resetCode, newPasscode);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }

    res.json({
      ok: true,
      message: 'Password has been reset securely. You may now sign in with your new password.',
    });
  });

  // ============================================================================
  // 2. OWNER-ONLY GOVERNANCE & WORKSPACE SETTINGS (STRICT RBAC)
  // ============================================================================

  app.get('/api/settings', requireAuth, (_req, res) => {
    res.json(getWorkspaceSettings());
  });

  app.patch('/api/owner/settings', requireAuth, requireOwner, (req: AuthenticatedRequest, res) => {
    const patch: { defaultWatermark?: boolean; watermarkLocked?: boolean } = {};
    if (typeof req.body?.defaultWatermark === 'boolean') {
      patch.defaultWatermark = req.body.defaultWatermark;
    }
    if (typeof req.body?.watermarkLocked === 'boolean') {
      patch.watermarkLocked = req.body.watermarkLocked;
    }
    const updated = updateWorkspaceSettings(patch);
    res.json(updated);
  });

  app.post('/api/owner/apply-watermark-all', requireAuth, requireOwner, (req, res) => {
    const enabled = Boolean(req.body?.enabled);
    const updatedSettings = updateWorkspaceSettings({ defaultWatermark: enabled });
    const count = applyWatermarkToAllPresentations(enabled);
    res.json({ settings: updatedSettings, updatedCount: count });
  });

  app.get('/api/owner/users', requireAuth, requireOwner, (_req, res) => {
    res.json({ users: listAllUsersForOwner() });
  });

  app.post('/api/owner/issue-reset-code', requireAuth, requireOwner, (req, res) => {
    const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
    const target = findUserById(userId);
    if (!target) {
      res.status(404).json({ error: 'Target account not found.' });
      return;
    }
    const { code, expiresAt } = createPasswordResetCode(target.id);
    res.json({
      email: target.email,
      resetCode: code,
      expiresAt,
      expiresInMinutes: 15,
    });
  });

  // ============================================================================
  // 3. PERSISTENT USER PRESENTATIONS CRUD
  // ============================================================================

  app.get('/api/presentations', requireAuth, (req: AuthenticatedRequest, res) => {
    const decks = seedStarterDecksForUser(req.session!.userId);
    res.json({ presentations: decks });
  });

  app.post('/api/presentations', requireAuth, (req: AuthenticatedRequest, res) => {
    const body = req.body as Partial<Presentation>;
    if (!body || typeof body.title !== 'string' || !Array.isArray(body.slides)) {
      res.status(400).json({ error: 'Valid presentation title and slides array are required.' });
      return;
    }

    const settings = getWorkspaceSettings();
    const watermarkEnabled = settings.watermarkLocked
      ? settings.defaultWatermark
      : typeof body.watermarkEnabled === 'boolean'
        ? body.watermarkEnabled
        : settings.defaultWatermark;

    const deck: Presentation = {
      id: typeof body.id === 'string' && body.id.trim() ? body.id.trim() : `fc-deck-${crypto.randomUUID().slice(0, 8)}`,
      title: body.title.trim().slice(0, 200) || 'Untitled FAST CODE Presentation',
      subtitle: typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 400) : '',
      category: typeof body.category === 'string' ? body.category.trim().slice(0, 60) : 'Executive',
      language: body.language === 'ar' ? 'ar' : 'en',
      presenter:
        typeof body.presenter === 'string' && body.presenter.trim()
          ? body.presenter.trim().slice(0, 120)
          : BRAND_CONFIG.developer,
      coverStyle: body.coverStyle === 'light-editorial' ? 'light-editorial' : 'royal-dark',
      watermarkEnabled,
      updatedAt: new Date().toISOString().slice(0, 10),
      slides: body.slides.slice(0, 30),
    };

    try {
      const saved = savePresentationForUser(req.session!.userId, deck);
      res.status(201).json({ presentation: saved });
    } catch (err) {
      if (err instanceof Error && err.message === 'FORBIDDEN_RESOURCE') {
        res.status(403).json({ error: 'You do not have permission to overwrite this presentation.' });
        return;
      }
      res.status(500).json({ error: 'Failed to save presentation.' });
    }
  });

  app.put('/api/presentations/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const deckId = String(req.params.id ?? '').trim();
    const existing = getPresentationForUser(req.session!.userId, deckId);
    if (!existing) {
      res.status(404).json({ error: 'Presentation not found in your workspace.' });
      return;
    }

    const body = req.body as Partial<Presentation>;
    const settings = getWorkspaceSettings();
    const canModifyWatermark = req.session!.role === 'owner' || !settings.watermarkLocked;

    const updated: Presentation = {
      ...existing,
      title: typeof body.title === 'string' ? body.title.trim().slice(0, 200) : existing.title,
      subtitle: typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 400) : existing.subtitle,
      category: typeof body.category === 'string' ? body.category.trim().slice(0, 60) : existing.category,
      language: body.language === 'ar' ? 'ar' : body.language === 'en' ? 'en' : existing.language,
      presenter: typeof body.presenter === 'string' ? body.presenter.trim().slice(0, 120) : existing.presenter,
      coverStyle:
        body.coverStyle === 'light-editorial' || body.coverStyle === 'royal-dark'
          ? body.coverStyle
          : existing.coverStyle,
      watermarkEnabled: canModifyWatermark
        ? typeof body.watermarkEnabled === 'boolean'
          ? body.watermarkEnabled
          : existing.watermarkEnabled
        : existing.watermarkEnabled,
      slides: Array.isArray(body.slides) ? body.slides.slice(0, 30) : existing.slides,
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    const saved = savePresentationForUser(req.session!.userId, updated);
    res.json({ presentation: saved });
  });

  app.delete('/api/presentations/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const deckId = String(req.params.id ?? '').trim();
    const deleted = deletePresentationForUser(req.session!.userId, deckId);
    if (!deleted) {
      res.status(404).json({ error: 'Presentation not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/presentations/:id/duplicate', requireAuth, (req: AuthenticatedRequest, res) => {
    const deckId = String(req.params.id ?? '').trim();
    const source = getPresentationForUser(req.session!.userId, deckId);
    if (!source) {
      res.status(404).json({ error: 'Presentation not found.' });
      return;
    }
    const copy: Presentation = {
      ...source,
      id: `fc-deck-${crypto.randomUUID().slice(0, 8)}`,
      title: `${source.title} (${source.language === 'ar' ? 'نسخة' : 'Copy'})`,
      updatedAt: new Date().toISOString().slice(0, 10),
      slides: source.slides.map((s, idx) => ({
        ...s,
        id: `slide-${crypto.randomUUID().slice(0, 6)}-${idx}`,
      })),
    };
    const saved = savePresentationForUser(req.session!.userId, copy);
    res.status(201).json({ presentation: saved });
  });

  // ============================================================================
  // 4. DOCUMENT UPLOAD & EXTRACTION (PDF / DOCX / TXT / SCANNED OCR)
  // ============================================================================

  app.post('/api/documents/extract', requireAuth, (req: AuthenticatedRequest, res) => {
    upload.single('file')(req, res, async (uploadErr: unknown) => {
      if (uploadErr) {
        const code =
          typeof uploadErr === 'object' && uploadErr !== null && 'code' in uploadErr
            ? String((uploadErr as { code?: string }).code)
            : '';
        if (code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({
            error: 'حجم الملف أكبر من الحد الأقصى المسموح به (20 ميجابايت). يرجى ضغط الملف أو اختيار ملف أصغر.',
          });
          return;
        }
        const msg = uploadErr instanceof Error ? uploadErr.message : 'فشل رفع الملف. يرجى إعادة المحاولة.';
        res.status(400).json({ error: msg });
        return;
      }

      const file = req.file;
      if (!file || !file.buffer || file.buffer.length === 0) {
        res.status(400).json({ error: 'يرجى اختيار ملف PDF أو DOCX أو TXT أو صورة صالحة.' });
        return;
      }

      try {
        const local = await inspectAndExtractLocal(file.buffer, file.originalname, file.mimetype);
        if (local.kind === 'done') {
          res.json(local.result);
          return;
        }

        const aiClient = createGeminiClient();
        if (!aiClient) {
          res.status(503).json({
            error:
              'هذا الملف مصوّر (Scanned) ويتطلب تفعيل مفتاح Gemini API على الخادم لقراءته بالذكاء الاصطناعي.',
          });
          return;
        }

        // Optional sync mode for direct API callers
        if (req.query.sync === '1') {
          try {
            const extracted = await completeOcrExtraction(local.pending, aiClient);
            res.json(extracted);
          } catch (ocrErr: unknown) {
            const mapped = mapGeminiError(ocrErr);
            const fallbackMsg =
              ocrErr instanceof Error && ocrErr.message.includes('تعذر استخراج')
                ? ocrErr.message
                : mapped.message;
            res.status(mapped.status === 502 ? 422 : mapped.status).json({ error: fallbackMsg });
          }
          return;
        }

        // Non-blocking OCR job: return 202 immediately so mobile/Cloud Run proxies never time out
        pruneExpiredOcrJobs();
        const jobId = crypto.randomUUID();
        const job: OcrJobRecord = {
          id: jobId,
          userId: req.session!.userId,
          fileName: local.pending.fileName,
          pageCount: local.pending.pageCount,
          status: 'processing',
          createdAt: Date.now(),
        };
        ocrJobs.set(jobId, job);

        void (async () => {
          try {
            const extracted = await completeOcrExtraction(local.pending, aiClient);
            job.status = 'done';
            job.result = extracted;
          } catch (ocrErr: unknown) {
            console.error('OCR extraction failed:', ocrErr);
            const rawMsg = ocrErr instanceof Error ? ocrErr.message : String(ocrErr);
            if (rawMsg.includes('تعذر استخراج')) {
              job.error = rawMsg;
            } else {
              const mapped = mapGeminiError(ocrErr);
              job.error =
                mapped.status === 429
                  ? 'تم الوصول إلى حد الاستخدام المؤقت للذكاء الاصطناعي أثناء قراءة الملف المصوّر. يرجى المحاولة بعد قليل.'
                  : mapped.status === 403
                    ? 'تعذر التحقق من مفتاح الذكاء الاصطناعي على الخادم (GEMINI_API_KEY).'
                    : 'تعذر قراءة محتوى الملف المصوّر حالياً. يرجى المحاولة مرة أخرى أو تقليل عدد صفحات الملف.';
            }
            job.status = 'error';
          }
        })();

        res.status(202).json({
          status: 'processing',
          jobId,
          fileName: job.fileName,
          pageCount: job.pageCount,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'تعذر تحليل المستند المرفوع.';
        res.status(422).json({ error: msg });
      }
    });
  });

  app.get('/api/documents/jobs/:jobId', requireAuth, (req: AuthenticatedRequest, res) => {
    pruneExpiredOcrJobs();
    const jobId = String(req.params.jobId ?? '').trim();
    const job = ocrJobs.get(jobId);
    if (!job || job.userId !== req.session!.userId) {
      res.status(404).json({ error: 'انتهت صلاحية مهمة تحليل الملف. يرجى إعادة رفع الملف.' });
      return;
    }

    if (job.status === 'processing') {
      res.json({
        status: 'processing',
        fileName: job.fileName,
        pageCount: job.pageCount,
      });
      return;
    }

    if (job.status === 'done' && job.result) {
      const result = job.result;
      ocrJobs.delete(jobId);
      res.json({
        status: 'done',
        result,
      });
      return;
    }

    const errorMessage = job.error || 'تعذر استخراج النص من الملف المصوّر.';
    ocrJobs.delete(jobId);
    res.json({
      status: 'error',
      error: errorMessage,
    });
  });

  // ============================================================================
  // 5. SERVER-SIDE GEMINI AI PRESENTATION GENERATION, REGENERATION & REFINEMENT
  // ============================================================================

  app.post('/api/presentations/generate', requireAuth, async (req: AuthenticatedRequest, res) => {
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const sourceText =
      typeof req.body?.sourceText === 'string' ? req.body.sourceText.trim().slice(0, MAX_SOURCE_TEXT_LEN) : '';
    const combinedInput = sourceText ? `${topic}\n\n${sourceText}`.trim() : topic;

    const audience =
      typeof req.body?.audience === 'string' ? req.body.audience.trim().slice(0, 120) : 'Executive Stakeholders';
    const tone =
      typeof req.body?.tone === 'string' ? req.body.tone.trim().slice(0, 60) : 'Executive & Refined';
    const coverStyle = req.body?.coverStyle === 'light-editorial' ? 'light-editorial' : 'royal-dark';
    const rawCount = Number(req.body?.slideCount ?? 7);
    const slideCount = Number.isFinite(rawCount) ? Math.min(12, Math.max(4, Math.round(rawCount))) : 7;

    const requestedLang = req.body?.language;
    const detectedLanguage: DeckLanguage =
      requestedLang === 'ar'
        ? 'ar'
        : requestedLang === 'en'
          ? 'en'
          : detectArabicText(combinedInput)
            ? 'ar'
            : 'en';

    if (!combinedInput || combinedInput.length < 3) {
      res.status(400).json({ error: 'Please provide a presentation topic or source document text.' });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Server AI key is not configured. Please verify GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const isLongDocument = combinedInput.length > 600;
    const languageInstruction =
      detectedLanguage === 'ar'
        ? 'Write ALL slide titles, kickers, subtitles, bullets, labels, chart labels, flowchart steps, infographic cards, and speakerNotes in fluent, executive Modern Standard Arabic (العربية الفصحى الاحترافية) with proper RTL clarity. Keep brand name "FAST CODE" and "Engineering Yousef Eldeby" intact where appropriate.'
        : 'Write ALL slide content in crisp, board-ready English.';

    const groundingInstruction = isLongDocument
      ? `CRITICAL FACTUAL GROUNDING RULES (LONG DOCUMENT MODE):
- Carefully analyze the entire source document below and divide it into logical, non-overlapping sections covering ALL critical points.
- NEVER invent facts, numbers, dates, names, or percentages that are not present in the source text.
- NEVER omit major sections, findings, or recommendations from the source text.
- Only use "chart" or "metrics" layouts when actual numbers, percentages, quantities, or measurable comparisons appear in the source material; otherwise use "flowchart", "infographic", "timeline", "two-column", "visual-split", or "agenda".`
      : `CRITICAL FACTUAL INTEGRITY RULES:
- Present well-structured, accurate, domain-authentic content without fabricating fake citations or claiming unverified proprietary statistics.`;

    try {
      // For concise topics (no long uploaded document), enrich with real verified Wikipedia background facts
      const wikiRef = !isLongDocument ? await fetchWikipediaContext(combinedInput, detectedLanguage) : null;
      const wikiBlock = wikiRef
        ? `\nVerified Open Reference Context (Wikipedia — ${wikiRef.sources.join(', ')}):\n"""\n${wikiRef.summary}\n"""\nUse these verified background facts where helpful to keep definitions, dates, and concepts accurate without inventing unsupported statistics.\n`
        : '';

      const prompt = `Design a complete, executive-grade ${slideCount}-slide presentation deck for FAST CODE (Owned and Developed by Engineering Yousef Eldeby).

${languageInstruction}
${groundingInstruction}

Target Audience: "${audience}"
Tone: "${tone}"
Target Slide Count: ${slideCount}

Source Input / Brief:
"""
${combinedInput}
"""
${wikiBlock}
Mandatory Layout & Rich Visual Illustration Rules:
- Slide 1 MUST use layout "cover" AND MUST include a concrete English "imageQuery" (2–4 words) describing a high-impact real-world photograph representing the main subject.
- Last slide MUST use layout "closing" with clear executive takeaways/next steps.
- CRITICAL VISUAL REQUIREMENT: The presentation MUST look visually rich with real illustrative photographs AND executive icons explaining the concepts!
  - Include AT LEAST ${slideCount >= 8 ? 3 : 2} slides with layout "visual-split", spread evenly across the deck, each with a DISTINCT, concrete 2–4 word English "imageQuery" depicting a real photo that visually explains THAT slide's specific topic (e.g., "renewable wind turbines", "medical laboratory microscope", "ecommerce warehouse logistics", "cybersecurity operations center") AND a short, meaningful "imageCaption" (in the deck language) explaining what the visual shows.
  - Any "agenda" slide MUST also include a relevant English "imageQuery" and "imageCaption" so it displays a crisp side illustration alongside the key points.
- Combine those photo-illustrated slides with analytical visual layouts for the remaining middle slides:
  - "flowchart": use flowNodes (3–4 sequential stages with role, label, detail, and a 1-2 word English "iconQuery") for processes, workflows, or architectures.
  - "chart": use chartType ("horizontal-bar" | "bar" | "donut"), chartUnit, chartData (3–6 items with label & numeric value), and chartTakeaway for quantitative data.
  - "infographic": use infographicBlocks (3–4 structured visual pillars with badge, highlight, title, description, and a 1-2 word English "iconQuery") for frameworks, pillars, or multi-factor summaries.
  - "timeline": use steps (3–4 chronological phases with phase, title, description) for roadmaps or schedules.
  - "metrics": use metrics (3 concise KPI items with value, label, detail, and a 1-2 word English "iconQuery") for headline numbers.
  - "two-column": use leftHeading, leftPoints (3–4), rightHeading, rightPoints (3–4) for comparisons or challenges vs solutions.
  - "visual-split": use bullets (3–4 crisp points), a concrete English "imageQuery", and a descriptive "imageCaption".
  - "agenda": use bullets (3–4 concise points), a concrete English "imageQuery", and a descriptive "imageCaption".
- Keep text crisp so every slide fits cleanly on 16:9 widescreen without overflow (titles <= 9 words, bullets <= 15 words).
- Do NOT use markdown formatting (no ** or ## or *).
- Include speakerNotes for every slide.`;

      let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      let lastModelErr: unknown = null;
      for (const model of ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']) {
        try {
          response = await withRetry(
            () =>
              ai.models.generateContent({
                model,
                contents: prompt,
                config: {
                  ...(model === 'gemini-4-hydrogen'
                    ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                    : {}),
                  systemInstruction:
                    'You are a principal executive presentation architect for FAST CODE. Analyze documents faithfully, never hallucinate facts, choose rich visual layouts (flowcharts, charts, infographics, timelines), support Arabic RTL and English natively, and return strictly valid JSON.',
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    required: ['title', 'subtitle', 'category', 'slides'],
                    properties: {
                      title: { type: Type.STRING },
                      subtitle: { type: Type.STRING },
                      category: { type: Type.STRING },
                      slides: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          required: ['layout', 'kicker', 'title', 'subtitle', 'bullets', 'speakerNotes'],
                          properties: SLIDE_RESPONSE_PROPERTIES,
                        },
                      },
                    },
                  },
                },
              }),
            1,
          );
          break;
        } catch (err) {
          lastModelErr = err;
          const errStatus =
            typeof err === 'object' && err !== null && 'status' in err
              ? Number((err as { status?: number }).status)
              : 0;
          const errMsg = err instanceof Error ? err.message : String(err);
          if (errStatus === 429 || errStatus === 503 || errMsg.includes('RESOURCE_EXHAUSTED')) {
            continue;
          }
          throw err;
        }
      }
      if (!response) throw lastModelErr;

      const rawJsonText = (response.text ?? '{}')
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '');
      const parsed = JSON.parse(rawJsonText || '{}');
      const rawSlides = Array.isArray(parsed.slides) ? parsed.slides : [];
      if (rawSlides.length === 0) {
        res.status(502).json({ error: 'AI generation returned no slides. Please try again.' });
        return;
      }

      const normalizedSlides: Slide[] = rawSlides.map((s: Record<string, unknown>, idx: number) =>
        normalizeAiSlide(s, idx, rawSlides.length),
      );

      const deckTitleForImages =
        typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title.trim().slice(0, 180)
          : topic.slice(0, 120) || 'FAST CODE Presentation';

      const slides = await enrichSlidesWithIllustrativeImages(normalizedSlides, deckTitleForImages, ai);

      const settings = getWorkspaceSettings();
      const newDeck: Presentation = {
        id: `fc-deck-${crypto.randomUUID().slice(0, 8)}`,
        title:
          typeof parsed.title === 'string' && parsed.title.trim()
            ? parsed.title.trim().slice(0, 180)
            : topic.slice(0, 120) || 'FAST CODE Presentation',
        subtitle:
          typeof parsed.subtitle === 'string' && parsed.subtitle.trim()
            ? parsed.subtitle.trim().slice(0, 320)
            : detectedLanguage === 'ar'
              ? `عرض معد لـ ${audience}`
              : `Prepared for ${audience}`,
        category:
          typeof parsed.category === 'string' && parsed.category.trim()
            ? parsed.category.trim().slice(0, 50)
            : detectedLanguage === 'ar'
              ? 'استراتيجية'
              : 'Strategy',
        language: detectedLanguage,
        presenter: req.session!.role === 'owner' ? BRAND_CONFIG.developer : req.session!.name,
        coverStyle,
        watermarkEnabled: settings.defaultWatermark,
        updatedAt: new Date().toISOString().slice(0, 10),
        slides,
      };

      const saved = savePresentationForUser(req.session!.userId, newDeck);
      res.status(201).json({ presentation: saved });
    } catch (error: unknown) {
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Refine OR Regenerate Individual Slide
  app.post('/api/presentations/refine-slide', requireAuth, async (req: AuthenticatedRequest, res) => {
    const mode = req.body?.mode === 'regenerate' ? 'regenerate' : 'refine';
    const instruction =
      typeof req.body?.instruction === 'string' ? req.body.instruction.trim().slice(0, MAX_INSTRUCTION_LEN) : '';
    const presentationTitle =
      typeof req.body?.presentationTitle === 'string'
        ? req.body.presentationTitle.trim().slice(0, 180)
        : 'FAST CODE Presentation';
    const language: DeckLanguage = req.body?.language === 'ar' ? 'ar' : 'en';
    const slide = req.body?.slide as Slide | undefined;

    if (!slide || typeof slide !== 'object') {
      res.status(400).json({ error: 'Slide payload is required.' });
      return;
    }
    if (mode === 'refine' && instruction.length < 3) {
      res.status(400).json({ error: 'Please provide a refinement instruction of at least 3 characters.' });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Server AI key is not configured. Please verify GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const langRule =
      language === 'ar'
        ? 'Output ALL fields in fluent executive Arabic (العربية الفصحى).'
        : 'Output ALL fields in crisp executive English.';

    const taskText =
      mode === 'regenerate'
        ? `Regenerate a fresh, stronger executive version of this slide for the presentation "${presentationTitle}". Keep the same factual core and topic focus without inventing false facts, improve clarity and visual layout fit, and return complete fields for the chosen layout.`
        : `Refine this single slide from "${presentationTitle}" following this instruction: "${instruction}". Preserve factual accuracy and return clean updated fields.`;

    try {
      let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      let lastModelErr: unknown = null;
      for (const model of ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']) {
        try {
          response = await withRetry(
            () =>
              ai.models.generateContent({
                model,
                contents: `${taskText}
${langRule}

Current Slide JSON:
${JSON.stringify(slide)}

Do not use markdown asterisks or formatting symbols.`,
                config: {
                  systemInstruction:
                    'You are an executive presentation editor for FAST CODE. Output strictly valid JSON matching the slide schema.',
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    required: ['layout', 'kicker', 'title', 'subtitle', 'bullets', 'speakerNotes'],
                    properties: SLIDE_RESPONSE_PROPERTIES,
                  },
                },
              }),
            1,
          );
          break;
        } catch (err) {
          lastModelErr = err;
          const errStatus =
            typeof err === 'object' && err !== null && 'status' in err
              ? Number((err as { status?: number }).status)
              : 0;
          const errMsg = err instanceof Error ? err.message : String(err);
          if (errStatus === 429 || errStatus === 503 || errMsg.includes('RESOURCE_EXHAUSTED')) {
            continue;
          }
          throw err;
        }
      }
      if (!response) throw lastModelErr;

      const rawSlideJson = (response.text ?? '{}')
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '');
      const rawRefined = JSON.parse(rawSlideJson || '{}') as Record<string, unknown>;
      const normalized = normalizeAiSlide(rawRefined, 1, 3);
      // Preserve slide ID and existing custom image unless layout changed away
      let merged: Slide = {
        ...slide,
        ...normalized,
        id: slide.id,
        layout: VALID_LAYOUTS.has(normalized.layout) ? normalized.layout : slide.layout,
        accentTone: slide.accentTone,
        imageUrl: slide.imageUrl || normalized.imageUrl,
      };
      if (
        (merged.layout === 'visual-split' || merged.layout === 'cover' || merged.layout === 'agenda') &&
        (mode === 'regenerate' || !slide.imageUrl || slide.imageUrl.startsWith('/src/assets/images/')) &&
        merged.imageQuery
      ) {
        const [enriched] = await enrichSlidesWithIllustrativeImages([merged], presentationTitle, ai);
        if (enriched) merged = enriched;
      }
      res.json({ slide: merged });
    } catch (error: unknown) {
      const mapped = mapGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // ============================================================================
  // 5B. TOPIC ILLUSTRATIVE IMAGE SEARCH & CACHED SLIDE IMAGE DELIVERY
  // ============================================================================

  app.get('/api/slide-images/:fileName', (req, res) => {
    const fileName = path.basename(String(req.params.fileName ?? ''));
    if (!isValidCachedImageName(fileName)) {
      res.status(404).end();
      return;
    }
    const dir = getSlideImagesDirectory();
    const fullPath = path.resolve(dir, fileName);
    if (!fullPath.startsWith(dir + path.sep) || !fs.existsSync(fullPath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.type(fileName.endsWith('.png') ? 'image/png' : 'image/jpeg');
    res.sendFile(fullPath);
  });

  app.post('/api/images/search', requireAuth, async (req: AuthenticatedRequest, res) => {
    const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 140) : '';
    if (rawQuery.length < 2) {
      res.status(400).json({ error: 'يرجى كتابة كلمة أو عنوان للبحث عن صورة توضيحية.' });
      return;
    }

    try {
      const ai = createGeminiClient();
      const englishQuery = await translateQueryToEnglishSearch(rawQuery, ai);
      const images = await searchTopicImagesGallery(englishQuery || rawQuery, 4);
      res.json({ query: rawQuery, searchTerms: englishQuery, images });
    } catch {
      res.status(502).json({ error: 'تعذر البحث عن الصور حالياً. يرجى المحاولة مرة أخرى.' });
    }
  });

  // ============================================================================
  // 6. REAL SERVER-SIDE EXPORT ENDPOINTS (EDITABLE PPTX & VECTOR PDF)
  // ============================================================================

  app.post('/api/export/pptx', requireAuth, async (req: AuthenticatedRequest, res) => {
    const deck = req.body?.presentation as Presentation | undefined;
    if (!deck || !Array.isArray(deck.slides) || deck.slides.length === 0) {
      res.status(400).json({ error: 'A valid presentation with at least one slide is required for PPTX export.' });
      return;
    }

    try {
      const settings = getWorkspaceSettings();
      const effectiveDeck: Presentation = {
        ...deck,
        watermarkEnabled:
          req.session!.role === 'owner' || !settings.watermarkLocked
            ? Boolean(deck.watermarkEnabled)
            : settings.defaultWatermark,
      };

      const buffer = await generatePptxBuffer(effectiveDeck);
      const fileName = sanitizePptxFilename(effectiveDeck.title);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="FAST_CODE_Presentation.pptx"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      );
      res.setHeader('Content-Length', String(buffer.length));
      res.send(buffer);
    } catch (err) {
      console.error('PPTX export error:', err);
      res.status(500).json({ error: 'Failed to generate PowerPoint (.pptx) file.' });
    }
  });

  app.post('/api/export/pdf', requireAuth, async (req: AuthenticatedRequest, res) => {
    const deck = req.body?.presentation as Presentation | undefined;
    if (!deck || !Array.isArray(deck.slides) || deck.slides.length === 0) {
      res.status(400).json({ error: 'A valid presentation with at least one slide is required for PDF export.' });
      return;
    }

    try {
      const settings = getWorkspaceSettings();
      const effectiveDeck: Presentation = {
        ...deck,
        watermarkEnabled:
          req.session!.role === 'owner' || !settings.watermarkLocked
            ? Boolean(deck.watermarkEnabled)
            : settings.defaultWatermark,
      };

      const buffer = await generatePdfBuffer(effectiveDeck);
      const fileName = sanitizePdfFilename(effectiveDeck.title);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="FAST_CODE_Presentation.pdf"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      );
      res.setHeader('Content-Length', String(buffer.length));
      res.send(buffer);
    } catch (err) {
      console.error('PDF export error:', err);
      res.status(500).json({ error: 'Failed to generate vector PDF (.pdf) file.' });
    }
  });

  // ============================================================================
  // 7. FRONTEND SERVING (VITE DEV MIDDLEWARE OR BUILT DIST)
  // ============================================================================

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FAST CODE Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FAST CODE server:', err);
  process.exit(1);
});
