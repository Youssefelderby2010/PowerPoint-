/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Copy,
  FileSpreadsheet,
  FileText,
  FileUp,
  Layers,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  BRAND_CONFIG,
  type AuthUser,
  type CoverStyle,
  type DeckLanguage,
  type Presentation,
  type WorkspaceSettings,
} from '../types/presentation';
import { getCopy } from '../i18n/translations';
import { SlideCanvas } from './SlideCanvas';

const HERO_BACKDROP = '/src/assets/images/fastcode_hero_backdrop_1796052567755.jpg';

const QUICK_STARTERS = {
  ar: [
    {
      label: 'خطة التحول الرقمي 2026',
      prompt:
        'استراتيجية التحول الرقمي وتطوير المنصات السحابية لعام 2026: تشمل الأهداف التشغيلية، مؤشرات الأداء الرئيسية، مسار معالجة البيانات، خارطة الطريق الربع سنوية، وخطة الحوكمة الأمنية.',
    },
    {
      label: 'عرض مقترح مشروع تقني',
      prompt:
        'مقترح فني وتجاري لتطوير تطبيق ومنصة إلكترونية متكاملة: تحليل الاحتياجات، البنية الهندسية المقترحة، الجدول الزمني للتنفيذ على 4 مراحل، التكلفة والعائد المتوقع.',
    },
    {
      label: 'تقرير الأداء التنفيذي',
      prompt:
        'تقرير الأداء الربع سنوي للإدارة التنفيذية: نمو الإيرادات، كفاءة التشغيل، توزيع المبيعات حسب القطاعات، أبرز التحديات والحلول المقترحة للربع القادم.',
    },
  ],
  en: [
    {
      label: '2026 Digital Strategy',
      prompt:
        '2026 Enterprise Digital Transformation Strategy covering revenue growth targets, system architecture workflow, quarterly implementation roadmap, and security governance.',
    },
    {
      label: 'Client Technical Proposal',
      prompt:
        'Executive technical and commercial proposal for a full-stack enterprise platform: discovery scope, architecture flow, 4-phase delivery timeline, and ROI metrics.',
    },
    {
      label: 'Board Performance Review',
      prompt:
        'Quarterly Executive Board Review: KPI highlights, segment revenue distribution, operational milestones achieved, and next-quarter priorities.',
    },
  ],
};

interface ExtractedMeta {
  fileName: string;
  fileType: string;
  wordCount: number;
  pageCount?: number;
  detectedLanguage: DeckLanguage;
  truncated: boolean;
}

interface DashboardViewProps {
  user: AuthUser;
  uiLang: DeckLanguage;
  presentations: Presentation[];
  settings: WorkspaceSettings;
  onToggleDefaultWatermark: (enabled: boolean) => void;
  onOpenPresentation: (id: string) => void;
  onCreateBlank: (coverStyle: CoverStyle, language: DeckLanguage) => void;
  onUploadDocument: (file: File) => Promise<{
    fileName: string;
    fileType: string;
    text: string;
    wordCount: number;
    pageCount?: number;
    detectedLanguage: DeckLanguage;
    truncated: boolean;
  } | null>;
  onGeneratePresentation: (params: {
    topic: string;
    sourceText?: string;
    audience: string;
    tone: string;
    slideCount: number;
    coverStyle: CoverStyle;
    language: DeckLanguage | 'auto';
  }) => Promise<void>;
  onDuplicatePresentation: (id: string) => void;
  onDeletePresentation: (id: string) => void;
  onExportPptx: (deck: Presentation) => Promise<void>;
  onExportPdf: (deck: Presentation) => Promise<void>;
  isGenerating: boolean;
  isUploadingDoc: boolean;
  generationError: string | null;
}

