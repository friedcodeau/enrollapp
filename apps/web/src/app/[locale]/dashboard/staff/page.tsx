'use client';

import { useState, useEffect } from 'react';
import { api } from '../../../../lib/api';
import { 
  Plus, 
  Users, 
  Mail, 
  ShieldAlert, 
  ArrowLeft,
  X,
  Copy,
  Check,
  Briefcase,
  User,
  BadgeAlert,
  Loader2,
  MessageSquare
} from 'lucide-react';

interface Profile {
  firstName: string;
  lastName: string;
}

interface UserRecord {
  id: string;
  email: string;
  profile: Profile | null;
}

interface ClassRecord {
  id: string;
  name: string;
}

interface Staff {
  id: string;
  userId: string;
  role: string;
  status: 'INVITED' | 'ACTIVE';
  createdAt: string;
  user: UserRecord;
  classesTaught?: ClassRecord[];
}

export default function StaffDirectoryPage() {
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  // Modals state
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteForm, setInviteForm] = useState({ email: '', role: 'TEACHER' });
  const [formLoading, setFormLoading] = useState(false);
  
  // Created invite link state (for easy local testing copy-paste)
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    loadStaff();
  }, []);

  async function loadStaff() {
    setLoading(true);
    setErrorMsg(null);
    const res = await api.get<Staff[]>('/staff');
    if (res.success && res.data) {
      setStaffList(res.data);
    } else {
      setErrorMsg(res.error?.message || 'Failed to load staff list.');
    }
    setLoading(false);
  }

  const handleInviteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormLoading(true);
    setErrorMsg(null);
    setCreatedInviteUrl(null);

    const res = await api.post<{ inviteUrl: string }>('/staff/invite', inviteForm);
    setFormLoading(false);

    if (res.success && res.data) {
      setCreatedInviteUrl(res.data.inviteUrl);
      setInviteForm({ email: '', role: 'TEACHER' });
      loadStaff();
    } else {
      setErrorMsg(res.error?.message || 'Failed to send staff invitation.');
    }
  };

  const handleCopyLink = () => {
    if (createdInviteUrl) {
      navigator.clipboard.writeText(createdInviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const getStaffName = (staff: Staff) => {
    if (staff.user.profile) {
      const { firstName, lastName } = staff.user.profile;
      if (firstName || lastName) {
        return `${firstName} ${lastName}`.trim();
      }
    }
    return 'Invite Pending';
  };

  const getRoleColor = (role: string) => {
    switch (role.toUpperCase()) {
      case 'OWNER':
        return 'bg-red-500/10 text-red-400 border-red-500/20';
      case 'ADMIN':
        return 'bg-purple-500/10 text-purple-400 border-purple-500/20';
      case 'TEACHER':
        return 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20';
      case 'ACCOUNTANT':
        return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
      default:
        return 'bg-slate-500/10 text-slate-400 border-slate-500/20';
    }
  };

  return (
    <main className="relative flex min-h-screen flex-col bg-slate-950 text-slate-100 p-6 md:p-8">
      {/* Background spotlights */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-indigo-500/5 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-purple-500/5 blur-[120px] rounded-full pointer-events-none" />

      {/* Top Header */}
      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <a href="/dashboard" className="text-xs text-indigo-400 hover:underline flex items-center gap-1">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
          </a>
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent mt-1">
            Staff Directory
          </h1>
          <p className="text-sm text-slate-400">View team members, manage roles, and invite new staff members</p>
        </div>

        <button
          onClick={() => {
            setCreatedInviteUrl(null);
            setShowInviteModal(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-tr from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 rounded-xl text-xs font-semibold text-white transition duration-200 shadow-md shadow-indigo-500/10 self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          Invite Staff
        </button>
      </div>

      {errorMsg && (
        <div className="relative z-10 bg-red-500/10 border border-red-500/20 text-red-400 text-xs px-4 py-3 rounded-xl mb-6 max-w-xl flex justify-between items-center">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)}><X className="w-4 h-4" /></button>
        </div>
      )}

      {loading ? (
        <div className="text-slate-500 italic">Loading staff directory...</div>
      ) : (
        <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {staffList.length === 0 ? (
            <div className="col-span-full py-12 text-center bg-slate-900/20 border border-slate-800 rounded-3xl max-w-xl mx-auto space-y-3">
              <Users className="w-12 h-12 text-slate-700 mx-auto" />
              <h3 className="text-lg font-bold text-slate-300">No Staff Members</h3>
              <p className="text-xs text-slate-500">You haven't added any staff members yet. Send an invite to get started.</p>
            </div>
          ) : (
            staffList.map((staff) => (
              <div 
                key={staff.id} 
                className="bg-slate-900/30 backdrop-blur-md border border-slate-800/80 rounded-3xl p-5 space-y-4 shadow-xl hover:border-slate-800 transition duration-200 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2.5 py-0.5 border rounded-full text-[10px] font-bold tracking-wider uppercase ${getRoleColor(staff.role)}`}>
                      {staff.role}
                    </span>
                    
                    {staff.status === 'INVITED' ? (
                      <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-500 bg-amber-500/5 border border-amber-500/10 px-2 py-0.5 rounded-full">
                        <BadgeAlert className="w-3 h-3" />
                        Pending
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold text-green-400 bg-green-500/5 border border-green-500/10 px-2 py-0.5 rounded-full">
                        Active
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-slate-950/80 border border-slate-850 flex items-center justify-center font-bold text-indigo-400 text-sm">
                      {staff.user.profile?.firstName?.[0] || <User className="w-4 h-4 text-slate-600" />}
                    </div>
                    <div className="space-y-0.5">
                      <h3 className="font-bold text-slate-200 text-sm">{getStaffName(staff)}</h3>
                      <p className="text-xxs text-slate-500 truncate max-w-[180px]">{staff.user.email}</p>
                      {staff.status === 'ACTIVE' && (
                        <a
                          href={`/dashboard/chat?userId=${staff.userId}`}
                          className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-indigo-400 hover:text-indigo-300 transition duration-150 pt-1"
                        >
                          <MessageSquare className="w-3.5 h-3.5" /> Message
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-900 pt-3 mt-1 space-y-2">
                  <div className="flex justify-between items-center text-xxs">
                    <span className="text-slate-500">Joined</span>
                    <span className="text-slate-400 font-mono">{new Date(staff.createdAt).toLocaleDateString()}</span>
                  </div>

                  {staff.role === 'TEACHER' && (
                    <div className="space-y-1">
                      <span className="text-[10px] font-semibold text-slate-500 uppercase block">Classes Assigned</span>
                      {staff.classesTaught && staff.classesTaught.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {staff.classesTaught.map((c) => (
                            <span key={c.id} className="px-2 py-0.5 bg-slate-950 text-slate-400 border border-slate-800 rounded-md text-[10px]">
                              {c.name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-500 italic block">None assigned</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* STAFF INVITATION MODAL */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl relative">
            <button 
              onClick={() => {
                setShowInviteModal(false);
                setCreatedInviteUrl(null);
              }}
              className="absolute right-4 top-4 text-slate-500 hover:text-slate-300"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-bold text-slate-200 flex items-center gap-2">
              <Mail className="w-5 h-5 text-indigo-400" /> Invite Staff Member
            </h3>
            <p className="text-xs text-slate-400">Send an invitation email to a teacher, administrator, or accountant.</p>
            
            {!createdInviteUrl ? (
              <form onSubmit={handleInviteStaff} className="space-y-4 pt-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Email Address</label>
                  <input
                    type="email"
                    placeholder="teacher@preschool.com"
                    required
                    value={inviteForm.email}
                    onChange={(e) => setInviteForm(prev => ({ ...prev, email: e.target.value }))}
                    className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Staff Role</label>
                  <select
                    value={inviteForm.role}
                    onChange={(e) => setInviteForm(prev => ({ ...prev, role: e.target.value }))}
                    className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                  >
                    <option value="TEACHER" className="bg-slate-900 text-slate-200">TEACHER</option>
                    <option value="ADMIN" className="bg-slate-900 text-slate-200">ADMIN</option>
                    <option value="ACCOUNTANT" className="bg-slate-900 text-slate-200">ACCOUNTANT</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={formLoading}
                  className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-medium rounded-xl py-2.5 shadow-lg shadow-indigo-500/20 transition duration-200 text-sm"
                >
                  {formLoading ? 'Sending Invitation...' : 'Send Invitation'}
                </button>
              </form>
            ) : (
              <div className="space-y-4 pt-2">
                <div className="bg-indigo-500/5 border border-indigo-500/10 p-4 rounded-2xl space-y-2">
                  <span className="text-[10px] font-semibold text-indigo-400 uppercase tracking-widest block">Invite Link Generated</span>
                  <p className="text-xxs text-slate-400 leading-relaxed">
                    Because this is a local environment, you can copy the invite URL below to register directly:
                  </p>
                  <div className="flex gap-2 items-center bg-slate-950/80 p-2.5 rounded-xl border border-slate-850">
                    <span className="text-xxs text-slate-400 truncate flex-1 select-all">{createdInviteUrl}</span>
                    <button
                      onClick={handleCopyLink}
                      className="text-indigo-400 hover:text-indigo-300 p-1.5 rounded-lg hover:bg-slate-900 transition shrink-0"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setShowInviteModal(false);
                    setCreatedInviteUrl(null);
                  }}
                  className="w-full bg-slate-900 border border-slate-800 hover:bg-slate-900/60 text-slate-300 hover:text-white font-medium rounded-xl py-2.5 transition duration-200 text-sm"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
