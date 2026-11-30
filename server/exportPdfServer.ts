/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import {
  BRAND_CONFIG,
  detectArabicText,
  type Presentation,
  type Slide,
  type SlideAccentTone,
} from '../src/types/presentation';
import { resolveLocalSlideImagePath } from './imageResolver';

const PAGE_W = 960; // 13.333 in * 72 pt/in (exact 16:9 widescreen)
const PAGE_H = 540; // 7.5 in * 72 pt/in

const HEX = {
  deep: '#35134F',
  primary: '#5A2D82',
  medium: '#8151A8',
  light: '#B58AD1',
  lavender: '#E6D9F5',
  softBg: '#F8F4FC',
  white: '#FFFFFF',
  ink: '#220B34',
  muted: '#5C4670',
};

const FONT_PATHS = {
  latinRegular: '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  latinBold: '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  arabicRegular: '/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf',
  arabicBold: '/usr/share/fonts/truetype/noto/NotoSansArabic-Bold.ttf',
};

function getAccentHex(tone?: SlideAccentTone): string {
  switch (tone) {
    case 'deep':
      return HEX.deep;
    case 'medium':
      return HEX.medium;
    case 'lavender':
      return HEX.light;
    default:
      return HEX.primary;
  }
}

function mirrorX(x: number, w: number, isRtl: boolean): number {
  return isRtl ? PAGE_W - x - w : x;
}

export function sanitizePdfFilename(title: string): string {
  const cleaned = title
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 60);
  return `${cleaned || 'FAST_CODE_Presentation'}.pdf`;
}

function isSlideRtl(slide: Slide, deck: Presentation): boolean {
  if (deck.language === 'ar') return true;
  return detectArabicText(`${slide.title} ${slide.subtitle} ${slide.kicker}`);
}

function resolveImageBuffer(imageUrl?: string): Buffer | null {
  if (!imageUrl || typeof imageUrl !== 'string') return null;

  const dataMatch = imageUrl.match(/^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/);
  if (dataMatch) {
    return Buffer.from(dataMatch[2], 'base64');
  }

  const resolved = resolveLocalSlideImagePath(imageUrl);
  if (!resolved) return null;
  return fs.readFileSync(resolved);
}

/**
 * Tokenizes a logical RTL line into atomic visual units while keeping
 * consecutive Latin/numeric/brand sequences (e.g. "FAST CODE", "Engineering Yousef Eldeby",
 * "PDF", "2026", "98%") grouped as intact LTR runs.
 * Each Arabic word stays in pure logical Unicode (U+0600-U+06FF) so PDFKit's
 * fontkit OpenType GSUB engine shapes contextual forms & ligatures natively.
 */
