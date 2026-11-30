/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

import fs from 'node:fs';
import path from 'node:path';
import PptxGenJS from 'pptxgenjs';
import {
  BRAND_CONFIG,
  detectArabicText,
  type Presentation,
  type Slide,
  type SlideAccentTone,
} from '../src/types/presentation';
import { resolveLocalSlideImagePath } from './imageResolver';

const C = {
  deep: '35134F',
  primary: '5A2D82',
  medium: '8151A8',
  light: 'B58AD1',
  lavender: 'E6D9F5',
  softBg: 'F8F4FC',
  white: 'FFFFFF',
  ink: '220B34',
  muted: '5C4670',
};

const SLIDE_W = 13.333;
const SLIDE_H = 7.5;

function getAccentHex(tone?: SlideAccentTone): string {
  switch (tone) {
    case 'deep':
      return C.deep;
    case 'medium':
      return C.medium;
    case 'lavender':
      return C.light;
    default:
      return C.primary;
  }
}

function mirrorX(x: number, w: number, isRtl: boolean): number {
  return isRtl ? SLIDE_W - x - w : x;
}

function resolveSafeSlideImageData(imageUrl?: string): string | null {
  if (!imageUrl || typeof imageUrl !== 'string') return null;

  // Support safe uploaded image data URIs (PNG/JPEG/WEBP)
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(imageUrl)) {
    return imageUrl;
  }

  // Support verified local studio assets (/src/assets/images/*) and cached topic photos (/api/slide-images/*)
  const resolved = resolveLocalSlideImagePath(imageUrl);
  if (!resolved) return null;
  const ext = path.extname(resolved).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : 'image/jpeg';
  const b64 = fs.readFileSync(resolved).toString('base64');
  return `data:${mime};base64,${b64}`;
}

export function sanitizePptxFilename(title: string): string {
  const cleaned = title
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 60);
  return `${cleaned || 'FAST_CODE_Presentation'}.pptx`;
}

function isSlideRtl(slide: Slide, deck: Presentation): boolean {
  if (deck.language === 'ar') return true;
  return detectArabicText(`${slide.title} ${slide.subtitle} ${slide.kicker}`);
}

function addFastCodeEmblem(slide: PptxGenJS.Slide, x: number, y: number, onDark: boolean, isRtl: boolean): void {
  const badgeX = mirrorX(x, 0.44, isRtl);
  const wordX = isRtl ? badgeX - 2.3 : badgeX + 0.54;

  slide.addShape('roundRect', {
    x: badgeX,
    y,
    w: 0.44,
    h: 0.44,
    rectRadius: 0.08,
    fill: { color: onDark ? C.medium : C.deep },
    line: { color: onDark ? C.light : C.primary, width: 1 },
  });
  slide.addText('FC', {
    x: badgeX,
    y: y + 0.02,
    w: 0.44,
    h: 0.4,
    fontFace: 'Tahoma',
    fontSize: 12,
    bold: true,
    color: C.white,
    align: 'center',
    valign: 'middle',
  });
  slide.addText(BRAND_CONFIG.brandName, {
    x: wordX,
    y: y + 0.03,
    w: 2.2,
    h: 0.38,
    fontFace: 'Tahoma',
    fontSize: 13,
    bold: true,
    charSpacing: 2,
    color: onDark ? C.white : C.deep,
    align: isRtl ? 'right' : 'left',
    valign: 'middle',
  });
}

function addSafeFooter(
  slide: PptxGenJS.Slide,
  slideIndex: number,
  totalSlides: number,
  watermarkEnabled: boolean,
  onDark: boolean,
  isRtl: boolean,
): void {
  slide.addShape('line', {
    x: 0.65,
    y: 6.96,
    w: 12.03,
    h: 0,
    line: { color: onDark ? C.medium : C.lavender, width: 0.75 },
  });

  if (watermarkEnabled) {
    slide.addText(isRtl ? BRAND_CONFIG.slideFooterTextAr : BRAND_CONFIG.slideFooterText, {
      x: isRtl ? 3.8 : 0.65,
      y: 7.04,
      w: 8.88,
      h: 0.3,
      fontFace: 'Tahoma',
      fontSize: 9,
      color: onDark ? C.light : C.muted,
      align: isRtl ? 'right' : 'left',
      rtlMode: isRtl,
      valign: 'middle',
    });
  }

  slide.addText(`${String(slideIndex + 1).padStart(2, '0')} / ${String(totalSlides).padStart(2, '0')}`, {
    x: isRtl ? 0.65 : 11.4,
    y: 7.04,
    w: 1.28,
    h: 0.3,
    fontFace: 'Tahoma',
    fontSize: 9,
    bold: true,
    color: onDark ? C.light : C.primary,
    align: isRtl ? 'left' : 'right',
    valign: 'middle',
  });
}

