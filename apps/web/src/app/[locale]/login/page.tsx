'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LoginInputSchema, LoginInput } from '@enroll/shared';
import { api, setTokens, setUserContext, UserContext } from '../../../lib/api';
import Link from 'next/link';

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(LoginInputSchema),
  });

  const onSubmit = async (data: LoginInput) => {
    setLoading(true);
    setErrorMsg(null);

    const res = await api.post<{ accessToken: string; refreshToken: string; user: UserContext }>('/auth/login', data);
    setLoading(false);

    if (res.success && res.data) {
      const authData = res.data;
      setTokens(authData.accessToken, authData.refreshToken);
      setUserContext(authData.user);
      
      const user = authData.user;
      
      // Auto-route based on profile completion
      if (user.role === 'OWNER') {
        const org = user.organization;
        if (!org || !org.address || !org.phone) {
          window.location.href = '/onboarding/business';
        } else {
          window.location.href = '/dashboard';
        }
      } else {
        // Parent onboarding check
        const profile = user.profile;
        if (!user.phone || !profile?.emergencyContacts || JSON.parse(JSON.stringify(profile.emergencyContacts)).length === 0) {
          window.location.href = '/onboarding/parent';
        } else {
          window.location.href = '/dashboard';
        }
      }
    } else {
      setErrorMsg(res.error?.message || 'Login failed. Please check your credentials.');
    }
  };

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center p-6 bg-slate-950 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(99,102,241,0.06)_0%,transparent_60%)]" />

      <div className="relative z-10 w-full max-w-md bg-slate-900/40 backdrop-blur-xl p-8 rounded-3xl border border-slate-800/80 shadow-2xl space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
            Welcome Back
          </h1>
          <p className="text-sm text-slate-400">Sign in to your EnrollApp portal</p>
        </div>

        {errorMsg && (
          <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs px-4 py-3 rounded-xl">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300">Email Address</label>
            <input
              type="email"
              placeholder="name@school.com"
              {...register('email')}
              className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
            />
            {errors.email && (
              <span className="text-red-400 text-xxs block">{errors.email.message}</span>
            )}
          </div>

          <div className="space-y-1">
            <div className="flex justify-between items-center">
              <label className="text-xs font-semibold text-slate-300">Password</label>
            </div>
            <input
              type="password"
              placeholder="••••••••"
              {...register('password')}
              className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
            />
            {errors.password && (
              <span className="text-red-400 text-xxs block">{errors.password.message}</span>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 text-white font-medium rounded-xl py-3 shadow-lg shadow-indigo-500/20 active:scale-[0.98] transition duration-200 text-sm mt-2"
          >
            {loading ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <div className="border-t border-slate-800/80 pt-4 text-center space-y-2">
          <p className="text-xs text-slate-500">
            Need a Business account?{' '}
            <Link href="/register/business" className="text-indigo-400 hover:underline">
              Register Institute
            </Link>
          </p>
          <p className="text-xs text-slate-500">
            Enrolling a Child?{' '}
            <Link href="/register/parent" className="text-purple-400 hover:underline">
              Register Parent
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
