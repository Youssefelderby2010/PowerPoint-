/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const SLIDE_IMAGES_DIR = path.resolve(process.cwd(), 'data', 'slide-images');
const ALLOWED_STUDIO_ASSETS_DIR = path.resolve(process.cwd(), 'src', 'assets', 'images');
const USER_AGENT = 'FAST-CODE-Presentation-Studio/1.0 (contact: yelderby@gmail.com)';
const MAX_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB max per cached slide photo

const BLOCKED_TITLE_TERMS = [
  'logo',
  'icon',
  'flag_of',
  'flag of',
  'coat_of_arms',
  'coat of arms',
  'signature',
  'blank',
  'placeholder',
  'emblem',
  'seal_of',
  'seal of',
  'locator_map',
  'locator map',
  'wikinews',
  'wikipedia',
  'commons-logo',
  'stub',
];

function ensureSlideImagesDir(): void {
  if (!fs.existsSync(SLIDE_IMAGES_DIR)) {
    fs.mkdirSync(SLIDE_IMAGES_DIR, { recursive: true });
  }
}

export function isValidCachedImageName(fileName: string): boolean {
  return /^(ico-)?[a-f0-9]{16}\.(jpg|png)$/.test(fileName);
}

/**
 * Resolves either a local FAST CODE studio asset (/src/assets/images/*)
 * or a server-cached topic image (/api/slide-images/*) to a verified on-disk path.
 */
export function resolveLocalSlideImagePath(imageUrl?: string): string | null {
  if (!imageUrl || typeof imageUrl !== 'string') return null;

  if (imageUrl.startsWith('/src/assets/images/')) {
    const fileName = path.basename(imageUrl);
    const resolved = path.resolve(ALLOWED_STUDIO_ASSETS_DIR, fileName);
    if (!resolved.startsWith(ALLOWED_STUDIO_ASSETS_DIR + path.sep)) return null;
    if (!fs.existsSync(resolved)) return null;
    return resolved;
  }

  if (imageUrl.startsWith('/api/slide-images/')) {
    const fileName = path.basename(imageUrl);
    if (!isValidCachedImageName(fileName)) return null;
    const resolved = path.resolve(SLIDE_IMAGES_DIR, fileName);
    if (!resolved.startsWith(SLIDE_IMAGES_DIR + path.sep)) return null;
    if (!fs.existsSync(resolved)) return null;
    return resolved;
  }

  return null;
}

export function getSlideImagesDirectory(): string {
  ensureSlideImagesDir();
  return SLIDE_IMAGES_DIR;
}

interface WikimediaImageCandidate {
  title: string;
  thumbUrl: string;
  width: number;
  height: number;
  mime: string;
}

function isBlockedTitle(title: string): boolean {
  const lower = title.toLowerCase();
  return BLOCKED_TITLE_TERMS.some((term) => lower.includes(term));
}

