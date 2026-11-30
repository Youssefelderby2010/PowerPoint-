/*
 * © 2026 FAST CODE. All Rights Reserved.
 * Owned and Developed by Engineering Yousef Eldeby.
 * Proprietary and Confidential. Unauthorized copying, distribution,
 * or modification of this source code is strictly prohibited.
 */

import { useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Globe, KeyRound, Lock, Mail, ShieldCheck, User } from 'lucide-react';
import {
  BRAND_CONFIG,
  type AuthStatusResponse,
  type AuthUser,
  type DeckLanguage,
} from '../types/presentation';
import { FastCodeLogo } from './FastCodeLogo';
import { AppFooter } from './AppFooter';

const HERO_BACKDROP = '/src/assets/images/fastcode_hero_backdrop_1796052567755.jpg';

type AuthTab = 'login' | 'register' | 'reset';

interface LoginScreenProps {
  authStatus: AuthStatusResponse;
  uiLang: DeckLanguage;
  onToggleUiLang: () => void;
  onAuthenticated: (token: string, user: AuthUser) => void;
  onOwnerAlreadyClaimed?: () => void;
}

export function LoginScreen({
  authStatus,
  uiLang,
  onToggleUiLang,
  onAuthenticated,
  onOwnerAlreadyClaimed,
}: LoginScreenProps) {
  const [forceSignInMode, setForceSignInMode] = useState(false);
  const isFirstRun = authStatus.mode === 'first-run' && !forceSignInMode;
  const isAr = uiLang === 'ar';

  const [tab, setTab] = useState<AuthTab>('login');
  const [name, setName] = useState(isFirstRun ? BRAND_CONFIG.developer : '');
  const [email, setEmail] = useState(isFirstRun ? authStatus.ownerEmail || BRAND_CONFIG.email : authStatus.ownerEmail || '');
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [backdropFailed, setBackdropFailed] = useState(false);

  function localizeAuthError(raw?: string): string {
    const msg = (raw || '').trim();
    if (!isAr) return msg || 'Authentication failed. Please try again.';
    if (msg.includes('already configured')) {
      return 'حساب المالك مُفعّل بالفعل. يرجى تسجيل الدخول بكلمة المرور الخاصة بك أدناه.';
    }
    if (msg.includes('Invalid email or password')) {
      return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    }
    if (msg.includes('already exists')) {
      return 'يوجد حساب مسجل بهذا البريد الإلكتروني بالفعل. يرجى تسجيل الدخول.';
    }
    if (msg.includes('between 6 and 128')) {
      return 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.';
    }
    if (msg.includes('reset code')) {
      return 'رمز الاستعادة غير صحيح أو منتهي الصلاحية.';
    }
    return msg || 'تعذر إتمام عملية التحقق. يرجى المحاولة مرة أخرى.';
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if ((isFirstRun || tab === 'register' || tab === 'reset') && passcode !== confirmPasscode) {
      setError(
        isAr
          ? 'كلمتا المرور غير متطابقتين. يرجى التأكيد والمحاولة مجدداً.'
          : 'Passwords do not match. Please confirm and try again.',
      );
      return;
    }

    setSubmitting(true);
    try {
      if (isFirstRun) {
        const res = await fetch('/api/auth/claim', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), name: name.trim(), passcode }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (res.status === 409) {
            setForceSignInMode(true);
            setTab('login');
            setConfirmPasscode('');
            onOwnerAlreadyClaimed?.();
            setSuccessMsg(
              isAr
                ? 'حساب المالك مُفعّل بالفعل. يرجى تسجيل الدخول بكلمة المرور الخاصة بك أدناه.'
                : 'Workspace owner account is already configured. Please sign in below.',
            );
            return;
          }
          setError(localizeAuthError(data?.error));
          return;
        }
        onAuthenticated(data.token, data.user);
        return;
      }

      if (tab === 'register') {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), name: name.trim(), passcode }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(localizeAuthError(data?.error));
          return;
        }
        onAuthenticated(data.token, data.user);
        return;
      }

      if (tab === 'reset') {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.trim(),
            resetCode: resetCode.trim(),
            newPasscode: passcode,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(localizeAuthError(data?.error));
          return;
        }
        setSuccessMsg(
          isAr
            ? 'تمت إعادة تعيين كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول بكلمتك الجديدة.'
            : data.message || 'Password reset successfully. You may now sign in.',
        );
        setPasscode('');
        setConfirmPasscode('');
        setResetCode('');
        setTab('login');
        return;
      }

      // Standard Login
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), passcode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(localizeAuthError(data?.error));
        return;
      }
      onAuthenticated(data.token, data.user);
    } catch {
      setError(
        isAr
          ? 'تعذر الاتصال بخادم FAST CODE. يرجى المحاولة مرة أخرى.'
          : 'Unable to reach the FAST CODE server. Please retry.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="min-h-screen flex flex-col bg-[#FBF9FE]">
      {/* Compact Mobile Royal-Purple Header — keeps Sign In immediately above the fold */}
      <header className="lg:hidden relative fc-gradient-nav text-white px-5 py-5 overflow-hidden border-b border-[#8151A8]/35">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 85% 15%, rgba(181, 138, 209, 0.28) 0%, transparent 60%)',
          }}
          aria-hidden="true"
        />
        <div className="relative z-10 flex items-center justify-between gap-3">
          <FastCodeLogo variant="light" size="sm" />
          <button
            type="button"
            onClick={onToggleUiLang}
            className="h-9 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{isAr ? 'English' : 'العربية'}</span>
          </button>
        </div>
        <div className="relative z-10 mt-4">
          <h1 className="text-xl font-bold text-white leading-snug">
            {isAr ? 'استوديو العروض التقديمية التنفيذية' : 'Executive Presentation Studio'}
          </h1>
          <p className="mt-1 text-xs text-[#E6D9F5]/85">
            {isAr
              ? 'توليد ذكي بالذكاء الاصطناعي · تحرير كامل · تصدير PowerPoint و PDF'
              : 'AI Generation · Full Slide Editor · Genuine PPTX & PDF Exports'}
          </p>
        </div>
      </header>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Desktop Brand Showcase Panel */}
        <section className="hidden lg:flex relative lg:col-span-6 fc-gradient-nav text-white flex-col justify-between p-12 xl:p-16 overflow-hidden">
          {!backdropFailed && (
            <img
              src={HERO_BACKDROP}
              alt="FAST CODE deep purple architectural light backdrop"
              referrerPolicy="no-referrer"
              onError={() => setBackdropFailed(true)}
              className="absolute inset-0 w-full h-full object-cover opacity-50 mix-blend-luminosity"
            />
          )}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(155deg, rgba(53, 19, 79, 0.90) 0%, rgba(90, 45, 130, 0.72) 55%, rgba(53, 19, 79, 0.95) 100%)',
            }}
            aria-hidden="true"
          />

          <div className="relative z-10 flex items-center justify-between gap-4">
            <FastCodeLogo variant="light" size="lg" />
            <button
              type="button"
              onClick={onToggleUiLang}
              className="h-9 px-3.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{isAr ? 'English' : 'العربية'}</span>
            </button>
          </div>

          <div className="relative z-10 my-12 lg:my-0 max-w-xl">
            <p className="text-sm font-medium text-[#E6D9F5] tracking-wide mb-3">
              {isAr ? 'منصة ملكية حصرية ومحمية' : 'Exclusive Proprietary Workspace'}
            </p>
            <h1 className="text-4xl xl:text-5xl font-bold tracking-tight text-white leading-[1.18]">
              {isAr
                ? 'استوديو العروض التقديمية التنفيذية'
                : 'Executive Presentation & Brand Studio'}
            </h1>
            <p className="mt-5 text-base text-[#E6D9F5]/90 leading-relaxed max-w-lg">
              {isAr
                ? 'حوّل المستندات الطويلة وملفات PDF و DOCX إلى عروض احترافية بالهوية البنفسجية الرسمية لـ FAST CODE مع دعم كامل للعربية وتصدير حقيقي لملفات PowerPoint و PDF.'
                : 'Transform long reports, PDF, and DOCX documents into board-ready presentations under the official FAST CODE purple identity, with Arabic RTL & English support and genuine PPTX & PDF exports.'}
            </p>

            <div className="mt-10 pt-8 border-t border-white/15 grid grid-cols-3 gap-6 text-sm">
              <div>
                <p className="font-semibold text-white">{isAr ? 'العربية والإنجليزية' : 'Arabic RTL & English'}</p>
                <p className="mt-1 text-xs text-[#E6D9F5]/80">
                  {isAr ? 'تنسيق كامل في الشرائح وملفات PPTX و PDF' : 'Full RTL & LTR across editor, PPTX, and PDF'}
                </p>
              </div>
              <div>
                <p className="font-semibold text-white">{isAr ? 'حفظ دائم وآمن' : 'Persistent Security'}</p>
                <p className="mt-1 text-xs text-[#E6D9F5]/80">
                  {isAr ? 'قاعدة بيانات محلية وصلاحيات المالك' : 'SQLite storage, owner RBAC, and expiring sessions'}
                </p>
              </div>
              <div>
                <p className="font-semibold text-white">{isAr ? 'الملكية الحصرية' : 'Exclusive Ownership'}</p>
                <p className="mt-1 text-xs text-[#E6D9F5]/80">{BRAND_CONFIG.developer}</p>
              </div>
            </div>
          </div>

          <div className="relative z-10 text-xs text-[#E6D9F5]/80 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{BRAND_CONFIG.developer}</span>
            <span aria-hidden="true">·</span>
            <span>{BRAND_CONFIG.email}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{BRAND_CONFIG.phone}</span>
          </div>
        </section>

        {/* Auth Form Panel */}
        <section className="lg:col-span-6 fc-gradient-surface flex items-start lg:items-center justify-center p-5 sm:p-10 lg:p-16">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E6D9F5] p-6 sm:p-9 fc-shadow-elevated">
            {!isFirstRun && (
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F4ECFB] border border-[#E6D9F5] mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setTab('login');
                    setError(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    tab === 'login' ? 'bg-[#5A2D82] text-white' : 'text-[#5A2D82] hover:text-[#35134F]'
                  }`}
                >
                  {isAr ? 'تسجيل الدخول' : 'Sign In'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('register');
                    setError(null);
                    setEmail('');
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    tab === 'register' ? 'bg-[#5A2D82] text-white' : 'text-[#5A2D82] hover:text-[#35134F]'
                  }`}
                >
                  {isAr ? 'إنشاء حساب' : 'Register'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('reset');
                    setError(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    tab === 'reset' ? 'bg-[#5A2D82] text-white' : 'text-[#5A2D82] hover:text-[#35134F]'
                  }`}
                >
                  {isAr ? 'استعادة كلمة المرور' : 'Reset'}
                </button>
              </div>
            )}

            <div className="mb-6">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#5A2D82] mb-2">
                <ShieldCheck className="w-4 h-4 text-[#8151A8]" />
                <span>
                  {isFirstRun
                    ? isAr
                      ? 'إعداد المالك للمرة الأولى'
                      : 'First-Run Owner Setup'
                    : tab === 'register'
                      ? isAr
                        ? 'تسجيل حساب عضو جديد'
                        : 'New Member Registration'
                      : tab === 'reset'
                        ? isAr
                          ? 'إعادة تعيين كلمة المرور'
                          : 'Verified Password Reset'
                        : isAr
                          ? 'بوابة الدخول المحمية'
                          : 'Protected Workspace Portal'}
                </span>
              </div>
              <h2 className="text-2xl font-bold text-[#35134F] tracking-tight">
                {isFirstRun
                  ? isAr
                    ? 'تأمين حساب المالك'
                    : 'Claim Owner Workspace'
                  : tab === 'register'
                    ? isAr
                      ? 'إنشاء حساب في FAST CODE'
                      : 'Create Member Account'
                    : tab === 'reset'
                      ? isAr
                        ? 'استخدام رمز الاستعادة'
                        : 'Redeem Reset Code'
                      : isAr
                        ? 'تسجيل الدخول إلى FAST CODE'
                        : 'Sign in to FAST CODE'}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-[#5C4670] leading-relaxed">
                {isFirstRun
                  ? isAr
                    ? 'قم بتعيين كلمة مرور المالك لمرة واحدة لحماية لوحة التحكم وتفعيل صلاحيات الملكية.'
                    : 'Set your owner password once to initialize persistent SQLite storage and lock owner governance controls.'
                  : tab === 'register'
                    ? isAr
                      ? 'تتيح حسابات الأعضاء إنشاء العروض وتحريرها وحفظها دون الوصول لإعدادات المالك الحصرية.'
                      : 'Member accounts can create, edit, save, and export presentations while owner-only governance remains locked.'
                    : tab === 'reset'
                      ? isAr
                        ? 'أدخل رمز الاستعادة المؤقت الصادر من مالك المنصة (صالح لمدة 15 دقيقة) لتعيين كلمة مرور جديدة.'
                        : 'Enter the 15-minute reset code issued by the workspace owner to securely set a new password.'
                      : isAr
                        ? 'أدخل بريدك الإلكتروني وكلمة المرور للوصول إلى مشاريعك المحفوظة.'
                        : 'Enter your credentials to access your saved presentations and exports.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-[#8151A8]/40 bg-[#F6EEFC] px-4 py-3 text-xs sm:text-sm text-[#35134F]"
              >
                <span className="font-semibold">{isAr ? 'تنبيه: ' : 'Notice: '}</span>
                {error}
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="mb-5 rounded-xl border border-[#5A2D82]/30 bg-[#F4ECFB] px-4 py-3 text-xs sm:text-sm text-[#35134F]"
              >
                {successMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {(isFirstRun || tab === 'register') && (
                <div>
                  <label htmlFor="fc-name" className="block text-xs font-semibold text-[#35134F] mb-1.5">
                    {isAr ? 'الاسم الكامل' : 'Full Name'}
                  </label>
                  <div className="relative">
                    <User className={`w-4 h-4 text-[#8151A8] absolute ${isAr ? 'right-3.5' : 'left-3.5'} top-1/2 -translate-y-1/2 pointer-events-none`} />
                    <input
                      id="fc-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={isFirstRun ? BRAND_CONFIG.developer : isAr ? 'أدخل اسمك' : 'Your full name'}
                      className={`w-full h-11 ${isAr ? 'pr-10 pl-4' : 'pl-10 pr-4'} rounded-xl border border-[#E6D9F5] bg-white text-sm text-[#220B34] placeholder:text-[#B58AD1] focus:border-[#5A2D82] focus:outline-none`}
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="fc-email" className="block text-xs font-semibold text-[#35134F] mb-1.5">
                  {isAr ? 'البريد الإلكتروني' : 'Email Address'}
                </label>
                <div className="relative">
                  <Mail className={`w-4 h-4 text-[#8151A8] absolute ${isAr ? 'right-3.5' : 'left-3.5'} top-1/2 -translate-y-1/2 pointer-events-none`} />
                  <input
                    id="fc-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="yelderby@gmail.com"
                    className={`w-full h-11 ${isAr ? 'pr-10 pl-4' : 'pl-10 pr-4'} rounded-xl border border-[#E6D9F5] bg-white text-sm text-[#220B34] placeholder:text-[#B58AD1] focus:border-[#5A2D82] focus:outline-none`}
                  />
                </div>
              </div>

              {!isFirstRun && tab === 'reset' && (
                <div>
                  <label htmlFor="fc-reset-code" className="block text-xs font-semibold text-[#35134F] mb-1.5">
                    {isAr ? 'رمز الاستعادة المؤقت' : 'One-Time Reset Code'}
                  </label>
                  <div className="relative">
                    <KeyRound className={`w-4 h-4 text-[#8151A8] absolute ${isAr ? 'right-3.5' : 'left-3.5'} top-1/2 -translate-y-1/2 pointer-events-none`} />
                    <input
                      id="fc-reset-code"
                      type="text"
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.toUpperCase())}
                      placeholder="A1B2C3D4E5"
                      className={`w-full h-11 ${isAr ? 'pr-10 pl-4' : 'pl-10 pr-4'} rounded-xl border border-[#E6D9F5] bg-white font-mono text-sm text-[#220B34] placeholder:text-[#B58AD1] focus:border-[#5A2D82] focus:outline-none`}
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="fc-passcode" className="block text-xs font-semibold text-[#35134F] mb-1.5">
                  {tab === 'reset'
                    ? isAr
                      ? 'كلمة المرور الجديدة (6 أحرف على الأقل)'
                      : 'New Password (min. 6 characters)'
                    : isAr
                      ? 'كلمة المرور'
                      : 'Password'}
                </label>
                <div className="relative">
                  <Lock className={`w-4 h-4 text-[#8151A8] absolute ${isAr ? 'right-3.5' : 'left-3.5'} top-1/2 -translate-y-1/2 pointer-events-none`} />
                  <input
                    id="fc-passcode"
                    type={showPasscode ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={tab === 'login' && !isFirstRun ? 'current-password' : 'new-password'}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder={isAr ? 'أدخل كلمة المرور' : 'Enter password'}
                    className={`w-full h-11 ${isAr ? 'pr-10 pl-11' : 'pl-10 pr-11'} rounded-xl border border-[#E6D9F5] bg-white text-sm text-[#220B34] placeholder:text-[#B58AD1] focus:border-[#5A2D82] focus:outline-none`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasscode((prev) => !prev)}
                    aria-label={showPasscode ? 'Hide password' : 'Show password'}
                    className={`absolute ${isAr ? 'left-3' : 'right-3'} top-1/2 -translate-y-1/2 p-1 text-[#8151A8] hover:text-[#35134F] cursor-pointer`}
                  >
                    {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {(isFirstRun || tab === 'register' || tab === 'reset') && (
                <div>
                  <label htmlFor="fc-passcode-confirm" className="block text-xs font-semibold text-[#35134F] mb-1.5">
                    {isAr ? 'تأكيد كلمة المرور' : 'Confirm Password'}
                  </label>
                  <div className="relative">
                    <Lock className={`w-4 h-4 text-[#8151A8] absolute ${isAr ? 'right-3.5' : 'left-3.5'} top-1/2 -translate-y-1/2 pointer-events-none`} />
                    <input
                      id="fc-passcode-confirm"
                      type={showPasscode ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={confirmPasscode}
                      onChange={(e) => setConfirmPasscode(e.target.value)}
                      placeholder={isAr ? 'أعد إدخال كلمة المرور' : 'Re-enter password'}
                      className={`w-full h-11 ${isAr ? 'pr-10 pl-4' : 'pl-10 pr-4'} rounded-xl border border-[#E6D9F5] bg-white text-sm text-[#220B34] placeholder:text-[#B58AD1] focus:border-[#5A2D82] focus:outline-none`}
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl fc-gradient-btn text-white text-sm font-semibold inline-flex items-center justify-center gap-2 fc-shadow-soft cursor-pointer disabled:opacity-60 transition-all whitespace-nowrap"
              >
                <span>
                  {submitting
                    ? isAr
                      ? 'جاري التحقق...'
                      : 'Verifying...'
                    : isFirstRun
                      ? isAr
                        ? 'حفظ كلمة مرور المالك والدخول'
                        : 'Claim Owner Workspace'
                      : tab === 'register'
                        ? isAr
                          ? 'إنشاء الحساب والدخول'
                          : 'Create Member Account'
                        : tab === 'reset'
                          ? isAr
                            ? 'تحديث كلمة المرور'
                            : 'Reset Password'
                          : isAr
                            ? 'دخول إلى الاستوديو'
                            : 'Sign In to Workspace'}
                </span>
                <ArrowRight className={`w-4 h-4 ${isAr ? 'rotate-180' : ''}`} />
              </button>

              {isFirstRun && (
                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setForceSignInMode(true);
                      setTab('login');
                      setError(null);
                      setConfirmPasscode('');
                    }}
                    className="text-xs font-semibold text-[#5A2D82] hover:text-[#35134F] underline underline-offset-4 cursor-pointer"
                  >
                    {isAr ? 'لديك حساب مُعد بالفعل؟ الانتقال لتسجيل الدخول' : 'Already configured? Switch to Sign In'}
                  </button>
                </div>
              )}
            </form>

            <div className="mt-6 pt-5 border-t border-[#E6D9F5] text-xs text-[#5C4670] space-y-1">
              <p className="font-semibold text-[#35134F]">
                {isAr ? 'إشعار الملكية الحصرية' : 'Proprietary Ownership Notice'}
              </p>
              <p>{BRAND_CONFIG.fullCopyright}</p>
            </div>
          </div>
        </section>
      </div>

      <AppFooter compact />
    </div>
  );
}
