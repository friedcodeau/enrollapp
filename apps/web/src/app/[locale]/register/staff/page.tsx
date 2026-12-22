'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { StaffRegisterInputSchema, StaffRegisterInput } from '@enroll/shared';
import { api, setTokens, setUserContext, UserContext } from '../../../../lib/api';
import { Shield, Lock, User, Phone } from 'lucide-react';

export default function StaffRegisterPage() {
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    // Extract token from query params
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tokenParam = params.get('token');
      if (tokenParam) {
        setToken(tokenParam);
      } else {
        setErrorMsg('Invitation token is missing. Please contact your administrator.');
      }
    }
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<StaffRegisterInput>({
    resolver: zodResolver(StaffRegisterInputSchema),
  });

  const onSubmit = async (data: StaffRegisterInput) => {
    if (!token) {
      setErrorMsg('No token found. Cannot submit registration.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    const res = await api.post<{ accessToken: string; refreshToken: string; user: UserContext }>(
      `/auth/register/staff?token=${encodeURIComponent(token)}`,
      data
    );
    setLoading(false);

    if (res.success && res.data) {
      setSuccessMsg('Registration completed successfully! Redirecting...');
      setTokens(res.data.accessToken, res.data.refreshToken);
      setUserContext(res.data.user);
      setTimeout(() => {
        window.location.href = '/dashboard';
      }, 1500);
    } else {
      setErrorMsg(res.error?.message || 'Registration failed.');
    }
  };

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center p-6 bg-slate-950 overflow-hidden">
      {/* Background spot light */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(99,102,241,0.06)_0%,transparent_60%)]" />

      <div className="relative z-10 w-full max-w-md bg-slate-900/40 backdrop-blur-xl p-8 rounded-3xl border border-slate-800/80 shadow-2xl space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center font-bold text-white shadow-md shadow-indigo-500/10 mb-2">
            E
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
            Join the Team
          </h1>
          <p className="text-sm text-slate-400">Complete your registration to access your portal</p>
        </div>

        {errorMsg && (
          <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs px-4 py-3 rounded-xl">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="bg-green-500/10 border border-green-500/20 text-green-400 text-xs px-4 py-3 rounded-xl">
            {successMsg}
          </div>
        )}

        {token && !successMsg && (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">First Name</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-600" />
                  <input
                    type="text"
                    placeholder="Jane"
                    required
                    {...register('firstName')}
                    className="w-full bg-slate-950/60 border border-slate-800 rounded-xl pl-10 pr-4 py-3 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                  />
                </div>
                {errors.firstName && (
                  <span className="text-red-400 text-xxs block">{errors.firstName.message}</span>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Last Name</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-600" />
                  <input
                    type="text"
                    placeholder="Doe"
                    required
                    {...register('lastName')}
                    className="w-full bg-slate-950/60 border border-slate-800 rounded-xl pl-10 pr-4 py-3 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                  />
                </div>
                {errors.lastName && (
                  <span className="text-red-400 text-xxs block">{errors.lastName.message}</span>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Phone (Optional)</label>
              <div className="relative">
                <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-600" />
                <input
                  type="tel"
                  placeholder="+1 (555) 019-2834"
                  {...register('phone')}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl pl-10 pr-4 py-3 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                />
              </div>
              {errors.phone && (
                <span className="text-red-400 text-xxs block">{errors.phone.message}</span>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-300">Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-600" />
                <input
                  type="password"
                  placeholder="••••••••"
                  required
                  {...register('password')}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl pl-10 pr-4 py-3 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                />
              </div>
              {errors.password && (
                <span className="text-red-400 text-xxs block">{errors.password.message}</span>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 text-white font-medium rounded-xl py-3 shadow-lg shadow-indigo-500/20 active:scale-[0.98] transition duration-200 text-sm mt-4 flex items-center justify-center gap-2"
            >
              <Shield className="w-4 h-4" />
              {loading ? 'Completing Registration...' : 'Complete Registration'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
