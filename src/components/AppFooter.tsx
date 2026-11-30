/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

import { BRAND_CONFIG } from '../types/presentation';

interface AppFooterProps {
  onOpenAbout?: () => void;
  compact?: boolean;
}

export function AppFooter({ onOpenAbout, compact = false }: AppFooterProps) {
  return (
    <footer
      className={`border-t border-[#E6D9F5] bg-white ${compact ? 'px-5 py-4' : 'px-6 lg:px-10 py-6'}`}
      aria-label="FAST CODE Ownership and Copyright"
    >
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#5C4670]">
        <div className="space-y-0.5">
          <p className="font-semibold text-[#35134F]">{BRAND_CONFIG.copyrightLine1}</p>
          <p>{BRAND_CONFIG.copyrightLine2}</p>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <a
            href={`mailto:${BRAND_CONFIG.email}`}
            className="text-[#5A2D82] hover:text-[#35134F] hover:underline transition-colors whitespace-nowrap"
          >
            {BRAND_CONFIG.email}
          </a>
          <span aria-hidden="true" className="text-[#B58AD1]">
            ·
          </span>
          <a
            href={`tel:${BRAND_CONFIG.phone}`}
            className="text-[#5A2D82] hover:text-[#35134F] hover:underline transition-colors tabular-nums whitespace-nowrap"
          >
            {BRAND_CONFIG.phone}
          </a>
          {onOpenAbout && (
            <>
              <span aria-hidden="true" className="text-[#B58AD1]">
                ·
              </span>
              <button
                type="button"
                onClick={onOpenAbout}
                className="font-medium text-[#5A2D82] hover:text-[#35134F] hover:underline transition-colors cursor-pointer whitespace-nowrap"
              >
                About &amp; Legal Information
              </button>
            </>
          )}
        </div>
      </div>
    </footer>
  );
}
