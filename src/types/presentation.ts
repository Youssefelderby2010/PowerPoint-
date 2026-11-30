/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

export type SlideLayout =
  | 'cover'
  | 'agenda'
  | 'two-column'
  | 'metrics'
  | 'timeline'
  | 'flowchart'
  | 'chart'
  | 'infographic'
  | 'visual-split'
  | 'closing';

export type CoverStyle = 'royal-dark' | 'light-editorial';
export type DeckLanguage = 'en' | 'ar';
export type SlideAccentTone = 'primary' | 'deep' | 'medium' | 'lavender';
export type ChartVariant = 'bar' | 'horizontal-bar' | 'donut';

export interface SlideMetric {
  value: string;
  label: string;
  detail: string;
  iconQuery?: string;
  iconUrl?: string;
}

export interface SlideStep {
  phase: string;
  title: string;
  description: string;
}

export interface FlowchartNode {
  id: string;
  label: string;
  role: string;
  detail: string;
  iconQuery?: string;
  iconUrl?: string;
}

export interface ChartDatum {
  label: string;
  value: number;
  unit?: string;
}

export interface InfographicBlock {
  badge: string;
  title: string;
  description: string;
  highlight?: string;
  iconQuery?: string;
  iconUrl?: string;
}

export interface Slide {
  id: string;
  layout: SlideLayout;
  kicker: string;
  title: string;
  subtitle: string;
  accentTone?: SlideAccentTone;
  bullets: string[];
  leftHeading?: string;
  leftPoints?: string[];
  rightHeading?: string;
  rightPoints?: string[];
  metrics?: SlideMetric[];
  steps?: SlideStep[];
  flowNodes?: FlowchartNode[];
  chartType?: ChartVariant;
  chartUnit?: string;
  chartData?: ChartDatum[];
  chartTakeaway?: string;
  infographicBlocks?: InfographicBlock[];
  imageUrl?: string;
  imageCaption?: string;
  imageQuery?: string;
  speakerNotes: string;
}

export interface Presentation {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  language: DeckLanguage;
  updatedAt: string;
  presenter: string;
  coverStyle: CoverStyle;
  watermarkEnabled: boolean;
  slides: Slide[];
}

export type UserRole = 'owner' | 'member';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  sessionExpiresAt?: number;
}

export interface AuthStatusResponse {
  isClaimed: boolean;
  mode: 'env' | 'claimed' | 'first-run';
  ownerEmail: string;
}

export interface WorkspaceSettings {
  defaultWatermark: boolean;
  watermarkLocked: boolean;
}

export interface OwnerUserSummary {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
  deckCount: number;
}

export type AppView = 'dashboard' | 'editor' | 'brand' | 'about';

export const BRAND_CONFIG = {
  brandName: 'FAST CODE',
  developer: 'Engineering Yousef Eldeby',
  email: 'yelderby@gmail.com',
  phone: '01029988927',
  copyrightLine1: '© 2026 FAST CODE. All Rights Reserved.',
  copyrightLine2: 'Owned and Developed by Engineering Yousef Eldeby.',
  fullCopyright: '© 2026 FAST CODE. All Rights Reserved. Owned and Developed by Engineering Yousef Eldeby.',
  slideFooterText: '© 2026 FAST CODE · Engineering Yousef Eldeby',
  slideFooterTextAr: '© 2026 FAST CODE · جميع الحقوق محفوظة — Engineering Yousef Eldeby',
  palette: [
    { name: 'Deep Purple', hex: '#35134F', role: 'Primary navigation, dark executive covers, deep shadows' },
    { name: 'Primary Purple', hex: '#5A2D82', role: 'Headers, primary button start, executive display accents' },
    { name: 'Medium Purple', hex: '#8151A8', role: 'Interactive hover states, primary button end, focus rings' },
    { name: 'Light Purple', hex: '#B58AD1', role: 'Subtle highlights, secondary borders, dark-surface labels' },
    { name: 'Lavender', hex: '#E6D9F5', role: 'Card gradients, soft background surfaces, hairline dividers' },
    { name: 'Pure White', hex: '#FFFFFF', role: 'Primary workspace canvas, clean slide bodies, crisp contrast' },
  ] as const,
} as const;

