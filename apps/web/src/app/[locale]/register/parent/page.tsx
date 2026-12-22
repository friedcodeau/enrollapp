'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ParentRegisterInputSchema, ParentRegisterInput } from '@enroll/shared';
import { api, setTokens, setUserContext, UserContext } from '../../../../lib/api';
import Link from 'next/link';

export default function ParentRegisterPage() {
  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [email, setEmail] = useState('');

  // Form for requesting OTP (step 1)
  const {
    register: registerEmail,
    handleSubmit: handleEmailSubmit,
  } = useForm<{ email: string }>();

  // Form for registering parent (step 2)
  const {
    register: registerForm,
    handleSubmit: handleRegisterSubmit,
    setValue,
    formState: { errors: formErrors },
  } = useForm<ParentRegisterInput>({
    resolver: zodResolver(ParentRegisterInputSchema),
  });

  const onRequestOtp = async (data: { email: string }) => {
    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);

    const res = await api.post('/auth/otp/request', { email: data.email });
    setLoading(false);

    if (res.success) {
      setEmail(data.email);
      setValue('email', data.email);
      setInfoMsg('Verification code sent to your email. Check console if testing locally.');
      setStep(2);
    } else {
      setErrorMsg(res.error?.message || 'Failed to request OTP code.');
    }
  };

  const onRegister = async (data: ParentRegisterInput) => {
    setLoading(true);
    setErrorMsg(null);

    const res = await api.post<{ accessToken: string; refreshToken: string; user: UserContext }>('/auth/register/parent', data);
    setLoading(false);

    if (res.success && res.data) {
      setTokens(res.data.accessToken, res.data.refreshToken);
      setUserContext(res.data.user);
      window.location.href = '/onboarding/parent';
    } else {
      setErrorMsg(res.error?.message || 'Registration failed.');
    }
  };

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center p-6 bg-slate-950 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(99,102,241,0.06)_0%,transparent_60%)]" />

      <div className="relative z-10 w-full max-w-md bg-slate-900/40 backdrop-blur-xl p-8 rounded-3xl border border-slate-800/80 shadow-2xl space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
            Parent Portal
          </h1>
          <p className="text-sm text-slate-400">Register as a Parent / Guardian</p>
        </div>

        {errorMsg && (
          <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs px-4 py-3 rounded-xl">
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div className="bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs px-4 py-3 rounded-xl">
            {infoMsg}
          </div>
        )}

        {step === 1 ? (
          <form onSubmit={handleEmailSubmit(onRequestOtp)} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Email Address</label>
              <input
                type="email"
                placeholder="parent@example.com"
                required
                {...registerEmail('email')}
                className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 text-white font-medium rounded-xl py-3 shadow-lg shadow-indigo-500/20 active:scale-[0.98] transition duration-200 text-sm mt-2"
            >
              {loading ? 'Sending Code...' : 'Get Verification Code'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegisterSubmit(onRegister)} className="space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-400">Email (Verified)</label>
              <input
                type="email"
                disabled
                value={email}
                className="w-full bg-slate-950/20 border border-slate-900 rounded-xl px-4 py-3 text-slate-500 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Verification Code</label>
              <input
                type="text"
                placeholder="6-digit code"
                maxLength={6}
                {...registerForm('otpCode')}
                className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm tracking-widest text-center"
              />
              {formErrors.otpCode && (
                <span className="text-red-400 text-xxs block">{formErrors.otpCode.message}</span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">First Name</label>
                <input
                  type="text"
                  placeholder="Jane"
                  {...registerForm('firstName')}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                />
                {formErrors.firstName && (
                  <span className="text-red-400 text-xxs block">{formErrors.firstName.message}</span>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Last Name</label>
                <input
                  type="text"
                  placeholder="Smith"
                  {...registerForm('lastName')}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                />
                {formErrors.lastName && (
                  <span className="text-red-400 text-xxs block">{formErrors.lastName.message}</span>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Contact Phone (Optional)</label>
              <input
                type="text"
                placeholder="+1 555-123-4567"
                {...registerForm('phone')}
                className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
              />
              {formErrors.phone && (
                <span className="text-red-400 text-xxs block">{formErrors.phone.message}</span>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Password</label>
              <input
                type="password"
                placeholder="Min 6 characters"
                {...registerForm('password')}
                className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
              />
              {formErrors.password && (
                <span className="text-red-400 text-xxs block">{formErrors.password.message}</span>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 text-white font-medium rounded-xl py-3 shadow-lg shadow-indigo-500/20 active:scale-[0.98] transition duration-200 text-sm mt-2"
            >
              {loading ? 'Registering...' : 'Register Account'}
            </button>

            <button
              type="button"
              onClick={() => setStep(1)}
              className="w-full text-center text-xs text-slate-400 hover:underline pt-2"
            >
              Change email address
            </button>
          </form>
        )}

        <div className="border-t border-slate-800/80 pt-4 text-center">
          <p className="text-xs text-slate-500">
            Already have an account?{' '}
            <Link href="/login" className="text-purple-400 hover:underline">
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
