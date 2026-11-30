/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Copy,
  Eye,
  FileSpreadsheet,
  FileText,
  ImagePlus,
  Lock,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  STUDIO_VISUAL_GALLERY,
  type AuthUser,
  type ChartVariant,
  type CoverStyle,
  type DeckLanguage,
  type Presentation,
  type Slide,
  type SlideAccentTone,
  type SlideLayout,
  type WorkspaceSettings,
} from '../types/presentation';
import { getCopy } from '../i18n/translations';
import { SlideCanvas } from './SlideCanvas';

const LAYOUT_OPTIONS: { value: SlideLayout; label: string; labelAr: string }[] = [
  { value: 'cover', label: 'Cover', labelAr: 'غلاف رسمي' },
  { value: 'agenda', label: 'Executive List', labelAr: 'قائمة تنفيذية' },
  { value: 'two-column', label: 'Two Columns', labelAr: 'عمودان متقابلان' },
  { value: 'metrics', label: 'Key Metrics', labelAr: 'مؤشرات الأداء' },
  { value: 'timeline', label: 'Timeline', labelAr: 'جدول زمني' },
  { value: 'flowchart', label: 'Flowchart Diagram', labelAr: 'مخطط تدفق' },
  { value: 'chart', label: 'Data Chart', labelAr: 'رسم بياني' },
  { value: 'infographic', label: 'Infographic Pillars', labelAr: 'إنفوجرافيك' },
  { value: 'visual-split', label: 'Visual + Copy Split', labelAr: 'صورة ونص' },
  { value: 'closing', label: 'Closing', labelAr: 'خاتمة رسمية' },
];

const ACCENT_TONES: { id: SlideAccentTone; hex: string; label: string }[] = [
  { id: 'primary', hex: '#5A2D82', label: 'Primary Purple' },
  { id: 'deep', hex: '#35134F', label: 'Deep Purple' },
  { id: 'medium', hex: '#8151A8', label: 'Medium Purple' },
  { id: 'lavender', hex: '#B58AD1', label: 'Light Purple' },
];

interface EditorViewProps {
  user: AuthUser;
  uiLang: DeckLanguage;
  settings: WorkspaceSettings;
  presentation: Presentation;
  onUpdatePresentation: (updated: Presentation) => void;
  onBackToDashboard: () => void;
  onExportPptx: (deck: Presentation) => Promise<void>;
  onExportPdf: (deck: Presentation) => Promise<void>;
  onStartPresent: (slideIndex: number) => void;
  onRefineSlide: (
    slide: Slide,
    instruction: string,
    mode: 'refine' | 'regenerate',
  ) => Promise<Slide | null>;
  onSearchTopicImages: (query: string) => Promise<Array<{ url: string; label: string }>>;
  isRefining: boolean;
  refineError: string | null;
  saveStatus: 'saved' | 'saving' | 'error';
}

