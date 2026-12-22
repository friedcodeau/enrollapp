'use client';
/* eslint-disable @next/next/no-img-element */

import { useState, useEffect } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CompleteParentProfileInputSchema, CompleteParentProfileInput } from '@enroll/shared';
import { api, setUserContext, UserContext } from '../../../../lib/api';
import { Plus, Trash2 } from 'lucide-react';

export default function ParentOnboardingPage() {
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<CompleteParentProfileInput>({
    resolver: zodResolver(CompleteParentProfileInputSchema),
    defaultValues: {
      emergencyContacts: [{ name: '', phone: '', relationship: '' }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'emergencyContacts',
  });

  useEffect(() => {
    async function loadData() {
      const res = await api.get<UserContext>('/profiles/me');
      setFetching(false);
      if (res.success && res.data) {
        const u = res.data;
        setValue('firstName', u.profile?.firstName || '');
        setValue('lastName', u.profile?.lastName || '');
        setValue('phone', u.phone || '');
        setValue('avatarUrl', u.profile?.avatarUrl || '');
        setValue('spouseFirstName', u.profile?.spouseFirstName || '');
        setValue('spouseLastName', u.profile?.spouseLastName || '');
        setValue('spousePhone', u.profile?.spousePhone || '');
        setValue('spouseEmail', u.profile?.spouseEmail || '');
        
        if (u.profile?.emergencyContacts && JSON.parse(JSON.stringify(u.profile.emergencyContacts)).length > 0) {
          setValue('emergencyContacts', JSON.parse(JSON.stringify(u.profile.emergencyContacts)));
        }

        if (u.profile?.avatarUrl) {
          setAvatarPreview(u.profile.avatarUrl);
        }
      } else {
        window.location.href = '/login';
      }
    }
    loadData();
  }, [setValue]);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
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

  const onSubmit = async (data: CompleteParentProfileInput) => {
    setLoading(true);
    setErrorMsg(null);

    try {
      let finalAvatarUrl = data.avatarUrl || '';

      if (avatarFile) {
        const base64Data = await toBase64(avatarFile);
        const uploadRes = await api.post<{ url: string }>('/profiles/upload', {
          filename: avatarFile.name,
          contentType: avatarFile.type,
          base64Data,
        });

        if (uploadRes.success && uploadRes.data?.url) {
          finalAvatarUrl = uploadRes.data.url;
        } else {
          setErrorMsg(uploadRes.error?.message || 'Failed to upload photo.');
          setLoading(false);
          return;
        }
      }

      const res = await api.put<UserContext>('/profiles/parent', {
        ...data,
        avatarUrl: finalAvatarUrl,
      });
      setLoading(false);

      if (res.success && res.data) {
        setUserContext(res.data);
        window.location.href = '/dashboard';
      } else {
        setErrorMsg(res.error?.message || 'Failed to update parent profile.');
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
            Complete Parent Profile
          </h1>
          <p className="text-sm text-slate-400">Setup emergency contacts and optional spouse details</p>
        </div>

        {errorMsg && (
          <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs px-4 py-3 rounded-xl">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="flex flex-col items-center space-y-3">
            <div className="w-24 h-24 rounded-full bg-slate-950/80 border border-slate-800 flex items-center justify-center overflow-hidden relative group">
              {avatarPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarPreview} alt="Parent Avatar" className="w-full h-full object-cover" />
              ) : (
                <span className="text-slate-600 text-xxs font-semibold">PHOTO</span>
              )}
            </div>
            <label className="cursor-pointer text-xs font-semibold text-purple-400 hover:text-purple-300">
              Upload Profile Image
              <input type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
            </label>
          </div>

          <div className="border-t border-slate-800/80 my-4 pt-4">
            <h3 className="text-sm font-semibold text-indigo-400 mb-3">Primary Parent Details</h3>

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

            <div className="space-y-1 mt-3">
              <label className="text-xs font-semibold text-slate-300">Contact Phone</label>
              <input
                type="text"
                placeholder="+1 555-222-3333"
                {...register('phone')}
                className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
              />
              {errors.phone && (
                <span className="text-red-400 text-xxs block">{errors.phone.message}</span>
              )}
            </div>
          </div>

          <div className="border-t border-slate-800/80 my-4 pt-4">
            <h3 className="text-sm font-semibold text-slate-400 mb-3">Spouse / Secondary Parent (Optional)</h3>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Spouse First Name</label>
                <input
                  type="text"
                  {...register('spouseFirstName')}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Spouse Last Name</label>
                <input
                  type="text"
                  {...register('spouseLastName')}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mt-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Spouse Phone</label>
                <input
                  type="text"
                  placeholder="+1 555-333-4444"
                  {...register('spousePhone')}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Spouse Email</label>
                <input
                  type="email"
                  placeholder="spouse@example.com"
                  {...register('spouseEmail')}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-800/80 my-4 pt-4">
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-sm font-semibold text-purple-400">Emergency Contacts</h3>
              <button
                type="button"
                onClick={() => append({ name: '', phone: '', relationship: '' })}
                className="flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Add Row
              </button>
            </div>

            <div className="space-y-3">
              {fields.map((item, index) => (
                <div key={item.id} className="grid grid-cols-12 gap-2 items-center bg-slate-950/40 p-3 rounded-xl border border-slate-900">
                  <div className="col-span-4 space-y-1">
                    <input
                      type="text"
                      placeholder="Contact Name"
                      {...register(`emergencyContacts.${index}.name` as const)}
                      className="w-full bg-slate-950/80 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500 text-xs"
                    />
                  </div>
                  <div className="col-span-4 space-y-1">
                    <input
                      type="text"
                      placeholder="Phone"
                      {...register(`emergencyContacts.${index}.phone` as const)}
                      className="w-full bg-slate-950/80 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500 text-xs"
                    />
                  </div>
                  <div className="col-span-3 space-y-1">
                    <input
                      type="text"
                      placeholder="Relation"
                      {...register(`emergencyContacts.${index}.relationship` as const)}
                      className="w-full bg-slate-950/80 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500 text-xs"
                    />
                  </div>
                  <div className="col-span-1 text-center">
                    {fields.length > 1 && (
                      <button
                        type="button"
                        onClick={() => remove(index)}
                        className="text-red-400 hover:text-red-300 transition duration-150"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {errors.emergencyContacts && (
                <span className="text-red-400 text-xxs block">{errors.emergencyContacts.message || 'At least one contact is required.'}</span>
              )}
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
