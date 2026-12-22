'use client';

import { useState, useEffect } from 'react';
import { api } from '../../../../lib/api';
import {
  ArrowLeft,
  Loader2,
  Building,
  Plus,
  Phone,
  MapPin,
  Check,
  AlertCircle
} from 'lucide-react';

interface Branch {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  settings: Record<string, unknown> | null;
  createdAt: string;
}

export default function BranchesPage() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');

  useEffect(() => {
    fetchBranches();
  }, []);

  async function fetchBranches() {
    setLoading(true);
    const res = await api.get<Branch[]>('/operations/branches');
    if (res.success && res.data) {
      setBranches(res.data);
    } else {
      setErrorMsg(res.error?.message || 'Failed to retrieve branches.');
    }
    setLoading(false);
  }

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setActionLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const res = await api.post<Branch>('/operations/branches', {
      name: name.trim(),
      address: address.trim() || undefined,
      phone: phone.trim() || undefined
    });
    setActionLoading(false);

    if (res.success) {
      setSuccessMsg(`Branch "${name}" created successfully. It operates independently.`);
      setName('');
      setAddress('');
      setPhone('');
      await fetchBranches();
    } else {
      setErrorMsg(res.error?.message || 'Failed to create branch.');
    }
  };

  return (
    <main className="relative min-h-screen bg-slate-950 text-slate-100 p-6">
      {/* Background glow effects */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-indigo-500/5 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-purple-500/5 blur-[120px] rounded-full pointer-events-none" />

      <div className="relative z-10 max-w-5xl mx-auto space-y-6">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-800/60 pb-6">
          <div className="space-y-1">
            <a href="/dashboard" className="flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300 transition w-fit mb-2">
              <ArrowLeft className="w-3.5 h-3.5" /> Dashboard
            </a>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent flex items-center gap-2">
              <Building className="w-6 h-6 text-indigo-400" /> Multi-Branch Portal
            </h1>
            <p className="text-xs text-slate-500">Add and manage additional institute branches. Each branch operates independently with its own students and staff directories.</p>
          </div>
        </div>

        {/* Status Alerts */}
        {errorMsg && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs rounded-2xl p-4 flex justify-between items-center">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
            </span>
            <button onClick={() => setErrorMsg(null)} className="text-xxs uppercase tracking-wider hover:underline">Dismiss</button>
          </div>
        )}
        {successMsg && (
          <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs rounded-2xl p-4 flex justify-between items-center">
            <span className="flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" /> {successMsg}
            </span>
            <button onClick={() => setSuccessMsg(null)} className="text-xxs uppercase tracking-wider hover:underline">Dismiss</button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          
          {/* Create Branch Form */}
          <div className="lg:col-span-1 bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl backdrop-blur-xl shadow-xl space-y-4">
            <h2 className="text-sm font-bold text-slate-200 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-indigo-400" /> Register Branch
            </h2>

            <form onSubmit={handleCreateBranch} className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Branch Name</label>
                <input
                  type="text"
                  placeholder="e.g. Sunny Days West Campus"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Campus Address</label>
                <input
                  type="text"
                  placeholder="e.g. 456 Learning Blvd"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Branch Contact Phone</label>
                <input
                  type="text"
                  placeholder="e.g. +1 555-010-0202"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={actionLoading}
                className="w-full bg-gradient-to-tr from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 disabled:opacity-45 text-white rounded-xl py-2.5 text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-lg shadow-indigo-500/10"
              >
                {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Instantiate Campus'}
              </button>
            </form>
          </div>

          {/* Branches list */}
          <div className="lg:col-span-2 space-y-4">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Active Institute Campuses</h3>

            {loading ? (
              <div className="flex h-40 items-center justify-center text-slate-500 italic text-xs">
                <Loader2 className="w-6 h-6 animate-spin text-indigo-400 mr-2" />
                Retrieving campuses ledger...
              </div>
            ) : branches.length === 0 ? (
              <div className="bg-slate-900/20 border border-slate-800/80 rounded-3xl p-12 text-center text-slate-500 text-xs italic">
                No secondary branches created yet. Use the registration form to add your first branch.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {branches.map(b => (
                  <div key={b.id} className="bg-slate-900/30 border border-slate-800/80 p-5 rounded-2xl backdrop-blur-xl space-y-3 flex flex-col justify-between hover:border-slate-700/60 transition">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
                          <Building className="w-4 h-4 text-indigo-400" />
                        </div>
                        <h4 className="text-xs font-bold text-slate-200 truncate">{b.name}</h4>
                      </div>

                      <div className="space-y-1 text-slate-400 text-[10px]">
                        {b.address && (
                          <p className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-600 shrink-0" /> {b.address}
                          </p>
                        )}
                        {b.phone && (
                          <p className="flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5 text-slate-600 shrink-0" /> {b.phone}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="border-t border-slate-800/60 pt-2 text-[9px] text-slate-500 font-mono flex justify-between">
                      <span>ID: {b.id.substring(0, 8).toUpperCase()}</span>
                      <span>Created: {new Date(b.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

      </div>
    </main>
  );
}
