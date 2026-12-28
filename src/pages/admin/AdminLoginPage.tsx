import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  LoaderCircle,
  CheckCircle2,
  User,
} from 'lucide-react';

import { useStore } from '../../context/StoreContext';
import type { AdminUser } from '../../types';

export function AdminLoginPage() {
  const { apiFetch, setAdminSession, navigate, showToast } = useStore();

  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [envPasscodeActive, setEnvPasscodeActive] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    const checkStatus = async () => {
      try {
        const data = await apiFetch<{
          needsSetup: boolean;
          envPasscodeActive: boolean;
        }>('/api/admin/auth/status');

        if (active) {
          setNeedsSetup(data.needsSetup);
          setEnvPasscodeActive(data.envPasscodeActive);
        }
      } catch {
        if (active) setNeedsSetup(false);
      }
    };

    void checkStatus();

    return () => {
      active = false;
    };
  }, [apiFetch]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    setError('');
    setSubmitting(true);

    try {
      if (needsSetup) {
        const res = await apiFetch<{
          token: string;
          admin: AdminUser;
        }>('/api/admin/auth/setup', {
          method: 'POST',
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim().toLowerCase(),
            password,
          }),
        });

        setAdminSession(res.token, res.admin);
        showToast('Administrator account claimed.');
        navigate('/admin');
      } else {
        const res = await apiFetch<{
          token: string;
          admin: AdminUser;
        }>('/api/admin/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password,
          }),
        });

        setAdminSession(res.token, res.admin);
        showToast('Signed in to NOVELLA Private Office.');
        navigate('/admin');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Authentication failed. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const title =
    needsSetup === null
      ? 'Preparing your office'
      : needsSetup
        ? 'Create your access'
        : 'Welcome back.';

  const description =
    needsSetup === null
      ? 'Preparing your private administration experience.'
      : needsSetup
        ? 'Establish the primary administrator account for NOVELLA.'
        : envPasscodeActive
          ? 'Server passcode authentication is active. Enter your administrator email and passcode.'
          : 'Your private space for managing the world of NOVELLA.';

  return (
    <main className="relative flex min-h-[100dvh] flex-col justify-between overflow-hidden bg-[#090807] text-[#F5F1E8] selection:bg-[#C6A87C]/30 selection:text-[#FFFDF8]">
      {/* Masterpiece Couture Backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {/* Deep Obsidian-Espresso Base Gradient */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,#1B1610_0%,#0B0A08_55%,#060504_100%)]" />

        {/* Warm Amber & Champagne Aura Behind Login Card */}
        <div
          className="absolute left-1/2 top-1/2 h-[540px] w-[540px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(212,175,116,0.22)_0%,rgba(166,128,74,0.08)_45%,transparent_72%)] blur-2xl animate-pulse"
          style={{ animationDuration: '7s' }}
        />

        {/* Secondary Asymmetric Luxury Glows */}
        <div className="absolute -left-24 top-1/4 h-[460px] w-[460px] rounded-full bg-[radial-gradient(circle,rgba(180,138,82,0.12)_0%,transparent_70%)] blur-3xl" />
        <div className="absolute -right-24 bottom-1/4 h-[500px] w-[500px] rounded-full bg-[radial-gradient(circle,rgba(226,196,146,0.11)_0%,transparent_70%)] blur-3xl" />

        {/* Architectural Concentric & Diagonal Couture Geometry */}
        <svg
          className="absolute inset-0 h-full w-full opacity-45"
          viewBox="0 0 1440 900"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id="novellaGoldLine"
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#E2C492" stopOpacity="0.35" />
              <stop offset="50%" stopColor="#B89562" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#E2C492" stopOpacity="0.3" />
            </linearGradient>
            <radialGradient id="goldDust" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#E8CB9B" stopOpacity="0.75" />
              <stop offset="100%" stopColor="#E8CB9B" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Center Flacon & Vault Rings */}
          <circle
            cx="720"
            cy="450"
            r="265"
            stroke="url(#novellaGoldLine)"
            strokeWidth="1"
          />
          <circle
            cx="720"
            cy="450"
            r="355"
            stroke="url(#novellaGoldLine)"
            strokeWidth="0.8"
            strokeDasharray="4 8"
          />
          <circle
            cx="720"
            cy="450"
            r="465"
            stroke="url(#novellaGoldLine)"
            strokeWidth="0.7"
          />

          {/* Diagonal Architectural Axes */}
          <line
            x1="120"
            y1="0"
            x2="620"
            y2="900"
            stroke="#C6A87C"
            strokeOpacity="0.07"
            strokeWidth="1"
          />
          <line
            x1="1320"
            y1="0"
            x2="820"
            y2="900"
            stroke="#C6A87C"
            strokeOpacity="0.07"
            strokeWidth="1"
          />
          <line
            x1="0"
            y1="450"
            x2="1440"
            y2="450"
            stroke="#C6A87C"
            strokeOpacity="0.05"
            strokeWidth="1"
          />

          {/* Fine Golden Dust Particles */}
          <circle cx="310" cy="190" r="2.2" fill="url(#goldDust)" />
          <circle cx="1130" cy="210" r="2.5" fill="url(#goldDust)" />
          <circle cx="250" cy="640" r="1.8" fill="url(#goldDust)" />
          <circle cx="1190" cy="670" r="2.2" fill="url(#goldDust)" />
          <circle cx="520" cy="145" r="1.6" fill="url(#goldDust)" />
          <circle cx="940" cy="760" r="2" fill="url(#goldDust)" />
        </svg>

        {/* Fine Micro-Dot Texture */}
        <div
          className="absolute inset-0 opacity-[0.14]"
          style={{
            backgroundImage:
              'radial-gradient(#D5B88B 0.6px, transparent 0.6px)',
            backgroundSize: '24px 24px',
          }}
        />

        {/* Edge Vignette for Crisp Contrast */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_35%,rgba(5,4,3,0.78)_100%)]" />
      </div>

      {/* Minimal Top Bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-6 pt-7 sm:px-10">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="group inline-flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.24em] text-[#A59E90] transition-colors duration-300 hover:text-[#E5C99C]"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#C6A87C]/20 bg-[#14120F]/80 backdrop-blur-md transition-all duration-300 group-hover:-translate-x-0.5 group-hover:border-[#D5B88B]/60 group-hover:bg-[#C6A87C]/15">
            <ArrowLeft size={13} strokeWidth={1.7} />
          </span>
          Return to Maison
        </button>

        <div className="flex items-center gap-2 rounded-full border border-[#D5B88B]/25 bg-[#16130F]/75 px-3.5 py-1.5 text-[9px] font-medium uppercase tracking-[0.24em] text-[#D5B88B] backdrop-blur-md">
          <Sparkles size={11} strokeWidth={1.6} />
          <span>Director Access</span>
        </div>
      </header>

      {/* Centered Director Sign-In Card */}
      <section className="relative z-10 mx-auto my-auto w-full max-w-[460px] px-5 py-10 sm:px-0">
        {/* Brand Emblem Header */}
        <div className="mb-7 text-center">
          <p className="font-serif text-3xl tracking-[0.28em] text-[#FAF5EB] drop-shadow-[0_2px_20px_rgba(213,184,139,0.22)] sm:text-[34px]">
            NOVELLA
          </p>
          <p className="mt-1.5 text-[9px] font-medium uppercase tracking-[0.48em] text-[#C4A678]">
            Maison de Parfums
          </p>
        </div>

        {/* Vault Card with Subtle Luminous Rim */}
        <div className="relative rounded-2xl p-[1px] bg-gradient-to-b from-[#DFC191]/45 via-[#C6A87C]/15 to-[#C6A87C]/5 shadow-[0_35px_100px_rgba(0,0,0,0.85),0_0_60px_rgba(204,168,116,0.12)]">
          <div className="relative overflow-hidden rounded-2xl bg-[#12100D]/92 p-7 backdrop-blur-2xl sm:p-9">
            {/* Top Gold Beam */}
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#E2C492]/80 to-transparent" />

            {/* Heading */}
            <div className="mb-7">
              <div className="mb-3 flex items-center gap-2.5 text-[9px] font-semibold uppercase tracking-[0.28em] text-[#C4A678]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#D5B88B]" />
                <span>Private Administration</span>
              </div>

              <h1 className="font-serif text-3xl font-normal tracking-[-0.025em] text-[#FAF6EE] sm:text-4xl">
                {title}
              </h1>

              <p className="mt-2.5 text-xs leading-6 text-[#A39B8D] sm:text-[13px]">
                {description}
              </p>
            </div>

            {/* Loading State */}
            {needsSetup === null ? (
              <div className="flex items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/[0.02] py-10 text-xs uppercase tracking-[0.18em] text-[#A8A093]">
                <LoaderCircle size={16} className="animate-spin text-[#C6A87C]" />
                <span>Preparing secure access...</span>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Full Name (Setup Mode Only) */}
                {needsSetup && (
                  <div className="group">
                    <label
                      htmlFor="admin-name"
                      className="mb-1.5 block text-[9px] font-semibold uppercase tracking-[0.22em] text-[#A79F91] transition-colors group-focus-within:text-[#DFC191]"
                    >
                      Administrator Name
                    </label>
                    <div className="relative">
                      <User
                        size={15}
                        strokeWidth={1.6}
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7E7669] transition-colors group-focus-within:text-[#DFC191]"
                      />
                      <input
                        id="admin-name"
                        type="text"
                        required
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Your full name"
                        className="h-12 w-full rounded-xl border border-white/10 bg-[#0A0908]/90 pl-10 pr-4 text-sm text-[#F5F1E8] outline-none transition-all placeholder:text-[#5E584E] hover:border-white/20 focus:border-[#C6A87C]/70 focus:ring-4 focus:ring-[#C6A87C]/10"
                      />
                    </div>
                  </div>
                )}

                {/* Email */}
                <div className="group">
                  <label
                    htmlFor="admin-email"
                    className="mb-1.5 block text-[9px] font-semibold uppercase tracking-[0.22em] text-[#A79F91] transition-colors group-focus-within:text-[#DFC191]"
                  >
                    Administrator Email
                  </label>
                  <div className="relative">
                    <Mail
                      size={15}
                      strokeWidth={1.6}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7E7669] transition-colors group-focus-within:text-[#DFC191]"
                    />
                    <input
                      id="admin-email"
                      type="email"
                      required
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="director@novellaparfums.com"
                      className="h-12 w-full rounded-xl border border-white/10 bg-[#0A0908]/90 pl-10 pr-4 text-sm text-[#F5F1E8] outline-none transition-all placeholder:text-[#5E584E] hover:border-white/20 focus:border-[#C6A87C]/70 focus:ring-4 focus:ring-[#C6A87C]/10"
                    />
                  </div>
                </div>

                {/* Password */}
                <div className="group">
                  <label
                    htmlFor="admin-password"
                    className="mb-1.5 block text-[9px] font-semibold uppercase tracking-[0.22em] text-[#A79F91] transition-colors group-focus-within:text-[#DFC191]"
                  >
                    {needsSetup ? 'Create Password' : 'Password'}
                  </label>
                  <div className="relative">
                    <LockKeyhole
                      size={15}
                      strokeWidth={1.6}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7E7669] transition-colors group-focus-within:text-[#DFC191]"
                    />
                    <input
                      id="admin-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={needsSetup ? 8 : 1}
                      autoComplete={
                        needsSetup ? 'new-password' : 'current-password'
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="h-12 w-full rounded-xl border border-white/10 bg-[#0A0908]/90 pl-10 pr-11 text-sm text-[#F5F1E8] outline-none transition-all placeholder:text-[#5E584E] hover:border-white/20 focus:border-[#C6A87C]/70 focus:ring-4 focus:ring-[#C6A87C]/10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={
                        showPassword ? 'Hide password' : 'Show password'
                      }
                      className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#8A8275] transition-colors hover:bg-white/[0.05] hover:text-[#E6CFA8]"
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>

                  {needsSetup && (
                    <p className="mt-1.5 text-[10px] text-[#888175]">
                      Use at least 8 characters.
                    </p>
                  )}
                </div>

                {/* Error Message */}
                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-500/30 bg-red-950/40 px-3.5 py-2.5 text-xs leading-5 text-red-300"
                  >
                    {error}
                  </div>
                )}

                {/* Submit Action */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="group relative flex h-12 w-full items-center justify-between overflow-hidden rounded-xl bg-gradient-to-r from-[#C8AA7E] via-[#DEC295] to-[#B99869] px-5 text-[10px] font-bold uppercase tracking-[0.24em] text-[#11100E] shadow-[0_12px_30px_-8px_rgba(213,184,139,0.5)] transition-all duration-300 hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span className="relative z-10 flex items-center gap-2.5">
                      {submitting ? (
                        <>
                          <LoaderCircle size={15} className="animate-spin" />
                          Authenticating...
                        </>
                      ) : needsSetup ? (
                        'Create Administrator Access'
                      ) : (
                        'Enter Private Office'
                      )}
                    </span>

                    {!submitting && (
                      <ArrowUpRight
                        size={17}
                        strokeWidth={2}
                        className="relative z-10 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      />
                    )}
                  </button>
                </div>

                {/* Director Verification Footer Inside Card */}
                <div className="mt-5 flex items-center gap-3 border-t border-white/10 pt-4">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#C6A87C]/25 bg-[#C6A87C]/[0.06] text-[#C6A87C]">
                    <ShieldCheck size={15} strokeWidth={1.7} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#D8D1C4]">
                      Protected administration
                    </p>
                    <p className="truncate text-[10px] text-[#857E72]">
                      Authorized NOVELLA personnel only.
                    </p>
                  </div>
                  <CheckCircle2
                    size={15}
                    className="ml-auto shrink-0 text-[#8EA67A]"
                  />
                </div>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Bottom Signature */}
      <footer className="relative z-10 mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-6 pb-6 text-[9px] uppercase tracking-[0.2em] text-[#787166] sm:px-10">
        <p>© {new Date().getFullYear()} NOVELLA PARFUMS</p>
        <p className="font-serif text-xs italic tracking-normal text-[#B5986B]">
          Made to be remembered.
        </p>
      </footer>
    </main>
  );
}