export function DashboardView({
  user,
  uiLang,
  presentations,
  settings,
  onToggleDefaultWatermark,
  onOpenPresentation,
  onCreateBlank,
  onUploadDocument,
  onGeneratePresentation,
  onDuplicatePresentation,
  onDeletePresentation,
  onExportPptx,
  onExportPdf,
  isGenerating,
  isUploadingDoc,
  generationError,
}: DashboardViewProps) {
  const copy = getCopy(uiLang);
  const isAr = uiLang === 'ar';
  const isOwner = user.role === 'owner';

  const [topic, setTopic] = useState('');
  const [uploadedMeta, setUploadedMeta] = useState<ExtractedMeta | null>(null);
  const [audience, setAudience] = useState(isAr ? 'القيادة التنفيذية' : 'Executive Leadership');
  const [tone, setTone] = useState('Executive & Refined');
  const [slideCount, setSlideCount] = useState(7);
  const [slideLang, setSlideLang] = useState<DeckLanguage | 'auto'>('auto');
  const [coverStyle, setCoverStyle] = useState<CoverStyle>('royal-dark');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('ALL');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>(['ALL']);
    presentations.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [presentations]);

  const filteredDecks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return presentations.filter((deck) => {
      const matchesCat = activeCategory === 'ALL' || deck.category === activeCategory;
      const matchesQuery =
        !q ||
        deck.title.toLowerCase().includes(q) ||
        deck.subtitle.toLowerCase().includes(q) ||
        deck.category.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [presentations, searchQuery, activeCategory]);

  const totalSlides = useMemo(
    () => presentations.reduce((sum, deck) => sum + deck.slides.length, 0),
    [presentations],
  );

  const wordCount = useMemo(() => {
    const trimmed = topic.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [topic]);

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const extracted = await onUploadDocument(file);
    if (extracted) {
      setTopic(extracted.text);
      setUploadedMeta({
        fileName: extracted.fileName,
        fileType: extracted.fileType,
        wordCount: extracted.wordCount,
        pageCount: extracted.pageCount,
        detectedLanguage: extracted.detectedLanguage,
        truncated: extracted.truncated,
      });
      setSlideLang(extracted.detectedLanguage);
      if (extracted.wordCount > 500) {
        setSlideCount(9);
      }
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  async function handleGenerateSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = topic.trim();
    if (!cleaned || isGenerating) return;
    const isLong = cleaned.length > 400;
    await onGeneratePresentation({
      topic: isLong ? uploadedMeta?.fileName || cleaned.slice(0, 140) : cleaned,
      sourceText: isLong ? cleaned : undefined,
      audience: audience.trim() || (isAr ? 'القيادة التنفيذية' : 'Executive Leadership'),
      tone,
      slideCount,
      coverStyle,
      language: slideLang,
    });
    setTopic('');
    setUploadedMeta(null);
  }

  const starters = QUICK_STARTERS[uiLang];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-10 py-6 sm:py-8 space-y-8">
      {/* Executive Royal-Purple Hero Banner + Floating AI Studio Composer */}
      <section className="space-y-0">
        <div className="relative rounded-3xl fc-gradient-nav text-white px-6 sm:px-10 pt-8 sm:pt-10 pb-16 sm:pb-20 overflow-hidden fc-shadow-elevated">
          {!heroImgFailed && (
            <img
              src={HERO_BACKDROP}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover opacity-30 mix-blend-luminosity pointer-events-none"
            />
          )}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 82% 18%, rgba(181, 138, 209, 0.34) 0%, transparent 55%), linear-gradient(135deg, rgba(53, 19, 79, 0.85) 0%, rgba(90, 45, 130, 0.78) 100%)',
            }}
            aria-hidden="true"
          />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#E6D9F5] mb-3">
                <Sparkles className="w-4 h-4 text-[#B58AD1]" />
                <span>
                  {isAr
                    ? `استوديو FAST CODE الرسمي · ${BRAND_CONFIG.developer}`
                    : `Official FAST CODE Studio · ${BRAND_CONFIG.developer}`}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white leading-[1.2]">
                {copy.dashboardHeroTitle}
              </h1>
              <p className="mt-3 text-sm sm:text-base text-[#E6D9F5]/90 leading-relaxed">
                {copy.dashboardHeroSubtitle}
              </p>
            </div>

            {/* Compact Live Workspace Metrics inside Hero */}
            <div className="grid grid-cols-3 gap-3 sm:gap-4 shrink-0">
              <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 backdrop-blur-sm">
                <p className="text-[11px] text-[#E6D9F5]/80">{isAr ? 'العروض' : 'Decks'}</p>
                <p className="mt-0.5 text-xl sm:text-2xl font-bold text-white tabular-nums">
                  {presentations.length}
                </p>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 backdrop-blur-sm">
                <p className="text-[11px] text-[#E6D9F5]/80">{isAr ? 'الشرائح' : 'Slides'}</p>
                <p className="mt-0.5 text-xl sm:text-2xl font-bold text-white tabular-nums">
                  {totalSlides}
                </p>
              </div>
              <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 backdrop-blur-sm">
                <p className="text-[11px] text-[#E6D9F5]/80">{isAr ? 'الصلاحية' : 'Role'}</p>
                <p className="mt-0.5 text-sm sm:text-base font-bold text-white pt-1 truncate">
                  {isOwner ? copy.ownerRole : copy.memberRole}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Floating Elevated AI Studio Composer Card */}
        <div className="relative z-20 -mt-10 sm:-mt-12 mx-1 sm:mx-4 bg-white rounded-2xl sm:rounded-3xl border border-[#E6D9F5] p-5 sm:p-8 fc-shadow-elevated">
          {generationError && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-[#8151A8]/40 bg-[#F6EEFC] px-4 py-3 text-xs sm:text-sm text-[#35134F]"
            >
              <span className="font-semibold">{isAr ? 'تنبيه: ' : 'Notice: '}</span>
              {generationError}
            </div>
          )}

          <form onSubmit={handleGenerateSubmit} className="space-y-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label htmlFor="deck-topic" className="text-xs sm:text-sm font-bold text-[#35134F]">
                  {copy.topicLabel}
                </label>
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-mono text-[#5C4670] tabular-nums">
                    {wordCount.toLocaleString()} {isAr ? 'كلمة' : 'words'}
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/png,image/jpeg,image/webp"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isUploadingDoc}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-9 px-3.5 rounded-xl border border-[#B58AD1] bg-[#FBF9FE] hover:bg-[#F3E8FC] text-xs font-semibold text-[#5A2D82] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55 whitespace-nowrap transition-colors"
                  >
                    <FileUp className="w-3.5 h-3.5" />
                    <span>{isUploadingDoc ? copy.uploadingDocument : copy.uploadDocument}</span>
                  </button>
                </div>
              </div>

              {uploadedMeta && (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F4ECFB] border border-[#E6D9F5] px-3.5 py-2.5 text-xs text-[#35134F]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{uploadedMeta.fileName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="uppercase font-mono">{uploadedMeta.fileType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {uploadedMeta.wordCount.toLocaleString()} {isAr ? 'كلمة' : 'words'}
                    </span>
                    {uploadedMeta.pageCount && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {uploadedMeta.pageCount} {isAr ? 'صفحة' : 'pages'}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>
                      {uploadedMeta.detectedLanguage === 'ar'
                        ? isAr
                          ? 'العربية (RTL)'
                          : 'Arabic (RTL)'
                        : isAr
                          ? 'الإنجليزية (LTR)'
                          : 'English (LTR)'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadedMeta(null);
                      setTopic('');
                    }}
                    aria-label="Clear uploaded document"
                    className="text-[#5A2D82] hover:text-[#35134F] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <textarea
                id="deck-topic"
                rows={4}
                required
                maxLength={45000}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder={copy.topicPlaceholder}
                className="w-full rounded-2xl border border-[#E6D9F5] bg-[#FDFBFF] px-4 py-3.5 text-sm text-[#220B34] placeholder:text-[#9D78BD] focus:border-[#5A2D82] focus:bg-white focus:outline-none transition-colors resize-y leading-relaxed"
              />

              {/* Quick 1-Tap Prompt Starters */}
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-[#8151A8] inline-flex items-center gap-1">
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>{isAr ? 'أمثلة سريعة:' : 'Quick start:'}</span>
                </span>
                {starters.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      setTopic(item.prompt);
                      setSlideLang(uiLang);
                    }}
                    className="px-3 py-1 rounded-lg bg-[#F6EEFC] hover:bg-[#E6D9F5] text-xs font-medium text-[#5A2D82] transition-colors cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Clean 4-Column Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label htmlFor="deck-audience" className="block text-xs font-semibold text-[#35134F] mb-1.5">
                  {copy.audienceLabel}
                </label>
                <input
                  id="deck-audience"
                  type="text"
                  maxLength={120}
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[#E6D9F5] bg-white px-3.5 text-sm text-[#220B34] focus:border-[#5A2D82] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="deck-tone" className="block text-xs font-semibold text-[#35134F] mb-1.5">
                  {copy.toneLabel}
                </label>
                <select
                  id="deck-tone"
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[#E6D9F5] bg-white px-3 text-sm text-[#220B34] focus:border-[#5A2D82] focus:outline-none"
                >
                  <option value="Executive & Refined">{isAr ? 'تنفيذي فاخر' : 'Executive & Refined'}</option>
                  <option value="Technical Architecture">{isAr ? 'معمارية تقنية' : 'Technical Architecture'}</option>
                  <option value="Client Proposal">{isAr ? 'مقترح لعميل' : 'Client Proposal'}</option>
                  <option value="Academic & Analytical">{isAr ? 'أكاديمي وتحليلي' : 'Academic & Analytical'}</option>
                </select>
              </div>

              <div>
                <label htmlFor="deck-lang" className="block text-xs font-semibold text-[#35134F] mb-1.5">
                  {copy.slideLanguageLabel}
                </label>
                <select
                  id="deck-lang"
                  value={slideLang}
                  onChange={(e) => setSlideLang(e.target.value as DeckLanguage | 'auto')}
                  className="w-full h-10 rounded-xl border border-[#E6D9F5] bg-white px-3 text-sm text-[#220B34] focus:border-[#5A2D82] focus:outline-none"
                >
                  <option value="auto">{isAr ? 'تلقائي حسب النص' : 'Auto-Detect'}</option>
                  <option value="ar">{isAr ? 'العربية (RTL)' : 'Arabic (RTL)'}</option>
                  <option value="en">{isAr ? 'الإنجليزية (LTR)' : 'English (LTR)'}</option>
                </select>
              </div>

              <div>
                <label htmlFor="deck-slides" className="block text-xs font-semibold text-[#35134F] mb-1.5">
                  {copy.slideCountLabel} ({slideCount})
                </label>
                <select
                  id="deck-slides"
                  value={slideCount}
                  onChange={(e) => setSlideCount(Number(e.target.value))}
                  className="w-full h-10 rounded-xl border border-[#E6D9F5] bg-white px-3 text-sm text-[#220B34] tabular-nums focus:border-[#5A2D82] focus:outline-none"
                >
                  {[4, 5, 6, 7, 8, 9, 10, 12].map((n) => (
                    <option key={n} value={n}>
                      {n} {isAr ? 'شرائح' : 'slides'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Bottom Action Bar */}
            <div className="pt-4 border-t border-[#E6D9F5] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-semibold text-[#35134F]">{copy.coverStyleLabel}:</span>
                <div className="inline-flex items-center p-1 rounded-xl bg-[#F4ECFB] border border-[#E6D9F5]">
                  <button
                    type="button"
                    onClick={() => setCoverStyle('royal-dark')}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      coverStyle === 'royal-dark'
                        ? 'bg-[#5A2D82] text-white shadow-sm'
                        : 'text-[#5A2D82] hover:text-[#35134F]'
                    }`}
                  >
                    {isAr ? 'داكن ملكي' : 'Royal Dark'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoverStyle('light-editorial')}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      coverStyle === 'light-editorial'
                        ? 'bg-[#5A2D82] text-white shadow-sm'
                        : 'text-[#5A2D82] hover:text-[#35134F]'
                    }`}
                  >
                    {isAr ? 'فاتح تحريري' : 'Light Editorial'}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onCreateBlank(coverStyle, slideLang === 'en' ? 'en' : uiLang)}
                  className="flex-1 sm:flex-initial h-11 px-4 rounded-xl border border-[#B58AD1] bg-white text-xs sm:text-sm font-semibold text-[#5A2D82] hover:bg-[#F8F4FC] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>{copy.blankDeck}</span>
                </button>
                <button
                  type="submit"
                  disabled={isGenerating || !topic.trim()}
                  className="flex-1 sm:flex-initial h-11 px-6 rounded-xl fc-gradient-btn text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 fc-shadow-soft transition-all cursor-pointer disabled:opacity-55 whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{isGenerating ? copy.draftingDeck : copy.generatePresentation}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </section>

      {/* Sleek Brand & Watermark Governance Strip */}
      <section className="rounded-2xl bg-white border border-[#E6D9F5] px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 fc-shadow-soft">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#F4ECFB] border border-[#E6D9F5] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-[#5A2D82]" />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-[#35134F]">
              {copy.slideWatermark}{' '}
              <span className="font-normal text-[#8151A8]">
                ({isOwner ? copy.ownerOnlyBadge : isAr ? 'مُدار بواسطة المالك' : 'Owner Managed'})
              </span>
            </p>
            <p className="text-xs text-[#5C4670] truncate">
              {settings.defaultWatermark
                ? isAr
                  ? BRAND_CONFIG.slideFooterTextAr
                  : BRAND_CONFIG.slideFooterText
                : isAr
                  ? 'تم إيقاف تذييل الملكية افتراضياً بواسطة المالك'
                  : 'Default slide watermark is disabled by the owner'}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
          <div className="hidden md:flex items-center gap-1" aria-label="FAST CODE Purple Palette">
            {BRAND_CONFIG.palette.map((c) => (
              <span
                key={c.hex}
                title={`${c.name} (${c.hex})`}
                className="w-5 h-5 rounded-md border border-[#35134F]/15"
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>

          {isOwner ? (
            <button
              type="button"
              role="switch"
              aria-checked={settings.defaultWatermark}
              onClick={() => onToggleDefaultWatermark(!settings.defaultWatermark)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                settings.defaultWatermark ? 'bg-[#5A2D82]' : 'bg-[#D7C4E9]'
              }`}
            >
              <span className="sr-only">{copy.slideWatermark}</span>
              <span
                className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                  settings.defaultWatermark
                    ? isAr
                      ? '-translate-x-5'
                      : 'translate-x-5'
                    : 'translate-x-0'
                }`}
              />
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A2D82]">
              <Lock className="w-3.5 h-3.5" />
              <span>{settings.defaultWatermark ? (isAr ? 'مفعّل' : 'On') : isAr ? 'معطّل' : 'Off'}</span>
            </span>
          )}
        </div>
      </section>

      {/* Saved Presentations Library */}
      <section aria-label="Presentation Library" className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#35134F]">{copy.libraryTitle}</h2>
            <p className="text-xs text-[#5C4670] mt-0.5">{copy.librarySubtitle}</p>
          </div>

          {presentations.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 sm:flex-initial">
                <Search
                  className={`w-4 h-4 text-[#8151A8] absolute ${isAr ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 pointer-events-none`}
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={copy.searchPlaceholder}
                  aria-label="Search presentations"
                  className={`h-9 ${isAr ? 'pr-9 pl-3.5' : 'pl-9 pr-3.5'} w-full sm:w-56 rounded-xl border border-[#E6D9F5] bg-white text-xs text-[#220B34] placeholder:text-[#B58AD1] focus:border-[#5A2D82] focus:outline-none`}
                />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F4ECFB] border border-[#E6D9F5] overflow-x-auto max-w-full">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      activeCategory === cat
                        ? 'bg-[#5A2D82] text-white'
                        : 'text-[#5A2D82] hover:text-[#35134F]'
                    }`}
                  >
                    {cat === 'ALL' ? (isAr ? 'الكل' : 'All') : cat}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {presentations.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#B58AD1] bg-white px-6 py-14 text-center fc-shadow-soft">
            <div className="w-14 h-14 rounded-2xl fc-gradient-nav text-white flex items-center justify-center mx-auto mb-4 fc-shadow-soft">
              <Layers className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-bold text-[#35134F]">
              {isAr ? 'ابدأ أول عرض تقديمي في مساحتك' : 'Start Your First Presentation'}
            </h3>
            <p className="mt-1.5 text-sm text-[#5C4670] max-w-md mx-auto leading-relaxed">
              {isAr
                ? 'اكتب موضوعاً أو ارفع ملف PDF / DOCX في الاستوديو أعلاه، أو ابدأ بعرض فارغ قابل للتخصيص الكامل.'
                : 'Enter a topic or upload a PDF/DOCX document in the studio above, or start with a fully customizable blank deck.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onCreateBlank(coverStyle, uiLang)}
                className="h-10 px-5 rounded-xl fc-gradient-btn text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{copy.blankDeck}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTopic(starters[0].prompt);
                  setSlideLang(uiLang);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="h-10 px-5 rounded-xl border border-[#B58AD1] bg-[#FBF9FE] text-xs sm:text-sm font-semibold text-[#5A2D82] hover:bg-[#F3E8FC] inline-flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>{isAr ? 'جرّب مثالاً جاهزاً' : 'Try a Quick Example'}</span>
              </button>
            </div>
          </div>
        ) : filteredDecks.length === 0 ? (
          <div className="rounded-2xl border border-[#E6D9F5] bg-white px-6 py-12 text-center">
            <Layers className="w-8 h-8 text-[#8151A8] mx-auto mb-3" />
            <h3 className="text-base font-bold text-[#35134F]">
              {isAr ? 'لا توجد عروض مطابقة لبحثك' : 'No matching presentations'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveCategory('ALL');
              }}
              className="mt-4 h-9 px-4 rounded-xl fc-gradient-btn text-white text-xs font-semibold cursor-pointer"
            >
              {isAr ? 'إعادة ضبط البحث' : 'Reset Filters'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {filteredDecks.map((deck) => {
              const coverSlide = deck.slides[0];
              return (
                <article
                  key={deck.id}
                  className="bg-white rounded-2xl border border-[#E6D9F5] overflow-hidden fc-shadow-soft flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B58AD1]"
                >
                  <button
                    type="button"
                    onClick={() => onOpenPresentation(deck.id)}
                    className="block w-full text-start p-4 pb-0 cursor-pointer group"
                    aria-label={`Open ${deck.title} in editor`}
                  >
                    <div className="rounded-xl overflow-hidden border border-[#E6D9F5] group-hover:border-[#8151A8] transition-colors">
                      {coverSlide && (
                        <SlideCanvas
                          slide={coverSlide}
                          slideIndex={0}
                          totalSlides={deck.slides.length}
                          coverStyle={deck.coverStyle}
                          language={deck.language}
                          watermarkEnabled={deck.watermarkEnabled}
                          presenter={deck.presenter}
                          updatedAt={deck.updatedAt}
                          compact
                        />
                      )}
                    </div>
                  </button>

                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C4670] mb-1.5">
                        <span className="font-semibold text-[#5A2D82]">{deck.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{deck.language === 'ar' ? (isAr ? 'العربية' : 'Arabic RTL') : isAr ? 'الإنجليزية' : 'English'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {deck.slides.length} {isAr ? 'شرائح' : 'slides'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{deck.updatedAt}</span>
                      </div>
                      <h3 className="text-base font-bold text-[#35134F] leading-snug">
                        <button
                          type="button"
                          onClick={() => onOpenPresentation(deck.id)}
                          className="text-start hover:text-[#5A2D82] transition-colors cursor-pointer"
                        >
                          {deck.title}
                        </button>
                      </h3>
                      <p className="mt-1 text-xs text-[#5C4670] line-clamp-2 leading-relaxed">
                        {deck.subtitle}
                      </p>
                    </div>

                    <div className="mt-5 pt-4 border-t border-[#E6D9F5] flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenPresentation(deck.id)}
                        className="h-9 px-4 rounded-xl fc-gradient-btn text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {copy.openEditor}
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onExportPptx(deck)}
                          title={isAr ? 'تصدير PowerPoint قابل للتعديل' : 'Export editable PowerPoint (.pptx)'}
                          className="h-9 px-2.5 rounded-xl border border-[#E6D9F5] text-xs font-semibold text-[#5A2D82] hover:bg-[#F8F4FC] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>PPTX</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onExportPdf(deck)}
                          title={isAr ? 'تصدير PDF احترافي' : 'Export vector PDF (.pdf)'}
                          className="h-9 px-2.5 rounded-xl border border-[#E6D9F5] text-xs font-semibold text-[#5A2D82] hover:bg-[#F8F4FC] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicatePresentation(deck.id)}
                          aria-label={`Duplicate ${deck.title}`}
                          title={isAr ? 'تكرار العرض' : 'Duplicate presentation'}
                          className="h-9 w-9 rounded-xl border border-[#E6D9F5] text-[#5A2D82] hover:bg-[#F8F4FC] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePresentation(deck.id)}
                          aria-label={`Delete ${deck.title}`}
                          title={isAr ? 'حذف العرض' : 'Delete presentation'}
                          className="h-9 w-9 rounded-xl border border-[#E6D9F5] text-[#8151A8] hover:text-[#35134F] hover:bg-[#F4ECFB] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