function renderCoverSlide(
  pptxSlide: PptxGenJS.Slide,
  slide: Slide,
  deck: Presentation,
  totalSlides: number,
  isRtl: boolean,
): void {
  const isDark = deck.coverStyle === 'royal-dark';
  const align = isRtl ? 'right' : 'left';
  pptxSlide.background = { color: isDark ? C.deep : C.white };

  const panelW = 4.45;
  const panelX = isRtl ? 0 : SLIDE_W - panelW;
  const innerW = 2.25;
  const innerX = isRtl ? 0 : SLIDE_W - innerW;

  if (isDark) {
    pptxSlide.addShape('rect', {
      x: panelX,
      y: 0,
      w: panelW,
      h: SLIDE_H,
      fill: { color: C.primary },
      line: { color: C.primary, width: 0 },
    });
    pptxSlide.addShape('rect', {
      x: innerX,
      y: 0,
      w: innerW,
      h: SLIDE_H,
      fill: { color: C.medium, transparency: 35 },
      line: { color: C.medium, width: 0 },
    });
    pptxSlide.addShape('rect', {
      x: 0,
      y: 0,
      w: SLIDE_W,
      h: 0.14,
      fill: { color: C.light },
      line: { color: C.light, width: 0 },
    });
  } else {
    pptxSlide.addShape('rect', {
      x: 0,
      y: 0,
      w: SLIDE_W,
      h: 0.14,
      fill: { color: C.deep },
      line: { color: C.deep, width: 0 },
    });
    pptxSlide.addShape('rect', {
      x: panelX,
      y: 0.14,
      w: panelW,
      h: SLIDE_H - 0.14,
      fill: { color: C.lavender },
      line: { color: C.lavender, width: 0 },
    });
    pptxSlide.addShape('rect', {
      x: innerX,
      y: 0.14,
      w: innerW,
      h: SLIDE_H - 0.14,
      fill: { color: C.light, transparency: 52 },
      line: { color: C.light, width: 0 },
    });
  }

  // Embed hero topic illustration on the cover panel if available
  const coverImgData = resolveSafeSlideImageData(slide.imageUrl);
  if (coverImgData) {
    const cardW = 3.85;
    const cardH = 4.65;
    const cardX = panelX + (panelW - cardW) / 2;
    const cardY = 1.25;
    pptxSlide.addShape('roundRect', {
      x: cardX,
      y: cardY,
      w: cardW,
      h: cardH,
      rectRadius: 0.16,
      fill: { color: isDark ? C.deep : C.white },
      line: { color: isDark ? C.light : C.medium, width: 1.5 },
    });
    pptxSlide.addImage({
      data: coverImgData,
      x: cardX + 0.14,
      y: cardY + 0.14,
      w: cardW - 0.28,
      h: cardH - 0.28,
      sizing: { type: 'cover', w: cardW - 0.28, h: cardH - 0.28 },
    });
  }

  addFastCodeEmblem(pptxSlide, 0.75, 0.65, isDark, isRtl);

  const textW = 7.75;
  const textX = mirrorX(0.75, textW, isRtl);

  pptxSlide.addText(slide.kicker || (isRtl ? 'عرض تنفيذي' : 'Executive Presentation'), {
    x: textX,
    y: 1.85,
    w: textW,
    h: 0.38,
    fontFace: 'Tahoma',
    fontSize: 12,
    bold: true,
    color: isDark ? C.light : C.medium,
    align,
    rtlMode: isRtl,
  });

  pptxSlide.addText(slide.title, {
    x: textX,
    y: 2.3,
    w: textW,
    h: 2.05,
    fontFace: 'Tahoma',
    fontSize: 34,
    bold: true,
    color: isDark ? C.white : C.deep,
    align,
    rtlMode: isRtl,
    valign: 'top',
  });

  pptxSlide.addText(slide.subtitle || deck.subtitle, {
    x: textX,
    y: 4.45,
    w: textW,
    h: 1.15,
    fontFace: 'Tahoma',
    fontSize: 14.5,
    color: isDark ? C.lavender : C.muted,
    align,
    rtlMode: isRtl,
    valign: 'top',
  });

  const presenterLabel = isRtl
    ? `تقديم: ${deck.presenter || BRAND_CONFIG.developer}`
    : `Presented by ${deck.presenter || BRAND_CONFIG.developer}`;

  pptxSlide.addText(presenterLabel, {
    x: textX,
    y: 5.95,
    w: textW,
    h: 0.34,
    fontFace: 'Tahoma',
    fontSize: 11,
    bold: true,
    color: isDark ? C.white : C.primary,
    align,
    rtlMode: isRtl,
  });

  pptxSlide.addText(`${BRAND_CONFIG.brandName} · ${deck.updatedAt} · ${BRAND_CONFIG.email}`, {
    x: textX,
    y: 6.28,
    w: textW,
    h: 0.28,
    fontFace: 'Tahoma',
    fontSize: 10,
    color: isDark ? C.light : C.muted,
    align,
    rtlMode: isRtl,
  });

  addSafeFooter(pptxSlide, 0, totalSlides, deck.watermarkEnabled, isDark, isRtl);
}

