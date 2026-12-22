'use client';

import { useState, useEffect } from 'react';
import { api } from '../../../../lib/api';
import {
  ArrowLeft,
  Loader2,
  Shield,
  Search,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Eye,
  X,
  AlertCircle
} from 'lucide-react';

interface AuditRecord {
  id: string;
  action: string;
  entityName: string;
  entityId: string;
  diff: unknown;
  ipAddress: string | null;
  createdAt: string;
  user?: {
    email: string;
    profile?: {
      firstName: string;
      lastName: string;
    };
  };
}

export default function AuditPage() {
  const [logs, setLogs] = useState<AuditRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [searchEmail, setSearchEmail] = useState('');
  const [searchAction, setSearchAction] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditRecord | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchLogs(page);
  }, [page]);

  async function fetchLogs(pageNum: number) {
    setLoading(true);
    const res = await api.get<{ logs: AuditRecord[]; pagination: { totalPages?: number } }>(`/operations/audit-logs?page=${pageNum}&limit=12`);
    if (res.success && res.data) {
      setLogs(res.data.logs);
      setTotalPages(res.data.pagination.totalPages || 1);
    } else {
      setErrorMsg(res.error?.message || 'Failed to load audit logs.');
    }
    setLoading(false);
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchLogs(1);
  };

  // Filter logs locally based on search filters (can also support server-side if needed, but local is extremely snappy)
  const filteredLogs = logs.filter(log => {
    const emailMatch = !searchEmail || (log.user?.email || '').toLowerCase().includes(searchEmail.toLowerCase());
    const actionMatch = !searchAction || log.action.toLowerCase().includes(searchAction.toLowerCase());
    return emailMatch && actionMatch;
  });

  return (
    <main className="relative min-h-screen bg-slate-950 text-slate-100 p-6">
      {/* Background glow effects */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-indigo-500/5 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-purple-500/5 blur-[120px] rounded-full pointer-events-none" />

      <div className="relative z-10 max-w-6xl mx-auto space-y-6">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-800/60 pb-6">
          <div className="space-y-1">
            <a href="/dashboard" className="flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300 transition w-fit mb-2">
              <ArrowLeft className="w-3.5 h-3.5" /> Dashboard
            </a>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent flex items-center gap-2">
              <Shield className="w-6 h-6 text-indigo-400" /> Security Audit Logger
            </h1>
            <p className="text-xs text-slate-500">Track and review administrative actions, DB modifications, and login occurrences across the institute.</p>
          </div>
        </div>

        {errorMsg && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs rounded-2xl p-4 flex justify-between items-center">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /> {errorMsg}
            </span>
            <button onClick={() => setErrorMsg(null)} className="text-xxs uppercase tracking-wider hover:underline">Dismiss</button>
          </div>
        )}

        {/* Filter bar */}
        <form onSubmit={handleSearch} className="bg-slate-900/40 border border-slate-800/80 p-4 rounded-2xl flex flex-wrap gap-4 items-center">
          <div className="flex items-center gap-2 bg-slate-950 border border-slate-850 px-3 py-1.5 rounded-xl flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-500" />
            <input
              type="text"
              placeholder="Search by User Email..."
              value={searchEmail}
              onChange={(e) => setSearchEmail(e.target.value)}
              className="bg-transparent text-xs text-slate-200 focus:outline-none w-full"
            />
          </div>

          <div className="flex items-center gap-2 bg-slate-950 border border-slate-850 px-3 py-1.5 rounded-xl flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-500" />
            <input
              type="text"
              placeholder="Filter by Action (e.g. LOGIN)..."
              value={searchAction}
              onChange={(e) => setSearchAction(e.target.value)}
              className="bg-transparent text-xs text-slate-200 focus:outline-none w-full"
            />
          </div>

          <button
            type="submit"
            className="bg-indigo-500/10 border border-indigo-500/20 hover:bg-indigo-500/20 text-indigo-400 px-4 py-2 rounded-xl text-xs font-semibold transition"
          >
            Apply Filters
          </button>
        </form>

        {/* Diff Detail Panel */}
        {selectedLog && (
          <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-4 shadow-2xl relative">
            <button
              onClick={() => setSelectedLog(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-200 transition"
            >
              <X className="w-4 h-4" />
            </button>
            
            <div>
              <span className="text-[10px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-0.5 rounded-md font-bold uppercase">
                {selectedLog.action}
              </span>
              <h3 className="text-sm font-bold text-slate-200 mt-2">
                Entity: {selectedLog.entityName} ({selectedLog.entityId})
              </h3>
              <p className="text-[10px] text-slate-500 flex items-center gap-1 mt-1">
                <Calendar className="w-3.5 h-3.5" />
                {new Date(selectedLog.createdAt).toLocaleString()}
              </p>
            </div>

            <div className="border-t border-slate-800 pt-3 space-y-2">
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Change Diff (JSON representation)</span>
              <pre className="bg-slate-950 p-4 rounded-2xl border border-slate-900 overflow-x-auto text-[10px] text-indigo-300 font-mono max-h-72">
                {JSON.stringify(selectedLog.diff, null, 2)}
              </pre>
            </div>
          </div>
        )}

        {/* Main Logs Table */}
        <div className="bg-slate-900/40 border border-slate-800/80 rounded-3xl backdrop-blur-xl shadow-xl overflow-hidden">
          {loading ? (
            <div className="flex h-60 items-center justify-center text-slate-500 italic text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-indigo-400 mr-2" />
              Retrieving ledger records...
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-xs italic">
              No audit log entries recorded.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-950/60 border-b border-slate-800 text-[10px] text-slate-500 uppercase font-semibold">
                    <th className="py-4 px-6">Timestamp</th>
                    <th className="py-4 px-6">User (Actor)</th>
                    <th className="py-4 px-6">Action</th>
                    <th className="py-4 px-6">Entity</th>
                    <th className="py-4 px-6">IP Address</th>
                    <th className="py-4 px-6 text-center">Payload</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {filteredLogs.map(log => {
                    const userName = log.user?.profile?.firstName
                      ? `${log.user.profile.firstName} ${log.user.profile.lastName}`
                      : log.user?.email || 'System / Batch';

                    return (
                      <tr key={log.id} className="hover:bg-slate-900/20 transition duration-150">
                        <td className="py-3 px-6 text-slate-400 font-mono">
                          {new Date(log.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                        </td>
                        <td className="py-3 px-6 text-slate-200">
                          <span className="font-semibold block">{userName}</span>
                          {log.user?.email && <span className="text-[10px] text-slate-500 block">{log.user.email}</span>}
                        </td>
                        <td className="py-3 px-6">
                          <span className="inline-block px-2 py-0.5 bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 rounded font-bold text-[9px] uppercase tracking-wider">
                            {log.action}
                          </span>
                        </td>
                        <td className="py-3 px-6 text-slate-300">
                          <span className="font-medium block">{log.entityName}</span>
                          <span className="text-[9px] text-slate-500 font-mono block truncate max-w-[120px]">{log.entityId}</span>
                        </td>
                        <td className="py-3 px-6 text-slate-500 font-mono">
                          {log.ipAddress || 'Internal'}
                        </td>
                        <td className="py-3 px-6 text-center">
                          <button
                            onClick={() => setSelectedLog(log)}
                            className="inline-flex items-center gap-1 bg-slate-950 hover:bg-slate-800 text-indigo-400 hover:text-indigo-300 px-3 py-1.5 rounded-lg border border-slate-800 transition text-[10px] font-bold uppercase"
                          >
                            <Eye className="w-3.5 h-3.5" /> View Diff
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination bar */}
          {!loading && totalPages > 1 && (
            <div className="flex justify-between items-center bg-slate-950/40 border-t border-slate-800 px-6 py-4 text-slate-400 text-xxs">
              <span>Page {page} of {totalPages}</span>
              <div className="flex gap-2">
                <button
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                  className="bg-slate-950 border border-slate-850 hover:border-slate-700 disabled:opacity-40 p-2 rounded-xl transition"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  disabled={page === totalPages}
                  onClick={() => setPage(page + 1)}
                  className="bg-slate-950 border border-slate-850 hover:border-slate-700 disabled:opacity-40 p-2 rounded-xl transition"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

      </div>
    </main>
  );
}
