/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

import { BRAND_CONFIG } from '../types/presentation';
import { FastCodeLogo } from './FastCodeLogo';

interface LoadingOverlayProps {
  title?: string;
  subtitle?: string;
  fullscreen?: boolean;
}

export function LoadingOverlay({
  title = 'Preparing FAST CODE Studio',
  subtitle = 'Applying official purple design standards and workspace protections.',
  fullscreen = true,
}: LoadingOverlayProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`${
        fullscreen ? 'fixed inset-0 z-50' : 'relative w-full min-h-[380px] rounded-2xl'
      } flex flex-col items-center justify-center px-6 text-center fc-gradient-nav text-white`}
    >
      <div className="relative flex items-center justify-center mb-7">
        <div className="w-20 h-20 rounded-2xl border border-[#B58AD1]/40 bg-white/10 backdrop-blur-sm flex items-center justify-center fc-shadow-elevated">
          <FastCodeLogo variant="light" size="lg" showWordmark={false} />
        </div>
        <div
          className="absolute -inset-2.5 rounded-3xl border-2 border-transparent border-t-[#E6D9F5] border-r-[#B58AD1] animate-spin"
          style={{ animationDuration: '1.35s' }}
          aria-hidden="true"
        />
      </div>

      <FastCodeLogo variant="light" size="md" showWordmark className="mb-3" />
      <h2 className="text-lg sm:text-xl font-semibold text-white tracking-tight max-w-md">{title}</h2>
      <p className="mt-1.5 text-sm text-[#E6D9F5]/85 max-w-md">{subtitle}</p>

      <div className="mt-10 text-xs text-[#B58AD1]">
        {BRAND_CONFIG.copyrightLine1} {BRAND_CONFIG.copyrightLine2}
      </div>
    </div>
  );
}
