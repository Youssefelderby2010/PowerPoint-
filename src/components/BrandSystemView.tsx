/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, Lock, Shield, Users } from 'lucide-react';
import {
  BRAND_CONFIG,
  type AuthUser,
  type CoverStyle,
  type DeckLanguage,
  type OwnerUserSummary,
  type Slide,
  type WorkspaceSettings,
} from '../types/presentation';
import { FastCodeLogo } from './FastCodeLogo';
import { SlideCanvas } from './SlideCanvas';

interface BrandSystemViewProps {
  user: AuthUser;
  authToken: string;
  uiLang: DeckLanguage;
  settings: WorkspaceSettings;
  onUpdateOwnerSettings: (patch: Partial<WorkspaceSettings>) => Promise<void>;
  onApplyWatermarkToAll: (enabled: boolean) => Promise<void>;
  onPasswordChanged: (newToken: string, expiresAt: number) => void;
}

const PREVIEW_COVER: Slide = {
  id: 'brand-preview-cover',
  layout: 'cover',
  kicker: 'Official Brand Specimen',
  title: 'FAST CODE Purple Visual Identity',
  subtitle:
    'Consistent luxury branding across desktop screens, mobile interfaces, PowerPoint exports, and PDF documents.',
  bullets: [],
  speakerNotes: '',
};