function renderStandardHeader(pptxSlide: PptxGenJS.Slide, slide: Slide, isRtl: boolean): void {
  const accent = getAccentHex(slide.accentTone);
  const align = isRtl ? 'right' : 'left';

  pptxSlide.background = { color: C.white };
  pptxSlide.addShape('rect', {
    x: 0,
    y: 0,
    w: SLIDE_W,
    h: 0.1,
    fill: { color: accent },
    line: { color: accent, width: 0 },
  });

  pptxSlide.addText(BRAND_CONFIG.brandName, {
    x: isRtl ? 0.65 : 10.6,
    y: 0.34,
    w: 2.08,
    h: 0.3,
    fontFace: 'Tahoma',
    fontSize: 10,
    bold: true,
    charSpacing: 1.8,
    color: C.medium,
    align: isRtl ? 'left' : 'right',
  });

  pptxSlide.addText(slide.kicker || (isRtl ? 'نظرة عامة' : 'Section Overview'), {
    x: isRtl ? 3.0 : 0.65,
    y: 0.36,
    w: 9.68,
    h: 0.28,
    fontFace: 'Tahoma',
    fontSize: 10.5,
    bold: true,
    color: accent,
    align,
    rtlMode: isRtl,
  });

  pptxSlide.addText(slide.title, {
    x: 0.65,
    y: 0.68,
    w: 12.03,
    h: 0.65,
    fontFace: 'Tahoma',
    fontSize: 25,
    bold: true,
    color: C.deep,
    align,
    rtlMode: isRtl,
  });

  if (slide.subtitle) {
    pptxSlide.addText(slide.subtitle, {
      x: 0.65,
      y: 1.36,
      w: 12.03,
      h: 0.42,
      fontFace: 'Tahoma',
      fontSize: 12.5,
      color: C.muted,
      align,
      rtlMode: isRtl,
    });
  }
}