function detectValidImageExt(buffer: Buffer): 'jpg' | 'png' | null {
  if (buffer.length < 16) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'png';
  }
  return null;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 4500): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function queryWikimediaCommons(query: string, limit = 10): Promise<WikimediaImageCandidate[]> {
  const clean = query
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  if (!clean) return [];

  const searchParam = encodeURIComponent(`${clean} filetype:bitmap`);
  const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${searchParam}&gsrlimit=${limit}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=960&format=json&origin=*`;

  const data = await fetchJsonWithTimeout(apiUrl, 5000);
  const queryObj = data?.query as Record<string, unknown> | undefined;
  const pagesObj = queryObj?.pages as Record<string, Record<string, unknown>> | undefined;
  if (!pagesObj) return [];

  const candidates: WikimediaImageCandidate[] = [];
  for (const page of Object.values(pagesObj)) {
    const title = typeof page.title === 'string' ? page.title : '';
    if (!title || isBlockedTitle(title)) continue;

    const infoArr = Array.isArray(page.imageinfo) ? page.imageinfo : [];
    const info = infoArr[0] as Record<string, unknown> | undefined;
    if (!info) continue;

    const mime = typeof info.mime === 'string' ? info.mime.toLowerCase() : '';
    if (mime !== 'image/jpeg' && mime !== 'image/png') continue;

    const thumbUrl = typeof info.thumburl === 'string' ? info.thumburl : typeof info.url === 'string' ? info.url : '';
    if (!thumbUrl.startsWith('https://')) continue;

    const width = Number(info.thumbwidth ?? info.width ?? 0);
    const height = Number(info.thumbheight ?? info.height ?? 0);
    if (width < 420 || height < 260) continue;

    const aspect = width / height;
    if (aspect < 0.85 || aspect > 2.4) continue;

    candidates.push({ title, thumbUrl, width, height, mime });
  }

  // Prefer horizontal photographic JPEG images closest to 16:10 / 4:3 framing
  candidates.sort((a, b) => {
    const aJpg = a.mime === 'image/jpeg' ? 0 : 1;
    const bJpg = b.mime === 'image/jpeg' ? 0 : 1;
    if (aJpg !== bJpg) return aJpg - bJpg;
    const aDist = Math.abs(a.width / a.height - 1.45);
    const bDist = Math.abs(b.width / b.height - 1.45);
    return aDist - bDist;
  });

  return candidates;
}

/**
 * Queries Openverse's free, keyless Creative Commons photo API (aggregates modern
 * photography from Flickr, StockSnap, Wikimedia, WordPress Photo Directory, etc.).
 */
async function queryOpenversePhotos(query: string, limit = 8): Promise<WikimediaImageCandidate[]> {
  const clean = query
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  if (!clean) return [];

  const apiUrl = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(clean)}&page_size=${limit}&aspect_ratio=wide&category=photograph&mature=false`;
  const data = await fetchJsonSafe(apiUrl, 4500);
  const results = Array.isArray(data?.results) ? (data.results as Array<Record<string, unknown>>) : [];
  if (results.length === 0) return [];

  const candidates: WikimediaImageCandidate[] = [];
  for (const item of results) {
    const title = typeof item.title === 'string' && item.title.trim() ? item.title.trim() : clean;
    if (isBlockedTitle(title)) continue;

    // Prefer Openverse's fast, reliable resized thumbnail proxy over erratic third-party origins
    const thumb = typeof item.thumbnail === 'string' ? item.thumbnail : '';
    const fullUrl = typeof item.url === 'string' ? item.url : '';
    const chosenUrl = thumb.startsWith('https://') ? thumb : fullUrl.startsWith('https://') ? fullUrl : '';
    if (!chosenUrl) continue;

    const width = Number(item.width ?? 960);
    const height = Number(item.height ?? 640);
    if (width > 0 && height > 0) {
      if (width < 420 || height < 260) continue;
      const aspect = width / height;
      if (aspect < 0.85 || aspect > 2.4) continue;
    }

    candidates.push({
      title,
      thumbUrl: chosenUrl,
      width: width || 960,
      height: height || 640,
      mime: chosenUrl.toLowerCase().includes('.png') ? 'image/png' : 'image/jpeg',
    });
  }

  return candidates;
}

async function fetchJsonSafe(url: string, timeoutMs = 4500): Promise<Record<string, unknown> | null> {
  return fetchJsonWithTimeout(url, timeoutMs);
}

