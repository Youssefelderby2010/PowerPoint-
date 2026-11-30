/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { GoogleGenAI } from '@google/genai';
import mammoth from 'mammoth';
import { extractText, getDocumentProxy } from 'unpdf';
import { detectArabicText, type DeckLanguage } from '../src/types/presentation';

const execFileAsync = promisify(execFile);

export interface ExtractedDocumentResult {
  fileName: string;
  fileType: 'pdf' | 'docx' | 'txt' | 'image';
  text: string;
  charCount: number;
  wordCount: number;
  pageCount?: number;
  detectedLanguage: DeckLanguage;
  truncated: boolean;
  usedOcr?: boolean;
}

export interface PendingOcrDocument {
  fileName: string;
  fileType: 'pdf' | 'image';
  mimeType: string;
  buffer: Buffer;
  pageCount?: number;
}

export type LocalExtractionOutcome =
  | { kind: 'done'; result: ExtractedDocumentResult }
  | { kind: 'needs-ocr'; pending: PendingOcrDocument };

const MAX_EXTRACTED_CHARS = 45000;
const MAX_OCR_PDF_PAGES = 15;
const COMPRESS_PDF_THRESHOLD_BYTES = 1.2 * 1024 * 1024; // 1.2 MB

function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function isGarbledText(text: string): boolean {
  if (!text) return true;
  const replacementCount = (text.match(/\uFFFD/g) ?? []).length;
  if (replacementCount > Math.max(5, text.length * 0.15)) return true;
  const readableLetters = (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
  return readableLetters < 15;
}

function buildResult(
  rawText: string,
  fileName: string,
  fileType: 'pdf' | 'docx' | 'txt' | 'image',
  pageCount?: number,
  usedOcr = false,
): ExtractedDocumentResult {
  const normalized = normalizeExtractedText(rawText);
  if (normalized.length < 10) {
    throw new Error(
      'تعذر استخراج نص مقروء من هذا الملف. تأكد أن الملف غير فارغ أو محمي بكلمة مرور ثم أعد المحاولة.',
    );
  }

  const truncated = normalized.length > MAX_EXTRACTED_CHARS;
  const finalText = truncated ? normalized.slice(0, MAX_EXTRACTED_CHARS) : normalized;
  const wordCount = finalText.split(/\s+/).filter(Boolean).length;
  const detectedLanguage: DeckLanguage = detectArabicText(finalText) ? 'ar' : 'en';

  return {
    fileName,
    fileType,
    text: finalText,
    charCount: finalText.length,
    wordCount,
    pageCount,
    detectedLanguage,
    truncated,
    usedOcr,
  };
}

/**
 * Downsamples large or multi-page scanned PDFs using Ghostscript into a compact
 * OCR-ready PDF (120 DPI, capped at MAX_OCR_PDF_PAGES) so Gemini OCR finishes quickly
 * and reliably without hitting memory or inline payload limits.
 */
async function compressPdfForOcr(buffer: Buffer, pageCount?: number): Promise<Buffer> {
  const needsPageCap = typeof pageCount === 'number' && pageCount > MAX_OCR_PDF_PAGES;
  if (buffer.length <= COMPRESS_PDF_THRESHOLD_BYTES && !needsPageCap) {
    return buffer;
  }

  const id = crypto.randomUUID();
  const tmpDir = os.tmpdir();
  const inPath = path.join(tmpDir, `fc-ocr-in-${id}.pdf`);
  const outPath = path.join(tmpDir, `fc-ocr-out-${id}.pdf`);

  try {
    await fs.writeFile(inPath, buffer);
    const args = [
      '-sDEVICE=pdfwrite',
      '-dCompatibilityLevel=1.4',
      '-dPDFSETTINGS=/ebook',
      '-dDownsampleColorImages=true',
      '-dColorImageResolution=120',
      '-dDownsampleGrayImages=true',
      '-dGrayImageResolution=120',
      '-dDownsampleMonoImages=true',
      '-dMonoImageResolution=150',
      '-dFirstPage=1',
      `-dLastPage=${MAX_OCR_PDF_PAGES}`,
      '-dNOPAUSE',
      '-dQUIET',
      '-dBATCH',
      `-sOutputFile=${outPath}`,
      inPath,
    ];
    await execFileAsync('gs', args, { timeout: 25000, maxBuffer: 2 * 1024 * 1024 });
    const compressed = await fs.readFile(outPath);
    if (compressed.length > 500 && (compressed.length < buffer.length || needsPageCap)) {
      return compressed;
    }
    return buffer;
  } catch {
    return buffer;
  } finally {
    await Promise.allSettled([fs.unlink(inPath), fs.unlink(outPath)]);
  }
}

async function extractViaGeminiOcr(
  ai: GoogleGenAI,
  buffer: Buffer,
  mimeType: string,
  pageCount?: number,
): Promise<string> {
  const preparedBuffer =
    mimeType === 'application/pdf' ? await compressPdfForOcr(buffer, pageCount) : buffer;
  const base64Data = preparedBuffer.toString('base64');

  // Prefer gemini-3.1-flash-lite first for fast multimodal OCR, with gemini-4-hydrogen fallback.
  const models = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
  let lastError: unknown = null;

  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    mimeType,
                    data: base64Data,
                  },
                },
                {
                  text: `Carefully read the attached ${mimeType === 'application/pdf' ? 'PDF document' : 'image'} and transcribe ONLY the exact text, headings, bullet points, tables, and numbers visibly written inside it, in its original language (Arabic or English).
Strict rules:
- ONLY transcribe text that is actually visible in the attached file.
- If the file is blank or unreadable, respond with empty text.
- Preserve every number, date, name, and percentage faithfully.
- Do NOT summarize, do NOT invent content, and do NOT wrap in markdown code fences.`,
                },
              ],
            },
          ],
        });
        const text = normalizeExtractedText(response.text ?? '');
        if (text.length >= 10) {
          return text;
        }
        break;
      } catch (err) {
        lastError = err;
        const errStatus =
          typeof err === 'object' && err !== null && 'status' in err
            ? Number((err as { status?: number }).status)
            : 0;
        const errMsg = err instanceof Error ? err.message : String(err);
        const isTransient =
          errStatus === 429 ||
          errStatus === 503 ||
          errStatus === 500 ||
          errMsg.includes('RESOURCE_EXHAUSTED') ||
          errMsg.includes('UNAVAILABLE');
        if (isTransient) {
          if (attempt === 0 && model === 'gemini-3.1-flash-lite') {
            await new Promise((resolve) => setTimeout(resolve, 1800));
            continue;
          }
          break;
        }
        throw err;
      }
    }
  }

  if (lastError) {
    throw lastError;
  }
  return '';
}