export function BrandSystemView({
  user,
  authToken,
  uiLang,
  settings,
  onUpdateOwnerSettings,
  onApplyWatermarkToAll,
  onPasswordChanged,
}: BrandSystemViewProps) {
  const isOwner = user.role === 'owner';
  const isAr = uiLang === 'ar';

  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [previewCoverStyle, setPreviewCoverStyle] = useState<CoverStyle>('royal-dark');
  const [previewLang, setPreviewLang] = useState<DeckLanguage>(uiLang);
  const [appliedMessage, setAppliedMessage] = useState<string | null>(null);

  // Owner user directory & reset code issuance
  const [users, setUsers] = useState<OwnerUserSummary[]>([]);
  const [issuedReset, setIssuedReset] = useState<{
    email: string;
    resetCode: string;
    expiresInMinutes: number;
  } | null>(null);

  // Change own password state
  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [pwdStatus, setPwdStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pwdSaving, setPwdSaving] = useState(false);

  useEffect(() => {
    if (!isOwner) return;
    fetch('/api/owner/users', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.users) setUsers(data.users);
      })
      .catch(() => {
        // Ignore transient fetch failure
      });
  }, [isOwner, authToken]);

  async function handleCopyHex(hex: string) {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      setTimeout(() => setCopiedHex(null), 1600);
    } catch {
      setCopiedHex(null);
    }
  }

  async function handleApplyGlobal(enabled: boolean) {
    await onApplyWatermarkToAll(enabled);
    setAppliedMessage(
      enabled
        ? 'Ownership watermark enabled across all workspace presentations.'
        : 'Ownership watermark hidden across all workspace presentations.',
    );
    setTimeout(() => setAppliedMessage(null), 2800);
  }

  async function handleIssueResetCode(userId: string) {
    const res = await fetch('/api/owner/issue-reset-code', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ userId }),
    });
    if (res.ok) {
      const data = await res.json();
      setIssuedReset(data);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwdStatus(null);
    if (newPasscode !== confirmPasscode) {
      setPwdStatus({ type: 'err', text: 'New passwords do not match.' });
      return;
    }
    setPwdSaving(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ currentPasscode, newPasscode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwdStatus({ type: 'err', text: data?.error || 'Could not update password.' });
        return;
      }
      onPasswordChanged(data.token, data.sessionExpiresAt);
      setCurrentPasscode('');
      setNewPasscode('');
      setConfirmPasscode('');
      setPwdStatus({ type: 'ok', text: data.message });
    } catch {
      setPwdStatus({ type: 'err', text: 'Server error while updating password.' });
    } finally {
      setPwdSaving(false);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-10 py-8 space-y-10">
      <header className="max-w-3xl">
        <p className="text-xs font-semibold text-[#8151A8] mb-1.5">
          {isAr ? 'الهوية البصرية والحوكمة' : 'Official Design System & Governance'}
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#35134F] tracking-tight">
          {isAr ? 'الهوية البنفسجية الرسمية لـ FAST CODE' : 'FAST CODE Purple Premium Brand Identity'}
        </h1>
        <p className="mt-2 text-sm text-[#5C4670] leading-relaxed">
          {isAr
            ? 'جميع شاشات التطبيق والشرائح وملفات PowerPoint و PDF تلتزم بالألوان الستة الرسمية لـ FAST CODE وتخضع لصلاحيات المالك.'
            : 'All application screens, generated presentation cover slides, PowerPoint files, and vector PDFs strictly adhere to the six official FAST CODE colors.'}
        </p>
      </header>

      {/* Official 6-Color Swatch Grid */}
      <section aria-label="Official Color Tokens" className="space-y-4">
        <h2 className="text-lg font-bold text-[#35134F]">
          {isAr ? 'الألوان الرسمية المعتمدة' : 'Official Color Palette'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {BRAND_CONFIG.palette.map((color) => {
            const isLightSwatch = color.hex === '#FFFFFF' || color.hex === '#E6D9F5';
            return (
              <div
                key={color.hex}
                className="bg-white rounded-2xl border border-[#E6D9F5] overflow-hidden fc-shadow-soft flex flex-col justify-between"
              >
                <div
                  className="h-24 p-4 flex items-end justify-between border-b border-[#E6D9F5]"
                  style={{ backgroundColor: color.hex }}
                >
                  <span className={`text-sm font-bold ${isLightSwatch ? 'text-[#35134F]' : 'text-white'}`}>
                    {color.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyHex(color.hex)}
                    className={`h-7 px-2.5 rounded-md text-xs font-mono font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isLightSwatch
                        ? 'bg-[#35134F]/10 text-[#35134F] hover:bg-[#35134F]/20'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    {copiedHex === color.hex ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>{color.hex}</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="p-4">
                  <p className="text-xs text-[#5C4670] leading-relaxed">{color.role}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Logo & Gradient Specimens */}
      <section aria-label="Logo and Gradient System" className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl fc-gradient-nav p-7 text-white flex flex-col justify-between min-h-[180px] fc-shadow-soft">
          <p className="text-xs font-semibold text-[#E6D9F5]">Navigation &amp; Dark Cover Lockup</p>
          <div className="my-4">
            <FastCodeLogo variant="light" size="lg" />
          </div>
          <p className="text-xs text-[#E6D9F5]/85 font-mono">linear-gradient(135deg, #35134F → #5A2D82)</p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E6D9F5] p-7 flex flex-col justify-between min-h-[180px] fc-shadow-soft">
          <p className="text-xs font-semibold text-[#8151A8]">Light Workspace &amp; Primary Action Lockup</p>
          <div className="my-4 flex flex-wrap items-center justify-between gap-4">
            <FastCodeLogo variant="dark" size="lg" />
            <span className="h-10 px-5 rounded-xl fc-gradient-btn text-white text-xs font-semibold inline-flex items-center">
              Primary Button Gradient
            </span>
          </div>
          <p className="text-xs text-[#5C4670] font-mono">linear-gradient(135deg, #5A2D82 → #8151A8)</p>
        </div>
      </section>

      {/* Cover Branding & Owner-Only Watermark Governance */}
      <section className="bg-white rounded-2xl border border-[#E6D9F5] p-6 sm:p-8 fc-shadow-soft space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A2D82] mb-1">
              <Shield className="w-3.5 h-3.5" />
              <span>{isOwner ? 'Owner-Only Governance Active' : 'Read-Only Brand Policy (Owner Controlled)'}</span>
            </div>
            <h2 className="text-lg font-bold text-[#35134F]">Cover Branding &amp; Watermark Governance</h2>
            <p className="mt-1 text-xs sm:text-sm text-[#5C4670]">
              Preview English LTR and Arabic RTL cover slides with the non-intrusive FAST CODE safe-zone footer.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 rounded-lg bg-[#F4ECFB] border border-[#E6D9F5]">
              <button
                type="button"
                onClick={() => setPreviewCoverStyle('royal-dark')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  previewCoverStyle === 'royal-dark' ? 'bg-[#5A2D82] text-white' : 'text-[#5A2D82]'
                }`}
              >
                Royal Dark
              </button>
              <button
                type="button"
                onClick={() => setPreviewCoverStyle('light-editorial')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  previewCoverStyle === 'light-editorial' ? 'bg-[#5A2D82] text-white' : 'text-[#5A2D82]'
                }`}
              >
                Light Editorial
              </button>
            </div>
            <div className="inline-flex p-1 rounded-lg bg-[#F4ECFB] border border-[#E6D9F5]">
              <button
                type="button"
                onClick={() => setPreviewLang('en')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  previewLang === 'en' ? 'bg-[#5A2D82] text-white' : 'text-[#5A2D82]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setPreviewLang('ar')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  previewLang === 'ar' ? 'bg-[#5A2D82] text-white' : 'text-[#5A2D82]'
                }`}
              >
                عربي
              </button>
            </div>
          </div>
        </div>

        <div className="max-w-3xl">
          <SlideCanvas
            slide={
              previewLang === 'ar'
                ? {
                    ...PREVIEW_COVER,
                    kicker: 'نموذج الهوية البصرية الرسمية',
                    title: 'الهوية البنفسجية الاحترافية لمنصة FAST CODE',
                    subtitle: 'تصميم متكامل من اليمين إلى اليسار للشاشات وملفات PowerPoint و PDF.',
                  }
                : PREVIEW_COVER
            }
            slideIndex={0}
            totalSlides={6}
            coverStyle={previewCoverStyle}
            language={previewLang}
            watermarkEnabled={settings.defaultWatermark}
            presenter={BRAND_CONFIG.developer}
            updatedAt="2026-11-30"
          />
        </div>

        {isOwner ? (
          <div className="pt-4 border-t border-[#E6D9F5] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-6">
                <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#35134F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.defaultWatermark}
                    onChange={(e) => onUpdateOwnerSettings({ defaultWatermark: e.target.checked })}
                    className="accent-[#5A2D82] w-4 h-4"
                  />
                  <span>Default slide watermark enabled</span>
                </label>

                <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#35134F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.watermarkLocked}
                    onChange={(e) => onUpdateOwnerSettings({ watermarkLocked: e.target.checked })}
                    className="accent-[#5A2D82] w-4 h-4"
                  />
                  <span>Lock watermark policy for non-owner members</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleApplyGlobal(true)}
                  className="h-9 px-4 rounded-lg fc-gradient-btn text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Enable on All Decks
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyGlobal(false)}
                  className="h-9 px-4 rounded-lg border border-[#B58AD1] bg-white text-xs font-semibold text-[#5A2D82] hover:bg-[#F8F4FC] cursor-pointer whitespace-nowrap"
                >
                  Hide on All Decks
                </button>
              </div>
            </div>

            {appliedMessage && (
              <p className="text-xs font-semibold text-[#5A2D82] bg-[#F4ECFB] border border-[#E6D9F5] rounded-lg px-4 py-2.5">
                {appliedMessage}
              </p>
            )}
          </div>
        ) : (
          <div className="pt-4 border-t border-[#E6D9F5] flex items-center gap-2 text-xs text-[#5C4670]">
            <Lock className="w-4 h-4 text-[#8151A8]" />
            <span>
              Global watermark governance and member account administration are restricted exclusively to the FAST CODE
              Owner account.
            </span>
          </div>
        )}
      </section>

      {/* Owner-Only User Directory & Password Reset Issuer */}
      {isOwner && (
        <section className="bg-white rounded-2xl border border-[#E6D9F5] overflow-hidden fc-shadow-soft">
          <div className="px-6 py-5 border-b border-[#E6D9F5] fc-gradient-card flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[#35134F] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#5A2D82]" />
                <span>Owner Account Administration &amp; Password Recovery</span>
              </h2>
              <p className="text-xs text-[#5C4670] mt-1">
                Issue verified 15-minute one-time password reset codes for registered workspace members.
              </p>
            </div>
          </div>

          {issuedReset && (
            <div className="mx-6 mt-5 rounded-xl bg-[#F4ECFB] border border-[#8151A8]/35 p-4 text-xs sm:text-sm text-[#35134F] flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-bold">One-Time Reset Code Issued for {issuedReset.email}</p>
                <p className="text-xs text-[#5C4670] mt-0.5">
                  Valid for {issuedReset.expiresInMinutes} minutes · Single use only
                </p>
              </div>
              <code className="px-3.5 py-2 rounded-lg bg-[#35134F] text-white font-mono font-bold tracking-widest">
                {issuedReset.resetCode}
              </code>
            </div>
          )}

          <div className="overflow-x-auto p-6">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E6D9F5] text-xs font-bold text-[#35134F]">
                  <th className="py-2.5 pr-4">Account Name</th>
                  <th className="py-2.5 pr-4">Email</th>
                  <th className="py-2.5 pr-4">Role</th>
                  <th className="py-2.5 pr-4 text-right">Saved Decks</th>
                  <th className="py-2.5 text-right">Recovery</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6D9F5]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-4 font-semibold text-[#35134F]">{u.name}</td>
                    <td className="py-3 pr-4 text-[#5C4670]">{u.email}</td>
                    <td className="py-3 pr-4 font-semibold text-[#5A2D82] capitalize">{u.role}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums text-[#35134F]">{u.deckCount}</td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleIssueResetCode(u.id)}
                        className="h-8 px-3 rounded-lg border border-[#B58AD1] bg-white text-xs font-semibold text-[#5A2D82] hover:bg-[#F8F4FC] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Issue Reset Code</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Account Password Update (All Authenticated Users) */}
      <section className="bg-white rounded-2xl border border-[#E6D9F5] p-6 sm:p-7 fc-shadow-soft max-w-2xl">
        <h2 className="text-base font-bold text-[#35134F] mb-1">Account Security &amp; Password Update</h2>
        <p className="text-xs text-[#5C4670] mb-5">
          Updating your password immediately hashes the new credential with scrypt and revokes all prior active sessions.
        </p>

        {pwdStatus && (
          <div
            role="status"
            className={`mb-4 rounded-xl px-4 py-3 text-xs sm:text-sm ${
              pwdStatus.type === 'ok'
                ? 'bg-[#F4ECFB] border border-[#5A2D82]/30 text-[#35134F]'
                : 'bg-[#F6EEFC] border border-[#8151A8]/50 text-[#35134F]'
            }`}
          >
            {pwdStatus.text}
          </div>
        )}

        <form onSubmit={handleChangePassword} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="password"
            required
            value={currentPasscode}
            onChange={(e) => setCurrentPasscode(e.target.value)}
            placeholder="Current password"
            className="h-10 px-3 rounded-xl border border-[#E6D9F5] text-xs text-[#220B34] focus:border-[#5A2D82] focus:outline-none"
          />
          <input
            type="password"
            required
            minLength={6}
            value={newPasscode}
            onChange={(e) => setNewPasscode(e.target.value)}
            placeholder="New password (6+ chars)"
            className="h-10 px-3 rounded-xl border border-[#E6D9F5] text-xs text-[#220B34] focus:border-[#5A2D82] focus:outline-none"
          />
          <input
            type="password"
            required
            minLength={6}
            value={confirmPasscode}
            onChange={(e) => setConfirmPasscode(e.target.value)}
            placeholder="Confirm new password"
            className="h-10 px-3 rounded-xl border border-[#E6D9F5] text-xs text-[#220B34] focus:border-[#5A2D82] focus:outline-none"
          />
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={pwdSaving}
              className="h-9 px-5 rounded-lg fc-gradient-btn text-white text-xs font-semibold cursor-pointer disabled:opacity-55"
            >
              {pwdSaving ? 'Updating Password...' : 'Update Password'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