async function queryWikipediaLeadImage(query: string): Promise<WikimediaImageCandidate | null> {
  const clean = query
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  if (!clean) return null;

  const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(clean)}&gsrlimit=4&prop=pageimages&piprop=thumbnail&pithumbsize=960&format=json&origin=*`;
  const data = await fetchJsonWithTimeout(searchUrl, 4500);
  const queryObj = data?.query as Record<string, unknown> | undefined;
  const pagesObj = queryObj?.pages as Record<string, Record<string, unknown>> | undefined;
  if (!pagesObj) return null;

  for (const page of Object.values(pagesObj)) {
    const thumb = page.thumbnail as Record<string, unknown> | undefined;
    if (!thumb) continue;
    const src = typeof thumb.source === 'string' ? thumb.source : '';
    const w = Number(thumb.width ?? 0);
    const h = Number(thumb.height ?? 0);
    if (!src.startsWith('https://') || w < 380 || h < 240) continue;
    if (src.toLowerCase().includes('.svg')) continue;
    const aspect = w / h;
    if (aspect < 0.8 || aspect > 2.4) continue;
    const title = typeof page.title === 'string' ? page.title : clean;
    if (isBlockedTitle(title)) continue;
    return {
      title,
      thumbUrl: src,
      width: w,
      height: h,
      mime: src.toLowerCase().includes('.png') ? 'image/png' : 'image/jpeg',
    };
  }
  return null;
}

async function downloadAndCacheImage(remoteUrl: string): Promise<string | null> {
  ensureSlideImagesDir();
  const hash = crypto.createHash('sha256').update(remoteUrl).digest('hex').slice(0, 16);

  // Return immediately if already cached on disk
  for (const ext of ['jpg', 'png'] as const) {
    const existing = path.join(SLIDE_IMAGES_DIR, `${hash}.${ext}`);
    if (fs.existsSync(existing)) {
      return `/api/slide-images/${hash}.${ext}`;
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(remoteUrl, {
      headers: { 'User-Agent': USER_AGENT },
      signal: controller.signal,
    });
    if (!res.ok) return null;

    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength < 4000 || arrayBuf.byteLength > MAX_IMAGE_BYTES) {
      return null;
    }

    const buffer = Buffer.from(arrayBuf);
    const ext = detectValidImageExt(buffer);
    if (!ext) return null;

    const targetPath = path.join(SLIDE_IMAGES_DIR, `${hash}.${ext}`);
    fs.writeFileSync(targetPath, buffer);
    return `/api/slide-images/${hash}.${ext}`;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface ResolvedTopicImage {
  url: string;
  label: string;
}

/**
 * Fetches and caches a single high-resolution, topic-relevant illustrative photo
 * for a slide, skipping any remote URLs already used on earlier slides in the same deck.
 */
export async function fetchTopicImageForSlide(
  query: string,
  usedRemoteUrls: Set<string>,
): Promise<ResolvedTopicImage | null> {
  // Query Openverse (modern Creative Commons photography) & Wikimedia Commons in parallel
  const [openverseCands, commonsCands] = await Promise.all([
    queryOpenversePhotos(query, 6),
    queryWikimediaCommons(query, 8),
  ]);

  // Interleave Openverse & Wikimedia candidates for modern visual quality + broad factual coverage
  const candidates: WikimediaImageCandidate[] = [];
  const maxLen = Math.max(openverseCands.length, commonsCands.length);
  for (let i = 0; i < maxLen; i++) {
    if (openverseCands[i]) candidates.push(openverseCands[i]);
    if (commonsCands[i]) candidates.push(commonsCands[i]);
  }

  // Also try a shorter 2-word query if the specific query yielded zero results
  if (candidates.length === 0) {
    const words = query.trim().split(/\s+/).filter((w) => w.length > 2);
    if (words.length > 2) {
      const shortQ = words.slice(0, 2).join(' ');
      const [ov2, cm2] = await Promise.all([
        queryOpenversePhotos(shortQ, 4),
        queryWikimediaCommons(shortQ, 6),
      ]);
      candidates.push(...ov2, ...cm2);
    }
  }

  for (const cand of candidates) {
    if (usedRemoteUrls.has(cand.thumbUrl)) continue;
    const cachedUrl = await downloadAndCacheImage(cand.thumbUrl);
    if (cachedUrl) {
      usedRemoteUrls.add(cand.thumbUrl);
      const cleanLabel = cand.title.replace(/^File:/i, '').replace(/\.[^.]+$/, '').replace(/_/g, ' ').slice(0, 70);
      return { url: cachedUrl, label: cleanLabel };
    }
  }

  // Backup: Wikipedia article lead image
  const wikiCand = await queryWikipediaLeadImage(query);
  if (wikiCand && !usedRemoteUrls.has(wikiCand.thumbUrl)) {
    const cachedUrl = await downloadAndCacheImage(wikiCand.thumbUrl);
    if (cachedUrl) {
      usedRemoteUrls.add(wikiCand.thumbUrl);
      return { url: cachedUrl, label: wikiCand.title.slice(0, 70) };
    }
  }

  return null;
}

/**
 * Searches and caches up to `limit` distinct topic-relevant photos from Openverse,
 * Wikimedia Commons, and Wikipedia for the Slide Editor picker.
 */
export async function searchTopicImagesGallery(
  query: string,
  limit = 4,
): Promise<ResolvedTopicImage[]> {
  const [openverseCands, commonsCands, wikiCand] = await Promise.all([
    queryOpenversePhotos(query, Math.max(6, limit * 2)),
    queryWikimediaCommons(query, Math.max(6, limit * 2)),
    queryWikipediaLeadImage(query),
  ]);

  const candidates: WikimediaImageCandidate[] = [];
  if (wikiCand) candidates.push(wikiCand);
  const maxLen = Math.max(openverseCands.length, commonsCands.length);
  for (let i = 0; i < maxLen; i++) {
    if (openverseCands[i]) candidates.push(openverseCands[i]);
    if (commonsCands[i]) candidates.push(commonsCands[i]);
  }

  const results: ResolvedTopicImage[] = [];
  const seenUrls = new Set<string>();

  for (const cand of candidates) {
    if (results.length >= limit) break;
    if (seenUrls.has(cand.thumbUrl)) continue;
    seenUrls.add(cand.thumbUrl);

    const cachedUrl = await downloadAndCacheImage(cand.thumbUrl);
    if (cachedUrl) {
      const cleanLabel = cand.title
        .replace(/^File:/i, '')
        .replace(/\.[^.]+$/, '')
        .replace(/_/g, ' ')
        .slice(0, 64);
      results.push({ url: cachedUrl, label: cleanLabel });
    }
  }

  return results;
}