function tokenizeRtlLine(line: string): string[] {
  const rawWords = line.trim().split(/\s+/).filter(Boolean);
  if (rawWords.length === 0) return [];

  const isLtrToken = (w: string): boolean => !detectArabicText(w) && /[A-Za-z0-9@©%#/+]/.test(w);
  const tokens: string[] = [];

  for (const w of rawWords) {
    if (isLtrToken(w) && tokens.length > 0 && isLtrToken(tokens[tokens.length - 1])) {
      tokens[tokens.length - 1] = `${tokens[tokens.length - 1]} ${w}`;
    } else {
      tokens.push(w);
    }
  }
  return tokens;
}

function selectFont(_doc: PDFKit.PDFDocument, _text: string, bold: boolean): string {
  // DejaVuSans includes complete Latin, Arabic OpenType GSUB shaping, digits,
  // and copyright symbols in one unified typeface with zero missing glyphs.
  return bold ? 'LatinBold' : 'LatinRegular';
}

function drawTextBlock(
  doc: PDFKit.PDFDocument,
  rawText: string,
  x: number,
  y: number,
  w: number,
  options: {
    size: number;
    color: string;
    bold?: boolean;
    align?: 'left' | 'right' | 'center';
    isRtl?: boolean;
    maxLines?: number;
    lineGap?: number;
  },
): void {
  const text = (rawText ?? '').trim();
  if (!text) return;

  const isRtl = Boolean(options.isRtl);
  const bold = Boolean(options.bold);
  const fontName = selectFont(doc, text, bold);
  const align = options.align ?? (isRtl ? 'right' : 'left');
  const lineGap = options.lineGap ?? 3;

  doc.font(fontName).fontSize(options.size).fillColor(options.color);

  const spaceW = Math.max(doc.widthOfString(' '), options.size * 0.28);
  const paragraphs = text.split('\n');
  const wrappedLines: string[] = [];

  const measureLineWidth = (lineStr: string): number => {
    if (!isRtl && !detectArabicText(lineStr)) {
      return doc.widthOfString(lineStr);
    }
    const toks = tokenizeRtlLine(lineStr);
    if (toks.length === 0) return 0;
    return toks.reduce((sum, t) => sum + doc.widthOfString(t), 0) + spaceW * (toks.length - 1);
  };

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measureLineWidth(candidate) <= w - 4) {
        current = candidate;
      } else {
        if (current) wrappedLines.push(current);
        current = word;
      }
    }
    if (current) wrappedLines.push(current);
  }

  const lines = typeof options.maxLines === 'number' ? wrappedLines.slice(0, options.maxLines) : wrappedLines;
  const stepY = Math.round(options.size * 1.4) + lineGap;

  lines.forEach((line, idx) => {
    const lineY = y + idx * stepY;
    const useRtlCursor = isRtl || detectArabicText(line);

    if (!useRtlCursor) {
      doc.text(line, x, lineY, {
        width: w,
        align,
        lineBreak: false,
      });
      return;
    }

    const tokens = tokenizeRtlLine(line);
    if (tokens.length === 0) return;

    const widths = tokens.map((t) => doc.widthOfString(t));
    const totalW = widths.reduce((sum, tw) => sum + tw, 0) + spaceW * Math.max(0, tokens.length - 1);

    let cursorX: number;
    if (align === 'right') {
      cursorX = x + w;
    } else if (align === 'center') {
      cursorX = x + (w + totalW) / 2;
    } else {
      cursorX = x + totalW;
    }

    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      const tokW = widths[i];
      cursorX -= tokW;
      doc.text(tok, cursorX, lineY, {
        lineBreak: false,
      });
      cursorX -= spaceW;
    }
  });
}

function drawEmblem(doc: PDFKit.PDFDocument, x: number, y: number, onDark: boolean, isRtl: boolean): void {
  const size = 30;
  const badgeX = mirrorX(x, size, isRtl);
  const wordX = isRtl ? badgeX - 165 : badgeX + size + 10;

  doc
    .roundedRect(badgeX, y, size, size, 6)
    .fillAndStroke(onDark ? HEX.medium : HEX.deep, onDark ? HEX.light : HEX.primary);

  doc
    .font('LatinBold')
    .fontSize(11)
    .fillColor(HEX.white)
    .text('FC', badgeX, y + 8, { width: size, align: 'center', lineBreak: false });

  doc
    .font('LatinBold')
    .fontSize(13)
    .fillColor(onDark ? HEX.white : HEX.deep)
    .text(BRAND_CONFIG.brandName, wordX, y + 8, {
      width: 155,
      align: isRtl ? 'right' : 'left',
      lineBreak: false,
    });
}

function drawSafeFooter(
  doc: PDFKit.PDFDocument,
  slideIndex: number,
  totalSlides: number,
  watermarkEnabled: boolean,
  onDark: boolean,
  isRtl: boolean,
): void {
  doc
    .moveTo(46, 502)
    .lineTo(PAGE_W - 46, 502)
    .lineWidth(0.8)
    .strokeColor(onDark ? HEX.medium : HEX.lavender)
    .stroke();

  if (watermarkEnabled) {
    drawTextBlock(
      doc,
      isRtl ? BRAND_CONFIG.slideFooterTextAr : BRAND_CONFIG.slideFooterText,
      isRtl ? 200 : 46,
      511,
      714,
      {
        size: 8.5,
        color: onDark ? HEX.light : HEX.muted,
        align: isRtl ? 'right' : 'left',
        isRtl,
        maxLines: 1,
      },
    );
  }

  doc
    .font('LatinBold')
    .fontSize(8.5)
    .fillColor(onDark ? HEX.light : HEX.primary)
    .text(`${String(slideIndex + 1).padStart(2, '0')} / ${String(totalSlides).padStart(2, '0')}`, isRtl ? 46 : PAGE_W - 140, 511, {
      width: 94,
      align: isRtl ? 'left' : 'right',
      lineBreak: false,
    });
}

