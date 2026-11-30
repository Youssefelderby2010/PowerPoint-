/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

import type { DeckLanguage } from '../types/presentation';

export const UI_COPY = {
  en: {
    navDashboard: 'Dashboard',
    navEditor: 'Slide Editor',
    navBrand: 'Brand Identity',
    navAbout: 'About & Legal',
    newPresentation: 'New Presentation',
    signOut: 'Sign Out',
    ownerRole: 'Owner',
    memberRole: 'Member',
    languageLabel: 'العربية',
    dashboardHeroTitle: 'Create a Branded FAST CODE Presentation',
    dashboardHeroSubtitle:
      'Generate structured presentations from brief topics or full PDF/DOCX/long documents. Every slide respects source facts, chooses visual layouts (diagrams, charts, infographics, timelines), and exports to genuine PPTX & PDF.',
    topicLabel: 'Presentation Topic or Long Source Document',
    topicPlaceholder:
      'Paste a full report, technical specification, or type an executive topic (Arabic or English)...',
    uploadDocument: 'Upload PDF / DOCX / TXT',
    uploadingDocument: 'Extracting Document...',
    audienceLabel: 'Target Audience',
    toneLabel: 'Editorial Tone',
    slideCountLabel: 'Slides',
    slideLanguageLabel: 'Slide Language',
    coverStyleLabel: 'Cover Style',
    blankDeck: 'Blank Deck',
    generatePresentation: 'Generate Presentation',
    draftingDeck: 'Generating Deck...',
    libraryTitle: 'Saved Presentations',
    librarySubtitle: 'Persisted securely in your FAST CODE workspace database.',
    searchPlaceholder: 'Search saved decks...',
    openEditor: 'Open Editor',
    exportPptx: 'Export PPTX',
    exportPdf: 'Export PDF',
    present: 'Present',
    undo: 'Undo',
    redo: 'Redo',
    regenerateSlide: 'Regenerate Slide',
    refineSlide: 'Refine Slide',
    slideWatermark: 'Slide Watermark',
    ownerOnlyBadge: 'Owner Governance',
  },
  ar: {
    navDashboard: 'لوحة التحكم',
    navEditor: 'محرر الشرائح',
    navBrand: 'الهوية البصرية',
    navAbout: 'عن التطبيق والملكية',
    newPresentation: 'عرض جديد',
    signOut: 'تسجيل الخروج',
    ownerRole: 'المالك',
    memberRole: 'عضو',
    languageLabel: 'English',
    dashboardHeroTitle: 'أنشئ عرضاً تقديمياً احترافياً بهوية FAST CODE',
    dashboardHeroSubtitle:
      'أنشئ عروضاً متكاملة من النصوص الطويلة أو ملفات PDF و DOCX مع الحفاظ الدقيق على الحقائق، وتنسيق تلقائي للمخططات والرسوم البيانية والإنفوجرافيك، وتصدير حقيقي إلى PowerPoint و PDF بدعم كامل للعربية.',
    topicLabel: 'موضوع العرض أو نص المستند الطويل',
    topicPlaceholder:
      'الصق مستنداً طويلاً أو تقريراً كاملاً أو اكتب موضوع العرض التقديمي بالعربية أو الإنجليزية...',
    uploadDocument: 'رفع ملف PDF / DOCX / TXT',
    uploadingDocument: 'جاري استخراج النص...',
    audienceLabel: 'الجمهور المستهدف',
    toneLabel: 'أسلوب العرض',
    slideCountLabel: 'عدد الشرائح',
    slideLanguageLabel: 'لغة الشرائح',
    coverStyleLabel: 'نمط الغلاف',
    blankDeck: 'عرض فارغ',
    generatePresentation: 'إنشاء العرض بالذكاء الاصطناعي',
    draftingDeck: 'جاري إنشاء العرض...',
    libraryTitle: 'العروض المحفوظة',
    librarySubtitle: 'محفوظة بشكل دائم وآمن في قاعدة بيانات FAST CODE الخاصة بحسابك.',
    searchPlaceholder: 'ابحث في العروض المحفوظة...',
    openEditor: 'فتح المحرر',
    exportPptx: 'تصدير PPTX',
    exportPdf: 'تصدير PDF',
    present: 'عرض ملء الشاشة',
    undo: 'تراجع',
    redo: 'إعادة',
    regenerateSlide: 'إعادة توليد الشريحة',
    refineSlide: 'تحسين الشريحة',
    slideWatermark: 'تذييل الملكية',
    ownerOnlyBadge: 'صلاحيات المالك فقط',
  },
} as const;

export function getCopy(lang: DeckLanguage) {
  return UI_COPY[lang];
}
