/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import {
  BRAND_CONFIG,
  detectArabicText,
  type CoverStyle,
  type DeckLanguage,
  type Slide,
  type SlideAccentTone,
} from '../types/presentation';
import { FastCodeLogo } from './FastCodeLogo';

const DARK_COVER_IMAGE = '/src/assets/images/fastcode_hero_backdrop_1796052567755.jpg';
const LIGHT_COVER_IMAGE = '/src/assets/images/fastcode_cover_accent_1796052569168.jpg';

const VIRTUAL_W = 960;
const VIRTUAL_H = 540;

const ACCENT_HEX_MAP: Record<SlideAccentTone, string> = {
  primary: '#5A2D82',
  deep: '#35134F',
  medium: '#8151A8',
  lavender: '#B58AD1',
};

interface SlideCanvasProps {
  slide: Slide;
  slideIndex: number;
  totalSlides: number;
  coverStyle: CoverStyle;
  language: DeckLanguage;
  watermarkEnabled: boolean;
  presenter: string;
  updatedAt: string;
  compact?: boolean;
  className?: string;
}

/**
 * Renders every slide on an exact 960x540 widescreen virtual canvas scaled
 * proportionally to its container width via ResizeObserver. This guarantees
 * zero text clipping, zero layout breakage on mobile phones, and exact visual
 * fidelity matching PPTX and PDF exports at every viewport size.
 */