function renderPdfCover(doc: PDFKit.PDFDocument, slide: Slide, deck: Presentation, totalSlides: number, isRtl: boolean): void {
  const isDark = deck.coverStyle === 'royal-dark';
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(isDark ? HEX.deep : HEX.white);

  const panelW = 320;
  const panelX = isRtl ? 0 : PAGE_W - panelW;
  const innerW = 155;
  const innerX = isRtl ? 0 : PAGE_W - innerW;

  if (isDark) {
    doc.rect(panelX, 0, panelW, PAGE_H).fill(HEX.primary);
    doc.rect(innerX, 0, innerW, PAGE_H).fillOpacity(0.55).fill(HEX.medium).fillOpacity(1);
    doc.rect(0, 0, PAGE_W, 9).fill(HEX.light);
  } else {
    doc.rect(panelX, 0, panelW, PAGE_H).fill(HEX.lavender);
    doc.rect(innerX, 0, innerW, PAGE_H).fillOpacity(0.42).fill(HEX.light).fillOpacity(1);
    doc.rect(0, 0, PAGE_W, 9).fill(HEX.deep);
  }

  // Embed hero topic illustration on the cover panel if available
  const coverImgBuf = resolveImageBuffer(slide.imageUrl);
  if (coverImgBuf) {
    const cardW = 276;
    const cardH = 336;
    const cardX = panelX + (panelW - cardW) / 2;
    const cardY = 88;
    doc
      .roundedRect(cardX, cardY, cardW, cardH, 12)
      .fillAndStroke(isDark ? HEX.deep : HEX.white, isDark ? HEX.light : HEX.medium);
    try {
      doc.save();
      doc.roundedRect(cardX + 10, cardY + 10, cardW - 20, cardH - 20, 8).clip();
      doc.image(coverImgBuf, cardX + 10, cardY + 10, {
        cover: [cardW - 20, cardH - 20],
        align: 'center',
        valign: 'center',
      });
      doc.restore();
    } catch {
      // Keep decorative panel if image decode fails
    }
  }

  drawEmblem(doc, 54, 46, isDark, isRtl);

  const textW = 550;
  const textX = mirrorX(54, textW, isRtl);

  drawTextBlock(doc, slide.kicker || (isRtl ? 'عرض تنفيذي' : 'Executive Presentation'), textX, 134, textW, {
    size: 11.5,
    bold: true,
    color: isDark ? HEX.light : HEX.medium,
    isRtl,
    maxLines: 1,
  });

  drawTextBlock(doc, slide.title, textX, 162, textW, {
    size: 31,
    bold: true,
    color: isDark ? HEX.white : HEX.deep,
    isRtl,
    maxLines: 3,
    lineGap: 5,
  });

  drawTextBlock(doc, slide.subtitle || deck.subtitle, textX, 314, textW, {
    size: 13.5,
    color: isDark ? HEX.lavender : HEX.muted,
    isRtl,
    maxLines: 3,
    lineGap: 4,
  });

  drawTextBlock(
    doc,
    isRtl ? `تقديم: ${deck.presenter || BRAND_CONFIG.developer}` : `Presented by ${deck.presenter || BRAND_CONFIG.developer}`,
    textX,
    426,
    textW,
    {
      size: 11,
      bold: true,
      color: isDark ? HEX.white : HEX.primary,
      isRtl,
      maxLines: 1,
    },
  );

  drawTextBlock(doc, `${BRAND_CONFIG.brandName} · ${deck.updatedAt} · ${BRAND_CONFIG.email}`, textX, 448, textW, {
    size: 9.5,
    color: isDark ? HEX.light : HEX.muted,
    isRtl,
    maxLines: 1,
  });

  drawSafeFooter(doc, 0, totalSlides, deck.watermarkEnabled, isDark, isRtl);
}

function renderPdfHeader(doc: PDFKit.PDFDocument, slide: Slide, isRtl: boolean): void {
  const accent = getAccentHex(slide.accentTone);
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(HEX.white);
  doc.rect(0, 0, PAGE_W, 7).fill(accent);

  doc
    .font('LatinBold')
    .fontSize(9.5)
    .fillColor(HEX.medium)
    .text(BRAND_CONFIG.brandName, isRtl ? 46 : PAGE_W - 180, 26, {
      width: 134,
      align: isRtl ? 'left' : 'right',
      lineBreak: false,
    });

  drawTextBlock(doc, slide.kicker || (isRtl ? 'نظرة عامة' : 'Section Overview'), isRtl ? 200 : 46, 25, 714, {
    size: 10,
    bold: true,
    color: accent,
    isRtl,
    maxLines: 1,
  });

  drawTextBlock(doc, slide.title, 46, 48, PAGE_W - 92, {
    size: 22,
    bold: true,
    color: HEX.deep,
    isRtl,
    maxLines: 2,
    lineGap: 2,
  });

  if (slide.subtitle) {
    drawTextBlock(doc, slide.subtitle, 46, 98, PAGE_W - 92, {
      size: 11.5,
      color: HEX.muted,
      isRtl,
      maxLines: 2,
    });
  }
}

