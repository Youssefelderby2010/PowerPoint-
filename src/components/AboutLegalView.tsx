/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

import { Mail, Phone, Shield, UserCheck } from 'lucide-react';
import { BRAND_CONFIG, THIRD_PARTY_LIBRARIES } from '../types/presentation';
import { FastCodeLogo } from './FastCodeLogo';

export function AboutLegalView() {
  return (
    <div className="max-w-6xl mx-auto px-5 sm:px-8 lg:px-10 py-8 space-y-10">
      {/* Official Brand Ownership Banner */}
      <section className="rounded-2xl fc-gradient-nav text-white p-8 sm:p-10 fc-shadow-elevated">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <FastCodeLogo variant="light" size="lg" />
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white pt-1">
              About &amp; Legal Ownership Information
            </h1>
            <p className="text-sm text-[#E6D9F5] leading-relaxed">
              This application is an exclusive proprietary software product owned by the project owner and
              developed under the official brand <strong className="text-white">{BRAND_CONFIG.brandName}</strong>.
            </p>
          </div>
          <div className="rounded-xl bg-white/10 border border-[#B58AD1]/30 p-5 text-sm space-y-2 shrink-0 min-w-[260px]">
            <p className="text-xs font-semibold text-[#E6D9F5]">Official Copyright Notice</p>
            <p className="font-bold text-white leading-snug">{BRAND_CONFIG.copyrightLine1}</p>
            <p className="text-xs text-[#E6D9F5]">{BRAND_CONFIG.copyrightLine2}</p>
          </div>
        </div>
      </section>

      {/* Developer Attribution & Contact */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#E6D9F5] p-6 sm:p-7 fc-shadow-soft space-y-4">
          <div className="flex items-center gap-2.5 text-[#5A2D82]">
            <UserCheck className="w-5 h-5" />
            <h2 className="text-base font-bold text-[#35134F]">Official Developer Attribution</h2>
          </div>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-4 py-2 border-b border-[#E6D9F5]">
              <dt className="text-[#5C4670]">Brand Owner</dt>
              <dd className="font-bold text-[#35134F]">{BRAND_CONFIG.brandName}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2 border-b border-[#E6D9F5]">
              <dt className="text-[#5C4670]">Developed By</dt>
              <dd className="font-bold text-[#35134F]">{BRAND_CONFIG.developer}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2 border-b border-[#E6D9F5]">
              <dt className="text-[#5C4670]">Direct Email</dt>
              <dd>
                <a
                  href={`mailto:${BRAND_CONFIG.email}`}
                  className="font-semibold text-[#5A2D82] hover:underline inline-flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{BRAND_CONFIG.email}</span>
                </a>
              </dd>
            </div>
            <div className="flex justify-between gap-4 py-2">
              <dt className="text-[#5C4670]">Direct Phone</dt>
              <dd>
                <a
                  href={`tel:${BRAND_CONFIG.phone}`}
                  className="font-semibold text-[#5A2D82] hover:underline inline-flex items-center gap-1.5 tabular-nums"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{BRAND_CONFIG.phone}</span>
                </a>
              </dd>
            </div>
          </dl>
        </div>

        <div className="bg-white rounded-2xl border border-[#E6D9F5] p-6 sm:p-7 fc-shadow-soft space-y-4">
          <div className="flex items-center gap-2.5 text-[#5A2D82]">
            <Shield className="w-5 h-5" />
            <h2 className="text-base font-bold text-[#35134F]">Proprietary Ownership &amp; Protection</h2>
          </div>
          <ul className="space-y-3 text-sm text-[#5C4670] leading-relaxed">
            <li className="flex items-start gap-2.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#5A2D82] mt-2 shrink-0" aria-hidden="true" />
              <span>
                <strong className="text-[#35134F]">Exclusive Control:</strong> All original source code, brand assets,
                slide templates, and product architecture remain strictly proprietary under the exclusive control of{' '}
                {BRAND_CONFIG.brandName} ({BRAND_CONFIG.developer}).
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#5A2D82] mt-2 shrink-0" aria-hidden="true" />
              <span>
                <strong className="text-[#35134F]">No Ownership Transfer License:</strong> This application is not
                released under an open-source license and must not be redistributed or published publicly without written
                owner authorization.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#5A2D82] mt-2 shrink-0" aria-hidden="true" />
              <span>
                <strong className="text-[#35134F]">Backend Secret Isolation:</strong> External AI credentials and owner
                passcode verification are enforced strictly on the server and never exposed to client browser bundles.
              </span>
            </li>
          </ul>
        </div>
      </section>

      {/* Third-Party Libraries & Licenses Disclosure */}
      <section className="bg-white rounded-2xl border border-[#E6D9F5] overflow-hidden fc-shadow-soft">
        <div className="px-6 sm:px-7 py-5 border-b border-[#E6D9F5] fc-gradient-card">
          <h2 className="text-lg font-bold text-[#35134F]">
            Third-Party Libraries, Fonts &amp; External Services Disclosure
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm text-[#5C4670] leading-relaxed max-w-4xl">
            In full respect of intellectual property law, <strong className="text-[#35134F]">{BRAND_CONFIG.brandName}</strong>{' '}
            and <strong className="text-[#35134F]">{BRAND_CONFIG.developer}</strong> do <strong>not</strong> claim
            exclusive ownership of third-party open-source libraries, web fonts, stock media, or external AI models
            integrated into this software. Each third-party component remains the sole property of its respective owner
            under its applicable license listed below.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E6D9F5] bg-[#FBF9FE] text-xs font-bold text-[#35134F]">
                <th className="py-3.5 px-6">Component / Library</th>
                <th className="py-3.5 px-6">Role in Application</th>
                <th className="py-3.5 px-6">License</th>
                <th className="py-3.5 px-6">Rights &amp; Attribution</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6D9F5] text-xs sm:text-sm">
              {THIRD_PARTY_LIBRARIES.map((lib) => (
                <tr key={lib.name} className="hover:bg-[#FBF9FE] transition-colors">
                  <td className="py-3.5 px-6 font-semibold text-[#35134F] whitespace-nowrap">{lib.name}</td>
                  <td className="py-3.5 px-6 text-[#5C4670]">{lib.purpose}</td>
                  <td className="py-3.5 px-6 font-mono text-xs font-medium text-[#5A2D82] whitespace-nowrap">
                    {lib.license}
                  </td>
                  <td className="py-3.5 px-6 text-[#5C4670]">{lib.ownershipNote}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
