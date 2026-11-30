/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import type { DeckLanguage } from '../src/types/presentation';
import { getSlideImagesDirectory } from './imageResolver';

const USER_AGENT = 'FAST-CODE-Presentation-Studio/1.0 (contact: yelderby@gmail.com)';

async function fetchJsonSafe(url: string, timeoutMs = 4000): Promise<Record<string, unknown> | null> {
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

async function fetchTextSafe(url: string, timeoutMs = 4000): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Queries Wikipedia's free public MediaWiki API (Arabic or English) for verified
 * background facts when the user generates a presentation from a short topic.
 * Never runs when the user already uploaded/pasted a long source document.
 */
export async function fetchWikipediaContext(
  topic: string,
  language: DeckLanguage,
): Promise<{ summary: string; sources: string[] } | null> {
  const cleaned = topic
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
  if (cleaned.length < 3) return null;

  const host = language === 'ar' ? 'ar.wikipedia.org' : 'en.wikipedia.org';
  const searchUrl = `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleaned)}&srlimit=3&format=json&origin=*`;
  const searchData = await fetchJsonSafe(searchUrl, 4000);
  const queryObj = searchData?.query as Record<string, unknown> | undefined;
  const searchList = Array.isArray(queryObj?.search)
    ? (queryObj.search as Array<Record<string, unknown>>)
    : [];

  if (searchList.length === 0) return null;

  const titles = searchList
    .map((item) => (typeof item.title === 'string' ? item.title : ''))
    .filter(Boolean)
    .slice(0, 2);
  if (titles.length === 0) return null;

  const extractUrl = `https://${host}/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&exchars=1400&titles=${encodeURIComponent(titles.join('|'))}&format=json&origin=*`;
  const extractData = await fetchJsonSafe(extractUrl, 4500);
  const pagesObj = (extractData?.query as Record<string, unknown> | undefined)?.pages as
    | Record<string, Record<string, unknown>>
    | undefined;
  if (!pagesObj) return null;

  const snippets: string[] = [];
  const usedSources: string[] = [];

  for (const page of Object.values(pagesObj)) {
    const title = typeof page.title === 'string' ? page.title : '';
    const extract = typeof page.extract === 'string' ? page.extract.trim() : '';
    if (title && extract.length >= 60) {
      snippets.push(`[${title}]: ${extract.slice(0, 900)}`);
      usedSources.push(title);
    }
  }

  if (snippets.length === 0) return null;
  return {
    summary: snippets.join('\n\n').slice(0, 2200),
    sources: usedSources,
  };
}

/**
 * Fetches a clean vector icon from Iconify's free keyless API (Lucide / Tabler sets),
 * tints it in official FAST CODE purple or white, rasterizes it via @resvg/resvg-js
 * into a crisp 128x128 transparent PNG cached in data/slide-images/, and returns its
 * local /api/slide-images/ico-<hash>.png URL for React, PPTX, and PDF rendering.
 */
export async function resolveIconifyPng(
  rawKeyword: string,
  hexColor = '#5A2D82',
): Promise<string | null> {
  const keyword = rawKeyword
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  if (!keyword) return null;

  const safeHex = /^#[0-9a-fA-F]{6}$/.test(hexColor) ? hexColor.toUpperCase() : '#5A2D82';
  const cacheKey = `${keyword}|${safeHex}`;
  const hash = crypto.createHash('sha256').update(cacheKey).digest('hex').slice(0, 16);
  const fileName = `ico-${hash}.png`;
  const dir = getSlideImagesDirectory();
  const targetPath = path.join(dir, fileName);

  if (fs.existsSync(targetPath)) {
    return `/api/slide-images/${fileName}`;
  }

  // Try crisp executive icon packs in order: lucide, tabler, mdi
  let iconId: string | null = null;
  for (const prefix of ['lucide', 'tabler']) {
    const url = `https://api.iconify.design/search?query=${encodeURIComponent(keyword)}&prefix=${prefix}&limit=3`;
    const data = await fetchJsonSafe(url, 3500);
    const icons = Array.isArray(data?.icons) ? (data.icons as unknown[]) : [];
    const first = icons.find((v): v is string => typeof v === 'string' && v.includes(':'));
    if (first) {
      iconId = first;
      break;
    }
  }

  // If multi-word keyword found nothing, try its primary single word
  if (!iconId && keyword.includes(' ')) {
    const primaryWord = keyword.split(' ').find((w) => w.length >= 3) ?? '';
    if (primaryWord) {
      const url = `https://api.iconify.design/search?query=${encodeURIComponent(primaryWord)}&prefix=lucide&limit=3`;
      const data = await fetchJsonSafe(url, 3500);
      const icons = Array.isArray(data?.icons) ? (data.icons as unknown[]) : [];
      const first = icons.find((v): v is string => typeof v === 'string' && v.includes(':'));
      if (first) iconId = first;
    }
  }

  if (!iconId) return null;

  const [prefix, name] = iconId.split(':');
  if (!/^[a-z0-9-]+$/.test(prefix) || !/^[a-z0-9-]+$/.test(name)) {
    return null;
  }

  const svgUrl = `https://api.iconify.design/${prefix}/${name}.svg?color=${encodeURIComponent(safeHex)}&width=128&height=128`;
  const svgText = await fetchTextSafe(svgUrl, 4000);
  if (!svgText || !svgText.trim().startsWith('<svg')) {
    return null;
  }

  try {
    const resvg = new Resvg(svgText, {
      fitTo: { mode: 'width', value: 128 },
    });
    const pngData = resvg.render().asPng();
    if (pngData.byteLength < 100) return null;
    fs.writeFileSync(targetPath, pngData);
    return `/api/slide-images/${fileName}`;
  } catch {
    return null;
  }
}