function renderPdfSlide(doc: PDFKit.PDFDocument, slide: Slide, idx: number, deck: Presentation): void {
  const totalSlides = deck.slides.length;
  const isRtl = isSlideRtl(slide, deck);
  const accent = getAccentHex(slide.accentTone);

  if (slide.layout === 'cover') {
    renderPdfCover(doc, slide, deck, totalSlides, isRtl);
    return;
  }

  if (slide.layout === 'closing') {
    doc.rect(0, 0, PAGE_W, PAGE_H).fill(HEX.deep);
    doc.rect(0, 0, PAGE_W, 8).fill(HEX.light);
    drawEmblem(doc, 54, 42, true, isRtl);

    drawTextBlock(doc, slide.kicker || (isRtl ? 'الخلاصة' : 'Closing Summary'), 54, 118, PAGE_W - 108, {
      size: 11.5,
      bold: true,
      color: HEX.light,
      isRtl,
      maxLines: 1,
    });
    drawTextBlock(doc, slide.title, 54, 146, PAGE_W - 108, {
      size: 30,
      bold: true,
      color: HEX.white,
      isRtl,
      maxLines: 2,
    });
    drawTextBlock(doc, slide.subtitle, 54, 224, PAGE_W - 108, {
      size: 13.5,
      color: HEX.lavender,
      isRtl,
      maxLines: 2,
    });

    slide.bullets.slice(0, 4).forEach((b, bIdx) => {
      const y = 286 + bIdx * 46;
      doc.roundedRect(54, y, PAGE_W - 108, 36, 7).fillAndStroke(HEX.primary, HEX.medium);
      drawTextBlock(doc, `0${bIdx + 1}.  ${b}`, 70, y + 10, PAGE_W - 140, {
        size: 11.5,
        color: HEX.white,
        isRtl,
        maxLines: 1,
      });
    });

    drawSafeFooter(doc, idx, totalSlides, deck.watermarkEnabled, true, isRtl);
    return;
  }

  renderPdfHeader(doc, slide, isRtl);

  if (slide.layout === 'metrics') {
    const metrics = (slide.metrics ?? []).slice(0, 3);
    const cardW = 272;
    const gap = 26;
    metrics.forEach((m, mIdx) => {
      const x = mirrorX(46 + mIdx * (cardW + gap), cardW, isRtl);
      doc.roundedRect(x, 154, cardW, 304, 12).fillAndStroke(HEX.softBg, HEX.lavender);
      doc.rect(isRtl ? x + cardW - 68 : x + 22, 176, 46, 4).fill(accent);
      const metricIcon = resolveImageBuffer(m.iconUrl);
      if (metricIcon) {
        const tileX = isRtl ? x + 20 : x + cardW - 54;
        doc.roundedRect(tileX, 168, 34, 34, 7).fillAndStroke(HEX.white, HEX.lavender);
        try {
          doc.image(metricIcon, tileX + 7, 175, { width: 20, height: 20 });
        } catch {
          // Ignore icon render failure
        }
      }
      drawTextBlock(doc, m.value, x + 22, 198, cardW - 44, {
        size: 30,
        bold: true,
        color: accent,
        isRtl,
        maxLines: 1,
      });
      drawTextBlock(doc, m.label, x + 22, 260, cardW - 44, {
        size: 13.5,
        bold: true,
        color: HEX.deep,
        isRtl,
        maxLines: 2,
      });
      drawTextBlock(doc, m.detail, x + 22, 308, cardW - 44, {
        size: 11,
        color: HEX.muted,
        isRtl,
        maxLines: 5,
      });
    });
  } else if (slide.layout === 'two-column') {
    const colW = 420;
    const cols = [
      { lx: 46, heading: slide.leftHeading || (isRtl ? 'المسار الأول' : 'Primary Focus'), points: slide.leftPoints ?? [], tint: true },
      { lx: 494, heading: slide.rightHeading || (isRtl ? 'المسار الثاني' : 'Secondary Focus'), points: slide.rightPoints ?? [], tint: false },
    ];
    cols.forEach((col) => {
      const cx = mirrorX(col.lx, colW, isRtl);
      doc.roundedRect(cx, 150, colW, 324, 12).fillAndStroke(col.tint ? HEX.softBg : HEX.white, HEX.lavender);
      drawTextBlock(doc, col.heading, cx + 22, 168, colW - 44, {
        size: 14,
        bold: true,
        color: accent,
        isRtl,
        maxLines: 1,
      });
      doc.moveTo(cx + 22, 198).lineTo(cx + colW - 22, 198).lineWidth(0.8).strokeColor(HEX.lavender).stroke();
      col.points.slice(0, 5).forEach((pt, pIdx) => {
        drawTextBlock(doc, `•  ${pt}`, cx + 22, 212 + pIdx * 50, colW - 44, {
          size: 11,
          color: HEX.ink,
          isRtl,
          maxLines: 2,
        });
      });
    });
  } else if (slide.layout === 'timeline') {
    const steps = (slide.steps ?? []).slice(0, 4);
    const stepW = 202;
    const gap = 20;
    doc.moveTo(64, 192).lineTo(PAGE_W - 64, 192).lineWidth(1.5).strokeColor(HEX.light).stroke();
    steps.forEach((st, sIdx) => {
      const sx = mirrorX(46 + sIdx * (stepW + gap), stepW, isRtl);
      const badgeX = isRtl ? sx + stepW - 96 : sx;
      doc.roundedRect(badgeX, 174, 96, 32, 6).fill(accent);
      drawTextBlock(doc, st.phase, badgeX + 6, 183, 84, {
        size: 9.5,
        bold: true,
        color: HEX.white,
        align: 'center',
        isRtl,
        maxLines: 1,
      });
      doc.roundedRect(sx, 222, stepW, 246, 10).fillAndStroke(HEX.softBg, HEX.lavender);
      drawTextBlock(doc, st.title, sx + 16, 240, stepW - 32, {
        size: 12.5,
        bold: true,
        color: HEX.deep,
        isRtl,
        maxLines: 2,
      });
      drawTextBlock(doc, st.description, sx + 16, 288, stepW - 32, {
        size: 10.5,
        color: HEX.muted,
        isRtl,
        maxLines: 6,
      });
    });
  } else if (slide.layout === 'flowchart') {
    const nodes = (slide.flowNodes ?? []).slice(0, 4);
    const count = Math.max(1, nodes.length);
    const gap = 34;
    const nodeW = (PAGE_W - 92 - gap * (count - 1)) / count;

    nodes.forEach((node, nIdx) => {
      const nx = mirrorX(46 + nIdx * (nodeW + gap), nodeW, isRtl);
      const darkCard = nIdx === 0 || nIdx === count - 1;
      const fill = nIdx === 0 ? HEX.deep : nIdx === count - 1 ? accent : HEX.softBg;
      doc.roundedRect(nx, 162, nodeW, 296, 12).fillAndStroke(fill, darkCard ? accent : HEX.light);

      const nodeIcon = resolveImageBuffer(node.iconUrl);
      if (nodeIcon) {
        const iconSize = 26;
        const iconX = isRtl ? nx + nodeW - iconSize - 16 : nx + 16;
        doc
          .roundedRect(iconX, 176, iconSize, iconSize, 6)
          .fillAndStroke(darkCard ? HEX.primary : HEX.white, darkCard ? HEX.medium : HEX.lavender);
        try {
          doc.image(nodeIcon, iconX + 4, 180, { width: 18, height: 18 });
        } catch {
          // Ignore malformed icon buffer
        }
        const roleX = isRtl ? nx + 16 : nx + 16 + iconSize + 8;
        drawTextBlock(
          doc,
          `${String(nIdx + 1).padStart(2, '0')} · ${node.role || ''}`,
          roleX,
          183,
          Math.max(40, nodeW - 32 - iconSize - 8),
          {
            size: 9.5,
            bold: true,
            color: darkCard ? HEX.lavender : HEX.medium,
            isRtl,
            maxLines: 1,
          }
        );
      } else {
        drawTextBlock(doc, `${String(nIdx + 1).padStart(2, '0')} · ${node.role || ''}`, nx + 16, 180, nodeW - 32, {
          size: 9.5,
          bold: true,
          color: darkCard ? HEX.lavender : HEX.medium,
          isRtl,
          maxLines: 1,
        });
      }

      drawTextBlock(doc, node.label, nx + 16, nodeIcon ? 214 : 208, nodeW - 32, {
        size: 13.5,
        bold: true,
        color: darkCard ? HEX.white : HEX.deep,
        isRtl,
        maxLines: 2,
      });
      drawTextBlock(doc, node.detail, nx + 16, nodeIcon ? 272 : 266, nodeW - 32, {
        size: 10.5,
        color: darkCard ? HEX.lavender : HEX.muted,
        isRtl,
        maxLines: 7,
      });

      if (nIdx < count - 1) {
        const yMid = 310;
        const xStart = isRtl ? nx - 6 : nx + nodeW + 6;
        const xEnd = isRtl ? nx - gap + 6 : nx + nodeW + gap - 6;
        doc.moveTo(xStart, yMid).lineTo(xEnd, yMid).lineWidth(2).strokeColor(HEX.medium).stroke();
        // Vector arrowhead
        const headDir = isRtl ? 1 : -1;
        doc
          .moveTo(xEnd, yMid)
          .lineTo(xEnd + headDir * 7, yMid - 5)
          .lineTo(xEnd + headDir * 7, yMid + 5)
          .closePath()
          .fill(HEX.medium);
      }
    });
  } else if (slide.layout === 'chart') {
    const data = (slide.chartData ?? []).slice(0, 6);
    const maxVal = Math.max(1, ...data.map((d) => Number(d.value) || 0));
    const unit = slide.chartUnit ?? '';
    const boxW = slide.chartTakeaway ? 598 : PAGE_W - 92;
    const boxX = mirrorX(46, boxW, isRtl);

    doc.roundedRect(boxX, 150, boxW, 326, 12).fillAndStroke(HEX.softBg, HEX.lavender);
    const barShades = [HEX.deep, HEX.primary, HEX.medium, HEX.light, HEX.primary, HEX.medium];
    const rowH = Math.min(48, 280 / Math.max(1, data.length));

    data.forEach((d, dIdx) => {
      const y = 172 + dIdx * rowH;
      const ratio = Math.max(0.06, (Number(d.value) || 0) / maxVal);
      const labelW = 165;
      const valW = 72;
      const trackW = boxW - labelW - valW - 58;
      const fillW = Math.max(14, trackW * ratio);

      const labelX = isRtl ? boxX + boxW - labelW - 18 : boxX + 18;
      const trackX = isRtl ? boxX + valW + 24 : boxX + labelW + 24;
      const fillX = isRtl ? trackX + trackW - fillW : trackX;
      const valX = isRtl ? boxX + 14 : trackX + trackW + 10;

      drawTextBlock(doc, d.label, labelX, y + 4, labelW, {
        size: 10.5,
        bold: true,
        color: HEX.deep,
        align: isRtl ? 'right' : 'left',
        isRtl,
        maxLines: 1,
      });

      doc.roundedRect(trackX, y + 6, trackW, 18, 5).fill(HEX.lavender);
      doc.roundedRect(fillX, y + 6, fillW, 18, 5).fill(barShades[dIdx % barShades.length]);

      doc
        .font('LatinBold')
        .fontSize(10.5)
        .fillColor(accent)
        .text(`${d.value}${d.unit ?? unit}`, valX, y + 8, {
          width: valW,
          align: isRtl ? 'left' : 'right',
          lineBreak: false,
        });
    });

    if (slide.chartTakeaway) {
      const noteW = 248;
      const noteX = mirrorX(666, noteW, isRtl);
      doc.roundedRect(noteX, 150, noteW, 326, 12).fillAndStroke(HEX.deep, HEX.primary);
      drawTextBlock(doc, isRtl ? 'الخلاصة التحليلية' : 'Key Analytical Takeaway', noteX + 20, 174, noteW - 40, {
        size: 12,
        bold: true,
        color: HEX.light,
        isRtl,
        maxLines: 2,
      });
      drawTextBlock(doc, slide.chartTakeaway, noteX + 20, 218, noteW - 40, {
        size: 11.5,
        color: HEX.white,
        isRtl,
        maxLines: 10,
      });
    }
  } else if (slide.layout === 'infographic') {
    const blocks = (slide.infographicBlocks ?? []).slice(0, 4);
    const cols = blocks.length <= 3 ? Math.max(1, blocks.length) : 2;
    const rows = Math.ceil(blocks.length / cols);
    const gapX = 24;
    const gapY = 20;
    const cardW = (PAGE_W - 92 - gapX * (cols - 1)) / cols;
    const cardH = (324 - gapY * (rows - 1)) / rows;

    blocks.forEach((blk, bIdx) => {
      const cIdx = bIdx % cols;
      const rIdx = Math.floor(bIdx / cols);
      const bx = mirrorX(46 + cIdx * (cardW + gapX), cardW, isRtl);
      const by = 152 + rIdx * (cardH + gapY);

      doc.roundedRect(bx, by, cardW, cardH, 10).fillAndStroke(bIdx % 2 === 0 ? HEX.softBg : HEX.white, HEX.lavender);
      const blkIcon = resolveImageBuffer(blk.iconUrl);
      const badgeW = 48;
      const iconW = blkIcon ? 28 : 0;
      const iconGap = blkIcon ? 8 : 0;
      const iconX = isRtl ? bx + cardW - iconW - 16 : bx + 16;
      const badgeX = isRtl ? iconX - (blkIcon ? iconGap + badgeW : badgeW) : bx + 16 + (blkIcon ? iconW + iconGap : 0);

      if (blkIcon) {
        doc.roundedRect(iconX, by + 14, iconW, 28, 6).fillAndStroke(HEX.white, HEX.lavender);
        try {
          doc.image(blkIcon, iconX + 5, by + 19, { width: 18, height: 18 });
        } catch {
          // Ignore
        }
      }

      doc.roundedRect(badgeX, by + 16, badgeW, 24, 5).fill(accent);
      doc
        .font('LatinBold')
        .fontSize(9.5)
        .fillColor(HEX.white)
        .text(blk.badge || `0${bIdx + 1}`, badgeX, by + 22, {
          width: badgeW,
          align: 'center',
          lineBreak: false,
        });

      if (blk.highlight) {
        const reserved = 16 + badgeW + (blkIcon ? iconW + iconGap : 0) + 10;
        drawTextBlock(doc, blk.highlight, isRtl ? bx + 16 : bx + reserved, by + 20, Math.max(60, cardW - reserved - 16), {
          size: 10,
          bold: true,
          color: HEX.medium,
          align: isRtl ? 'left' : 'right',
          isRtl,
          maxLines: 1,
        });
      }

      drawTextBlock(doc, blk.title, bx + 16, by + 50, cardW - 32, {
        size: 13,
        bold: true,
        color: HEX.deep,
        isRtl,
        maxLines: 1,
      });
      drawTextBlock(doc, blk.description, bx + 16, by + 78, cardW - 32, {
        size: 10.5,
        color: HEX.muted,
        isRtl,
        maxLines: rows === 1 ? 7 : 3,
      });
    });
  } else if (slide.layout === 'visual-split') {
    const textW = 446;
    const mediaW = 396;
    const textX = mirrorX(46, textW, isRtl);
    const mediaX = mirrorX(518, mediaW, isRtl);

    slide.bullets.slice(0, 5).forEach((b, bIdx) => {
      const y = 154 + bIdx * 64;
      doc.roundedRect(textX, y, textW, 54, 8).fillAndStroke(bIdx % 2 === 0 ? HEX.softBg : HEX.white, HEX.lavender);
      drawTextBlock(doc, `${String(bIdx + 1).padStart(2, '0')} · ${b}`, textX + 16, y + 12, textW - 32, {
        size: 11,
        color: HEX.ink,
        isRtl,
        maxLines: 2,
      });
    });

    doc.roundedRect(mediaX, 154, mediaW, 320, 12).fillAndStroke(HEX.deep, HEX.lavender);
    const imgBuf = resolveImageBuffer(slide.imageUrl);
    if (imgBuf) {
      try {
        doc.save();
        doc.roundedRect(mediaX + 10, 164, mediaW - 20, 260, 8).clip();
        doc.image(imgBuf, mediaX + 10, 164, { cover: [mediaW - 20, 260], align: 'center', valign: 'center' });
        doc.restore();
      } catch {
        // Fallback caption if image format cannot be decoded
      }
    } else {
      doc
        .font('LatinBold')
        .fontSize(18)
        .fillColor(HEX.lavender)
        .text(BRAND_CONFIG.brandName, mediaX + 20, 286, { width: mediaW - 40, align: 'center' });
    }

    if (slide.imageCaption) {
      drawTextBlock(doc, slide.imageCaption, mediaX + 14, 438, mediaW - 28, {
        size: 9.5,
        color: HEX.lavender,
        align: 'center',
        isRtl,
        maxLines: 2,
      });
    }
  } else {
    // 'agenda' executive list — with optional side illustrative photo when imageUrl is set
    const agendaImgBuf = resolveImageBuffer(slide.imageUrl);
    if (agendaImgBuf) {
      const listW = 500;
      const mediaW = 340;
      const listX = mirrorX(46, listW, isRtl);
      const mediaX = mirrorX(574, mediaW, isRtl);

      slide.bullets.slice(0, 5).forEach((b, bIdx) => {
        const y = 154 + bIdx * 64;
        doc.roundedRect(listX, y, listW, 54, 8).fillAndStroke(bIdx % 2 === 0 ? HEX.softBg : HEX.white, HEX.lavender);
        const numX = isRtl ? listX + listW - 44 : listX + 12;
        const bodyX = isRtl ? listX + 14 : listX + 52;
        doc
          .font('LatinBold')
          .fontSize(11.5)
          .fillColor(accent)
          .text(String(bIdx + 1).padStart(2, '0'), numX, y + 19, { width: 30, align: 'center', lineBreak: false });
        drawTextBlock(doc, b, bodyX, y + 13, listW - 66, {
          size: 11,
          color: HEX.ink,
          isRtl,
          maxLines: 2,
        });
      });

      doc.roundedRect(mediaX, 154, mediaW, 320, 12).fillAndStroke(HEX.softBg, HEX.light);
      const imgH = slide.imageCaption ? 260 : 300;
      try {
        doc.save();
        doc.roundedRect(mediaX + 10, 164, mediaW - 20, imgH, 8).clip();
        doc.image(agendaImgBuf, mediaX + 10, 164, { cover: [mediaW - 20, imgH], align: 'center', valign: 'center' });
        doc.restore();
      } catch {
        // Ignore decode failure
      }
      if (slide.imageCaption) {
        drawTextBlock(doc, slide.imageCaption, mediaX + 14, 434, mediaW - 28, {
          size: 9.5,
          bold: true,
          color: HEX.primary,
          align: 'center',
          isRtl,
          maxLines: 2,
        });
      }
    } else {
      slide.bullets.slice(0, 5).forEach((b, bIdx) => {
        const y = 154 + bIdx * 64;
        doc.roundedRect(46, y, PAGE_W - 92, 52, 8).fillAndStroke(bIdx % 2 === 0 ? HEX.softBg : HEX.white, HEX.lavender);
        const numX = isRtl ? PAGE_W - 92 : 60;
        const bodyX = isRtl ? 64 : 108;
        doc
          .font('LatinBold')
          .fontSize(12)
          .fillColor(accent)
          .text(String(bIdx + 1).padStart(2, '0'), numX, y + 18, { width: 32, align: 'center', lineBreak: false });
        drawTextBlock(doc, b, bodyX, y + 14, PAGE_W - 178, {
          size: 12,
          color: HEX.ink,
          isRtl,
          maxLines: 2,
        });
      });
    }
  }

  drawSafeFooter(doc, idx, totalSlides, deck.watermarkEnabled, false, isRtl);
}

export async function generatePdfBuffer(deck: Presentation): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [PAGE_W, PAGE_H],
      margin: 0,
      autoFirstPage: false,
      info: {
        Title: deck.title,
        Subject: deck.subtitle,
        Author: BRAND_CONFIG.developer,
        Creator: BRAND_CONFIG.brandName,
        Keywords: 'FAST CODE, Proprietary Presentation, Engineering Yousef Eldeby',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Register DejaVuSans TrueType fonts (full Latin + Arabic Presentation Forms-B + symbols)
    const hasUnified = fs.existsSync(FONT_PATHS.latinRegular) && fs.existsSync(FONT_PATHS.latinBold);

    doc.registerFont('LatinRegular', hasUnified ? FONT_PATHS.latinRegular : 'Helvetica');
    doc.registerFont('LatinBold', hasUnified ? FONT_PATHS.latinBold : 'Helvetica-Bold');

    deck.slides.forEach((slide, idx) => {
      doc.addPage({ size: [PAGE_W, PAGE_H], margin: 0 });
      renderPdfSlide(doc, slide, idx, deck);
    });

    doc.end();
  });
}
