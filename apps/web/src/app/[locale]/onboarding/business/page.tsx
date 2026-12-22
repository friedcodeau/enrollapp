'use client';
/* eslint-disable @next/next/no-img-element */

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CompleteBusinessProfileInputSchema, CompleteBusinessProfileInput } from '@enroll/shared';
import { api, setUserContext, UserContext } from '../../../../lib/api';

export default function BusinessOnboardingPage() {
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<CompleteBusinessProfileInput>({
    resolver: zodResolver(CompleteBusinessProfileInputSchema),
  });

  useEffect(() => {
    async function loadData() {
      const res = await api.get<UserContext>('/profiles/me');
      setFetching(false);
      if (res.success && res.data) {
        const u = res.data;
        setValue('name', u.organization?.name || '');
        setValue('address', u.organization?.address || '');
        setValue('phone', u.organization?.phone || '');
        setValue('logoUrl', u.organization?.logoUrl || '');
        setValue('firstName', u.profile?.firstName || '');
        setValue('lastName', u.profile?.lastName || '');
        setValue('ownerPhone', u.phone || '');
        
        if (u.organization?.logoUrl) {
          setLogoPreview(u.organization.logoUrl);
        }
      } else {
        // Redirect to login if unauthenticated
        window.location.href = '/login';
      }
    }
    loadData();
  }, [setValue]);

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setLogoFile(file);
      setLogoPreview(URL.createObjectURL(file));
    }
  };

  const toBase64 = (file: File) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const base64 = (reader.result as string).split(',')[1];
      resolve(base64);
    };
    reader.onerror = reject;
  });

  const onSubmit = async (data: CompleteBusinessProfileInput) => {
    setLoading(true);
    setErrorMsg(null);

    try {
      let finalLogoUrl = data.logoUrl || '';

      // Upload logo if new file selected
      if (logoFile) {
        const base64Data = await toBase64(logoFile);
        const uploadRes = await api.post<{ url: string }>('/profiles/upload', {
          filename: logoFile.name,
          contentType: logoFile.type,
          base64Data,
        });

        if (uploadRes.success && uploadRes.data?.url) {
          finalLogoUrl = uploadRes.data.url;
        } else {
          setErrorMsg(uploadRes.error?.message || 'Failed to upload logo.');
          setLoading(false);
          return;
        }
      }

      // Submit completed profile
      const res = await api.put<UserContext>('/profiles/business', {
        ...data,
        logoUrl: finalLogoUrl,
      });
      setLoading(false);

      if (res.success && res.data) {
        // Update user context in storage
        setUserContext(res.data);
        window.location.href = '/dashboard';
      } else {
        setErrorMsg(res.error?.message || 'Failed to update business profile.');
      }
    } catch {
      setLoading(false);
      setErrorMsg('An unexpected error occurred.');
    }
  };

  if (fetching) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400">
        Loading onboarding profile...
      </main>
    );
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center p-6 bg-slate-950 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(99,102,241,0.05)_0%,transparent_60%)]" />

      <div className="relative z-10 w-full max-w-lg bg-slate-900/40 backdrop-blur-xl p-8 rounded-3xl border border-slate-800/80 shadow-2xl space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
            Complete Business Profile
          </h1>
          <p className="text-sm text-slate-400">Setup institute information and director contacts</p>
        </div>

        {errorMsg && (
          <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs px-4 py-3 rounded-xl">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="flex flex-col items-center space-y-3">
            <div className="w-24 h-24 rounded-2xl bg-slate-950/80 border border-slate-800 flex items-center justify-center overflow-hidden relative group">
              {logoPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoPreview} alt="School Logo" className="w-full h-full object-cover" />
              ) : (
                <span className="text-slate-600 text-xxs font-semibold">LOGO</span>
              )}
            </div>
            <label className="cursor-pointer text-xs font-semibold text-indigo-400 hover:text-indigo-300">
              Upload School Logo
              <input type="file" accept="image/*" onChange={handleLogoChange} className="hidden" />
            </label>
          </div>

          <div className="border-t border-slate-800/80 my-4 pt-4">
            <h3 className="text-sm font-semibold text-indigo-400 mb-3">Organization Details</h3>
            
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Institute Name</label>
                <input
                  type="text"
                  {...register('name')}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                />
                {errors.name && (
                  <span className="text-red-400 text-xxs block">{errors.name.message}</span>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Address</label>
                <input
                  type="text"
                  placeholder="123 Education Way, City, State"
                  {...register('address')}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                />
                {errors.address && (
                  <span className="text-red-400 text-xxs block">{errors.address.message}</span>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Institute Contact Phone</label>
                <input
                  type="text"
                  placeholder="+1 555-987-6543"
                  {...register('phone')}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                />
                {errors.phone && (
                  <span className="text-red-400 text-xxs block">{errors.phone.message}</span>
                )}
              </div>
            </div>
          </div>

          <div className="border-t border-slate-800/80 my-4 pt-4">
            <h3 className="text-sm font-semibold text-purple-400 mb-3">Director Profile</h3>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">First Name</label>
                  <input
                    type="text"
                    {...register('firstName')}
                    className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                  />
                  {errors.firstName && (
                    <span className="text-red-400 text-xxs block">{errors.firstName.message}</span>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Last Name</label>
                  <input
                    type="text"
                    {...register('lastName')}
                    className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                  />
                  {errors.lastName && (
                    <span className="text-red-400 text-xxs block">{errors.lastName.message}</span>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Director Contact Phone</label>
                <input
                  type="text"
                  placeholder="+1 555-019-2834"
                  {...register('ownerPhone')}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                />
                {errors.ownerPhone && (
                  <span className="text-red-400 text-xxs block">{errors.ownerPhone.message}</span>
                )}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 text-white font-medium rounded-xl py-3 shadow-lg shadow-indigo-500/20 active:scale-[0.98] transition duration-200 text-sm mt-4"
          >
            {loading ? 'Saving Onboarding...' : 'Save & Continue to Dashboard'}
          </button>
        </form>
      </div>
    </main>
  );
}