export function SlideCanvas({
  slide,
  slideIndex,
  totalSlides,
  coverStyle,
  language,
  watermarkEnabled,
  presenter,
  updatedAt,
  compact = false,
  className = '',
}: SlideCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.6);
  const [darkImgErr, setDarkImgErr] = useState(false);
  const [lightImgErr, setLightImgErr] = useState(false);
  const [splitImgErr, setSplitImgErr] = useState(false);
  const [coverTopicImgErr, setCoverTopicImgErr] = useState(false);

  useEffect(() => {
    setSplitImgErr(false);
    setCoverTopicImgErr(false);
  }, [slide.imageUrl]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const updateScale = () => {
      const width = el.clientWidth;
      if (width > 0) {
        setScale(width / VIRTUAL_W);
      }
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isRtl =
    language === 'ar' || detectArabicText(`${slide.title} ${slide.subtitle} ${slide.kicker}`);
  const accentHex = ACCENT_HEX_MAP[slide.accentTone ?? 'primary'];
  const slideNumberLabel = `${String(slideIndex + 1).padStart(2, '0')} / ${String(totalSlides).padStart(2, '0')}`;

  const chartData = (slide.chartData ?? []).slice(0, 6);
  const maxChartVal = Math.max(1, ...chartData.map((d) => Number(d.value) || 0));
  const totalChartVal = Math.max(
    1,
    chartData.reduce((acc, d) => acc + Math.max(0, Number(d.value) || 0), 0),
  );
  const purpleShades = ['#35134F', '#5A2D82', '#8151A8', '#B58AD1', '#4B236E', '#6E3F99'];

  const renderSlideInner = () => {
    if (slide.layout === 'cover') {
      const isDark = coverStyle === 'royal-dark';
      return (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          className={`relative w-[960px] h-[540px] overflow-hidden select-none flex flex-col justify-between ${
            isRtl ? 'font-arabic' : ''
          } ${isDark ? 'bg-[#35134F] text-white' : 'bg-white text-[#35134F]'}`}
        >
          {/* Top royal hairline */}
          <div
            className="absolute top-0 inset-x-0 h-[8px] z-20"
            style={{
              background: isDark
                ? 'linear-gradient(90deg, #B58AD1 0%, #8151A8 100%)'
                : 'linear-gradient(90deg, #35134F 0%, #8151A8 100%)',
            }}
            aria-hidden="true"
          />

          {/* Subtle ambient radial glow on dark cover */}
          {isDark && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: isRtl
                  ? 'radial-gradient(circle at 85% 20%, rgba(181, 138, 209, 0.22) 0%, transparent 52%)'
                  : 'radial-gradient(circle at 15% 20%, rgba(181, 138, 209, 0.22) 0%, transparent 52%)',
              }}
              aria-hidden="true"
            />
          )}

          {/* Architectural accent panel + optional topic hero illustration */}
          <div
            className={`absolute inset-y-0 ${isRtl ? 'left-0' : 'right-0'} w-[345px] overflow-hidden pointer-events-none flex items-center justify-center`}
            aria-hidden="true"
          >
            {isDark ? (
              <>
                {!darkImgErr && (
                  <img
                    src={DARK_COVER_IMAGE}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setDarkImgErr(true)}
                    className="absolute inset-0 w-full h-full object-cover opacity-80"
                  />
                )}
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(135deg, rgba(53, 19, 79, 0.90) 0%, rgba(90, 45, 130, 0.45) 50%, rgba(129, 81, 168, 0.55) 100%)',
                  }}
                />
              </>
            ) : (
              <>
                {!lightImgErr && (
                  <img
                    src={LIGHT_COVER_IMAGE}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setLightImgErr(true)}
                    className="absolute inset-0 w-full h-full object-cover opacity-90"
                  />
                )}
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(135deg, rgba(255,255,255,0.88) 0%, rgba(230,217,245,0.45) 55%, rgba(181,138,209,0.28) 100%)',
                  }}
                />
              </>
            )}

            {slide.imageUrl && !coverTopicImgErr && (
              <div
                className={`relative z-10 w-[278px] h-[338px] rounded-2xl p-2.5 shadow-2xl border ${
                  isDark ? 'bg-[#35134F]/90 border-[#B58AD1]/60' : 'bg-white/95 border-[#8151A8]/40'
                }`}
              >
                <div className="w-full h-full rounded-xl overflow-hidden bg-[#35134F]">
                  <img
                    src={slide.imageUrl}
                    alt={slide.imageCaption || slide.title}
                    referrerPolicy="no-referrer"
                    onError={() => setCoverTopicImgErr(true)}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Brand Lockup */}
          <div className="relative z-10 px-12 pt-10">
            <FastCodeLogo variant={isDark ? 'light' : 'dark'} size="md" />
          </div>

          {/* Cover Main Copy (strictly within 590px safe width) */}
          <div className="relative z-10 max-w-[600px] px-12 py-4">
            <p className={`text-sm font-semibold mb-3 ${isDark ? 'text-[#B58AD1]' : 'text-[#8151A8]'}`}>
              {slide.kicker || (isRtl ? 'عرض تنفيذي احترافي' : 'Executive Presentation')}
            </p>
            <h2
              className={`text-[36px] font-extrabold tracking-tight leading-[1.2] line-clamp-3 ${
                isDark ? 'text-white' : 'text-[#35134F]'
              }`}
            >
              {slide.title}
            </h2>
            {slide.subtitle && (
              <p
                className={`mt-4 text-[15px] leading-relaxed line-clamp-3 ${
                  isDark ? 'text-[#E6D9F5]' : 'text-[#5C4670]'
                }`}
              >
                {slide.subtitle}
              </p>
            )}
            <div className="mt-7 space-y-1">
              <p className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-[#5A2D82]'}`}>
                {isRtl
                  ? `تقديم: ${presenter || BRAND_CONFIG.developer}`
                  : `Presented by ${presenter || BRAND_CONFIG.developer}`}
              </p>
              <p className={`text-xs ${isDark ? 'text-[#B58AD1]' : 'text-[#5C4670]'}`}>
                {BRAND_CONFIG.brandName} · {updatedAt} · {BRAND_CONFIG.email}
              </p>
            </div>
          </div>

          <SlideSafeFooter
            watermarkEnabled={watermarkEnabled}
            slideNumberLabel={slideNumberLabel}
            onDark={isDark}
            isRtl={isRtl}
          />
        </div>
      );
    }

    if (slide.layout === 'closing') {
      return (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          className={`relative w-[960px] h-[540px] overflow-hidden select-none flex flex-col justify-between fc-gradient-nav text-white ${
            isRtl ? 'font-arabic' : ''
          }`}
        >
          <div className="absolute top-0 inset-x-0 h-[8px] bg-[#B58AD1]" aria-hidden="true" />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 80% 18%, rgba(181, 138, 209, 0.24) 0%, transparent 48%)',
            }}
            aria-hidden="true"
          />

          <div className="relative z-10 px-12 pt-9">
            <FastCodeLogo variant="light" size="md" />
          </div>

          <div className="relative z-10 flex-1 flex flex-col justify-center px-12 py-3">
            <p className="text-sm font-semibold text-[#B58AD1] mb-2">
              {slide.kicker || (isRtl ? 'الخلاصة والخطوات القادمة' : 'Closing Summary')}
            </p>
            <h2 className="text-[34px] font-bold tracking-tight text-white leading-tight max-w-[780px] line-clamp-2">
              {slide.title}
            </h2>
            {slide.subtitle && (
              <p className="mt-2.5 text-[15px] text-[#E6D9F5] max-w-[740px] line-clamp-2">
                {slide.subtitle}
              </p>
            )}
            {slide.bullets.length > 0 && (
              <div className="mt-5 grid grid-cols-1 gap-2.5 max-w-[820px]">
                {slide.bullets.slice(0, 4).map((b, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-3.5 rounded-xl bg-white/10 border border-[#B58AD1]/30 px-4 py-2.5 text-[13.5px] text-white"
                  >
                    <span className="font-mono font-semibold text-[#E6D9F5] tabular-nums shrink-0">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <span className="leading-snug line-clamp-1">{b}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <SlideSafeFooter
            watermarkEnabled={watermarkEnabled}
            slideNumberLabel={slideNumberLabel}
            onDark
            isRtl={isRtl}
          />
        </div>
      );
    }

    // Standard Executive Light Layouts (exact 960x540 stage)
    return (
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className={`relative w-[960px] h-[540px] overflow-hidden select-none flex flex-col justify-between bg-white text-[#220B34] ${
          isRtl ? 'font-arabic' : ''
        }`}
      >
        <div
          className="w-full h-[7px] shrink-0"
          style={{ background: `linear-gradient(90deg, ${accentHex} 0%, #8151A8 100%)` }}
          aria-hidden="true"
        />

        {/* Slide Header */}
        <div className="flex items-start justify-between gap-6 px-11 pt-6 shrink-0">
          <div className="min-w-0">
            <p style={{ color: accentHex }} className="text-[13px] font-semibold mb-1">
              {slide.kicker || (isRtl ? 'نظرة تنفيذية' : 'Executive Overview')}
            </p>
            <h2 className="text-[26px] font-bold text-[#35134F] tracking-tight leading-snug line-clamp-2">
              {slide.title}
            </h2>
            {slide.subtitle && (
              <p className="mt-1 text-[13.5px] text-[#5C4670] max-w-[740px] leading-relaxed line-clamp-2">
                {slide.subtitle}
              </p>
            )}
          </div>
          <span
            className="text-[11px] font-extrabold tracking-[0.16em] text-[#8151A8] whitespace-nowrap shrink-0 pt-1"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            FAST CODE
          </span>
        </div>

        {/* Slide Body */}
        <div className="flex-1 min-h-0 flex flex-col justify-center px-11 py-4">
          {slide.layout === 'metrics' && (
            <div className="grid grid-cols-3 gap-5">
              {(slide.metrics ?? []).slice(0, 3).map((m, idx) => (
                <div
                  key={idx}
                  className="fc-gradient-card border border-[#E6D9F5] rounded-2xl p-6 flex flex-col justify-between min-h-[245px]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-4">
                      <div
                        className="w-10 h-1 rounded-full"
                        style={{ backgroundColor: accentHex }}
                        aria-hidden="true"
                      />
                      {m.iconUrl && (
                        <div className="w-9 h-9 rounded-xl bg-white border border-[#E6D9F5] flex items-center justify-center shrink-0">
                          <img src={m.iconUrl} alt="" className="w-5 h-5 object-contain" />
                        </div>
                      )}
                    </div>
                    <div
                      style={{ color: accentHex, fontFamily: 'var(--font-display)' }}
                      className="text-[38px] font-extrabold tabular-nums tracking-tight leading-none"
                    >
                      {m.value}
                    </div>
                    <div className="text-[15px] font-bold text-[#35134F] mt-3 leading-snug">
                      {m.label}
                    </div>
                  </div>
                  <p className="mt-3 text-[12.5px] text-[#5C4670] leading-relaxed line-clamp-3">
                    {m.detail}
                  </p>
                </div>
              ))}
            </div>
          )}

          {slide.layout === 'two-column' && (
            <div className="grid grid-cols-2 gap-5">
              {[
                {
                  heading: slide.leftHeading || (isRtl ? 'المسار الأول' : 'Primary Focus'),
                  points: slide.leftPoints ?? [],
                  tint: true,
                },
                {
                  heading: slide.rightHeading || (isRtl ? 'المسار الثاني' : 'Secondary Focus'),
                  points: slide.rightPoints ?? [],
                  tint: false,
                },
              ].map((col, cIdx) => (
                <div
                  key={cIdx}
                  className={`border border-[#E6D9F5] rounded-2xl p-6 min-h-[260px] ${
                    col.tint ? 'bg-[#F8F4FC]' : 'bg-white'
                  }`}
                >
                  <h3
                    style={{ color: accentHex }}
                    className="text-[16px] font-bold border-b border-[#E6D9F5] pb-2.5 mb-4"
                  >
                    {col.heading}
                  </h3>
                  <ul className="space-y-3">
                    {col.points.slice(0, 5).map((pt, pIdx) => (
                      <li key={pIdx} className="flex items-start gap-2.5 text-[13.5px] leading-snug text-[#220B34]">
                        <span
                          className="w-2 h-2 mt-1.5 shrink-0 rounded-full bg-[#8151A8]"
                          aria-hidden="true"
                        />
                        <span className="line-clamp-2">{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {slide.layout === 'timeline' && (
            <div className="relative">
              <div className="absolute top-4 left-6 right-6 h-0.5 bg-[#E6D9F5]" aria-hidden="true" />
              <div className="grid grid-cols-4 gap-4 relative z-10">
                {(slide.steps ?? []).slice(0, 4).map((st, idx) => (
                  <div key={idx} className="flex flex-col">
                    <div
                      style={{ backgroundColor: accentHex }}
                      className="inline-flex items-center justify-center self-start text-xs font-semibold text-white px-3 py-1 rounded-lg mb-3.5"
                    >
                      {st.phase}
                    </div>
                    <div className="flex-1 bg-[#F8F4FC] border border-[#E6D9F5] rounded-xl p-4 min-h-[195px]">
                      <h3 className="text-[14px] font-bold text-[#35134F] mb-2 leading-snug">
                        {st.title}
                      </h3>
                      <p className="text-[12px] text-[#5C4670] leading-relaxed line-clamp-5">
                        {st.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {slide.layout === 'flowchart' && (
            <div className="flex items-stretch gap-2.5">
              {(slide.flowNodes ?? []).slice(0, 4).map((node, idx, arr) => {
                const isStart = idx === 0;
                const isEnd = idx === arr.length - 1;
                const darkCard = isStart || isEnd;
                return (
                  <div key={node.id || idx} className="flex-1 min-w-0 flex items-center gap-2">
                    <div
                      style={
                        isStart
                          ? { backgroundColor: '#35134F' }
                          : isEnd
                            ? { backgroundColor: accentHex }
                            : undefined
                      }
                      className={`flex-1 min-h-[255px] border rounded-2xl p-5 flex flex-col justify-between ${
                        darkCard
                          ? 'text-white border-[#8151A8]/50'
                          : 'bg-[#F8F4FC] text-[#220B34] border-[#E6D9F5]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <p
                            className={`font-mono text-[11px] font-semibold tabular-nums truncate ${
                              darkCard ? 'text-[#E6D9F5]' : 'text-[#8151A8]'
                            }`}
                          >
                            {String(idx + 1).padStart(2, '0')} · {node.role}
                          </p>
                          {node.iconUrl && (
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                darkCard ? 'bg-white/15 border border-white/25' : 'bg-white border border-[#E6D9F5]'
                              }`}
                            >
                              <img src={node.iconUrl} alt="" className="w-4.5 h-4.5 object-contain" />
                            </div>
                          )}
                        </div>
                        <h3
                          className={`text-[15.5px] font-bold leading-snug mb-2.5 ${
                            darkCard ? 'text-white' : 'text-[#35134F]'
                          }`}
                        >
                          {node.label}
                        </h3>
                      </div>
                      <p
                        className={`text-[12px] leading-relaxed line-clamp-4 ${
                          darkCard ? 'text-[#E6D9F5]/90' : 'text-[#5C4670]'
                        }`}
                      >
                        {node.detail}
                      </p>
                    </div>
                    {idx < arr.length - 1 && (
                      <span className="shrink-0 text-[#8151A8]" aria-hidden="true">
                        {isRtl ? <ArrowLeft className="w-5 h-5" /> : <ArrowRight className="w-5 h-5" />}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {slide.layout === 'chart' && (
            <div className={`grid ${slide.chartTakeaway ? 'grid-cols-12' : 'grid-cols-1'} gap-5 items-stretch`}>
              <div
                className={`${slide.chartTakeaway ? 'col-span-8' : 'col-span-1'} bg-[#F8F4FC] border border-[#E6D9F5] rounded-2xl p-6 min-h-[265px] flex flex-col justify-center`}
              >
                {slide.chartType === 'donut' ? (
                  <div className="flex items-center justify-around gap-6">
                    <svg viewBox="0 0 160 160" className="w-44 h-44 shrink-0" aria-label="Proportion chart">
                      {chartData.reduce<{ offset: number; elements: React.ReactNode[] }>(
                        (acc, item, idx) => {
                          const val = Math.max(0, Number(item.value) || 0);
                          const frac = val / totalChartVal;
                          const radius = 58;
                          const circ = 2 * Math.PI * radius;
                          const dash = frac * circ;
                          const el = (
                            <circle
                              key={idx}
                              cx="80"
                              cy="80"
                              r={radius}
                              fill="none"
                              stroke={purpleShades[idx % purpleShades.length]}
                              strokeWidth="22"
                              strokeDasharray={`${dash} ${circ}`}
                              strokeDashoffset={-acc.offset}
                              transform="rotate(-90 80 80)"
                            />
                          );
                          return { offset: acc.offset + dash, elements: [...acc.elements, el] };
                        },
                        { offset: 0, elements: [] },
                      ).elements}
                      <text x="80" y="77" textAnchor="middle" className="fill-[#35134F] text-lg font-extrabold">
                        {totalChartVal}
                        {slide.chartUnit ?? ''}
                      </text>
                      <text x="80" y="95" textAnchor="middle" className="fill-[#5C4670] text-[10px]">
                        {isRtl ? 'الإجمالي' : 'Total'}
                      </text>
                    </svg>
                    <div className="space-y-3 flex-1">
                      {chartData.map((d, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-3 text-[13px]">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-3 h-3 rounded-sm shrink-0"
                              style={{ backgroundColor: purpleShades[idx % purpleShades.length] }}
                            />
                            <span className="font-semibold text-[#35134F] truncate">{d.label}</span>
                          </div>
                          <span className="font-mono font-bold text-[#5A2D82] tabular-nums whitespace-nowrap">
                            {d.value}
                            {d.unit ?? slide.chartUnit ?? ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : slide.chartType === 'bar' ? (
                  <div className="h-[220px] flex items-end justify-around gap-4 pt-4">
                    {chartData.map((d, idx) => {
                      const pct = Math.max(8, Math.round(((Number(d.value) || 0) / maxChartVal) * 100));
                      return (
                        <div key={idx} className="flex-1 h-full flex flex-col items-center justify-end gap-2">
                          <span className="text-xs font-mono font-bold text-[#5A2D82] tabular-nums">
                            {d.value}
                            {d.unit ?? slide.chartUnit ?? ''}
                          </span>
                          <div className="w-full max-w-[58px] h-[145px] bg-[#E6D9F5] rounded-t-lg flex items-end overflow-hidden">
                            <div
                              className="w-full rounded-t-lg"
                              style={{
                                height: `${pct}%`,
                                backgroundColor: purpleShades[idx % purpleShades.length],
                              }}
                            />
                          </div>
                          <span className="text-[11.5px] font-semibold text-[#35134F] text-center line-clamp-2">
                            {d.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {chartData.map((d, idx) => {
                      const pct = Math.max(6, Math.round(((Number(d.value) || 0) / maxChartVal) * 100));
                      return (
                        <div key={idx} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[13px]">
                            <span className="font-semibold text-[#35134F] truncate">{d.label}</span>
                            <span className="font-mono font-bold text-[#5A2D82] tabular-nums whitespace-nowrap">
                              {d.value}
                              {d.unit ?? slide.chartUnit ?? ''}
                            </span>
                          </div>
                          <div className="w-full h-3.5 rounded-full bg-[#E6D9F5] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: purpleShades[idx % purpleShades.length],
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {slide.chartTakeaway && (
                <div className="col-span-4 fc-gradient-nav text-white rounded-2xl p-6 flex flex-col justify-center">
                  <p className="text-xs font-semibold text-[#B58AD1] mb-2.5">
                    {isRtl ? 'الخلاصة التحليلية' : 'Analytical Takeaway'}
                  </p>
                  <p className="text-[14px] leading-relaxed text-[#F5EEFC] line-clamp-6">
                    {slide.chartTakeaway}
                  </p>
                </div>
              )}
            </div>
          )}

          {slide.layout === 'infographic' && (
            <div
              className={`grid ${
                (slide.infographicBlocks?.length ?? 0) <= 3 ? 'grid-cols-3' : 'grid-cols-2'
              } gap-4`}
            >
              {(slide.infographicBlocks ?? []).slice(0, 4).map((blk, idx) => (
                <div
                  key={idx}
                  className={`border border-[#E6D9F5] rounded-2xl p-5 ${
                    idx % 2 === 0 ? 'bg-[#F8F4FC]' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      {blk.iconUrl && (
                        <div className="w-8 h-8 rounded-lg bg-white border border-[#E6D9F5] flex items-center justify-center shrink-0">
                          <img src={blk.iconUrl} alt="" className="w-4.5 h-4.5 object-contain" />
                        </div>
                      )}
                      <span
                        style={{ backgroundColor: accentHex }}
                        className="font-mono text-xs font-bold text-white px-2.5 py-0.5 rounded-md inline-flex items-center justify-center shrink-0"
                      >
                        {blk.badge || `0${idx + 1}`}
                      </span>
                    </div>
                    {blk.highlight && (
                      <span className="text-xs font-semibold text-[#8151A8] truncate">{blk.highlight}</span>
                    )}
                  </div>
                  <h3 className="text-[15px] font-bold text-[#35134F] mb-1.5">{blk.title}</h3>
                  <p className="text-[12.5px] text-[#5C4670] leading-relaxed line-clamp-3">
                    {blk.description}
                  </p>
                </div>
              ))}
            </div>
          )}

          {slide.layout === 'visual-split' && (
            <div className="grid grid-cols-12 gap-5 items-stretch">
              <div className="col-span-7 flex flex-col justify-center space-y-3">
                {slide.bullets.slice(0, 5).map((b, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center gap-3.5 rounded-xl px-4 py-3 border border-[#E6D9F5] ${
                      idx % 2 === 0 ? 'bg-[#F8F4FC]' : 'bg-white'
                    }`}
                  >
                    <span
                      style={{ color: accentHex }}
                      className="font-mono text-xs font-bold tabular-nums shrink-0"
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="text-[13.5px] leading-snug text-[#220B34] line-clamp-2">{b}</span>
                  </div>
                ))}
              </div>
              <div className="col-span-5 fc-gradient-nav rounded-2xl p-3 overflow-hidden flex flex-col justify-between border border-[#E6D9F5] h-[275px]">
                <div className="flex-1 min-h-0 rounded-xl overflow-hidden bg-[#35134F] flex items-center justify-center">
                  {slide.imageUrl && !splitImgErr ? (
                    <img
                      src={slide.imageUrl}
                      alt={slide.imageCaption || slide.title}
                      referrerPolicy="no-referrer"
                      onError={() => setSplitImgErr(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <FastCodeLogo variant="light" size="md" />
                  )}
                </div>
                {slide.imageCaption && (
                  <p className="mt-2 px-1 text-[11.5px] text-[#E6D9F5] text-center truncate">
                    {slide.imageCaption}
                  </p>
                )}
              </div>
            </div>
          )}

          {slide.layout === 'agenda' &&
            (slide.imageUrl && !splitImgErr ? (
              <div className="grid grid-cols-12 gap-5 items-stretch">
                <div className="col-span-7 flex flex-col justify-center space-y-2.5">
                  {slide.bullets.slice(0, 5).map((bullet, idx) => (
                    <div
                      key={idx}
                      className={`flex items-center gap-3.5 rounded-xl px-4 py-3 border border-[#E6D9F5] ${
                        idx % 2 === 0 ? 'bg-[#F8F4FC]' : 'bg-white'
                      }`}
                    >
                      <span
                        style={{ color: accentHex }}
                        className="font-mono text-xs font-bold tabular-nums shrink-0"
                      >
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-[13.5px] leading-snug text-[#220B34] line-clamp-2">{bullet}</span>
                    </div>
                  ))}
                </div>
                <div className="col-span-5 rounded-2xl p-3 bg-[#F8F4FC] border border-[#B58AD1]/60 overflow-hidden flex flex-col justify-between h-[275px]">
                  <div className="flex-1 min-h-0 rounded-xl overflow-hidden bg-[#35134F]">
                    <img
                      src={slide.imageUrl}
                      alt={slide.imageCaption || slide.title}
                      referrerPolicy="no-referrer"
                      onError={() => setSplitImgErr(true)}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {slide.imageCaption && (
                    <p className="mt-2 px-1 text-[11.5px] font-semibold text-[#5A2D82] text-center truncate">
                      {slide.imageCaption}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {slide.bullets.slice(0, 5).map((bullet, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center gap-4 rounded-xl px-5 py-3.5 border border-[#E6D9F5] ${
                      idx % 2 === 0 ? 'bg-[#F8F4FC]' : 'bg-white'
                    }`}
                  >
                    <span
                      style={{ color: accentHex }}
                      className="font-mono text-sm font-bold tabular-nums shrink-0"
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="text-[14px] leading-snug text-[#220B34] line-clamp-2">{bullet}</span>
                  </div>
                ))}
              </div>
            ))}
        </div>

        <SlideSafeFooter
          watermarkEnabled={watermarkEnabled}
          slideNumberLabel={slideNumberLabel}
          onDark={false}
          isRtl={isRtl}
        />
      </div>
    );
  };

  return (
    <div
      ref={hostRef}
      className={`relative aspect-[16/9] w-full overflow-hidden ${
        compact ? 'rounded-lg' : 'rounded-2xl border border-[#E6D9F5] fc-shadow-elevated'
      } ${className}`}
    >
      <div
        style={{
          width: `${VIRTUAL_W}px`,
          height: `${VIRTUAL_H}px`,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
        className="absolute top-0 left-0"
      >
        {renderSlideInner()}
      </div>
    </div>
  );
}

interface SlideSafeFooterProps {
  watermarkEnabled: boolean;
  slideNumberLabel: string;
  onDark: boolean;
  isRtl: boolean;
}

function SlideSafeFooter({ watermarkEnabled, slideNumberLabel, onDark, isRtl }: SlideSafeFooterProps) {
  return (
    <div
      className={`relative z-10 shrink-0 flex items-center justify-between border-t mx-11 py-2.5 text-[11px] ${
        onDark ? 'border-white/15' : 'border-[#E6D9F5]'
      }`}
    >
      <span className={`${onDark ? 'text-[#E6D9F5]/80' : 'text-[#5C4670]'} truncate px-1`}>
        {watermarkEnabled ? (isRtl ? BRAND_CONFIG.slideFooterTextAr : BRAND_CONFIG.slideFooterText) : ''}
      </span>
      <span
        className={`font-mono font-semibold tabular-nums whitespace-nowrap shrink-0 ${
          onDark ? 'text-[#E6D9F5]' : 'text-[#5A2D82]'
        }`}
      >
        {slideNumberLabel}
      </span>
    </div>
  );
}
