'use client';

import { useState, useEffect } from 'react';
import { api, UserContext } from '../../../../lib/api';
import {
  ArrowLeft,
  Loader2,
  Download,
  DollarSign,
  Users,
  Award,
  Building,
  TrendingUp,
  AlertCircle
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  LineChart,
  Line,
  CartesianGrid
} from 'recharts';

interface BranchOption {
  id: string;
  name: string;
  room?: string | null;
}

interface AnalyticsMetrics {
  enrollmentRates: { name: string; enrolled: number; capacity: number; rate: number }[];
  attendanceTrends: { date: string; presentRate: number; lateRate: number; absentRate: number }[];
  revenueSummary: { periodName: string; invoiced: number; collected: number; outstanding: number }[];
  capacityUtilization: { name: string; enrolled: number; capacity: number }[];
}

export default function AnalyticsPage() {
  const [isMounted, setIsMounted] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserContext | null>(null);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  
  // Metrics states
  const [metrics, setMetrics] = useState<AnalyticsMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportLoading, setExportLoading] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form states for attendance export
  const [classes, setClasses] = useState<BranchOption[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Form states for financial export
  const [periods, setPeriods] = useState<BranchOption[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState('');

  useEffect(() => {
    setIsMounted(true);
    async function init() {
      const profileRes = await api.get<UserContext>('/profiles/me');
      if (profileRes.success && profileRes.data) {
        const user = profileRes.data;
        setCurrentUser(user);

        if (user.role === 'OWNER') {
          const branchesRes = await api.get<BranchOption[]>('/operations/branches');
          if (branchesRes.success && branchesRes.data) {
            setBranches(branchesRes.data);
          }
        }

        await fetchAnalytics(user.organizationId || '');
        await fetchExportDropdowns();
      } else {
        window.location.href = '/login';
      }
    }
    init();
  }, []);

  async function fetchAnalytics(branchId: string) {
    setLoading(true);
    const query = branchId ? `?branchId=${branchId}` : '';
    const res = await api.get<AnalyticsMetrics>(`/operations/analytics${query}`);
    if (res.success && res.data) {
      setMetrics(res.data);
    } else {
      setErrorMsg('Failed to load analytics metrics.');
    }
    setLoading(false);
  }

  async function fetchExportDropdowns() {
    const classRes = await api.get<BranchOption[]>('/classes');
    if (classRes.success && classRes.data) {
      setClasses(classRes.data);
      if (classRes.data.length > 0) setSelectedClassId(classRes.data[0].id);
    }

    const periodsRes = await api.get<BranchOption[]>('/enrollment-periods');
    if (periodsRes.success && periodsRes.data) {
      setPeriods(periodsRes.data);
      if (periodsRes.data.length > 0) setSelectedPeriodId(periodsRes.data[0].id);
    }

    // Default dates
    const end = new Date().toISOString().split('T')[0];
    const startObj = new Date();
    startObj.setDate(startObj.getDate() - 30);
    const start = startObj.toISOString().split('T')[0];
    setStartDate(start);
    setEndDate(end);
  }

  const handleBranchChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    setSelectedBranchId(val);
    await fetchAnalytics(val);
  };

  const handleAttendanceExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClassId || !startDate || !endDate) return;

    setExportLoading('attendance');
    try {
      const token = localStorage.getItem('accessToken');
      const response = await fetch(
        `/api/v1/operations/exports/attendance?classId=${selectedClassId}&startDate=${startDate}&endDate=${endDate}`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );
      if (!response.ok) throw new Error('CSV generation failed');

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `attendance-export-${selectedClassId.substring(0, 8)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      setErrorMsg('Failed to download CSV report.');
    } finally {
      setExportLoading(null);
    }
  };

  const handleFinancialExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPeriodId) return;

    setExportLoading('financial');
    try {
      const token = localStorage.getItem('accessToken');
      const response = await fetch(
        `/api/v1/operations/exports/financial?periodId=${selectedPeriodId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );
      if (!response.ok) throw new Error('PDF generation failed');

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `financial-summary-${selectedPeriodId.substring(0, 8)}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      setErrorMsg('Failed to download PDF report.');
    } finally {
      setExportLoading(null);
    }
  };

  if (!isMounted) return null;

  return (
    <main className="relative min-h-screen bg-slate-950 text-slate-100 p-6">
      {/* Background radial highlight */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-indigo-500/5 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-purple-500/5 blur-[120px] rounded-full pointer-events-none" />

      <div className="relative z-10 max-w-7xl mx-auto space-y-6">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-800/60 pb-6">
          <div className="space-y-1">
            <a href="/dashboard" className="flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300 transition w-fit mb-2">
              <ArrowLeft className="w-3.5 h-3.5" /> Dashboard
            </a>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
              Business Intelligence & Analytics
            </h1>
            <p className="text-xs text-slate-500">Consolidated analytics reports, attendance trends, financial bookkeeping summaries, and data exports.</p>
          </div>

          {/* Branch Selector for OWNER */}
          {currentUser && currentUser.role === 'OWNER' && (
            <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 p-1.5 rounded-2xl">
              <Building className="w-4 h-4 text-indigo-400 ml-2" />
              <select
                value={selectedBranchId}
                onChange={handleBranchChange}
                className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none"
              >
                <option value="">Consolidated (All Branches)</option>
                <option value={currentUser.organizationId ?? ''}>Main Organization</option>
                {branches.map(b => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs rounded-2xl p-4 flex justify-between items-center">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
            </span>
            <button onClick={() => setErrorMsg(null)} className="text-xxs uppercase tracking-wider hover:underline">Dismiss</button>
          </div>
        )}

        {loading ? (
          <div className="flex h-80 items-center justify-center text-slate-500 italic text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-400 mr-2" />
            Compiling metric structures...
          </div>
        ) : metrics && (
          <div className="space-y-6">
            
            {/* Top Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl backdrop-blur-xl flex items-center gap-4">
                <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 shrink-0">
                  <Users className="w-5 h-5 text-indigo-400" />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Enrollment Rate</span>
                  <h3 className="text-lg font-bold text-slate-200 mt-0.5">
                    {metrics.enrollmentRates.length > 0 
                      ? `${(metrics.enrollmentRates.reduce((acc, val) => acc + val.rate, 0) / metrics.enrollmentRates.length).toFixed(1)}%`
                      : '0.0%'}
                  </h3>
                </div>
              </div>

              <div className="bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl backdrop-blur-xl flex items-center gap-4">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 flex items-center justify-center border border-emerald-500/20 shrink-0">
                  <TrendingUp className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Daily Attendance</span>
                  <h3 className="text-lg font-bold text-slate-200 mt-0.5">
                    {metrics.attendanceTrends.length > 0 
                      ? `${metrics.attendanceTrends[metrics.attendanceTrends.length - 1]?.presentRate.toFixed(1)}%`
                      : '0.0%'}
                  </h3>
                </div>
              </div>

              <div className="bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl backdrop-blur-xl flex items-center gap-4">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/10 flex items-center justify-center border border-amber-500/20 shrink-0">
                  <DollarSign className="w-5 h-5 text-amber-400" />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Invoiced Revenue</span>
                  <h3 className="text-lg font-bold text-slate-200 mt-0.5">
                    ${metrics.revenueSummary.reduce((acc, val) => acc + val.invoiced, 0).toLocaleString()}
                  </h3>
                </div>
              </div>

              <div className="bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl backdrop-blur-xl flex items-center gap-4">
                <div className="w-10 h-10 rounded-2xl bg-purple-500/10 flex items-center justify-center border border-purple-500/20 shrink-0">
                  <Award className="w-5 h-5 text-purple-400" />
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Class Rooms</span>
                  <h3 className="text-lg font-bold text-slate-200 mt-0.5">
                    {metrics.capacityUtilization.length} Classes
                  </h3>
                </div>
              </div>
            </div>

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* Enrollment rates bar chart */}
              <div className="bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl backdrop-blur-xl space-y-4">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Enrollment Rate (Enrolled vs Capacity)</h3>
                <div className="h-64">
                  {metrics.enrollmentRates.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-slate-500 text-xs italic">No campaign periods found</div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={metrics.enrollmentRates} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <XAxis dataKey="name" stroke="#64748b" fontSize={9} />
                        <YAxis stroke="#64748b" fontSize={9} />
                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} labelStyle={{ fontSize: '10px', color: '#94a3b8' }} itemStyle={{ fontSize: '11px' }} />
                        <Legend wrapperStyle={{ fontSize: '9px' }} />
                        <Bar dataKey="enrolled" fill="#6366f1" radius={[4, 4, 0, 0]} name="Approved Enrolls" />
                        <Bar dataKey="capacity" fill="#1e293b" radius={[4, 4, 0, 0]} name="Max Slots Capacity" />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Attendance trends line chart */}
              <div className="bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl backdrop-blur-xl space-y-4">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Attendance Trends (Rolling 30 Days)</h3>
                <div className="h-64">
                  {metrics.attendanceTrends.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-slate-500 text-xs italic">No attendance data collected in the last 30 days</div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={metrics.attendanceTrends} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="date" stroke="#64748b" fontSize={9} />
                        <YAxis stroke="#64748b" fontSize={9} domain={[0, 100]} unit="%" />
                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} labelStyle={{ fontSize: '10px', color: '#94a3b8' }} itemStyle={{ fontSize: '11px' }} />
                        <Legend wrapperStyle={{ fontSize: '9px' }} />
                        <Line type="monotone" dataKey="presentRate" stroke="#10b981" strokeWidth={2} dot={{ r: 2 }} name="Present %" />
                        <Line type="monotone" dataKey="lateRate" stroke="#f59e0b" strokeWidth={2} dot={{ r: 2 }} name="Late / Tardy %" />
                        <Line type="monotone" dataKey="absentRate" stroke="#ef4444" strokeWidth={2} dot={{ r: 2 }} name="Absent %" />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Revenue breakdown per period */}
              <div className="bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl backdrop-blur-xl space-y-4">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Revenue Breakdown (Invoiced vs Collected)</h3>
                <div className="h-64">
                  {metrics.revenueSummary.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-slate-500 text-xs italic">No invoice campaigns recorded</div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={metrics.revenueSummary} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <XAxis dataKey="periodName" stroke="#64748b" fontSize={9} />
                        <YAxis stroke="#64748b" fontSize={9} unit="$" />
                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} labelStyle={{ fontSize: '10px', color: '#94a3b8' }} itemStyle={{ fontSize: '11px' }} />
                        <Legend wrapperStyle={{ fontSize: '9px' }} />
                        <Bar dataKey="collected" fill="#10b981" stackId="a" radius={[0, 0, 0, 0]} name="Collected ($)" />
                        <Bar dataKey="outstanding" fill="#ef4444" stackId="a" radius={[4, 4, 0, 0]} name="Outstanding ($)" />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Classroom capacity utilization */}
              <div className="bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl backdrop-blur-xl space-y-4">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Classroom Utilization Capacity</h3>
                <div className="h-64">
                  {metrics.capacityUtilization.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-slate-500 text-xs italic">No classroom directories set up</div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={metrics.capacityUtilization} layout="vertical" margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                        <XAxis type="number" stroke="#64748b" fontSize={9} />
                        <YAxis type="category" dataKey="name" stroke="#64748b" fontSize={9} />
                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }} labelStyle={{ fontSize: '10px', color: '#94a3b8' }} itemStyle={{ fontSize: '11px' }} />
                        <Legend wrapperStyle={{ fontSize: '9px' }} />
                        <Bar dataKey="enrolled" fill="#8b5cf6" radius={[0, 4, 4, 0]} name="Active Children" />
                        <Bar dataKey="capacity" fill="#1e293b" radius={[0, 4, 4, 0]} name="Classroom Limit" />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </div>

            {/* Reports Export Section */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-slate-800/60 pt-6">
              
              {/* Attendance CSV Export Form */}
              <div className="bg-slate-900/30 border border-slate-800/80 p-5 rounded-3xl space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-200">Attendance CSV Data Export</h3>
                  <p className="text-[10px] text-slate-500">Download classroom records detailing present, late, and absent check-ins for dates.</p>
                </div>

                <form onSubmit={handleAttendanceExport} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5 sm:col-span-2">
                    <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Select Classroom</label>
                    <select
                      value={selectedClassId}
                      onChange={(e) => setSelectedClassId(e.target.value)}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none"
                    >
                      {classes.map(c => (
                        <option key={c.id} value={c.id}>{c.name} ({c.room || 'No Room'})</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Start Date</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      required
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">End Date</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      required
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={exportLoading === 'attendance'}
                    className="sm:col-span-2 w-full mt-2 bg-gradient-to-tr from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 disabled:opacity-40 text-white rounded-xl py-2.5 text-xs font-bold transition flex items-center justify-center gap-1.5"
                  >
                    {exportLoading === 'attendance' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                    Download Attendance CSV
                  </button>
                </form>
              </div>

              {/* Financial PDF Export Form */}
              <div className="bg-slate-900/30 border border-slate-800/80 p-5 rounded-3xl space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-200">Financial Report PDF Export</h3>
                  <p className="text-[10px] text-slate-500">Generate a branded A4 report showing totals invoiced vs collected and the details of ledger statements.</p>
                </div>

                <form onSubmit={handleFinancialExport} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Select Campaign Period</label>
                    <select
                      value={selectedPeriodId}
                      onChange={(e) => setSelectedPeriodId(e.target.value)}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus:outline-none"
                    >
                      {periods.map(p => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={exportLoading === 'financial'}
                    className="w-full bg-gradient-to-tr from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 disabled:opacity-40 text-white rounded-xl py-2.5 text-xs font-bold transition flex items-center justify-center gap-1.5"
                  >
                    {exportLoading === 'financial' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                    Generate & Download PDF Summary
                  </button>
                </form>
              </div>

            </div>

          </div>
        )}

      </div>
    </main>
  );
}
