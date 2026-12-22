'use client';

import { useState, useEffect } from 'react';
import { api, UserContext } from '../../../../lib/api';
import { 
  CreditCard, 
  DollarSign, 
  Download, 
  FileText, 
  Plus, 
  Receipt, 
  Check, 
  X, 
  ArrowLeft, 
  Sparkles, 
  Clock, 
  AlertCircle
} from 'lucide-react';

interface Invoice {
  id: string;
  status: 'SENT' | 'PAID' | 'DRAFT' | 'OVERDUE';
  issueDate: string;
  dueDate: string;
  subtotal: number;
  tax: number;
  total: number;
  paidAmount: number;
  pdfUrl: string | null;
  child: {
    id: string;
    firstName: string;
    lastName: string;
  };
  parent?: {
    email: string;
    profile?: {
      firstName: string;
      lastName: string;
    } | null;
  };
  organization?: {
    name: string;
    address?: string | null;
    phone?: string | null;
  };
  payments: unknown[];
}

interface EnrollmentPeriod {
  id: string;
  name: string;
  status: string;
  feeStructure: Record<string, unknown> | null;
}

export default function InvoicesPage() {
  const [user, setUser] = useState<UserContext | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [periods, setPeriods] = useState<EnrollmentPeriod[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Modal States
  const [generateOpen, setGenerateOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [parentPayOpen, setParentPayOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);

  // Form States
  const [selectedPeriodId, setSelectedPeriodId] = useState('');
  const [dueDateInput, setDueDateInput] = useState('');
  const [genLoading, setGenLoading] = useState(false);

  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [payLoading, setPayLoading] = useState(false);

  // Parent BML Stub State
  const [bmlLoading, setBmlLoading] = useState(false);

  useEffect(() => {
    async function init() {
      setLoading(true);
      const profileRes = await api.get<UserContext>('/profiles/me');
      if (profileRes.success && profileRes.data) {
        setUser(profileRes.data);
        await loadInvoices(profileRes.data.role);
        if (['OWNER', 'ADMIN', 'ACCOUNTANT'].includes(profileRes.data.role)) {
          await loadEnrollmentPeriods();
        }
      } else {
        window.location.href = '/login';
      }
      setLoading(false);
    }
    init();
  }, []);

  async function loadInvoices(_role: string) {
    const res = await api.get<Invoice[]>('/invoices');
    if (res.success && res.data) {
      setInvoices(res.data);
    } else {
      setErrorMsg(res.error?.message || 'Failed to load invoices.');
    }
  }

  async function loadEnrollmentPeriods() {
    const res = await api.get<EnrollmentPeriod[]>('/enrollment-periods');
    if (res.success && res.data) {
      setPeriods(res.data.filter((p) => p.status === 'ACTIVE' || p.status === 'DRAFT'));
      if (res.data.length > 0) {
        setSelectedPeriodId(res.data[0].id);
      }
    }
  }

  const formatCurrency = (cents: number) => `$${(cents / 100).toFixed(2)}`;

  const getStatusStyle = (invoice: Invoice) => {
    const isOverdue = new Date(invoice.dueDate) < new Date() && invoice.status !== 'PAID';
    if (invoice.status === 'PAID') {
      return 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
    }
    if (isOverdue) {
      return 'bg-rose-500/10 text-rose-400 border border-rose-500/20';
    }
    return 'bg-sky-500/10 text-sky-400 border border-sky-500/20';
  };

  const getStatusLabel = (invoice: Invoice) => {
    const isOverdue = new Date(invoice.dueDate) < new Date() && invoice.status !== 'PAID';
    if (invoice.status === 'PAID') return 'Paid';
    if (isOverdue) return 'Overdue';
    return 'Sent';
  };

  // 1. Generate Invoices
  const handleGenerateInvoices = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPeriodId) return;

    setGenLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const payload = dueDateInput ? { dueDate: new Date(dueDateInput).toISOString() } : {};
    
    const res = await api.post<{ message?: string; generatedCount?: number }>(`/invoices/enrollment-periods/${selectedPeriodId}/generate`, payload);
    setGenLoading(false);

    if (res.success && res.data) {
      setSuccessMsg(res.data.message || `Successfully generated ${res.data.generatedCount} invoices.`);
      setGenerateOpen(false);
      setDueDateInput('');
      if (user) await loadInvoices(user.role);
    } else {
      setErrorMsg(res.error?.message || 'Failed to generate invoices.');
    }
  };

  // 2. Record Manual Payment (Admin)
  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice || !paymentAmount) return;

    setPayLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const amountCents = Math.round(parseFloat(paymentAmount) * 100);
    const payload = {
      provider: 'MANUAL',
      amount: amountCents,
      transactionReference: paymentRef || 'Manual Payment Record'
    };

    const res = await api.post<unknown>(`/invoices/${selectedInvoice.id}/pay`, payload);
    setPayLoading(false);

    if (res.success) {
      setSuccessMsg('Payment recorded successfully.');
      setPaymentOpen(false);
      setPaymentAmount('');
      setPaymentRef('');
      setSelectedInvoice(null);
      if (user) await loadInvoices(user.role);
    } else {
      setErrorMsg(res.error?.message || 'Failed to record payment.');
    }
  };

  // 3. Parent BML Gateway Simulation
  const handleBmlPayment = async () => {
    if (!selectedInvoice) return;
    setBmlLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    // Mock parent attempting to route to gateway, explains gateway stub
    setTimeout(() => {
      setBmlLoading(false);
      setParentPayOpen(false);
      alert(
        'BML Online Gateway integration is currently stubbed.\n\n' +
        'For testing manual verification, school portal administrators can record cash payments directly against this invoice.'
      );
    }, 1200);
  };

  // Calculations for dashboard summary cards
  const totalInvoiced = invoices.reduce((acc, inv) => acc + inv.total, 0);
  const totalPaid = invoices.reduce((acc, inv) => acc + inv.paidAmount, 0);
  const totalOutstanding = totalInvoiced - totalPaid;

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400 font-medium">
        Loading invoicing panel...
      </main>
    );
  }

  const isStaff = ['OWNER', 'ADMIN', 'ACCOUNTANT'].includes(user?.role ?? '');

  return (
    <main className="relative flex min-h-screen flex-col bg-slate-950 text-slate-100 p-6 md:p-8 overflow-x-hidden">
      {/* Background radial spotlights */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-emerald-500/5 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-indigo-500/5 blur-[120px] rounded-full pointer-events-none" />

      {/* Header bar */}
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <a href="/dashboard" className="flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300 transition duration-200">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
          </a>
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-emerald-400 to-indigo-400 bg-clip-text text-transparent mt-1.5">
            {isStaff ? 'Invoices & Billing' : 'My Invoices & Receipts'}
          </h1>
          <p className="text-sm text-slate-400">
            {isStaff 
              ? 'Configure term fees, auto-run invoices, track accounts receivable' 
              : 'View statement of accounts, download PDF receipts, and settle fees'}
          </p>
        </div>

        {isStaff && (
          <button
            onClick={() => setGenerateOpen(true)}
            className="flex items-center justify-center gap-2 px-5 py-3 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-semibold rounded-2xl shadow-lg shadow-emerald-500/10 active:scale-[0.98] transition duration-200 text-sm"
          >
            <Plus className="w-4 h-4" />
            Generate Invoices
          </button>
        )}
      </div>

      {/* Alerts */}
      {errorMsg && (
        <div className="relative z-10 bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs px-4 py-3 rounded-xl mb-6 max-w-xl flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="relative z-10 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs px-4 py-3 rounded-xl mb-6 max-w-xl flex items-center gap-2 animate-in fade-in duration-300">
          <Check className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Stats Summary Panel */}
      <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-6 mb-8">
        <div className="bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl shadow-xl backdrop-blur-xl">
          <div className="flex justify-between items-center text-slate-500 mb-1">
            <span className="text-xxs font-bold uppercase tracking-wider">Total Invoiced</span>
            <FileText className="w-4 h-4 text-indigo-400/80" />
          </div>
          <p className="text-2xl font-bold text-slate-100 font-mono">{formatCurrency(totalInvoiced)}</p>
          <span className="text-[10px] text-slate-500">Accumulated campaign billing</span>
        </div>

        <div className="bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl shadow-xl backdrop-blur-xl">
          <div className="flex justify-between items-center text-slate-500 mb-1">
            <span className="text-xxs font-bold uppercase tracking-wider">Total Paid</span>
            <Check className="w-4 h-4 text-emerald-400/80" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 font-mono">{formatCurrency(totalPaid)}</p>
          <span className="text-[10px] text-slate-500">Payments recorded to date</span>
        </div>

        <div className="bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl shadow-xl backdrop-blur-xl">
          <div className="flex justify-between items-center text-slate-500 mb-1">
            <span className="text-xxs font-bold uppercase tracking-wider">Outstanding Balance</span>
            <Clock className="w-4 h-4 text-amber-500/80" />
          </div>
          <p className="text-2xl font-bold text-amber-400 font-mono">{formatCurrency(totalOutstanding)}</p>
          <span className="text-[10px] text-slate-500">Unsettled school fees</span>
        </div>
      </div>

      {/* Invoices List Section */}
      <div className="relative z-10 bg-slate-900/20 border border-slate-800/80 rounded-3xl shadow-2xl backdrop-blur-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800/60 bg-slate-900/30 flex justify-between items-center">
          <h2 className="text-base font-bold text-slate-200">Invoice Registry</h2>
          <span className="text-xxs text-slate-500 font-mono font-bold uppercase">{invoices.length} Invoices</span>
        </div>

        {invoices.length === 0 ? (
          <div className="p-16 text-center text-slate-500">
            <Receipt className="w-12 h-12 text-slate-700 mx-auto mb-3" />
            <p className="text-sm">No invoices found.</p>
            {isStaff && <p className="text-xs text-slate-600 mt-1">Create an active enrollment campaign and run the auto-generator.</p>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800/60 text-xxs font-bold text-slate-400 uppercase bg-slate-900/10">
                  <th className="px-6 py-4">Invoice ID</th>
                  <th className="px-6 py-4">Child Name</th>
                  <th className="px-6 py-4">{isStaff ? 'Parent Contact' : 'School'}</th>
                  <th className="px-6 py-4">Due Date</th>
                  <th className="px-6 py-4 text-right">Total</th>
                  <th className="px-6 py-4 text-right">Paid</th>
                  <th className="px-6 py-4 text-center">Status</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/40 text-sm text-slate-300">
                {invoices.map((invoice) => {
                  const parentName = invoice.parent?.profile 
                    ? `${invoice.parent.profile.firstName} ${invoice.parent.profile.lastName}`
                    : invoice.parent?.email || 'N/A';

                  return (
                    <tr key={invoice.id} className="hover:bg-slate-900/10 transition duration-150">
                      <td className="px-6 py-4 font-mono text-xs font-bold text-slate-200">
                        INV-{invoice.id.substring(0, 8).toUpperCase()}
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-semibold text-slate-200">
                          {invoice.child.firstName} {invoice.child.lastName}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-xs text-slate-400">
                        {isStaff ? (
                          <div className="flex flex-col">
                            <span className="text-slate-300 font-medium">{parentName}</span>
                            <span className="text-slate-500">{invoice.parent?.email}</span>
                          </div>
                        ) : (
                          <span className="text-slate-300">{invoice.organization?.name || 'Preschool Campus'}</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-xs font-mono">
                        {new Date(invoice.dueDate).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                      </td>
                      <td className="px-6 py-4 text-right font-mono font-bold text-slate-200">
                        {formatCurrency(invoice.total)}
                      </td>
                      <td className="px-6 py-4 text-right font-mono text-emerald-400">
                        {formatCurrency(invoice.paidAmount)}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-xxs font-semibold uppercase tracking-wider ${getStatusStyle(invoice)}`}>
                          {getStatusLabel(invoice)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2.5">
                          {invoice.pdfUrl ? (
                            <a
                              href={invoice.pdfUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="p-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl text-slate-300 hover:text-white transition duration-200"
                              title="Download PDF"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </a>
                          ) : (
                            <span className="p-2 border border-dashed border-slate-800 rounded-xl text-slate-600 cursor-not-allowed" title="PDF Pending">
                              <Download className="w-3.5 h-3.5" />
                            </span>
                          )}

                          {invoice.status !== 'PAID' && (
                            isStaff ? (
                              <button
                                onClick={() => {
                                  setSelectedInvoice(invoice);
                                  setPaymentOpen(true);
                                }}
                                className="px-3 py-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/20 rounded-xl text-xxs font-bold uppercase tracking-wider transition duration-200"
                              >
                                Record Cash
                              </button>
                            ) : (
                              <button
                                onClick={() => {
                                  setSelectedInvoice(invoice);
                                  setParentPayOpen(true);
                                }}
                                className="px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 rounded-xl text-xxs font-bold uppercase tracking-wider transition duration-200"
                              >
                                Settle Fee
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 1. AUTO-GENERATE INVOICES MODAL */}
      {generateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-6">
            <button onClick={() => setGenerateOpen(false)} className="absolute top-4 right-4 text-slate-400 hover:text-white transition">
              <X className="w-5 h-5" />
            </button>

            <div>
              <h2 className="text-xl font-bold bg-gradient-to-r from-emerald-400 to-indigo-400 bg-clip-text text-transparent flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-emerald-400" />
                Auto-Generate Invoices
              </h2>
              <p className="text-xs text-slate-400 mt-1">Runs billing batch for approved enrollments in a period</p>
            </div>

            {periods.length === 0 ? (
              <div className="p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-2xl text-xs text-yellow-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>No draft or active enrollment campaigns found to generate bills for.</span>
              </div>
            ) : (
              <form onSubmit={handleGenerateInvoices} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Enrollment Period</label>
                  <select
                    value={selectedPeriodId}
                    onChange={(e) => setSelectedPeriodId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  >
                    {periods.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Invoice Due Date (Optional)</label>
                  <input
                    type="date"
                    value={dueDateInput}
                    onChange={(e) => setDueDateInput(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                  <span className="text-[10px] text-slate-500">Defaults to 14 days from run date</span>
                </div>

                <button
                  type="submit"
                  disabled={genLoading}
                  className="w-full py-3 bg-gradient-to-r from-emerald-500 to-indigo-500 hover:from-emerald-600 hover:to-indigo-600 disabled:opacity-50 text-white font-semibold rounded-xl shadow-lg transition text-sm flex items-center justify-center gap-2"
                >
                  {genLoading ? 'Batch Processing...' : 'Generate Term Invoices'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 2. RECORD MANUAL PAYMENT MODAL (Admins) */}
      {paymentOpen && selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-6">
            <button onClick={() => {
              setPaymentOpen(false);
              setSelectedInvoice(null);
            }} className="absolute top-4 right-4 text-slate-400 hover:text-white transition">
              <X className="w-5 h-5" />
            </button>

            <div>
              <h2 className="text-xl font-bold text-slate-200 flex items-center gap-2">
                <Receipt className="w-5 h-5 text-indigo-400" />
                Record Cash/Bank Transfer
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Mark invoice payments processed manually for INV-{selectedInvoice.id.substring(0, 8).toUpperCase()}
              </p>
            </div>

            <div className="bg-slate-950/60 p-4 rounded-2xl border border-slate-800/80 text-xs space-y-2 font-mono">
              <div className="flex justify-between">
                <span className="text-slate-500">Total Invoice:</span>
                <span className="text-slate-300 font-bold">{formatCurrency(selectedInvoice.total)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Amount Paid:</span>
                <span className="text-emerald-400">{formatCurrency(selectedInvoice.paidAmount)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-800/60 pt-2">
                <span className="text-slate-500">Outstanding:</span>
                <span className="text-amber-400 font-bold">{formatCurrency(selectedInvoice.total - selectedInvoice.paidAmount)}</span>
              </div>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Amount Received ($ USD)</label>
                <div className="relative">
                  <DollarSign className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={(selectedInvoice.total - selectedInvoice.paidAmount) / 100}
                    required
                    placeholder="0.00"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-4 py-3 text-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Transaction Reference / Memo</label>
                <input
                  type="text"
                  placeholder="e.g. Receipt #4492, Cash, Bank Tx"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                />
              </div>

              <button
                type="submit"
                disabled={payLoading}
                className="w-full py-3 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 text-white font-semibold rounded-xl shadow-lg transition text-sm flex items-center justify-center gap-2"
              >
                {payLoading ? 'Saving Record...' : 'Record Payment'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 3. SETTLE FEE / PAY NOW MODAL (Parents) */}
      {parentPayOpen && selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-6">
            <button onClick={() => {
              setParentPayOpen(false);
              setSelectedInvoice(null);
            }} className="absolute top-4 right-4 text-slate-400 hover:text-white transition">
              <X className="w-5 h-5" />
            </button>

            <div>
              <h2 className="text-xl font-bold bg-gradient-to-r from-emerald-400 to-teal-400 bg-clip-text text-transparent flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-emerald-400" />
                Settle School Fees
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Invoice Settlement for INV-{selectedInvoice.id.substring(0, 8).toUpperCase()}
              </p>
            </div>

            <div className="space-y-4">
              {/* Outstanding Card */}
              <div className="bg-slate-950/60 p-4 rounded-2xl border border-slate-800/80 text-center font-mono">
                <span className="text-xxs text-slate-500 uppercase font-bold block mb-1">Outstanding Balance</span>
                <span className="text-2xl font-bold text-emerald-400">
                  {formatCurrency(selectedInvoice.total - selectedInvoice.paidAmount)}
                </span>
              </div>

              {/* Bank Transfer Instructions */}
              <div className="bg-slate-900/60 p-5 rounded-2xl border border-slate-800/50 space-y-3">
                <span className="text-xxs text-slate-400 font-bold uppercase tracking-wider block">Manual Bank Transfer Details</span>
                <div className="text-xs space-y-2 text-slate-300">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Bank Name:</span>
                    <span className="font-semibold text-slate-200">Bank of Maldives (BML)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Account Name:</span>
                    <span className="font-semibold text-slate-200">{selectedInvoice.organization?.name || 'Preschool Campus'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Account Number:</span>
                    <span className="font-bold text-slate-200 font-mono">7701-998822-001</span>
                  </div>
                </div>
                <div className="p-3 bg-indigo-500/5 border border-indigo-500/10 rounded-xl text-[10px] text-slate-400 leading-relaxed">
                  ⚠️ Transfer the balance using the bank portal and quote your invoice ID in the transfer remarks. Send receipt snapshot to administration for manual verification.
                </div>
              </div>

              {/* BML Stub Payment button */}
              <button
                onClick={handleBmlPayment}
                disabled={bmlLoading}
                className="w-full py-3.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-bold rounded-xl shadow-lg transition text-sm flex items-center justify-center gap-2"
              >
                {bmlLoading ? 'Connecting to BML...' : 'Settle Instantly via BML Gateway'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
