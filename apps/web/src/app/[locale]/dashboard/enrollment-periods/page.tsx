'use client';

import { useState, useEffect } from 'react';
import { api } from '../../../../lib/api';
import { Calendar, Users, DollarSign, Plus, Link as LinkIcon, X, Copy, Check } from 'lucide-react';

interface EnrollmentPeriod {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  capacity: number;
  feeStructure: {
    registrationFee?: number;
    monthlyTuition?: number;
    materialFee?: number;
  };
  status: string;
}

export default function EnrollmentPeriodsPage() {
  const [periods, setPeriods] = useState<EnrollmentPeriod[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  // Modal states
  const [createOpen, setCreateOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<EnrollmentPeriod | null>(null);
  const [shareData, setShareData] = useState<{ sharableLink: string; qrCodeUrl: string } | null>(null);
  const [shareLoading, setShareLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  // Form states
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [capacity, setCapacity] = useState(20);
  const [registrationFee, setRegistrationFee] = useState(100);
  const [monthlyTuition, setMonthlyTuition] = useState(500);
  const [materialFee, setMaterialFee] = useState(50);
  const [formLoading, setFormLoading] = useState(false);

  useEffect(() => {
    loadPeriods();
  }, []);

  async function loadPeriods() {
    setLoading(true);
    const res = await api.get<EnrollmentPeriod[]>('/enrollment-periods');
    if (res.success && res.data) {
      setPeriods(res.data);
    } else {
      setErrorMsg(res.error?.message || 'Failed to load enrollment periods.');
    }
    setLoading(false);
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormLoading(true);
    setErrorMsg(null);

    const data = {
      name,
      startDate: new Date(startDate).toISOString(),
      endDate: new Date(endDate).toISOString(),
      capacity: Number(capacity),
      feeStructure: {
        registrationFee: Number(registrationFee),
        monthlyTuition: Number(monthlyTuition),
        materialFee: Number(materialFee),
      }
    };

    const res = await api.post('/enrollment-periods', data);
    setFormLoading(false);

    if (res.success) {
      setCreateOpen(false);
      // Reset form
      setName('');
      setStartDate('');
      setEndDate('');
      setCapacity(20);
      setRegistrationFee(100);
      setMonthlyTuition(500);
      setMaterialFee(50);
      loadPeriods();
    } else {
      setErrorMsg(res.error?.message || 'Failed to create enrollment period.');
    }
  };

  const handleShare = async (period: EnrollmentPeriod) => {
    setSelectedPeriod(period);
    setShareOpen(true);
    setShareLoading(true);
    setShareData(null);
    setCopied(false);

    const res = await api.get<{ sharableLink: string; qrCodeUrl: string }>(`/enrollment-periods/${period.id}/link`);
    setShareLoading(false);

    if (res.success && res.data) {
      setShareData(res.data);
      // Refresh status from draft to active locally
      loadPeriods();
    } else {
      setErrorMsg(res.error?.message || 'Failed to generate sharing credentials.');
    }
  };

  const copyToClipboard = () => {
    if (shareData?.sharableLink) {
      navigator.clipboard.writeText(shareData.sharableLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <main className="relative flex min-h-screen flex-col bg-slate-950 text-slate-100 p-6 md:p-8">
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-indigo-500/5 blur-[120px] rounded-full pointer-events-none" />

      {/* Breadcrumb / Top Bar */}
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <a href="/dashboard" className="text-xs text-indigo-400 hover:underline">← Back to Dashboard</a>
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent mt-1">
            Enrollment Periods
          </h1>
          <p className="text-sm text-slate-400">Configure and share institute admission campaigns</p>
        </div>

        <button
          onClick={() => setCreateOpen(true)}
          className="flex items-center justify-center gap-2 px-5 py-3 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-medium rounded-xl shadow-lg shadow-indigo-500/10 active:scale-[0.98] transition duration-200 text-sm"
        >
          <Plus className="w-4 h-4" />
          Create Period
        </button>
      </div>

      {errorMsg && (
        <div className="relative z-10 bg-red-500/10 border border-red-500/20 text-red-400 text-xs px-4 py-3 rounded-xl mb-6 max-w-xl">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="text-slate-500 italic">Loading enrollment campaigns...</div>
      ) : periods.length === 0 ? (
        <div className="relative z-10 border border-dashed border-slate-800 p-12 text-center rounded-3xl bg-slate-900/10 backdrop-blur-xl">
          <p className="text-sm text-slate-500">No enrollment periods created yet. Click "Create Period" to get started.</p>
        </div>
      ) : (
        <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-6">
          {periods.map((p) => (
            <div key={p.id} className="bg-slate-900/40 backdrop-blur-xl border border-slate-800/80 p-6 rounded-3xl shadow-xl flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex justify-between items-start">
                  <h3 className="text-lg font-bold text-slate-200">{p.name}</h3>
                  <span className={`px-2.5 py-1 rounded-full text-xxs font-semibold uppercase tracking-wider ${
                    p.status === 'ACTIVE' 
                      ? 'bg-green-500/10 text-green-400 border border-green-500/20' 
                      : 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20'
                  }`}>
                    {p.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs text-slate-400">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-slate-600 shrink-0" />
                    <span>
                      {new Date(p.startDate).toLocaleDateString()} - {new Date(p.endDate).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-slate-600 shrink-0" />
                    <span>Capacity: {p.capacity} children</span>
                  </div>
                </div>

                <div className="border-t border-slate-800/60 pt-4 space-y-2">
                  <h4 className="text-xxs font-bold text-slate-500 uppercase tracking-widest">Fee Structure</h4>
                  <div className="grid grid-cols-3 gap-2 text-xxs text-slate-300">
                    <div className="bg-slate-950/40 p-2.5 rounded-xl border border-slate-900/60">
                      <span className="text-slate-500 block">Registration</span>
                      <span className="font-semibold text-slate-200 font-mono">${p.feeStructure?.registrationFee ?? 0}</span>
                    </div>
                    <div className="bg-slate-950/40 p-2.5 rounded-xl border border-slate-900/60">
                      <span className="text-slate-500 block">Monthly Tuition</span>
                      <span className="font-semibold text-slate-200 font-mono">${p.feeStructure?.monthlyTuition ?? 0}</span>
                    </div>
                    <div className="bg-slate-950/40 p-2.5 rounded-xl border border-slate-900/60">
                      <span className="text-slate-500 block">Materials</span>
                      <span className="font-semibold text-slate-200 font-mono">${p.feeStructure?.materialFee ?? 0}</span>
                    </div>
                  </div>
                </div>
              </div>

              <button
                onClick={() => handleShare(p)}
                className="w-full flex items-center justify-center gap-2 py-3 bg-slate-950 hover:bg-slate-900 border border-slate-800/80 rounded-xl text-xs font-semibold text-slate-300 hover:text-white transition duration-200"
              >
                <LinkIcon className="w-3.5 h-3.5" />
                Share Enrollment Link
              </button>
            </div>
          ))}
        </div>
      )}

      {/* CREATE PERIOD MODAL */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-2xl space-y-6">
            <button
              onClick={() => setCreateOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <h2 className="text-2xl font-bold bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
                Create Enrollment Campaign
              </h2>
              <p className="text-xs text-slate-400">Setup application dates, capacity targets, and fee profiles</p>
            </div>

            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Campaign Name</label>
                <input
                  type="text"
                  required
                  placeholder="Fall 2026 Admissions"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 placeholder:text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Start Date</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">End Date</label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Max Capacity (Children)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 text-sm"
                />
              </div>

              <div className="border-t border-slate-800/80 pt-4 space-y-3">
                <h4 className="text-xs font-bold text-indigo-400 uppercase tracking-wider">Fee Structure ($ USD)</h4>
                
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label className="text-xxs text-slate-400">Registration</label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={registrationFee}
                      onChange={(e) => setRegistrationFee(Number(e.target.value))}
                      className="w-full bg-slate-950/60 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-200 focus:outline-none text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xxs text-slate-400">Monthly Tuition</label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={monthlyTuition}
                      onChange={(e) => setMonthlyTuition(Number(e.target.value))}
                      className="w-full bg-slate-950/60 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-200 focus:outline-none text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xxs text-slate-400">Material Fee</label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={materialFee}
                      onChange={(e) => setMaterialFee(Number(e.target.value))}
                      className="w-full bg-slate-950/60 border border-slate-800 rounded-lg px-2.5 py-2 text-slate-200 focus:outline-none text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={formLoading}
                className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 text-white font-medium rounded-xl py-3 shadow-lg shadow-indigo-500/20 transition text-sm mt-2"
              >
                {formLoading ? 'Creating Campaign...' : 'Create Campaign'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* SHARE / LINK PREVIEW MODAL */}
      {shareOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-2xl space-y-6 text-center">
            <button
              onClick={() => setShareOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white transition"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <h2 className="text-xl font-bold bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
                Admission Sharable Credentials
              </h2>
              <p className="text-xs text-slate-400 mt-1">Scan or copy to open public enrollment wizard</p>
            </div>

            {shareLoading ? (
              <div className="py-12 text-slate-500 italic text-sm">Generating signed tokens and QR assets...</div>
            ) : shareData ? (
              <div className="space-y-6 flex flex-col items-center">
                {/* QR Code Container */}
                <div className="w-48 h-48 bg-white p-3 rounded-2xl shadow-inner border border-slate-800 flex items-center justify-center overflow-hidden">
                  <img src={shareData.qrCodeUrl} alt="Enrollment QR Code" className="w-full h-full object-contain" />
                </div>

                {/* Sharable Link Copy Bar */}
                <div className="w-full flex gap-2 bg-slate-950 border border-slate-800 rounded-xl p-1">
                  <input
                    type="text"
                    readOnly
                    value={shareData.sharableLink}
                    className="flex-1 bg-transparent px-3 text-xs text-slate-400 focus:outline-none select-all font-mono"
                  />
                  <button
                    onClick={copyToClipboard}
                    className="flex items-center justify-center w-10 h-10 bg-slate-900 border border-slate-800 rounded-lg text-indigo-400 hover:bg-slate-800 transition"
                  >
                    {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-red-400 text-xs">Failed to load link credentials.</div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