export function EditorView({
  user,
  uiLang,
  settings,
  presentation,
  onUpdatePresentation,
  onBackToDashboard,
  onExportPptx,
  onExportPdf,
  onStartPresent,
  onRefineSlide,
  onSearchTopicImages,
  isRefining,
  refineError,
  saveStatus,
}: EditorViewProps) {
  const copy = getCopy(uiLang);
  const isAr = uiLang === 'ar';
  const canToggleWatermark = user.role === 'owner' || !settings.watermarkLocked;

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [aiInstruction, setAiInstruction] = useState('');
  const [exportPreviewOpen, setExportPreviewOpen] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageSearchQuery, setImageSearchQuery] = useState('');
  const [isSearchingImages, setIsSearchingImages] = useState(false);
  const [searchedImages, setSearchedImages] = useState<Array<{ url: string; label: string }>>([]);

  // Undo / Redo History Stacks (reset when deck ID changes)
  const [past, setPast] = useState<Presentation[]>([]);
  const [future, setFuture] = useState<Presentation[]>([]);
  const lastDeckIdRef = useRef<string>(presentation.id);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (lastDeckIdRef.current !== presentation.id) {
      lastDeckIdRef.current = presentation.id;
      setPast([]);
      setFuture([]);
      setSelectedIndex(0);
    }
  }, [presentation.id]);

  const safeIndex = Math.min(selectedIndex, Math.max(0, presentation.slides.length - 1));
  const activeSlide = presentation.slides[safeIndex];

  const commitDeckChange = useCallback(
    (nextDeck: Presentation) => {
      setPast((prev) => [...prev.slice(-39), presentation]);
      setFuture([]);
      onUpdatePresentation({
        ...nextDeck,
        updatedAt: new Date().toISOString().slice(0, 10),
      });
    },
    [presentation, onUpdatePresentation],
  );

  const handleUndo = useCallback(() => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setPast((prev) => prev.slice(0, -1));
    setFuture((prev) => [presentation, ...prev.slice(0, 39)]);
    onUpdatePresentation(previous);
  }, [past, presentation, onUpdatePresentation]);

  const handleRedo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((prev) => prev.slice(1));
    setPast((prev) => [...prev.slice(-39), presentation]);
    onUpdatePresentation(next);
  }, [future, presentation, onUpdatePresentation]);

  // Keyboard shortcuts for Undo (Ctrl/Cmd+Z) and Redo (Ctrl/Cmd+Shift+Z or Ctrl+Y)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const target = e.target as HTMLElement | null;
      const inEditable = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (inEditable) return;

      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  function updateDeck(patch: Partial<Presentation>) {
    commitDeckChange({
      ...presentation,
      ...patch,
    });
  }

  function updateActiveSlide(patch: Partial<Slide>) {
    const nextSlides = presentation.slides.map((s, idx) =>
      idx === safeIndex ? { ...s, ...patch } : s,
    );
    commitDeckChange({ ...presentation, slides: nextSlides });
  }

  function handleLayoutChange(nextLayout: SlideLayout) {
    const deckAr = presentation.language === 'ar';
    const patch: Partial<Slide> = { layout: nextLayout };
    if (nextLayout === 'two-column' && (!activeSlide.leftPoints?.length || !activeSlide.rightPoints?.length)) {
      patch.leftHeading = activeSlide.leftHeading || (deckAr ? 'الوضع الحالي' : 'Primary Stream');
      patch.leftPoints = activeSlide.leftPoints?.length
        ? activeSlide.leftPoints
        : deckAr
          ? ['تحديد المتطلبات الفنية الأساسية', 'تأمين مفاتيح الخادم والبيانات', 'توحيد معايير التسليم']
          : ['Define core architecture standards', 'Isolate API keys strictly on server', 'Align delivery milestones'];
      patch.rightHeading = activeSlide.rightHeading || (deckAr ? 'النتائج المستهدفة' : 'Target Outcomes');
      patch.rightPoints = activeSlide.rightPoints?.length
        ? activeSlide.rightPoints
        : deckAr
          ? ['هوية موحدة عبر الشرائح والتصدير', 'سرعة تنفيذ موثوقة ومستدامة', 'ملكية حصرية كاملة للمشروع']
          : ['Unified brand presentation across exports', 'Predictable sprint execution velocity', 'Long-term proprietary maintainability'];
    }
    if (nextLayout === 'metrics' && !activeSlide.metrics?.length) {
      patch.metrics = [
        { value: '99.9%', label: deckAr ? 'موثوقية النظام' : 'System Reliability', detail: deckAr ? 'استقرار الخدمات الخلفية' : 'Target production uptime across endpoints.' },
        { value: '< 180ms', label: deckAr ? 'سرعة الاستجابة' : 'UI Response', detail: deckAr ? 'تجربة تحرير فورية وسلسة' : 'Smooth executive studio interaction budget.' },
        { value: '100%', label: deckAr ? 'توافق الهوية' : 'Brand Alignment', detail: deckAr ? 'التزام كامل بألوان FAST CODE' : 'Unified purple tokens across web, PPTX, and PDF.' },
      ];
    }
    if (nextLayout === 'timeline' && !activeSlide.steps?.length) {
      patch.steps = [
        { phase: deckAr ? 'المرحلة 01' : 'Phase 01', title: deckAr ? 'التحليل' : 'Discovery', description: deckAr ? 'تحديد النطاق والأهداف.' : 'Finalize scope and requirements.' },
        { phase: deckAr ? 'المرحلة 02' : 'Phase 02', title: deckAr ? 'التصميم' : 'Architecture', description: deckAr ? 'بناء الهيكل والواجهات.' : 'Build backend APIs and data layer.' },
        { phase: deckAr ? 'المرحلة 03' : 'Phase 03', title: deckAr ? 'التطوير' : 'Implementation', description: deckAr ? 'تطوير الشرائح والتصدير.' : 'Deliver responsive editor and exports.' },
        { phase: deckAr ? 'المرحلة 04' : 'Phase 04', title: deckAr ? 'الإطلاق' : 'Launch', description: deckAr ? 'اختبار شامل وتسليم نهائي.' : 'Complete QA verification and release.' },
      ];
    }
    if (nextLayout === 'flowchart' && !activeSlide.flowNodes?.length) {
      patch.flowNodes = [
        { id: 'fn-1', role: deckAr ? 'إدخال' : 'Input', label: deckAr ? 'تحليل المصدر' : 'Source Analysis', detail: deckAr ? 'قراءة النص والمستندات بدقة.' : 'Parse uploaded PDF/DOCX or brief.' },
        { id: 'fn-2', role: deckAr ? 'هيكلة' : 'Structure', label: deckAr ? 'تقسيم المحاور' : 'Logical Sections', detail: deckAr ? 'ترتيب الأفكار دون اختلاق.' : 'Segment ideas faithfully without fabrication.' },
        { id: 'fn-3', role: deckAr ? 'تصميم' : 'Design', label: deckAr ? 'توزيع التخطيطات' : 'Visual Layouts', detail: deckAr ? 'مخططات ورسوم بيانية متناسقة.' : 'Assign charts, diagrams, and typography.' },
        { id: 'fn-4', role: deckAr ? 'مخرج' : 'Output', label: deckAr ? 'تصدير رسمي' : 'Native Export', detail: deckAr ? 'ملفات PPTX و PDF أصلية.' : 'Deliver editable PPTX and vector PDF.' },
      ];
    }
    if (nextLayout === 'chart' && !activeSlide.chartData?.length) {
      patch.chartType = 'horizontal-bar';
      patch.chartUnit = '%';
      patch.chartData = [
        { label: deckAr ? 'توفير الوقت' : 'Time Savings', value: 84 },
        { label: deckAr ? 'دقة التنسيق' : 'Layout Consistency', value: 96 },
        { label: deckAr ? 'جاهزية التصدير' : 'Export Readiness', value: 100 },
        { label: deckAr ? 'توافق RTL' : 'RTL Precision', value: 98 },
      ];
      patch.chartTakeaway = deckAr
        ? 'نتائج قابلة للقياس تؤكد كفاءة استوديو FAST CODE في إعداد العروض التنفيذية.'
        : 'Measurable operational efficiency gains across bilingual executive presentation workflows.';
    }
    if (nextLayout === 'infographic' && !activeSlide.infographicBlocks?.length) {
      patch.infographicBlocks = [
        { badge: '01', highlight: deckAr ? 'الدقة' : 'Fidelity', title: deckAr ? 'محتوى موثق' : 'Grounded Content', description: deckAr ? 'استخلاص دقيق من المستندات دون تحريف.' : 'Faithful extraction from source briefs.' },
        { badge: '02', highlight: deckAr ? 'الأمان' : 'Security', title: deckAr ? 'حماية الخادم' : 'Protected Backend', description: deckAr ? 'مفاتيح API معزولة بالكامل على الخادم.' : 'API keys remain strictly server-side.' },
        { badge: '03', highlight: deckAr ? 'التخصيص' : 'Control', title: deckAr ? 'تحرير كامل' : 'Full Editability', description: deckAr ? 'تعديل النصوص والألوان والصور بسهولة.' : 'Edit text, colors, images, and charts.' },
        { badge: '04', highlight: deckAr ? 'التصدير' : 'Delivery', title: deckAr ? 'ملفات أصلية' : 'Real PPTX & PDF', description: deckAr ? 'تصدير احترافي بالعربية والإنجليزية.' : 'Genuine editable PPTX and vector PDF.' },
      ];
    }
    if (nextLayout === 'visual-split') {
      if (!activeSlide.imageUrl) {
        patch.imageUrl = STUDIO_VISUAL_GALLERY[0].url;
        patch.imageCaption = deckAr ? STUDIO_VISUAL_GALLERY[0].labelAr : STUDIO_VISUAL_GALLERY[0].label;
      }
      if (activeSlide.bullets.length === 0) {
        patch.bullets = deckAr
          ? ['نقطة رئيسية أولى مدعومة بالرؤية البصرية', 'نقطة ثانية تبرز القيمة التنفيذية', 'نقطة ثالثة توضح خطوات التنفيذ']
          : ['Primary strategic insight paired with studio visuals', 'Clear visual balance preserving slide readability', 'Embedded directly in PowerPoint and PDF exports'];
      }
    }
    if ((nextLayout === 'agenda' || nextLayout === 'closing') && activeSlide.bullets.length === 0) {
      patch.bullets = deckAr
        ? ['تحديد الأهداف التنفيذية بوضوح', 'مراجعة الهوية البصرية والتصدير', 'تأكيد خطوات المتابعة المباشرة']
        : ['Clarify strategic objective and ownership scope', 'Verify design consistency across all export formats', 'Confirm direct follow-up milestones'];
    }
    updateActiveSlide(patch);
  }

  function handleSlideImageUpload(e: ChangeEvent<HTMLInputElement>) {
    setImageError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/.test(file.type)) {
      setImageError(isAr ? 'يرجى اختيار صورة بصيغة PNG أو JPG أو WEBP.' : 'Please upload a PNG, JPG, or WEBP image.');
      return;
    }
    if (file.size > 2.5 * 1024 * 1024) {
      setImageError(isAr ? 'الحد الأقصى لحجم الصورة هو 2.5 ميجابايت.' : 'Image must be 2.5 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateActiveSlide({
          layout: activeSlide.layout === 'visual-split' ? 'visual-split' : 'visual-split',
          imageUrl: reader.result,
          imageCaption: activeSlide.imageCaption || file.name.replace(/\.[^.]+$/, ''),
        });
      }
    };
    reader.readAsDataURL(file);
    if (imageInputRef.current) imageInputRef.current.value = '';
  }

  function handleAddSlide() {
    const deckAr = presentation.language === 'ar';
    const newSlide: Slide = {
      id: `slide-${Date.now()}`,
      layout: 'agenda',
      kicker: deckAr
        ? `المحور ${String(presentation.slides.length + 1).padStart(2, '0')}`
        : `Section ${String(presentation.slides.length + 1).padStart(2, '0')}`,
      title: deckAr ? 'شريحة تنفيذية جديدة' : 'New Executive Slide',
      subtitle: deckAr
        ? 'لخّص النقاط الاستراتيجية الرئيسية بوضوح.'
        : 'Summarize key strategic points clearly for stakeholders.',
      bullets: deckAr
        ? ['النقطة الأولى: تحديد الأولويات الاستراتيجية', 'النقطة الثانية: ضمان الجودة والأمان', 'النقطة الثالثة: خطوات التنفيذ القادمة']
        : [
            'Key point one highlighting measurable operational value',
            'Key point two detailing implementation ownership',
            'Key point three outlining immediate next steps',
          ],
      speakerNotes: '',
    };
    const nextSlides = [...presentation.slides];
    nextSlides.splice(safeIndex + 1, 0, newSlide);
    commitDeckChange({ ...presentation, slides: nextSlides });
    setSelectedIndex(safeIndex + 1);
  }

  function handleDuplicateSlide() {
    const copySlide: Slide = {
      ...activeSlide,
      id: `slide-${Date.now()}`,
      bullets: [...activeSlide.bullets],
      leftPoints: activeSlide.leftPoints ? [...activeSlide.leftPoints] : undefined,
      rightPoints: activeSlide.rightPoints ? [...activeSlide.rightPoints] : undefined,
      metrics: activeSlide.metrics ? activeSlide.metrics.map((m) => ({ ...m })) : undefined,
      steps: activeSlide.steps ? activeSlide.steps.map((st) => ({ ...st })) : undefined,
      flowNodes: activeSlide.flowNodes ? activeSlide.flowNodes.map((fn) => ({ ...fn })) : undefined,
      chartData: activeSlide.chartData ? activeSlide.chartData.map((d) => ({ ...d })) : undefined,
      infographicBlocks: activeSlide.infographicBlocks
        ? activeSlide.infographicBlocks.map((b) => ({ ...b }))
        : undefined,
    };
    const nextSlides = [...presentation.slides];
    nextSlides.splice(safeIndex + 1, 0, copySlide);
    commitDeckChange({ ...presentation, slides: nextSlides });
    setSelectedIndex(safeIndex + 1);
  }

  function handleDeleteSlide() {
    if (presentation.slides.length <= 1) return;
    const nextSlides = presentation.slides.filter((_, idx) => idx !== safeIndex);
    commitDeckChange({ ...presentation, slides: nextSlides });
    setSelectedIndex(Math.max(0, safeIndex - 1));
  }

  function handleMoveSlide(direction: -1 | 1) {
    const target = safeIndex + direction;
    if (target < 0 || target >= presentation.slides.length) return;
    const nextSlides = [...presentation.slides];
    const [moved] = nextSlides.splice(safeIndex, 1);
    nextSlides.splice(target, 0, moved);
    commitDeckChange({ ...presentation, slides: nextSlides });
    setSelectedIndex(target);
  }

  async function handleRefineSubmit(e: FormEvent) {
    e.preventDefault();
    if (!aiInstruction.trim() || isRefining) return;
    const refined = await onRefineSlide(activeSlide, aiInstruction.trim(), 'refine');
    if (refined) {
      updateActiveSlide(refined);
      setAiInstruction('');
    }
  }

  async function handleRegenerateClick() {
    if (isRefining) return;
    const regenerated = await onRefineSlide(activeSlide, '', 'regenerate');
    if (regenerated) {
      updateActiveSlide(regenerated);
    }
  }

  if (!activeSlide) return null;

  return (
    <div className="flex flex-col min-h-[calc(100vh-120px)]">
      {/* Editor Sub-Toolbar */}
      <div className="bg-white border-b border-[#E6D9F5] px-4 sm:px-6 lg:px-8 py-3">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={onBackToDashboard}
              className="h-9 px-3 rounded-lg border border-[#E6D9F5] text-xs font-semibold text-[#5A2D82] hover:bg-[#F8F4FC] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className={`w-3.5 h-3.5 ${isAr ? 'rotate-180' : ''}`} />
              <span>{copy.navDashboard}</span>
            </button>
            <input
              type="text"
              value={presentation.title}
              onChange={(e) => updateDeck({ title: e.target.value })}
              aria-label="Presentation title"
              className="min-w-0 flex-1 max-w-md h-9 px-3 rounded-lg border border-transparent hover:border-[#E6D9F5] focus:border-[#5A2D82] focus:bg-white bg-[#FBF9FE] text-sm font-bold text-[#35134F] focus:outline-none truncate"
            />
            <span className="hidden xl:inline text-[11px] font-medium text-[#5C4670] whitespace-nowrap">
              {saveStatus === 'saving'
                ? isAr
                  ? 'جاري الحفظ...'
                  : 'Saving...'
                : saveStatus === 'error'
                  ? isAr
                    ? 'خطأ في الحفظ'
                    : 'Save error'
                  : isAr
                    ? 'تم الحفظ تلقائياً'
                    : 'Saved'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Undo / Redo */}
            <div className="inline-flex items-center rounded-lg border border-[#E6D9F5] bg-[#FBF9FE] p-0.5">
              <button
                type="button"
                disabled={past.length === 0}
                onClick={handleUndo}
                title={`${copy.undo} (Ctrl+Z)`}
                className="h-8 px-2.5 rounded-md text-xs font-semibold text-[#5A2D82] hover:bg-white disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{copy.undo}</span>
              </button>
              <button
                type="button"
                disabled={future.length === 0}
                onClick={handleRedo}
                title={`${copy.redo} (Ctrl+Y)`}
                className="h-8 px-2.5 rounded-md text-xs font-semibold text-[#5A2D82] hover:bg-white disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Redo2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{copy.redo}</span>
              </button>
            </div>

            {/* Deck Language Switcher (EN LTR / AR RTL) */}
            <select
              aria-label="Presentation language direction"
              value={presentation.language}
              onChange={(e) => updateDeck({ language: e.target.value as DeckLanguage })}
              className="h-9 px-2.5 rounded-lg border border-[#E6D9F5] bg-white text-xs font-semibold text-[#5A2D82] focus:border-[#5A2D82] focus:outline-none cursor-pointer"
            >
              <option value="en">EN (LTR)</option>
              <option value="ar">العربية (RTL)</option>
            </select>

            {/* Watermark Toggle */}
            <label
              title={
                canToggleWatermark
                  ? 'Toggle subtle FAST CODE ownership footer'
                  : 'Locked by workspace Owner'
              }
              className={`inline-flex items-center gap-2 h-9 px-3 rounded-lg border border-[#E6D9F5] bg-[#FBF9FE] text-xs font-semibold text-[#35134F] whitespace-nowrap shrink-0 ${
                canToggleWatermark ? 'cursor-pointer' : 'opacity-70 cursor-not-allowed'
              }`}
            >
              {!canToggleWatermark && <Lock className="w-3 h-3 text-[#8151A8]" />}
              <span>{copy.slideWatermark}</span>
              <input
                type="checkbox"
                disabled={!canToggleWatermark}
                checked={presentation.watermarkEnabled}
                onChange={(e) => updateDeck({ watermarkEnabled: e.target.checked })}
                className="accent-[#5A2D82] w-3.5 h-3.5 cursor-pointer disabled:cursor-not-allowed"
              />
            </label>

            {/* Cover Theme */}
            <select
              aria-label="Cover slide style"
              value={presentation.coverStyle}
              onChange={(e) => updateDeck({ coverStyle: e.target.value as CoverStyle })}
              className="h-9 px-2.5 rounded-lg border border-[#E6D9F5] bg-white text-xs font-semibold text-[#5A2D82] focus:border-[#5A2D82] focus:outline-none cursor-pointer"
            >
              <option value="royal-dark">Cover: Royal Dark</option>
              <option value="light-editorial">Cover: Light Editorial</option>
            </select>

            <button
              type="button"
              onClick={() => setExportPreviewOpen(true)}
              className="h-9 px-3 rounded-lg border border-[#E6D9F5] bg-white text-xs font-semibold text-[#5A2D82] hover:bg-[#F8F4FC] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{isAr ? 'معاينة التصدير' : 'Preview'}</span>
            </button>

            <button
              type="button"
              onClick={() => onExportPptx(presentation)}
              className="h-9 px-3 rounded-lg border border-[#B58AD1] bg-white text-xs font-semibold text-[#5A2D82] hover:bg-[#F8F4FC] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>PPTX</span>
            </button>

            <button
              type="button"
              onClick={() => onExportPdf(presentation)}
              className="h-9 px-3 rounded-lg border border-[#B58AD1] bg-white text-xs font-semibold text-[#5A2D82] hover:bg-[#F8F4FC] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={() => onStartPresent(safeIndex)}
              className="h-9 px-4 rounded-lg fc-gradient-btn text-white text-xs font-semibold inline-flex items-center gap-1.5 fc-shadow-soft cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{copy.present}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main 3-Pane Editor Workspace */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 p-4 sm:p-6">
        {/* Left Filmstrip */}
        <aside className="lg:col-span-3 xl:col-span-2 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#35134F] tabular-nums">
              {isAr ? `الشرائح (${presentation.slides.length})` : `Slides (${presentation.slides.length})`}
            </span>
            <button
              type="button"
              onClick={handleAddSlide}
              className="h-7 px-2.5 rounded-md fc-gradient-btn text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              <span>{isAr ? 'إضافة' : 'Add'}</span>
            </button>
          </div>

          <div className="flex lg:flex-col gap-2.5 overflow-x-auto lg:overflow-y-auto lg:max-h-[72vh] pb-2 lg:pb-0 lg:pr-1">
            {presentation.slides.map((slide, idx) => {
              const isSelected = idx === safeIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setSelectedIndex(idx)}
                  className={`shrink-0 w-44 lg:w-full text-left p-1.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#5A2D82] bg-[#F4ECFB] ring-2 ring-[#8151A8]/25'
                      : 'border-[#E6D9F5] bg-white hover:border-[#B58AD1]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-semibold text-[#5C4670] px-1 mb-1">
                    <span className="font-mono tabular-nums text-[#5A2D82]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="truncate ml-2 capitalize">{slide.layout}</span>
                  </div>
                  <SlideCanvas
                    slide={slide}
                    slideIndex={idx}
                    totalSlides={presentation.slides.length}
                    coverStyle={presentation.coverStyle}
                    language={presentation.language}
                    watermarkEnabled={presentation.watermarkEnabled}
                    presenter={presentation.presenter}
                    updatedAt={presentation.updatedAt}
                    compact
                  />
                </button>
              );
            })}
          </div>
        </aside>

        {/* Center Live 16:9 Stage */}
        <section className="lg:col-span-5 xl:col-span-6 flex flex-col gap-4">
          <div className="fc-gradient-surface rounded-2xl border border-[#E6D9F5] p-4 sm:p-6">
            <SlideCanvas
              slide={activeSlide}
              slideIndex={safeIndex}
              totalSlides={presentation.slides.length}
              coverStyle={presentation.coverStyle}
              language={presentation.language}
              watermarkEnabled={presentation.watermarkEnabled}
              presenter={presentation.presenter}
              updatedAt={presentation.updatedAt}
            />

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#5C4670] tabular-nums">
                {isAr
                  ? `الشريحة ${safeIndex + 1} من ${presentation.slides.length} · ${activeSlide.layout}`
                  : `Slide ${safeIndex + 1} of ${presentation.slides.length} · Layout: ${activeSlide.layout}`}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safeIndex === 0}
                  onClick={() => handleMoveSlide(-1)}
                  title="Move slide earlier"
                  className="h-8 w-8 rounded-lg border border-[#E6D9F5] bg-white text-[#5A2D82] hover:bg-[#F4ECFB] disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={safeIndex === presentation.slides.length - 1}
                  onClick={() => handleMoveSlide(1)}
                  title="Move slide later"
                  className="h-8 w-8 rounded-lg border border-[#E6D9F5] bg-white text-[#5A2D82] hover:bg-[#F4ECFB] disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleDuplicateSlide}
                  title="Duplicate slide"
                  className="h-8 w-8 rounded-lg border border-[#E6D9F5] bg-white text-[#5A2D82] hover:bg-[#F4ECFB] inline-flex items-center justify-center cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={presentation.slides.length <= 1}
                  onClick={handleDeleteSlide}
                  title="Delete slide"
                  className="h-8 w-8 rounded-lg border border-[#E6D9F5] bg-white text-[#8151A8] hover:text-[#35134F] hover:bg-[#F4ECFB] disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E6D9F5] p-5">
            <label htmlFor="speaker-notes" className="block text-xs font-bold text-[#35134F] mb-2">
              {isAr
                ? 'ملاحظات المتحدث (تُدرج في تصدير PowerPoint)'
                : 'Presenter Speaker Notes (included in PowerPoint export)'}
            </label>
            <textarea
              id="speaker-notes"
              rows={3}
              value={activeSlide.speakerNotes}
              onChange={(e) => updateActiveSlide({ speakerNotes: e.target.value })}
              placeholder={isAr ? 'أضف ملاحظات التقديم لهذه الشريحة...' : 'Add talking points and pacing cues for this slide...'}
              className="w-full rounded-xl border border-[#E6D9F5] bg-[#FDFBFF] px-3.5 py-2.5 text-xs sm:text-sm text-[#220B34] placeholder:text-[#B58AD1] focus:border-[#5A2D82] focus:bg-white focus:outline-none resize-none"
            />
          </div>
        </section>

        {/* Right Slide Inspector, Visual Controls & AI Regeneration */}
        <aside className="lg:col-span-4 space-y-5 lg:max-h-[82vh] lg:overflow-y-auto lg:pr-1">
          <div className="bg-white rounded-2xl border border-[#E6D9F5] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E6D9F5]">
              <h2 className="text-sm font-bold text-[#35134F]">
                {isAr ? 'خصائص ومحتوى الشريحة' : 'Slide Inspector'}
              </h2>
              <select
                aria-label="Slide layout"
                value={activeSlide.layout}
                onChange={(e) => handleLayoutChange(e.target.value as SlideLayout)}
                className="h-8 px-2.5 rounded-lg border border-[#E6D9F5] bg-[#FBF9FE] text-xs font-semibold text-[#5A2D82] focus:border-[#5A2D82] focus:outline-none cursor-pointer"
              >
                {LAYOUT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {isAr ? opt.labelAr : opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Per-Slide Brand Purple Accent Selector */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#5C4670]">
                {isAr ? 'لون التمييز (هوية FAST CODE)' : 'Slide Accent Color'}
              </span>
              <div className="flex items-center gap-1.5">
                {ACCENT_TONES.map((tone) => {
                  const active = (activeSlide.accentTone ?? 'primary') === tone.id;
                  return (
                    <button
                      key={tone.id}
                      type="button"
                      title={tone.label}
                      onClick={() => updateActiveSlide({ accentTone: tone.id })}
                      className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                        active ? 'border-[#35134F] scale-110' : 'border-white ring-1 ring-[#E6D9F5]'
                      }`}
                      style={{ backgroundColor: tone.hex }}
                    />
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#5C4670] mb-1">
                  {isAr ? 'العنوان الفرعي الصغير' : 'Section Kicker'}
                </label>
                <input
                  type="text"
                  value={activeSlide.kicker}
                  onChange={(e) => updateActiveSlide({ kicker: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6D9F5] text-xs text-[#220B34] focus:border-[#5A2D82] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#5C4670] mb-1">
                  {isAr ? 'عنوان الشريحة' : 'Slide Title'}
                </label>
                <input
                  type="text"
                  value={activeSlide.title}
                  onChange={(e) => updateActiveSlide({ title: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#E6D9F5] text-xs font-semibold text-[#35134F] focus:border-[#5A2D82] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#5C4670] mb-1">
                  {isAr ? 'الوصف التمهيدي' : 'Subtitle / Lead Copy'}
                </label>
                <textarea
                  rows={2}
                  value={activeSlide.subtitle}
                  onChange={(e) => updateActiveSlide({ subtitle: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E6D9F5] text-xs text-[#220B34] focus:border-[#5A2D82] focus:outline-none resize-none"
                />
              </div>

              {activeSlide.layout === 'cover' && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C4670] mb-1">
                    {isAr ? 'اسم المقدّم' : 'Presenter Attribution'}
                  </label>
                  <input
                    type="text"
                    value={presentation.presenter}
                    onChange={(e) => updateDeck({ presenter: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-[#E6D9F5] text-xs text-[#220B34] focus:border-[#5A2D82] focus:outline-none"
                  />
                </div>
              )}

              {(activeSlide.layout === 'agenda' || activeSlide.layout === 'closing' || activeSlide.layout === 'visual-split') && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C4670] mb-1">
                    {isAr ? 'النقاط الرئيسية (نقطة في كل سطر)' : 'Key Points (one per line)'}
                  </label>
                  <textarea
                    rows={4}
                    value={activeSlide.bullets.join('\n')}
                    onChange={(e) =>
                      updateActiveSlide({
                        bullets: e.target.value.split('\n').filter((line) => line.trim().length > 0),
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E6D9F5] text-xs text-[#220B34] focus:border-[#5A2D82] focus:outline-none"
                  />
                </div>
              )}

              {(activeSlide.layout === 'visual-split' ||
                activeSlide.layout === 'cover' ||
                activeSlide.layout === 'agenda') && (
                <div className="p-3.5 rounded-xl bg-[#FBF9FE] border border-[#E6D9F5] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#35134F]">
                      {isAr ? 'صورة توضيحية للشريحة' : 'Illustrative Slide Image'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {activeSlide.imageUrl && activeSlide.layout !== 'visual-split' && (
                        <button
                          type="button"
                          onClick={() => updateActiveSlide({ imageUrl: undefined, imageCaption: undefined })}
                          className="h-7 px-2 rounded-md border border-[#E6D9F5] bg-white text-[10.5px] font-semibold text-[#8151A8] hover:text-[#35134F] cursor-pointer"
                        >
                          {isAr ? 'إزالة' : 'Remove'}
                        </button>
                      )}
                      <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleSlideImageUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => imageInputRef.current?.click()}
                        className="h-7 px-2.5 rounded-md border border-[#B58AD1] bg-white text-[11px] font-semibold text-[#5A2D82] hover:bg-[#F4ECFB] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ImagePlus className="w-3 h-3" />
                        <span>{isAr ? 'رفع صورة' : 'Upload'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Topic Image Search Bar */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={imageSearchQuery}
                        onChange={(e) => setImageSearchQuery(e.target.value)}
                        onKeyDown={async (e) => {
                          if (e.key !== 'Enter') return;
                          e.preventDefault();
                          const q = imageSearchQuery.trim() || activeSlide.title;
                          if (!q) return;
                          setImageError(null);
                          setIsSearchingImages(true);
                          const imgs = await onSearchTopicImages(q);
                          setSearchedImages(imgs);
                          if (imgs.length === 0) {
                            setImageError(isAr ? 'لم يتم العثور على صور مطابقة. جرّب كلمات أوضح.' : 'No matching photos found. Try broader words.');
                          }
                          setIsSearchingImages(false);
                        }}
                        placeholder={
                          isAr
                            ? 'ابحث عن صورة توضيحية (مثال: طاقة شمسية، طبيب)...'
                            : 'Search topic photo (e.g., solar panels, data center)...'
                        }
                        className="flex-1 min-w-0 h-8 px-2.5 rounded-md border border-[#E6D9F5] bg-white text-[11.5px] text-[#220B34] focus:border-[#5A2D82] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isSearchingImages}
                        onClick={async () => {
                          const q = imageSearchQuery.trim() || activeSlide.title;
                          if (!q) return;
                          setImageError(null);
                          setIsSearchingImages(true);
                          const imgs = await onSearchTopicImages(q);
                          setSearchedImages(imgs);
                          if (imgs.length === 0) {
                            setImageError(
                              isAr
                                ? 'لم يتم العثور على صور مطابقة. جرّب كلمات أوضح.'
                                : 'No matching photos found. Try broader words.',
                            );
                          }
                          setIsSearchingImages(false);
                        }}
                        className="h-8 px-2.5 rounded-md fc-gradient-btn text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        <Search className="w-3 h-3" />
                        <span>{isSearchingImages ? (isAr ? 'بحث...' : '...') : isAr ? 'بحث' : 'Find'}</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={isSearchingImages}
                      onClick={async () => {
                        const q = activeSlide.title || presentation.title;
                        if (!q) return;
                        setImageSearchQuery(q);
                        setImageError(null);
                        setIsSearchingImages(true);
                        const imgs = await onSearchTopicImages(q);
                        setSearchedImages(imgs);
                        if (imgs.length > 0) {
                          updateActiveSlide({
                            imageUrl: imgs[0].url,
                            imageCaption: activeSlide.imageCaption || activeSlide.title,
                          });
                        } else {
                          setImageError(
                            isAr
                              ? 'لم يتم العثور على صورة تلقائية لهذا العنوان. اكتب كلمة أبسط في مربع البحث.'
                              : 'No auto-photo found for this title. Try typing a simpler keyword above.',
                          );
                        }
                        setIsSearchingImages(false);
                      }}
                      className="w-full h-7 px-2.5 rounded-md border border-[#E6D9F5] bg-white hover:bg-[#F4ECFB] text-[11px] font-semibold text-[#5A2D82] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>
                        {isAr ? 'اقتراح صورة تلقائية توضح عنوان الشريحة' : 'Auto-Find Photo Matching Slide Title'}
                      </span>
                    </button>
                  </div>

                  {imageError && <p className="text-[11px] text-[#5A2D82] font-medium">{imageError}</p>}

                  {searchedImages.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[10.5px] font-semibold text-[#5C4670]">
                        {isAr ? 'نتائج الصور التوضيحية (اضغط للاختيار):' : 'Matching Photos (click to apply):'}
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        {searchedImages.map((img) => (
                          <button
                            key={img.url}
                            type="button"
                            onClick={() =>
                              updateActiveSlide({
                                imageUrl: img.url,
                                imageCaption: activeSlide.imageCaption || activeSlide.title,
                              })
                            }
                            className={`p-1 rounded-lg border text-start cursor-pointer transition-colors ${
                              activeSlide.imageUrl === img.url
                                ? 'border-[#5A2D82] bg-[#F4ECFB]'
                                : 'border-[#E6D9F5] bg-white hover:border-[#B58AD1]'
                            }`}
                          >
                            <img
                              src={img.url}
                              alt={img.label}
                              referrerPolicy="no-referrer"
                              className="w-full h-16 object-cover rounded"
                            />
                            <p className="mt-1 text-[10px] font-medium text-[#35134F] truncate">{img.label}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    {STUDIO_VISUAL_GALLERY.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          updateActiveSlide({
                            imageUrl: item.url,
                            imageCaption: isAr ? item.labelAr : item.label,
                          })
                        }
                        className={`p-1.5 rounded-lg border text-start cursor-pointer ${
                          activeSlide.imageUrl === item.url
                            ? 'border-[#5A2D82] bg-[#F4ECFB]'
                            : 'border-[#E6D9F5] bg-white'
                        }`}
                      >
                        <img
                          src={item.url}
                          alt={item.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-12 object-cover rounded"
                        />
                        <p className="mt-1 text-[10px] font-semibold text-[#35134F] truncate">
                          {isAr ? item.labelAr : item.label}
                        </p>
                      </button>
                    ))}
                  </div>

                  {activeSlide.layout !== 'cover' && (
                    <input
                      type="text"
                      value={activeSlide.imageCaption ?? ''}
                      onChange={(e) => updateActiveSlide({ imageCaption: e.target.value })}
                      placeholder={isAr ? 'تعليق توضيحي أسفل الصورة' : 'Image caption'}
                      className="w-full h-8 px-2.5 rounded-md border border-[#E6D9F5] bg-white text-xs text-[#220B34]"
                    />
                  )}
                </div>
              )}

              {activeSlide.layout === 'two-column' && (
                <div className="space-y-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C4670] mb-1">Left / First Heading</label>
                    <input
                      type="text"
                      value={activeSlide.leftHeading ?? ''}
                      onChange={(e) => updateActiveSlide({ leftHeading: e.target.value })}
                      className="w-full h-8 px-3 rounded-lg border border-[#E6D9F5] text-xs text-[#35134F]"
                    />
                    <textarea
                      rows={3}
                      value={(activeSlide.leftPoints ?? []).join('\n')}
                      onChange={(e) =>
                        updateActiveSlide({
                          leftPoints: e.target.value.split('\n').filter((line) => line.trim().length > 0),
                        })
                      }
                      className="mt-1.5 w-full px-3 py-2 rounded-lg border border-[#E6D9F5] text-xs text-[#220B34]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C4670] mb-1">Right / Second Heading</label>
                    <input
                      type="text"
                      value={activeSlide.rightHeading ?? ''}
                      onChange={(e) => updateActiveSlide({ rightHeading: e.target.value })}
                      className="w-full h-8 px-3 rounded-lg border border-[#E6D9F5] text-xs text-[#35134F]"
                    />
                    <textarea
                      rows={3}
                      value={(activeSlide.rightPoints ?? []).join('\n')}
                      onChange={(e) =>
                        updateActiveSlide({
                          rightPoints: e.target.value.split('\n').filter((line) => line.trim().length > 0),
                        })
                      }
                      className="mt-1.5 w-full px-3 py-2 rounded-lg border border-[#E6D9F5] text-xs text-[#220B34]"
                    />
                  </div>
                </div>
              )}

              {activeSlide.layout === 'metrics' && (
                <div className="space-y-2.5 pt-1">
                  {(activeSlide.metrics ?? []).slice(0, 3).map((m, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-[#FBF9FE] border border-[#E6D9F5] space-y-1.5">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={m.value}
                          onChange={(e) => {
                            const next = [...(activeSlide.metrics ?? [])];
                            next[idx] = { ...next[idx], value: e.target.value };
                            updateActiveSlide({ metrics: next });
                          }}
                          className="h-8 px-2 rounded-md border border-[#E6D9F5] bg-white text-xs font-bold text-[#5A2D82] tabular-nums"
                        />
                        <input
                          type="text"
                          value={m.label}
                          onChange={(e) => {
                            const next = [...(activeSlide.metrics ?? [])];
                            next[idx] = { ...next[idx], label: e.target.value };
                            updateActiveSlide({ metrics: next });
                          }}
                          className="h-8 px-2 rounded-md border border-[#E6D9F5] bg-white text-xs font-semibold text-[#35134F]"
                        />
                      </div>
                      <input
                        type="text"
                        value={m.detail}
                        onChange={(e) => {
                          const next = [...(activeSlide.metrics ?? [])];
                          next[idx] = { ...next[idx], detail: e.target.value };
                          updateActiveSlide({ metrics: next });
                        }}
                        className="w-full h-8 px-2 rounded-md border border-[#E6D9F5] bg-white text-xs text-[#5C4670]"
                      />
                    </div>
                  ))}
                </div>
              )}

              {activeSlide.layout === 'timeline' && (
                <div className="space-y-2.5 pt-1">
                  {(activeSlide.steps ?? []).slice(0, 4).map((st, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-[#FBF9FE] border border-[#E6D9F5] space-y-1.5">
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={st.phase}
                          onChange={(e) => {
                            const next = [...(activeSlide.steps ?? [])];
                            next[idx] = { ...next[idx], phase: e.target.value };
                            updateActiveSlide({ steps: next });
                          }}
                          className="h-8 px-2 rounded-md border border-[#E6D9F5] bg-white text-xs font-semibold text-[#5A2D82]"
                        />
                        <input
                          type="text"
                          value={st.title}
                          onChange={(e) => {
                            const next = [...(activeSlide.steps ?? [])];
                            next[idx] = { ...next[idx], title: e.target.value };
                            updateActiveSlide({ steps: next });
                          }}
                          className="col-span-2 h-8 px-2 rounded-md border border-[#E6D9F5] bg-white text-xs font-bold text-[#35134F]"
                        />
                      </div>
                      <input
                        type="text"
                        value={st.description}
                        onChange={(e) => {
                          const next = [...(activeSlide.steps ?? [])];
                          next[idx] = { ...next[idx], description: e.target.value };
                          updateActiveSlide({ steps: next });
                        }}
                        className="w-full h-8 px-2 rounded-md border border-[#E6D9F5] bg-white text-xs text-[#5C4670]"
                      />
                    </div>
                  ))}
                </div>
              )}

              {activeSlide.layout === 'flowchart' && (
                <div className="space-y-2.5 pt-1">
                  {(activeSlide.flowNodes ?? []).slice(0, 4).map((node, idx) => (
                    <div key={node.id || idx} className="p-3 rounded-xl bg-[#FBF9FE] border border-[#E6D9F5] space-y-1.5">
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={node.role}
                          onChange={(e) => {
                            const next = [...(activeSlide.flowNodes ?? [])];
                            next[idx] = { ...next[idx], role: e.target.value };
                            updateActiveSlide({ flowNodes: next });
                          }}
                          placeholder="Stage"
                          className="h-8 px-2 rounded-md border border-[#E6D9F5] bg-white text-xs font-semibold text-[#5A2D82]"
                        />
                        <input
                          type="text"
                          value={node.label}
                          onChange={(e) => {
                            const next = [...(activeSlide.flowNodes ?? [])];
                            next[idx] = { ...next[idx], label: e.target.value };
                            updateActiveSlide({ flowNodes: next });
                          }}
                          placeholder="Node Title"
                          className="col-span-2 h-8 px-2 rounded-md border border-[#E6D9F5] bg-white text-xs font-bold text-[#35134F]"
                        />
                      </div>
                      <input
                        type="text"
                        value={node.detail}
                        onChange={(e) => {
                          const next = [...(activeSlide.flowNodes ?? [])];
                          next[idx] = { ...next[idx], detail: e.target.value };
                          updateActiveSlide({ flowNodes: next });
                        }}
                        placeholder="Node Description"
                        className="w-full h-8 px-2 rounded-md border border-[#E6D9F5] bg-white text-xs text-[#5C4670]"
                      />
                    </div>
                  ))}
                </div>
              )}

              {activeSlide.layout === 'chart' && (
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      aria-label="Chart visual type"
                      value={activeSlide.chartType ?? 'horizontal-bar'}
                      onChange={(e) => updateActiveSlide({ chartType: e.target.value as ChartVariant })}
                      className="h-8 px-2 rounded-md border border-[#E6D9F5] bg-white text-xs font-semibold text-[#5A2D82]"
                    >
                      <option value="horizontal-bar">Horizontal Bar</option>
                      <option value="bar">Vertical Bar</option>
                      <option value="donut">Donut Breakdown</option>
                    </select>
                    <input
                      type="text"
                      value={activeSlide.chartUnit ?? ''}
                      onChange={(e) => updateActiveSlide({ chartUnit: e.target.value })}
                      placeholder="Unit (e.g. %, $M)"
                      className="h-8 px-2.5 rounded-md border border-[#E6D9F5] bg-white text-xs text-[#220B34]"
                    />
                  </div>
                  {(activeSlide.chartData ?? []).slice(0, 6).map((item, idx) => (
                    <div key={idx} className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={item.label}
                        onChange={(e) => {
                          const next = [...(activeSlide.chartData ?? [])];
                          next[idx] = { ...next[idx], label: e.target.value };
                          updateActiveSlide({ chartData: next });
                        }}
                        className="col-span-2 h-8 px-2.5 rounded-md border border-[#E6D9F5] bg-white text-xs text-[#35134F]"
                      />
                      <input
                        type="number"
                        value={item.value}
                        onChange={(e) => {
                          const next = [...(activeSlide.chartData ?? [])];
                          next[idx] = { ...next[idx], value: Number(e.target.value) || 0 };
                          updateActiveSlide({ chartData: next });
                        }}
                        className="h-8 px-2.5 rounded-md border border-[#E6D9F5] bg-white text-xs font-mono font-bold text-[#5A2D82] tabular-nums"
                      />
                    </div>
                  ))}
                  <textarea
                    rows={2}
                    value={activeSlide.chartTakeaway ?? ''}
                    onChange={(e) => updateActiveSlide({ chartTakeaway: e.target.value })}
                    placeholder={isAr ? 'الخلاصة التحليلية للرسم البياني' : 'Analytical takeaway'}
                    className="w-full px-2.5 py-2 rounded-md border border-[#E6D9F5] bg-white text-xs text-[#220B34] resize-none"
                  />
                </div>
              )}

              {activeSlide.layout === 'infographic' && (
                <div className="space-y-2.5 pt-1">
                  {(activeSlide.infographicBlocks ?? []).slice(0, 4).map((blk, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-[#FBF9FE] border border-[#E6D9F5] space-y-1.5">
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={blk.badge}
                          onChange={(e) => {
                            const next = [...(activeSlide.infographicBlocks ?? [])];
                            next[idx] = { ...next[idx], badge: e.target.value };
                            updateActiveSlide({ infographicBlocks: next });
                          }}
                          className="h-8 px-2 rounded-md border border-[#E6D9F5] bg-white text-xs font-mono font-bold text-[#5A2D82]"
                        />
                        <input
                          type="text"
                          value={blk.highlight ?? ''}
                          onChange={(e) => {
                            const next = [...(activeSlide.infographicBlocks ?? [])];
                            next[idx] = { ...next[idx], highlight: e.target.value };
                            updateActiveSlide({ infographicBlocks: next });
                          }}
                          placeholder="Tag / Highlight"
                          className="col-span-2 h-8 px-2 rounded-md border border-[#E6D9F5] bg-white text-xs text-[#8151A8]"
                        />
                      </div>
                      <input
                        type="text"
                        value={blk.title}
                        onChange={(e) => {
                          const next = [...(activeSlide.infographicBlocks ?? [])];
                          next[idx] = { ...next[idx], title: e.target.value };
                          updateActiveSlide({ infographicBlocks: next });
                        }}
                        className="w-full h-8 px-2 rounded-md border border-[#E6D9F5] bg-white text-xs font-bold text-[#35134F]"
                      />
                      <input
                        type="text"
                        value={blk.description}
                        onChange={(e) => {
                          const next = [...(activeSlide.infographicBlocks ?? [])];
                          next[idx] = { ...next[idx], description: e.target.value };
                          updateActiveSlide({ infographicBlocks: next });
                        }}
                        className="w-full h-8 px-2 rounded-md border border-[#E6D9F5] bg-white text-xs text-[#5C4670]"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* AI Regenerate & Refine Slide Controls */}
          <div className="fc-gradient-card rounded-2xl border border-[#E6D9F5] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#35134F] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#5A2D82]" />
                <span>{isAr ? 'تطوير الشريحة بالذكاء الاصطناعي' : 'AI Slide Assistant'}</span>
              </h3>
              <button
                type="button"
                disabled={isRefining}
                onClick={handleRegenerateClick}
                className="h-8 px-3 rounded-lg border border-[#B58AD1] bg-white text-[11px] font-semibold text-[#5A2D82] hover:bg-[#F4ECFB] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55 whitespace-nowrap"
              >
                <RefreshCw className={`w-3 h-3 ${isRefining ? 'animate-spin' : ''}`} />
                <span>{copy.regenerateSlide}</span>
              </button>
            </div>

            {refineError && (
              <p className="text-xs text-[#35134F] bg-[#E6D9F5]/60 rounded-lg px-3 py-2">{refineError}</p>
            )}

            <form onSubmit={handleRefineSubmit} className="space-y-2.5">
              <textarea
                rows={2}
                maxLength={400}
                value={aiInstruction}
                onChange={(e) => setAiInstruction(e.target.value)}
                placeholder={
                  isAr
                    ? 'مثال: اجعل النقاط أكثر اختصاراً وحوّلها إلى مخطط تدفق منظم'
                    : 'e.g., Tighten bullets for board members or turn into a 4-stage flowchart'
                }
                className="w-full rounded-xl border border-[#E6D9F5] bg-white px-3 py-2 text-xs text-[#220B34] placeholder:text-[#B58AD1] focus:border-[#5A2D82] focus:outline-none resize-none"
              />
              <button
                type="submit"
                disabled={isRefining || !aiInstruction.trim()}
                className="w-full h-9 rounded-xl fc-gradient-btn text-white text-xs font-semibold cursor-pointer disabled:opacity-55"
              >
                {isRefining
                  ? isAr
                    ? 'جاري تحديث الشريحة...'
                    : 'Updating Slide...'
                  : copy.refineSlide}
              </button>
            </form>
          </div>
        </aside>
      </div>

      {/* Pre-Export Full Deck Verification Modal */}
      {exportPreviewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pre-export presentation preview"
          className="fixed inset-0 z-50 bg-[#220B34]/75 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
        >
          <div className="bg-white rounded-2xl border border-[#E6D9F5] w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden fc-shadow-elevated">
            <div className="px-6 py-4 fc-gradient-nav text-white flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold">
                  {isAr ? 'معاينة جميع الشرائح قبل التصدير' : 'Accurate Pre-Export Slide Preview'}
                </h2>
                <p className="text-xs text-[#E6D9F5]">
                  {presentation.title} · {presentation.slides.length} slides ·{' '}
                  {presentation.language === 'ar' ? 'Arabic RTL' : 'English LTR'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExportPreviewOpen(false)}
                className="h-8 w-8 rounded-lg bg-white/15 hover:bg-white/25 inline-flex items-center justify-center cursor-pointer"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 bg-[#FBF9FE] grid grid-cols-1 md:grid-cols-2 gap-5">
              {presentation.slides.map((s, idx) => (
                <div key={s.id} className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#5C4670] tabular-nums">
                    {String(idx + 1).padStart(2, '0')} · {s.layout} — {s.title}
                  </p>
                  <SlideCanvas
                    slide={s}
                    slideIndex={idx}
                    totalSlides={presentation.slides.length}
                    coverStyle={presentation.coverStyle}
                    language={presentation.language}
                    watermarkEnabled={presentation.watermarkEnabled}
                    presenter={presentation.presenter}
                    updatedAt={presentation.updatedAt}
                  />
                </div>
              ))}
            </div>

            <div className="px-6 py-4 bg-white border-t border-[#E6D9F5] flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#5C4670]">
                {isAr
                  ? 'التصدير ينتج ملفات PPTX قابلة للتعديل وملفات PDF متجهية أصلية.'
                  : 'Exports generate genuine editable PowerPoint (.pptx) and vector PDF (.pdf) documents.'}
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setExportPreviewOpen(false);
                    onExportPptx(presentation);
                  }}
                  className="h-9 px-4 rounded-lg border border-[#B58AD1] text-xs font-semibold text-[#5A2D82] hover:bg-[#F8F4FC] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>{copy.exportPptx}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportPreviewOpen(false);
                    onExportPdf(presentation);
                  }}
                  className="h-9 px-4 rounded-lg fc-gradient-btn text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{copy.exportPdf}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