function renderContentSlide(
  pptxSlide: PptxGenJS.Slide,
  slide: Slide,
  slideIndex: number,
  deck: Presentation,
): void {
  const totalSlides = deck.slides.length;
  const isRtl = isSlideRtl(slide, deck);
  const align = isRtl ? 'right' : 'left';
  const accent = getAccentHex(slide.accentTone);

  if (slide.layout === 'cover') {
    renderCoverSlide(pptxSlide, slide, deck, totalSlides, isRtl);
    return;
  }

  if (slide.layout === 'closing') {
    pptxSlide.background = { color: C.deep };
    pptxSlide.addShape('rect', {
      x: 0,
      y: 0,
      w: SLIDE_W,
      h: 0.12,
      fill: { color: C.light },
      line: { color: C.light, width: 0 },
    });
    addFastCodeEmblem(pptxSlide, 0.75, 0.6, true, isRtl);

    pptxSlide.addText(slide.kicker || (isRtl ? 'الخلاصة والخطوات القادمة' : 'Closing Summary'), {
      x: 0.75,
      y: 1.65,
      w: 11.8,
      h: 0.34,
      fontFace: 'Tahoma',
      fontSize: 12,
      bold: true,
      color: C.light,
      align,
      rtlMode: isRtl,
    });
    pptxSlide.addText(slide.title, {
      x: 0.75,
      y: 2.05,
      w: 11.8,
      h: 0.95,
      fontFace: 'Tahoma',
      fontSize: 32,
      bold: true,
      color: C.white,
      align,
      rtlMode: isRtl,
    });
    pptxSlide.addText(slide.subtitle, {
      x: 0.75,
      y: 3.05,
      w: 11.8,
      h: 0.65,
      fontFace: 'Tahoma',
      fontSize: 14.5,
      color: C.lavender,
      align,
      rtlMode: isRtl,
    });

    slide.bullets.slice(0, 4).forEach((b, idx) => {
      const rowY = 4.0 + idx * 0.64;
      pptxSlide.addShape('roundRect', {
        x: 0.75,
        y: rowY,
        w: 11.83,
        h: 0.5,
        rectRadius: 0.08,
        fill: { color: C.primary },
        line: { color: C.medium, width: 0.75 },
      });
      pptxSlide.addText(`0${idx + 1}.  ${b}`, {
        x: 0.98,
        y: rowY + 0.04,
        w: 11.35,
        h: 0.42,
        fontFace: 'Tahoma',
        fontSize: 12.5,
        color: C.white,
        align,
        rtlMode: isRtl,
        valign: 'middle',
      });
    });

    addSafeFooter(pptxSlide, slideIndex, totalSlides, deck.watermarkEnabled, true, isRtl);
    return;
  }

  renderStandardHeader(pptxSlide, slide, isRtl);

  if (slide.layout === 'metrics') {
    const metrics = (slide.metrics ?? []).slice(0, 3);
    const cardW = 3.78;
    const gap = 0.34;
    metrics.forEach((m, idx) => {
      const logicalX = 0.65 + idx * (cardW + gap);
      const cardX = mirrorX(logicalX, cardW, isRtl);
      pptxSlide.addShape('roundRect', {
        x: cardX,
        y: 2.15,
        w: cardW,
        h: 4.2,
        rectRadius: 0.14,
        fill: { color: C.softBg },
        line: { color: C.lavender, width: 1.2 },
      });
      pptxSlide.addShape('rect', {
        x: isRtl ? cardX + cardW - 0.95 : cardX + 0.3,
        y: 2.45,
        w: 0.65,
        h: 0.06,
        fill: { color: accent },
        line: { color: accent, width: 0 },
      });
      const metricIcon = resolveSafeSlideImageData(m.iconUrl);
      if (metricIcon) {
        const iconTileX = isRtl ? cardX + 0.28 : cardX + cardW - 0.78;
        pptxSlide.addShape('roundRect', {
          x: iconTileX,
          y: 2.34,
          w: 0.5,
          h: 0.5,
          rectRadius: 0.08,
          fill: { color: C.white },
          line: { color: C.lavender, width: 0.8 },
        });
        pptxSlide.addImage({
          data: metricIcon,
          x: iconTileX + 0.1,
          y: 2.44,
          w: 0.3,
          h: 0.3,
        });
      }
      pptxSlide.addText(m.value, {
        x: cardX + 0.3,
        y: 2.75,
        w: cardW - 0.6,
        h: 0.95,
        fontFace: 'Tahoma',
        fontSize: 36,
        bold: true,
        color: accent,
        align,
        rtlMode: isRtl,
      });
      pptxSlide.addText(m.label, {
        x: cardX + 0.3,
        y: 3.85,
        w: cardW - 0.6,
        h: 0.42,
        fontFace: 'Tahoma',
        fontSize: 14.5,
        bold: true,
        color: C.deep,
        align,
        rtlMode: isRtl,
      });
      pptxSlide.addText(m.detail, {
        x: cardX + 0.3,
        y: 4.38,
        w: cardW - 0.6,
        h: 1.6,
        fontFace: 'Tahoma',
        fontSize: 12,
        color: C.muted,
        align,
        rtlMode: isRtl,
        valign: 'top',
      });
    });
  } else if (slide.layout === 'two-column') {
    const colW = 5.82;
    const cols = [
      {
        logicalX: 0.65,
        heading: slide.leftHeading || (isRtl ? 'المسار الأول' : 'Primary Track'),
        points: (slide.leftPoints ?? []).slice(0, 5),
        tinted: true,
      },
      {
        logicalX: 6.86,
        heading: slide.rightHeading || (isRtl ? 'المسار الثاني' : 'Secondary Track'),
        points: (slide.rightPoints ?? []).slice(0, 5),
        tinted: false,
      },
    ];
    cols.forEach((col) => {
      const colX = mirrorX(col.logicalX, colW, isRtl);
      pptxSlide.addShape('roundRect', {
        x: colX,
        y: 2.05,
        w: colW,
        h: 4.5,
        rectRadius: 0.14,
        fill: { color: col.tinted ? C.softBg : C.white },
        line: { color: C.lavender, width: 1.2 },
      });
      pptxSlide.addText(col.heading, {
        x: colX + 0.32,
        y: 2.3,
        w: colW - 0.64,
        h: 0.42,
        fontFace: 'Tahoma',
        fontSize: 15.5,
        bold: true,
        color: accent,
        align,
        rtlMode: isRtl,
      });
      pptxSlide.addShape('line', {
        x: colX + 0.32,
        y: 2.78,
        w: colW - 0.64,
        h: 0,
        line: { color: C.lavender, width: 1 },
      });
      col.points.forEach((pt, pIdx) => {
        pptxSlide.addText(`•  ${pt}`, {
          x: colX + 0.32,
          y: 2.98 + pIdx * 0.68,
          w: colW - 0.64,
          h: 0.62,
          fontFace: 'Tahoma',
          fontSize: 12,
          color: C.ink,
          align,
          rtlMode: isRtl,
          valign: 'top',
        });
      });
    });
  } else if (slide.layout === 'timeline') {
    const steps = (slide.steps ?? []).slice(0, 4);
    const stepW = 2.8;
    const gap = 0.27;
    pptxSlide.addShape('line', {
      x: 0.9,
      y: 2.68,
      w: 11.5,
      h: 0,
      line: { color: C.light, width: 2 },
    });
    steps.forEach((st, idx) => {
      const sx = mirrorX(0.65 + idx * (stepW + gap), stepW, isRtl);
      const badgeX = isRtl ? sx + stepW - 1.35 : sx;
      pptxSlide.addShape('roundRect', {
        x: badgeX,
        y: 2.42,
        w: 1.35,
        h: 0.48,
        rectRadius: 0.08,
        fill: { color: accent },
        line: { color: accent, width: 0 },
      });
      pptxSlide.addText(st.phase, {
        x: badgeX,
        y: 2.44,
        w: 1.35,
        h: 0.44,
        fontFace: 'Tahoma',
        fontSize: 10.5,
        bold: true,
        color: C.white,
        align: 'center',
        rtlMode: isRtl,
        valign: 'middle',
      });
      pptxSlide.addShape('roundRect', {
        x: sx,
        y: 3.12,
        w: stepW,
        h: 3.3,
        rectRadius: 0.12,
        fill: { color: C.softBg },
        line: { color: C.lavender, width: 1 },
      });
      pptxSlide.addText(st.title, {
        x: sx + 0.22,
        y: 3.36,
        w: stepW - 0.44,
        h: 0.65,
        fontFace: 'Tahoma',
        fontSize: 13.5,
        bold: true,
        color: C.deep,
        align,
        rtlMode: isRtl,
        valign: 'top',
      });
      pptxSlide.addText(st.description, {
        x: sx + 0.22,
        y: 4.1,
        w: stepW - 0.44,
        h: 2.1,
        fontFace: 'Tahoma',
        fontSize: 11.5,
        color: C.muted,
        align,
        rtlMode: isRtl,
        valign: 'top',
      });
    });
  } else if (slide.layout === 'flowchart') {
    const nodes = (slide.flowNodes ?? []).slice(0, 4);
    const count = Math.max(1, nodes.length);
    const gap = 0.48;
    const nodeW = (12.03 - gap * (count - 1)) / count;

    nodes.forEach((node, idx) => {
      const logicalX = 0.65 + idx * (nodeW + gap);
      const nx = mirrorX(logicalX, nodeW, isRtl);

      // Node container
      pptxSlide.addShape('roundRect', {
        x: nx,
        y: 2.25,
        w: nodeW,
        h: 4.1,
        rectRadius: 0.14,
        fill: { color: idx === 0 ? C.deep : idx === count - 1 ? accent : C.softBg },
        line: { color: idx === 0 || idx === count - 1 ? accent : C.light, width: 1.4 },
      });

      const darkCard = idx === 0 || idx === count - 1;
      const flowIcon = resolveSafeSlideImageData(node.iconUrl);
      if (flowIcon) {
        const iconTileX = isRtl ? nx + 0.2 : nx + nodeW - 0.62;
        pptxSlide.addShape('roundRect', {
          x: iconTileX,
          y: 2.44,
          w: 0.42,
          h: 0.42,
          rectRadius: 0.08,
          fill: { color: darkCard ? C.medium : C.white, transparency: darkCard ? 45 : 0 },
          line: { color: darkCard ? C.light : C.lavender, width: 0.75 },
        });
        pptxSlide.addImage({
          data: flowIcon,
          x: iconTileX + 0.08,
          y: 2.52,
          w: 0.26,
          h: 0.26,
        });
      }
      pptxSlide.addText(`${String(idx + 1).padStart(2, '0')} · ${node.role || ''}`, {
        x: flowIcon ? (isRtl ? nx + 0.68 : nx + 0.2) : nx + 0.2,
        y: 2.5,
        w: flowIcon ? nodeW - 0.88 : nodeW - 0.4,
        h: 0.34,
        fontFace: 'Tahoma',
        fontSize: 10,
        bold: true,
        color: darkCard ? C.lavender : C.medium,
        align,
        rtlMode: isRtl,
      });

      pptxSlide.addText(node.label, {
        x: nx + 0.2,
        y: 2.95,
        w: nodeW - 0.4,
        h: 0.78,
        fontFace: 'Tahoma',
        fontSize: 15,
        bold: true,
        color: darkCard ? C.white : C.deep,
        align,
        rtlMode: isRtl,
        valign: 'top',
      });

      pptxSlide.addText(node.detail, {
        x: nx + 0.2,
        y: 3.85,
        w: nodeW - 0.4,
        h: 2.2,
        fontFace: 'Tahoma',
        fontSize: 11.5,
        color: darkCard ? C.lavender : C.muted,
        align,
        rtlMode: isRtl,
        valign: 'top',
      });

      // Directional arrow between flowchart nodes
      if (idx < count - 1) {
        const arrowX = isRtl ? nx - gap + 0.08 : nx + nodeW + 0.08;
        pptxSlide.addShape(isRtl ? 'leftArrow' : 'rightArrow', {
          x: arrowX,
          y: 4.1,
          w: gap - 0.16,
          h: 0.36,
          fill: { color: C.medium },
          line: { color: C.medium, width: 0 },
        });
      }
    });
  } else if (slide.layout === 'chart') {
    const data = (slide.chartData ?? []).slice(0, 6);
    const maxVal = Math.max(1, ...data.map((d) => Number(d.value) || 0));
    const unit = slide.chartUnit ?? '';

    // Chart area card
    const chartBoxW = slide.chartTakeaway ? 8.3 : 12.03;
    const chartBoxX = mirrorX(0.65, chartBoxW, isRtl);

    pptxSlide.addShape('roundRect', {
      x: chartBoxX,
      y: 2.05,
      w: chartBoxW,
      h: 4.55,
      rectRadius: 0.14,
      fill: { color: C.softBg },
      line: { color: C.lavender, width: 1.2 },
    });

    const rowH = Math.min(0.66, 3.8 / Math.max(1, data.length));
    const barShades = [C.deep, C.primary, C.medium, C.light, C.primary, C.medium];

    data.forEach((d, idx) => {
      const y = 2.35 + idx * rowH;
      const ratio = Math.max(0.06, (Number(d.value) || 0) / maxVal);
      const labelW = 2.35;
      const valW = 1.05;
      const trackW = chartBoxW - labelW - valW - 0.9;
      const fillW = Math.max(0.25, trackW * ratio);

      const labelX = isRtl ? chartBoxX + chartBoxW - labelW - 0.25 : chartBoxX + 0.25;
      const trackX = isRtl ? chartBoxX + valW + 0.35 : chartBoxX + labelW + 0.35;
      const fillX = isRtl ? trackX + trackW - fillW : trackX;
      const valX = isRtl ? chartBoxX + 0.2 : trackX + trackW + 0.12;

      pptxSlide.addText(d.label, {
        x: labelX,
        y,
        w: labelW,
        h: 0.42,
        fontFace: 'Tahoma',
        fontSize: 11.5,
        bold: true,
        color: C.deep,
        align: isRtl ? 'right' : 'left',
        rtlMode: isRtl,
        valign: 'middle',
      });

      pptxSlide.addShape('roundRect', {
        x: trackX,
        y: y + 0.08,
        w: trackW,
        h: 0.26,
        rectRadius: 0.06,
        fill: { color: C.lavender },
        line: { color: C.lavender, width: 0 },
      });

      pptxSlide.addShape('roundRect', {
        x: fillX,
        y: y + 0.08,
        w: fillW,
        h: 0.26,
        rectRadius: 0.06,
        fill: { color: barShades[idx % barShades.length] },
        line: { color: barShades[idx % barShades.length], width: 0 },
      });

      pptxSlide.addText(`${d.value}${d.unit ?? unit}`, {
        x: valX,
        y,
        w: valW,
        h: 0.42,
        fontFace: 'Tahoma',
        fontSize: 11.5,
        bold: true,
        color: accent,
        align: isRtl ? 'left' : 'right',
        valign: 'middle',
      });
    });

    if (slide.chartTakeaway) {
      const noteW = 3.4;
      const noteX = mirrorX(9.28, noteW, isRtl);
      pptxSlide.addShape('roundRect', {
        x: noteX,
        y: 2.05,
        w: noteW,
        h: 4.55,
        rectRadius: 0.14,
        fill: { color: C.deep },
        line: { color: C.primary, width: 1 },
      });
      pptxSlide.addText(isRtl ? 'التحليل الرئيسي' : 'Key Analytical Takeaway', {
        x: noteX + 0.28,
        y: 2.38,
        w: noteW - 0.56,
        h: 0.42,
        fontFace: 'Tahoma',
        fontSize: 13,
        bold: true,
        color: C.light,
        align,
        rtlMode: isRtl,
      });
      pptxSlide.addText(slide.chartTakeaway, {
        x: noteX + 0.28,
        y: 2.95,
        w: noteW - 0.56,
        h: 3.3,
        fontFace: 'Tahoma',
        fontSize: 13,
        color: C.white,
        align,
        rtlMode: isRtl,
        valign: 'top',
      });
    }
  } else if (slide.layout === 'infographic') {
    const blocks = (slide.infographicBlocks ?? []).slice(0, 4);
    const cols = blocks.length <= 3 ? Math.max(1, blocks.length) : 2;
    const rows = Math.ceil(blocks.length / cols);
    const gapX = 0.34;
    const gapY = 0.3;
    const cardW = (12.03 - gapX * (cols - 1)) / cols;
    const cardH = (4.48 - gapY * (rows - 1)) / rows;

    blocks.forEach((blk, idx) => {
      const cIdx = idx % cols;
      const rIdx = Math.floor(idx / cols);
      const bx = mirrorX(0.65 + cIdx * (cardW + gapX), cardW, isRtl);
      const by = 2.08 + rIdx * (cardH + gapY);

      pptxSlide.addShape('roundRect', {
        x: bx,
        y: by,
        w: cardW,
        h: cardH,
        rectRadius: 0.14,
        fill: { color: idx % 2 === 0 ? C.softBg : C.white },
        line: { color: C.lavender, width: 1.2 },
      });

      const blockIcon = resolveSafeSlideImageData(blk.iconUrl);
      const badgeW = 0.68;
      const iconBoxW = blockIcon ? 0.42 : 0;
      const iconGap = blockIcon ? 0.1 : 0;
      const iconBoxX = isRtl ? bx + cardW - iconBoxW - 0.24 : bx + 0.24;
      const badgeX = isRtl
        ? iconBoxX - (blockIcon ? iconGap + badgeW : badgeW)
        : bx + 0.24 + (blockIcon ? iconBoxW + iconGap : 0);

      if (blockIcon) {
        pptxSlide.addShape('roundRect', {
          x: iconBoxX,
          y: by + 0.2,
          w: iconBoxW,
          h: 0.42,
          rectRadius: 0.08,
          fill: { color: C.white },
          line: { color: C.lavender, width: 0.8 },
        });
        pptxSlide.addImage({
          data: blockIcon,
          x: iconBoxX + 0.08,
          y: by + 0.28,
          w: 0.26,
          h: 0.26,
        });
      }

      pptxSlide.addShape('roundRect', {
        x: badgeX,
        y: by + 0.22,
        w: badgeW,
        h: 0.38,
        rectRadius: 0.08,
        fill: { color: accent },
        line: { color: accent, width: 0 },
      });
      pptxSlide.addText(blk.badge || `0${idx + 1}`, {
        x: badgeX,
        y: by + 0.24,
        w: badgeW,
        h: 0.34,
        fontFace: 'Tahoma',
        fontSize: 10.5,
        bold: true,
        color: C.white,
        align: 'center',
        valign: 'middle',
      });

      if (blk.highlight) {
        const reserved = 0.24 + badgeW + (blockIcon ? iconBoxW + iconGap : 0) + 0.14;
        pptxSlide.addText(blk.highlight, {
          x: isRtl ? bx + 0.24 : bx + reserved,
          y: by + 0.24,
          w: Math.max(1.0, cardW - reserved - 0.24),
          h: 0.36,
          fontFace: 'Tahoma',
          fontSize: 11,
          bold: true,
          color: C.medium,
          align: isRtl ? 'left' : 'right',
          rtlMode: isRtl,
          valign: 'middle',
        });
      }

      pptxSlide.addText(blk.title, {
        x: bx + 0.24,
        y: by + 0.72,
        w: cardW - 0.48,
        h: 0.44,
        fontFace: 'Tahoma',
        fontSize: 14,
        bold: true,
        color: C.deep,
        align,
        rtlMode: isRtl,
      });

      pptxSlide.addText(blk.description, {
        x: bx + 0.24,
        y: by + 1.2,
        w: cardW - 0.48,
        h: Math.max(0.7, cardH - 1.35),
        fontFace: 'Tahoma',
        fontSize: 11.5,
        color: C.muted,
        align,
        rtlMode: isRtl,
        valign: 'top',
      });
    });
  } else if (slide.layout === 'visual-split') {
    const textW = 6.2;
    const mediaW = 5.45;
    const textX = mirrorX(0.65, textW, isRtl);
    const mediaX = mirrorX(7.23, mediaW, isRtl);

    // Bullet points panel
    const bullets = slide.bullets.slice(0, 5);
    bullets.forEach((bullet, idx) => {
      const rowY = 2.08 + idx * 0.88;
      pptxSlide.addShape('roundRect', {
        x: textX,
        y: rowY,
        w: textW,
        h: 0.74,
        rectRadius: 0.1,
        fill: { color: idx % 2 === 0 ? C.softBg : C.white },
        line: { color: C.lavender, width: 1 },
      });
      pptxSlide.addText(`${String(idx + 1).padStart(2, '0')} · ${bullet}`, {
        x: textX + 0.24,
        y: rowY + 0.08,
        w: textW - 0.48,
        h: 0.58,
        fontFace: 'Tahoma',
        fontSize: 12.5,
        color: C.ink,
        align,
        rtlMode: isRtl,
        valign: 'middle',
      });
    });

    // Visual frame with embedded real image
    const imgData = resolveSafeSlideImageData(slide.imageUrl);
    pptxSlide.addShape('roundRect', {
      x: mediaX,
      y: 2.08,
      w: mediaW,
      h: 4.46,
      rectRadius: 0.14,
      fill: { color: C.deep },
      line: { color: C.lavender, width: 1.2 },
    });

    if (imgData) {
      const imgW = mediaW - 0.28;
      const imgH = slide.imageCaption ? 3.55 : 4.18;
      pptxSlide.addImage({
        data: imgData,
        x: mediaX + 0.14,
        y: 2.22,
        w: imgW,
        h: imgH,
        sizing: { type: 'cover', w: imgW, h: imgH },
      });
    } else {
      pptxSlide.addText(BRAND_CONFIG.brandName, {
        x: mediaX + 0.4,
        y: 3.65,
        w: mediaW - 0.8,
        h: 0.7,
        fontFace: 'Tahoma',
        fontSize: 20,
        bold: true,
        color: C.lavender,
        align: 'center',
        valign: 'middle',
      });
    }

    if (slide.imageCaption) {
      pptxSlide.addText(slide.imageCaption, {
        x: mediaX + 0.2,
        y: 5.9,
        w: mediaW - 0.4,
        h: 0.52,
        fontFace: 'Tahoma',
        fontSize: 10.5,
        color: C.lavender,
        align: 'center',
        rtlMode: isRtl,
        valign: 'middle',
      });
    }
  } else {
    // 'agenda' executive list — with optional illustrative side photo when imageUrl is attached
    const bullets = slide.bullets.slice(0, 5);
    const agendaImgData = resolveSafeSlideImageData(slide.imageUrl);

    if (agendaImgData) {
      const listW = 6.95;
      const photoW = 4.7;
      const listX = mirrorX(0.65, listW, isRtl);
      const photoX = mirrorX(7.98, photoW, isRtl);

      bullets.forEach((bullet, idx) => {
        const rowY = 2.08 + idx * 0.88;
        pptxSlide.addShape('roundRect', {
          x: listX,
          y: rowY,
          w: listW,
          h: 0.74,
          rectRadius: 0.1,
          fill: { color: idx % 2 === 0 ? C.softBg : C.white },
          line: { color: C.lavender, width: 1 },
        });
        const numX = isRtl ? listX + listW - 0.65 : listX + 0.18;
        const bodyX = isRtl ? listX + 0.2 : listX + 0.78;
        pptxSlide.addText(String(idx + 1).padStart(2, '0'), {
          x: numX,
          y: rowY + 0.12,
          w: 0.48,
          h: 0.48,
          fontFace: 'Tahoma',
          fontSize: 13,
          bold: true,
          color: accent,
          align: 'center',
          valign: 'middle',
        });
        pptxSlide.addText(bullet, {
          x: bodyX,
          y: rowY + 0.08,
          w: listW - 0.98,
          h: 0.58,
          fontFace: 'Tahoma',
          fontSize: 12.5,
          color: C.ink,
          align,
          rtlMode: isRtl,
          valign: 'middle',
        });
      });

      pptxSlide.addShape('roundRect', {
        x: photoX,
        y: 2.08,
        w: photoW,
        h: 4.46,
        rectRadius: 0.14,
        fill: { color: C.softBg },
        line: { color: C.light, width: 1.2 },
      });
      const imgW = photoW - 0.24;
      const imgH = slide.imageCaption ? 3.6 : 4.22;
      pptxSlide.addImage({
        data: agendaImgData,
        x: photoX + 0.12,
        y: 2.2,
        w: imgW,
        h: imgH,
        sizing: { type: 'cover', w: imgW, h: imgH },
      });
      if (slide.imageCaption) {
        pptxSlide.addText(slide.imageCaption, {
          x: photoX + 0.16,
          y: 5.9,
          w: photoW - 0.32,
          h: 0.5,
          fontFace: 'Tahoma',
          fontSize: 10,
          bold: true,
          color: C.primary,
          align: 'center',
          rtlMode: isRtl,
          valign: 'middle',
        });
      }
    } else {
      bullets.forEach((bullet, idx) => {
        const rowY = 2.1 + idx * 0.88;
        pptxSlide.addShape('roundRect', {
          x: 0.65,
          y: rowY,
          w: 12.03,
          h: 0.72,
          rectRadius: 0.1,
          fill: { color: idx % 2 === 0 ? C.softBg : C.white },
          line: { color: C.lavender, width: 1 },
        });
        const numX = isRtl ? 11.95 : 0.85;
        const bodyX = isRtl ? 0.9 : 1.52;
        pptxSlide.addText(String(idx + 1).padStart(2, '0'), {
          x: numX,
          y: rowY + 0.12,
          w: 0.55,
          h: 0.48,
          fontFace: 'Tahoma',
          fontSize: 13.5,
          bold: true,
          color: accent,
          align: 'center',
          valign: 'middle',
        });
        pptxSlide.addText(bullet, {
          x: bodyX,
          y: rowY + 0.08,
          w: 10.9,
          h: 0.56,
          fontFace: 'Tahoma',
          fontSize: 13.5,
          color: C.ink,
          align,
          rtlMode: isRtl,
          valign: 'middle',
        });
      });
    }
  }

  addSafeFooter(pptxSlide, slideIndex, totalSlides, deck.watermarkEnabled, false, isRtl);
}

export async function generatePptxBuffer(deck: Presentation): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.rtlMode = deck.language === 'ar';
  pptx.author = BRAND_CONFIG.developer;
  pptx.company = BRAND_CONFIG.brandName;
  pptx.subject = deck.subtitle;
  pptx.title = deck.title;

  deck.slides.forEach((slide, idx) => {
    const pptxSlide = pptx.addSlide();
    renderContentSlide(pptxSlide, slide, idx, deck);
    if (slide.speakerNotes) {
      pptxSlide.addNotes(slide.speakerNotes);
    }
  });

  const out = await pptx.write({ outputType: 'nodebuffer' });
  return Buffer.isBuffer(out) ? out : Buffer.from(out as Uint8Array);
}
