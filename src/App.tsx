/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Globe,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  Palette,
  Presentation as PresentationIcon,
  X,
} from 'lucide-react';
import {
  BRAND_CONFIG,
  type AppView,
  type AuthStatusResponse,
  type AuthUser,
  type CoverStyle,
  type DeckLanguage,
  type Presentation,
  type Slide,
  type WorkspaceSettings,
} from './types/presentation';
import { getCopy } from './i18n/translations';
import { exportPresentationToPptx } from './utils/exportPptx';
import { exportPresentationToPdf } from './utils/exportPdf';
import { FastCodeLogo } from './components/FastCodeLogo';
import { LoadingOverlay } from './components/LoadingOverlay';
import { LoginScreen } from './components/LoginScreen';
import { DashboardView } from './components/DashboardView';
import { EditorView } from './components/EditorView';
import { BrandSystemView } from './components/BrandSystemView';
import { AboutLegalView } from './components/AboutLegalView';
import { AppFooter } from './components/AppFooter';
import { SlideCanvas } from './components/SlideCanvas';

export default function App() {
  // Persistent server-verified Bearer token kept strictly in React memory (never localStorage)
  const [authLoading, setAuthLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse>({
    isClaimed: false,
    mode: 'first-run',
    ownerEmail: BRAND_CONFIG.email,
  });
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);

  // Bilingual UI Language (AR RTL default / instant EN LTR toggle)
  const [uiLang, setUiLang] = useState<DeckLanguage>('ar');
  const copy = getCopy(uiLang);

  // Workspace navigation & persisted SQLite data
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [presentations, setPresentations] = useState<Presentation[]>([]);
  const [activePresentationId, setActivePresentationId] = useState<string>('');
  const [settings, setSettings] = useState<WorkspaceSettings>({
    defaultWatermark: true,
    watermarkLocked: false,
  });

  // Operation states
  const [busyOverlay, setBusyOverlay] = useState<{ title: string; subtitle: string } | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [isRefining, setIsRefining] = useState(false);
  const [refineError, setRefineError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [toast, setToast] = useState<string | null>(null);
  const [presentingIndex, setPresentingIndex] = useState<number | null>(null);

  const saveTimerRef = useRef<number | null>(null);

  const activePresentation =
    presentations.find((p) => p.id === activePresentationId) ?? presentations[0];

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3400);
  }, []);

  const fetchAuthStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/auth/status');
      if (response.ok) {
        const data: AuthStatusResponse = await response.json();
        setAuthStatus(data);
      }
    } catch {
      // Keep default status
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAuthStatus();
  }, [fetchAuthStatus]);

  const loadWorkspaceData = useCallback(async (token: string) => {
    try {
      const [decksRes, settingsRes] = await Promise.all([
        fetch('/api/presentations', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/settings', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (decksRes.ok) {
        const data = await decksRes.json();
        const loaded: Presentation[] = Array.isArray(data.presentations) ? data.presentations : [];
        setPresentations(loaded);
        if (loaded[0]) {
          setActivePresentationId(loaded[0].id);
        }
      }
      if (settingsRes.ok) {
        const sData: WorkspaceSettings = await settingsRes.json();
        setSettings(sData);
      }
    } catch {
      // Ignore transient boot error
    }
  }, []);

  const handleLogout = useCallback(async () => {
    if (authToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // Proceed with client sign-out
      }
    }
    setAuthToken(null);
    setUser(null);
    setPresentations([]);
    setMobileMenuOpen(false);
    await fetchAuthStatus();
  }, [authToken, fetchAuthStatus]);

  // Keyboard navigation during fullscreen presentation mode
  useEffect(() => {
    if (presentingIndex === null || !activePresentation) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setPresentingIndex(null);
      } else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setPresentingIndex((prev) =>
          prev === null ? null : Math.min(activePresentation.slides.length - 1, prev + 1),
        );
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPresentingIndex((prev) => (prev === null ? null : Math.max(0, prev - 1)));
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [presentingIndex, activePresentation]);

  function handleAuthenticated(token: string, authedUser: AuthUser) {
    setAuthToken(token);
    setUser(authedUser);
    setActiveView('dashboard');
    loadWorkspaceData(token);
  }

  function handleOpenPresentation(id: string) {
    setActivePresentationId(id);
    setActiveView('editor');
    setRefineError(null);
    setMobileMenuOpen(false);
  }

  async function handleCreateBlank(coverStyle: CoverStyle, language: DeckLanguage) {
    if (!authToken) return;
    const isArDeck = language === 'ar';
    const payload = {
      title: isArDeck ? 'عرض تقديمي جديد — FAST CODE' : 'Untitled FAST CODE Presentation',
      subtitle: isArDeck
        ? 'عرض احترافي بالهوية البنفسجية الرسمية لـ FAST CODE.'
        : 'Prepared under the official FAST CODE purple brand identity.',
      category: isArDeck ? 'تنفيذي' : 'Executive',
      language,
      presenter: user?.role === 'owner' ? BRAND_CONFIG.developer : user?.name || BRAND_CONFIG.developer,
      coverStyle,
      watermarkEnabled: settings.defaultWatermark,
      slides: [
        {
          id: `slide-${Date.now()}-0`,
          layout: 'cover',
          kicker: isArDeck ? 'عرض تنفيذي' : 'Executive Briefing',
          title: isArDeck ? 'عرض تقديمي جديد — FAST CODE' : 'Untitled FAST CODE Presentation',
          subtitle: isArDeck
            ? 'عرض احترافي بالهوية البنفسجية الرسمية لـ FAST CODE.'
            : 'Prepared under the official FAST CODE purple brand identity.',
          bullets: [],
          speakerNotes: '',
        },
        {
          id: `slide-${Date.now()}-1`,
          layout: 'agenda',
          kicker: isArDeck ? 'المحاور الرئيسية' : 'Overview',
          title: isArDeck ? 'جدول الأعمال الاستراتيجي' : 'Strategic Agenda',
          subtitle: isArDeck ? 'الأهداف الرئيسية وخطة التنفيذ.' : 'Core objectives and milestones for this presentation.',
          bullets: isArDeck
            ? [
                'تحديد الأولويات الاستراتيجية ونطاق المشروع بوضوح',
                'مراجعة البنية الهندسية ومؤشرات الأداء الرئيسية',
                'الاتفاق على الخطوات القادمة والجدول الزمني',
              ]
            : [
                'Establish executive priorities and clear project scope',
                'Review technical architecture and delivery milestones',
                'Align on next steps and ownership governance',
              ],
          speakerNotes: '',
        },
        {
          id: `slide-${Date.now()}-2`,
          layout: 'closing',
          kicker: isArDeck ? 'الخطوات القادمة' : 'Next Steps',
          title: isArDeck ? 'شكراً لحسن المتابعة' : 'Thank You',
          subtitle: `${BRAND_CONFIG.developer} · ${BRAND_CONFIG.brandName}`,
          bullets: [`Email: ${BRAND_CONFIG.email}`, `Phone: ${BRAND_CONFIG.phone}`],
          speakerNotes: '',
        },
      ],
    };

    try {
      const res = await fetch('/api/presentations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        await handleLogout();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        const saved: Presentation = data.presentation;
        setPresentations((prev) => [saved, ...prev]);
        setActivePresentationId(saved.id);
        setActiveView('editor');
        showToast(uiLang === 'ar' ? 'تم إنشاء العرض وحفظه.' : 'New FAST CODE presentation created and saved.');
      }
    } catch {
      showToast('Failed to create presentation.');
    }
  }

  async function parseJsonSafe(res: Response): Promise<Record<string, unknown> | null> {
    try {
      const raw = await res.text();
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }

  async function prepareUploadBlob(file: File): Promise<{ blob: Blob; fileName: string }> {
    // Downscale large camera photos client-side for fast mobile upload & OCR
    if (file.type.startsWith('image/') && file.size > 1.5 * 1024 * 1024) {
      try {
        const bitmap = await createImageBitmap(file);
        const maxDim = 1800;
        const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          bitmap.close();
          const compressed = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.84),
          );
          if (compressed && compressed.size < file.size) {
            const base = file.name.replace(/\.[^.]+$/, '') || 'document';
            return { blob: compressed, fileName: `${base}.jpg` };
          }
        } else {
          bitmap.close();
        }
      } catch {
        // Fall through to eager ArrayBuffer copy
      }
    }

    // Eagerly read bytes into memory so Android WebView content URIs never drop mid-upload
    const bytes = await file.arrayBuffer();
    return {
      blob: new Blob([bytes], { type: file.type || 'application/octet-stream' }),
      fileName: file.name || 'document',
    };
  }

  async function handleUploadDocument(file: File) {
    if (!authToken) return null;
    const isAr = uiLang === 'ar';
    const maxBytes = 20 * 1024 * 1024;
    if (file.size > maxBytes) {
      setGenerationError(
        isAr
          ? 'حجم الملف أكبر من الحد الأقصى المسموح به (20 ميجابايت). يرجى ضغط الملف أو تقسيمه ثم إعادة المحاولة.'
          : 'File exceeds the 20 MB maximum upload limit. Please compress or split the document and retry.',
      );
      return null;
    }

    setGenerationError(null);
    setIsUploadingDoc(true);
    setBusyOverlay({
      title: isAr ? 'جاري رفع وقراءة المستند' : 'Uploading & Reading Document',
      subtitle: isAr
        ? 'يتم تحليل ملف PDF / DOCX واستخراج المحتوى النصي بدقة...'
        : 'Uploading your file and extracting structured document text...',
    });

    try {
      const prepared = await prepareUploadBlob(file);
      const formData = new FormData();
      formData.append('file', prepared.blob, prepared.fileName);

      const res = await fetch('/api/documents/extract', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: formData,
      });

      if (res.status === 401) {
        await handleLogout();
        return null;
      }

      const data = await parseJsonSafe(res);

      // Handle non-blocking OCR job (HTTP 202) for scanned PDFs and images
      if (res.status === 202 && typeof data?.jobId === 'string') {
        const jobId = data.jobId;
        const pageCount = typeof data.pageCount === 'number' ? data.pageCount : undefined;
        setBusyOverlay({
          title: isAr ? 'جاري قراءة المستند المصوّر بالذكاء الاصطناعي' : 'Running AI OCR on Scanned Document',
          subtitle: isAr
            ? pageCount && pageCount > 15
              ? `تم اكتشاف ملف مصوّر (${pageCount} صفحة). يتم قراءة أول 15 صفحة بذكاء اصطناعي...`
              : 'تم اكتشاف مستند مصوّر (Scanned). جاري استخراج النص العربي والإنجليزي بدقة...'
            : 'Scanned document detected. Extracting text accurately via server AI OCR...',
        });

        const deadline = Date.now() + 95_000;
        let transientErrors = 0;

        while (Date.now() < deadline) {
          await new Promise((resolve) => window.setTimeout(resolve, 1400));
          try {
            const pollRes = await fetch(`/api/documents/jobs/${encodeURIComponent(jobId)}`, {
              headers: { Authorization: `Bearer ${authToken}` },
            });
            if (pollRes.status === 401) {
              await handleLogout();
              return null;
            }
            const pollData = await parseJsonSafe(pollRes);
            if (!pollRes.ok) {
              setGenerationError(
                typeof pollData?.error === 'string'
                  ? pollData.error
                  : isAr
                    ? 'تعذر استكمال قراءة المستند المصوّر. يرجى إعادة رفع الملف.'
                    : 'Could not complete scanned document OCR. Please re-upload.',
              );
              return null;
            }
            transientErrors = 0;
            if (pollData?.status === 'done' && pollData.result && typeof pollData.result === 'object') {
              const extracted = pollData.result as {
                fileName: string;
                fileType: string;
                text: string;
                wordCount: number;
                pageCount?: number;
                detectedLanguage: DeckLanguage;
                truncated: boolean;
                usedOcr?: boolean;
              };
              showToast(
                isAr
                  ? `تم استخراج ${extracted.wordCount.toLocaleString()} كلمة من ${extracted.fileName} (قراءة ذكية OCR).`
                  : `Extracted ${extracted.wordCount.toLocaleString()} words from ${extracted.fileName} via AI OCR.`,
              );
              return extracted;
            }
            if (pollData?.status === 'error') {
              setGenerationError(
                typeof pollData.error === 'string'
                  ? pollData.error
                  : isAr
                    ? 'تعذر استخراج نص مقروء من هذا الملف المصوّر.'
                    : 'Could not extract readable text from this scanned file.',
              );
              return null;
            }
          } catch {
            transientErrors += 1;
            if (transientErrors >= 4) {
              setGenerationError(
                isAr
                  ? 'انقطع الاتصال بالخادم أثناء قراءة الملف المصوّر. تحقق من الإنترنت وأعد المحاولة.'
                  : 'Connection interrupted while waiting for OCR. Please check your network and retry.',
              );
              return null;
            }
          }
        }

        setGenerationError(
          isAr
            ? 'استغرقت قراءة الملف المصوّر وقتاً أطول من المتوقع. يرجى تقليل حجم الملف أو عدد الصفحات والمحاولة مجدداً.'
            : 'OCR took longer than expected. Please try a smaller file or fewer pages.',
        );
        return null;
      }

      if (!res.ok) {
        if (res.status === 413) {
          setGenerationError(
            isAr
              ? 'حجم الملف كبير جداً للرفع عبر الشبكة. يرجى ضغط ملف PDF أو اختيار ملف أصغر من 10 ميجابايت.'
              : 'The uploaded file is too large for the network proxy. Please compress the PDF and retry.',
          );
          return null;
        }
        if (res.status === 502 || res.status === 504) {
          setGenerationError(
            isAr
              ? 'استغرق الخادم وقتاً أطول من المتوقع أثناء معالجة الملف. يرجى إعادة المحاولة.'
              : 'The server timed out while processing the file. Please retry.',
          );
          return null;
        }
        setGenerationError(
          typeof data?.error === 'string'
            ? data.error
            : isAr
              ? 'تعذر استخراج النص من الملف المرفوع.'
              : 'Could not extract text from uploaded file.',
        );
        return null;
      }

      if (!data || typeof data.text !== 'string') {
        setGenerationError(
          isAr
            ? 'استجابة غير متوقعة من الخادم أثناء قراءة الملف. يرجى إعادة المحاولة.'
            : 'Unexpected response from server while reading document.',
        );
        return null;
      }

      const extracted = data as unknown as {
        fileName: string;
        fileType: string;
        text: string;
        wordCount: number;
        pageCount?: number;
        detectedLanguage: DeckLanguage;
        truncated: boolean;
        usedOcr?: boolean;
      };

      showToast(
        isAr
          ? `تم استخراج ${extracted.wordCount.toLocaleString()} كلمة من ${extracted.fileName}.`
          : `Extracted ${extracted.wordCount.toLocaleString()} words from ${extracted.fileName}.`,
      );
      return extracted;
    } catch {
      setGenerationError(
        isAr
          ? 'تعذر الاتصال بالخادم أثناء رفع الملف. تحقق من اتصال الإنترنت أو جرّب ملفاً أصغر حجماً ثم أعد المحاولة.'
          : 'Unable to reach the server while uploading document. Please check your connection or try a smaller file.',
      );
      return null;
    } finally {
      setIsUploadingDoc(false);
      setBusyOverlay(null);
    }
  }

  async function handleGeneratePresentation(params: {
    topic: string;
    sourceText?: string;
    audience: string;
    tone: string;
    slideCount: number;
    coverStyle: CoverStyle;
    language: DeckLanguage | 'auto';
  }) {
    if (!authToken) return;
    const isAr = uiLang === 'ar';
    setGenerationError(null);
    setIsGenerating(true);
    setBusyOverlay({
      title: isAr ? 'جاري إنشاء العرض التقديمي بـ FAST CODE' : 'Generating FAST CODE Presentation',
      subtitle: isAr
        ? 'تحليل المحتوى وتصميم المخططات والرسوم البيانية بالهوية البنفسجية الرسمية...'
        : 'Analyzing source content, selecting diagrams & charts, and applying official purple branding.',
    });

    try {
      const response = await fetch('/api/presentations/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(params),
      });

      if (response.status === 401) {
        await handleLogout();
        return;
      }
      const data = await parseJsonSafe(response);
      if (!response.ok) {
        setGenerationError(
          typeof data?.error === 'string'
            ? data.error
            : isAr
              ? 'تعذر إنشاء العرض التقديمي حالياً. يرجى إعادة المحاولة.'
              : 'Presentation generation failed.',
        );
        return;
      }

      const saved = data?.presentation as Presentation | undefined;
      if (!saved) {
        setGenerationError(isAr ? 'استجابة غير مكتملة من الخادم.' : 'Incomplete server response.');
        return;
      }
      setPresentations((prev) => [saved, ...prev]);
      setActivePresentationId(saved.id);
      setActiveView('editor');
      showToast(
        isAr
          ? `تم إنشاء وحفظ "${saved.title}" (${saved.slides.length} شرائح).`
          : `Generated & saved "${saved.title}" (${saved.slides.length} slides).`,
      );
    } catch {
      setGenerationError(
        isAr
          ? 'انقطع الاتصال بالخادم أثناء إنشاء العرض التقديمي. يرجى إعادة المحاولة.'
          : 'Network interruption while contacting the FAST CODE backend. Please retry.',
      );
    } finally {
      setIsGenerating(false);
      setBusyOverlay(null);
    }
  }

  async function handleRefineSlide(
    slide: Slide,
    instruction: string,
    mode: 'refine' | 'regenerate',
  ): Promise<Slide | null> {
    if (!authToken || !activePresentation) return null;
    const isAr = uiLang === 'ar';
    setRefineError(null);
    setIsRefining(true);
    try {
      const response = await fetch('/api/presentations/refine-slide', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          mode,
          presentationTitle: activePresentation.title,
          language: activePresentation.language,
          slide,
          instruction,
        }),
      });
      if (response.status === 401) {
        await handleLogout();
        return null;
      }
      const data = await parseJsonSafe(response);
      if (!response.ok) {
        setRefineError(
          typeof data?.error === 'string'
            ? data.error
            : isAr
              ? 'فشل تحديث الشريحة. يرجى المحاولة مرة أخرى.'
              : 'Slide update failed.',
        );
        return null;
      }
      showToast(
        mode === 'regenerate'
          ? isAr
            ? 'تمت إعادة توليد الشريحة بتصميم تنفيذي جديد.'
            : 'Slide regenerated with fresh executive structure.'
          : isAr
            ? 'تم تحسين الشريحة بنجاح.'
            : 'Slide refined.',
      );
      return (data?.slide as Slide) ?? null;
    } catch {
      setRefineError(
        isAr ? 'تعذر الاتصال بخادم الذكاء الاصطناعي حالياً.' : 'Unable to reach backend AI endpoint.',
      );
      return null;
    } finally {
      setIsRefining(false);
    }
  }

  async function handleSearchTopicImages(query: string): Promise<Array<{ url: string; label: string }>> {
    if (!authToken) return [];
    try {
      const response = await fetch('/api/images/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ query }),
      });
      if (response.status === 401) {
        await handleLogout();
        return [];
      }
      const data = await parseJsonSafe(response);
      if (!response.ok || !Array.isArray(data?.images)) {
        return [];
      }
      return data.images as Array<{ url: string; label: string }>;
    } catch {
      return [];
    }
  }

  // Optimistic local state + debounced persistent save to SQLite
  function handleUpdatePresentation(updated: Presentation) {
    setPresentations((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    if (!authToken) return;

    setSaveStatus('saving');
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/presentations/${encodeURIComponent(updated.id)}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(updated),
        });
        if (res.status === 401) {
          await handleLogout();
          return;
        }
        setSaveStatus(res.ok ? 'saved' : 'error');
      } catch {
        setSaveStatus('error');
      }
    }, 450);
  }

  async function handleDuplicatePresentation(id: string) {
    if (!authToken) return;
    try {
      const res = await fetch(`/api/presentations/${encodeURIComponent(id)}/duplicate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setPresentations((prev) => [data.presentation, ...prev]);
        showToast('Presentation duplicated and saved.');
      }
    } catch {
      showToast('Unable to duplicate presentation.');
    }
  }

  async function handleDeletePresentation(id: string) {
    if (!authToken || presentations.length <= 1) return;
    try {
      const res = await fetch(`/api/presentations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const remaining = presentations.filter((p) => p.id !== id);
        setPresentations(remaining);
        if (activePresentationId === id && remaining[0]) {
          setActivePresentationId(remaining[0].id);
        }
        showToast('Presentation deleted.');
      }
    } catch {
      showToast('Unable to delete presentation.');
    }
  }

  async function handleUpdateOwnerSettings(patch: Partial<WorkspaceSettings>) {
    if (!authToken || user?.role !== 'owner') return;
    try {
      const res = await fetch('/api/owner/settings', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const updated: WorkspaceSettings = await res.json();
        setSettings(updated);
        showToast('Owner brand governance settings saved.');
      }
    } catch {
      showToast('Failed to update owner settings.');
    }
  }

  async function handleApplyWatermarkToAll(enabled: boolean) {
    if (!authToken || user?.role !== 'owner') return;
    try {
      const res = await fetch('/api/owner/apply-watermark-all', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ enabled }),
      });
      if (res.ok) {
        const data = await res.json();
        setSettings(data.settings);
        setPresentations((prev) => prev.map((p) => ({ ...p, watermarkEnabled: enabled })));
      }
    } catch {
      showToast('Failed to update global watermark policy.');
    }
  }

  async function handleExportPptx(deck: Presentation) {
    if (!authToken) return;
    setBusyOverlay({
      title: uiLang === 'ar' ? 'جاري تصدير ملف PowerPoint (.pptx)' : 'Exporting Editable PowerPoint (.pptx)',
      subtitle:
        uiLang === 'ar'
          ? 'تجهيز الشرائح والمخططات والنصوص العربية والألوان الرسمية...'
          : 'Compiling native editable 16:9 FAST CODE slides, diagrams, charts, and speaker notes.',
    });
    try {
      await exportPresentationToPptx(deck, authToken);
      showToast(`Exported "${deck.title}" to genuine PowerPoint (.pptx).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PowerPoint export failed.');
    } finally {
      setBusyOverlay(null);
    }
  }

  async function handleExportPdf(deck: Presentation) {
    if (!authToken) return;
    setBusyOverlay({
      title: uiLang === 'ar' ? 'جاري تصدير ملف PDF متجهي احترافي' : 'Exporting Vector PDF (.pdf)',
      subtitle:
        uiLang === 'ar'
          ? 'تضمين الخطوط العربية والإنجليزية وتنسيق الشرائح بدقة عالية...'
          : 'Rendering 16:9 vector FAST CODE slides with embedded Arabic & English typography.',
    });
    try {
      await exportPresentationToPdf(deck, authToken);
      showToast(`Exported "${deck.title}" to high-quality PDF (.pdf).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setBusyOverlay(null);
    }
  }

  if (authLoading) {
    return (
      <LoadingOverlay
        title="Initializing FAST CODE Studio"
        subtitle="Verifying persistent SQLite database and official brand standards."
      />
    );
  }

  if (!authToken || !user) {
    return (
      <LoginScreen
        authStatus={authStatus}
        uiLang={uiLang}
        onToggleUiLang={() => setUiLang((prev) => (prev === 'en' ? 'ar' : 'en'))}
        onAuthenticated={handleAuthenticated}
        onOwnerAlreadyClaimed={() => {
          setAuthStatus((prev) => ({ ...prev, isClaimed: true, mode: 'claimed' }));
          fetchAuthStatus();
        }}
      />
    );
  }

  const navItems: { id: AppView; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: copy.navDashboard, icon: LayoutDashboard },
    { id: 'editor', label: copy.navEditor, icon: PresentationIcon },
    { id: 'brand', label: copy.navBrand, icon: Palette },
    { id: 'about', label: copy.navAbout, icon: Info },
  ];

  return (
    <div
      dir={uiLang === 'ar' ? 'rtl' : 'ltr'}
      className="min-h-screen flex flex-col lg:flex-row bg-[#FBF9FE] text-[#220B34]"
    >
      {busyOverlay && <LoadingOverlay title={busyOverlay.title} subtitle={busyOverlay.subtitle} />}

      {/* Desktop Sidebar — Deep Purple to Primary Purple Gradient */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 fc-gradient-nav text-white justify-between sticky top-0 h-screen border-e border-[#5A2D82]">
        <div className="p-6 space-y-8">
          <button
            type="button"
            onClick={() => setActiveView('dashboard')}
            className="text-start cursor-pointer focus-visible:outline-white rounded-lg"
            aria-label="FAST CODE Home"
          >
            <FastCodeLogo variant="light" size="md" />
          </button>

          <nav aria-label="Primary workspace navigation" className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`w-full h-11 px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-white/16 text-white font-semibold border border-[#B58AD1]/35'
                      : 'text-[#E6D9F5] hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0 text-[#E6D9F5]" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-5 border-t border-white/15 space-y-3.5">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-white truncate">{user.name}</p>
            <p className="text-[11px] text-[#E6D9F5]/80 truncate">
              {user.email} · {user.role === 'owner' ? copy.ownerRole : copy.memberRole}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setUiLang((prev) => (prev === 'en' ? 'ar' : 'en'))}
              className="h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{copy.languageLabel}</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{copy.signOut}</span>
            </button>
          </div>
          <p className="text-[10px] text-[#B58AD1] leading-relaxed">{BRAND_CONFIG.copyrightLine1}</p>
        </div>
      </aside>

      {/* Mobile Compact Header (<= 56px) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 fc-gradient-nav text-white flex items-center justify-between gap-3 border-b border-[#5A2D82]">
        <button
          type="button"
          onClick={() => {
            setActiveView('dashboard');
            setMobileMenuOpen(false);
          }}
          className="cursor-pointer"
          aria-label="FAST CODE Home"
        >
          <FastCodeLogo variant="light" size="sm" />
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setUiLang((prev) => (prev === 'en' ? 'ar' : 'en'))}
            className="h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{copy.languageLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="h-10 w-10 rounded-lg bg-white/10 hover:bg-white/20 inline-flex items-center justify-center cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-x-0 top-14 z-30 fc-gradient-nav text-white border-b border-[#8151A8]/40 px-4 py-4 space-y-2 fc-shadow-elevated">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full h-11 px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium cursor-pointer ${
                  isActive ? 'bg-white/18 text-white font-semibold' : 'text-[#E6D9F5] hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <div className="pt-3 mt-2 border-t border-white/15 flex items-center justify-between gap-3">
            <span className="text-xs text-[#E6D9F5] truncate">
              {user.email} ({user.role})
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="h-9 px-3 rounded-lg bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{copy.signOut}</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Content + Consistent Footer */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="hidden lg:flex items-center justify-between gap-8 h-16 px-8 bg-white border-b border-[#E6D9F5] shrink-0">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="font-bold text-[#35134F] whitespace-nowrap">FAST CODE</span>
            <span aria-hidden="true" className="text-[#B58AD1]">
              /
            </span>
            <span className="font-medium text-[#5C4670] truncate">
              {activeView === 'dashboard'
                ? copy.navDashboard
                : activeView === 'editor'
                  ? `${copy.navEditor} · ${activePresentation?.title ?? ''}`
                  : activeView === 'brand'
                    ? copy.navBrand
                    : copy.navAbout}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleCreateBlank('royal-dark', uiLang)}
              className="h-9 px-4 rounded-lg fc-gradient-btn text-white text-xs font-semibold fc-shadow-soft cursor-pointer whitespace-nowrap shrink-0"
            >
              {copy.newPresentation}
            </button>
          </div>
        </header>

        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-40 rounded-xl fc-gradient-nav text-white border border-[#B58AD1]/40 px-4 py-3 text-xs sm:text-sm font-medium fc-shadow-elevated"
          >
            {toast}
          </div>
        )}

        <main className="flex-1">
          {activeView === 'dashboard' && (
            <DashboardView
              user={user}
              uiLang={uiLang}
              presentations={presentations}
              settings={settings}
              onToggleDefaultWatermark={(enabled) => handleUpdateOwnerSettings({ defaultWatermark: enabled })}
              onOpenPresentation={handleOpenPresentation}
              onCreateBlank={handleCreateBlank}
              onUploadDocument={handleUploadDocument}
              onGeneratePresentation={handleGeneratePresentation}
              onDuplicatePresentation={handleDuplicatePresentation}
              onDeletePresentation={handleDeletePresentation}
              onExportPptx={handleExportPptx}
              onExportPdf={handleExportPdf}
              isGenerating={isGenerating}
              isUploadingDoc={isUploadingDoc}
              generationError={generationError}
            />
          )}

          {activeView === 'editor' && activePresentation && (
            <EditorView
              user={user}
              uiLang={uiLang}
              settings={settings}
              presentation={activePresentation}
              onUpdatePresentation={handleUpdatePresentation}
              onBackToDashboard={() => setActiveView('dashboard')}
              onExportPptx={handleExportPptx}
              onExportPdf={handleExportPdf}
              onStartPresent={(idx) => setPresentingIndex(idx)}
              onRefineSlide={handleRefineSlide}
              onSearchTopicImages={handleSearchTopicImages}
              isRefining={isRefining}
              refineError={refineError}
              saveStatus={saveStatus}
            />
          )}

          {activeView === 'editor' && !activePresentation && (
            <div className="max-w-xl mx-auto px-6 py-20 text-center space-y-4">
              <h2 className="text-2xl font-bold text-[#35134F]">
                {uiLang === 'ar' ? 'لا يوجد عرض مفتوح حالياً' : 'No presentation open yet'}
              </h2>
              <p className="text-sm text-[#5C4670]">
                {uiLang === 'ar'
                  ? 'أنشئ عرضاً جديداً فارغاً أو عد إلى لوحة التحكم لتوليد عرض بالذكاء الاصطناعي.'
                  : 'Create a new blank presentation or return to the dashboard to generate one with AI.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleCreateBlank('royal-dark', uiLang)}
                  className="h-10 px-5 rounded-xl fc-gradient-btn text-white text-sm font-semibold cursor-pointer"
                >
                  {copy.newPresentation}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('dashboard')}
                  className="h-10 px-5 rounded-xl border border-[#E6D9F5] bg-white text-sm font-semibold text-[#5A2D82] hover:bg-[#F6EEFC] cursor-pointer"
                >
                  {copy.navDashboard}
                </button>
              </div>
            </div>
          )}

          {activeView === 'brand' && (
            <BrandSystemView
              user={user}
              authToken={authToken}
              uiLang={uiLang}
              settings={settings}
              onUpdateOwnerSettings={handleUpdateOwnerSettings}
              onApplyWatermarkToAll={handleApplyWatermarkToAll}
              onPasswordChanged={(newToken, expiresAt) => {
                setAuthToken(newToken);
                setUser((prev) => (prev ? { ...prev, sessionExpiresAt: expiresAt } : prev));
              }}
            />
          )}

          {activeView === 'about' && <AboutLegalView />}
        </main>

        <AppFooter onOpenAbout={() => setActiveView('about')} />
      </div>

      {/* Fullscreen Slideshow Mode */}
      {presentingIndex !== null && activePresentation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Presenting ${activePresentation.title}`}
          className="fixed inset-0 z-50 bg-[#1B092A] flex flex-col justify-between p-4 sm:p-8"
        >
          <div className="flex items-center justify-between text-white">
            <FastCodeLogo variant="light" size="sm" />
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono tabular-nums text-[#E6D9F5]">
                Slide {presentingIndex + 1} / {activePresentation.slides.length}
              </span>
              <button
                type="button"
                onClick={() => setPresentingIndex(null)}
                className="h-9 px-3.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Exit</span>
              </button>
            </div>
          </div>

          <div className="flex-1 flex items-center justify-center my-4 min-h-0">
            <div className="w-full max-w-6xl">
              <SlideCanvas
                slide={activePresentation.slides[presentingIndex]}
                slideIndex={presentingIndex}
                totalSlides={activePresentation.slides.length}
                coverStyle={activePresentation.coverStyle}
                language={activePresentation.language}
                watermarkEnabled={activePresentation.watermarkEnabled}
                presenter={activePresentation.presenter}
                updatedAt={activePresentation.updatedAt}
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-white">
            <span className="text-xs text-[#B58AD1] hidden sm:inline">{BRAND_CONFIG.fullCopyright}</span>
            <div className="flex items-center gap-2 mx-auto sm:mx-0">
              <button
                type="button"
                disabled={presentingIndex === 0}
                onClick={() => setPresentingIndex((p) => (p === null ? null : Math.max(0, p - 1)))}
                className="h-10 px-4 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={presentingIndex === activePresentation.slides.length - 1}
                onClick={() =>
                  setPresentingIndex((p) =>
                    p === null ? null : Math.min(activePresentation.slides.length - 1, p + 1),
                  )
                }
                className="h-10 px-4 rounded-lg fc-gradient-btn disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