function detectImageMime(buffer: Buffer, lowerName: string, mimeType: string): string | null {
  if (buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'image/png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (
    mimeType.startsWith('image/') &&
    (lowerName.endsWith('.png') ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.webp'))
  ) {
    return mimeType;
  }
  return null;
}

/**
 * Performs fast local text extraction first (<300ms).
 * If the document is a scanned/image PDF or an image, returns `kind: 'needs-ocr'`
 * so the server can process Gemini OCR asynchronously without hitting HTTP proxy timeouts.
 */
export async function inspectAndExtractLocal(
  buffer: Buffer,
  originalName: string,
  mimeType: string,
): Promise<LocalExtractionOutcome> {
  const lowerName = originalName.toLowerCase();
  const isPdf =
    lowerName.endsWith('.pdf') ||
    mimeType === 'application/pdf' ||
    buffer.subarray(0, 4).toString('ascii') === '%PDF';
  const isDocx =
    lowerName.endsWith('.docx') ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const isTxt = lowerName.endsWith('.txt') || lowerName.endsWith('.md') || mimeType === 'text/plain';
  const imageMime = !isPdf && !isDocx && !isTxt ? detectImageMime(buffer, lowerName, mimeType) : null;

  if (isPdf) {
    if (buffer.subarray(0, 4).toString('ascii') !== '%PDF') {
      throw new Error('ملف PDF غير صالح. يرجى رفع ملف PDF صحيح.');
    }

    let rawText = '';
    let pageCount: number | undefined;
    try {
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const extracted = await extractText(pdf, { mergePages: true });
      pageCount = extracted.totalPages;
      rawText = Array.isArray(extracted.text) ? extracted.text.join('\n\n') : String(extracted.text ?? '');
    } catch {
      rawText = '';
    }

    const localNormalized = normalizeExtractedText(rawText);
    if (localNormalized.length >= 25 && !isGarbledText(localNormalized)) {
      return {
        kind: 'done',
        result: buildResult(localNormalized, originalName, 'pdf', pageCount, false),
      };
    }

    return {
      kind: 'needs-ocr',
      pending: {
        fileName: originalName,
        fileType: 'pdf',
        mimeType: 'application/pdf',
        buffer,
        pageCount,
      },
    };
  }

  if (isDocx) {
    if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      throw new Error('ملف DOCX غير صالح. يرجى رفع مستند Word بصيغة .docx صحيح.');
    }
    const result = await mammoth.extractRawText({ buffer });
    return {
      kind: 'done',
      result: buildResult(result.value ?? '', originalName, 'docx', undefined, false),
    };
  }

  if (isTxt) {
    return {
      kind: 'done',
      result: buildResult(buffer.toString('utf8'), originalName, 'txt', undefined, false),
    };
  }

  if (imageMime) {
    return {
      kind: 'needs-ocr',
      pending: {
        fileName: originalName,
        fileType: 'image',
        mimeType: imageMime,
        buffer,
      },
    };
  }

  throw new Error(
    'صيغة الملف غير مدعومة. الصيغ المدعومة: PDF (.pdf) و Word (.docx) والنصوص (.txt) والصور (.png / .jpg).',
  );
}

export async function completeOcrExtraction(
  pending: PendingOcrDocument,
  aiClient: GoogleGenAI,
): Promise<ExtractedDocumentResult> {
  const ocrText = await extractViaGeminiOcr(
    aiClient,
    pending.buffer,
    pending.mimeType,
    pending.pageCount,
  );
  return buildResult(ocrText, pending.fileName, pending.fileType, pending.pageCount, true);
}

export async function extractDocumentFromBuffer(
  buffer: Buffer,
  originalName: string,
  mimeType: string,
  aiClient?: GoogleGenAI | null,
): Promise<ExtractedDocumentResult> {
  const local = await inspectAndExtractLocal(buffer, originalName, mimeType);
  if (local.kind === 'done') {
    return local.result;
  }
  if (!aiClient) {
    throw new Error('قراءة المستندات المصوّرة تتطلب تفعيل مفتاح Gemini API على الخادم.');
  }
  return completeOcrExtraction(local.pending, aiClient);
}