export const STUDIO_VISUAL_GALLERY = [
  {
    id: 'royal-architecture',
    label: 'Royal Purple Silk Geometry',
    labelAr: 'هندسة أرجوانية ملكية داكنة',
    url: '/src/assets/images/fastcode_hero_backdrop_1796052567755.jpg',
  },
  {
    id: 'lavender-prism',
    label: 'Frosted Lavender Glass Planes',
    labelAr: 'ألواح زجاجية لافندر احترافية',
    url: '/src/assets/images/fastcode_cover_accent_1796052569168.jpg',
  },
] as const;

export function detectArabicText(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

export interface ThirdPartyLibrary {
  name: string;
  purpose: string;
  license: string;
  ownershipNote: string;
}

export const THIRD_PARTY_LIBRARIES: ThirdPartyLibrary[] = [
  {
    name: 'React & React DOM',
    purpose: 'Component rendering and interactive user interface architecture',
    license: 'MIT License',
    ownershipNote: 'Owned by Meta Platforms, Inc. and contributors',
  },
  {
    name: 'Vite',
    purpose: 'Frontend module bundling and local development tooling',
    license: 'MIT License',
    ownershipNote: 'Owned by Evan You and Vite contributors',
  },
  {
    name: 'Tailwind CSS',
    purpose: 'Utility-first visual design token and layout styling system',
    license: 'MIT License',
    ownershipNote: 'Owned by Tailwind Labs, Inc.',
  },
  {
    name: 'Express & Multer',
    purpose: 'Backend HTTP server, secure API routes, and document upload handling',
    license: 'MIT License',
    ownershipNote: 'Owned by OpenJS Foundation and Express contributors',
  },
  {
    name: '@google/genai',
    purpose: 'Server-side client SDK for external generative AI presentation drafting',
    license: 'Apache-2.0 License',
    ownershipNote: 'Owned by Google LLC; external AI models remain property of their providers',
  },
  {
    name: 'PptxGenJS',
    purpose: 'Native editable PowerPoint (.pptx) presentation document generation',
    license: 'MIT License',
    ownershipNote: 'Owned by Brent Ely and PptxGenJS contributors',
  },
  {
    name: 'PDFKit & bidi-js',
    purpose: 'Vector PDF (.pdf) generation with embedded Arabic/English typography and BiDi ordering',
    license: 'MIT License',
    ownershipNote: 'Owned by Devon Govett and respective open-source contributors',
  },
  {
    name: 'Mammoth & unpdf',
    purpose: 'Server-side DOCX and PDF document text extraction for long-document analysis',
    license: 'BSD-2-Clause / MIT License',
    ownershipNote: 'Owned by Michael Williamson, Johann Schopplich, and contributors',
  },
  {
    name: 'Lucide React',
    purpose: 'Minimal vector interface icons for functional affordances',
    license: 'ISC License',
    ownershipNote: 'Owned by Lucide Contributors',
  },
  {
    name: 'Google Fonts (Plus Jakarta Sans, DM Sans, Cairo, IBM Plex Sans Arabic, JetBrains Mono)',
    purpose: 'Editorial display, bilingual Arabic/English body typography, and tabular numeric typefaces',
    license: 'SIL Open Font License 1.1',
    ownershipNote: 'Owned by respective type foundries and font authors',
  },
  {
    name: 'Openverse & Wikimedia Commons / Wikipedia APIs',
    purpose: 'Open-licensed illustrative topic photography and verified background reference summaries',
    license: 'Creative Commons / Public Domain (per-asset)',
    ownershipNote: 'Hosted by WordPress Openverse & Wikimedia Foundation; individual images remain property of their creators',
  },
  {
    name: 'Iconify API & @resvg/resvg-js',
    purpose: 'Open-source vector icons (Lucide / Tabler) rasterized into crisp PNG icons for slides, PPTX, and PDF exports',
    license: 'MIT / ISC / MPL-2.0',
    ownershipNote: 'Owned by Iconify, Lucide, Tabler, and Resvg contributors',
  },
];
