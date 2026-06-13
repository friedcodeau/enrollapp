'use client';
/* eslint-disable @next/next/no-img-element */

import { useState, useEffect } from 'react';
import { api, clearTokens } from '../../../lib/api';
import { LogOut, User, Building, Phone, Users, Shield } from 'lucide-react';

interface UserProfile {
  id: string;
  email: string;
  role: string;
  phone?: string;
  organizationId?: string | null;
  profile?: {
    firstName: string;
    lastName: string;
    avatarUrl?: string | null;
    spouseFirstName?: string | null;
    spouseLastName?: string | null;
    spousePhone?: string | null;
    spouseEmail?: string | null;
    emergencyContacts?: unknown;
  } | null;
  organization?: {
    id: string;
    name: string;
    address?: string | null;
    phone?: string | null;
    logoUrl?: string | null;
  } | null;
}

export default function DashboardPage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [logOutLoading, setLogOutLoading] = useState(false);

  useEffect(() => {
    async function loadProfile() {
      const res = await api.get('/profiles/me');
      if (res.success && res.data) {
        setUser(res.data as UserProfile);
      } else {
        clearTokens();
        window.location.href = '/login';
      }
      setLoading(false);
    }
    loadProfile();
  }, []);

  const handleLogout = async () => {
    setLogOutLoading(true);
    // Trigger backend logout (blocklists token, clears redis)
    await api.post('/auth/logout', {});
    clearTokens();
    setLogOutLoading(false);
    window.location.href = '/login';
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400">
        Loading dashboard workspace...
      </main>
    );
  }

  if (!user) return null;

  const contactsList = user.profile?.emergencyContacts 
    ? typeof user.profile.emergencyContacts === 'string'
      ? JSON.parse(user.profile.emergencyContacts)
      : user.profile.emergencyContacts
    : [];

  return (
    <main className="relative flex min-h-screen flex-col bg-slate-950 overflow-hidden text-slate-100">
      {/* Background radial highlight */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-indigo-500/5 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-purple-500/5 blur-[120px] rounded-full pointer-events-none" />

      {/* Header bar */}
      <header className="relative z-10 border-b border-slate-800/80 bg-slate-900/20 backdrop-blur-md px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center font-bold text-white shadow-md shadow-indigo-500/10">
            E
          </div>
          <span className="font-semibold tracking-tight text-lg text-slate-200">EnrollApp</span>
        </div>

        <button
          onClick={handleLogout}
          disabled={logOutLoading}
          className="flex items-center gap-2 px-4 py-2 border border-slate-800 hover:bg-slate-900/60 rounded-xl text-xs font-semibold text-slate-300 hover:text-white transition duration-200"
        >
          <LogOut className="w-3.5 h-3.5" />
          {logOutLoading ? 'Logging Out...' : 'Sign Out'}
        </button>
      </header>

      {/* Main Content */}
      <section className="relative z-10 max-w-5xl w-full mx-auto p-6 md:p-8 flex-1 grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Left Side: Profile Card */}
        <div className="md:col-span-1 bg-slate-900/40 backdrop-blur-xl border border-slate-800/80 p-6 rounded-3xl space-y-6 shadow-xl">
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="w-20 h-20 rounded-full bg-slate-950/80 border border-slate-800 flex items-center justify-center overflow-hidden">
              {user.profile?.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.profile.avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                <User className="w-8 h-8 text-slate-600" />
              )}
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-200">
                {user.profile?.firstName || user.profile?.lastName 
                  ? `${user.profile.firstName} ${user.profile.lastName}`.trim()
                  : 'Profile Pending'}
              </h2>
              <span className="inline-block mt-1 px-3 py-1 bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 rounded-full text-xxs font-medium tracking-wider uppercase">
                {user.role}
              </span>
            </div>
          </div>

          <div className="border-t border-slate-800/80 pt-4 space-y-3">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Account Details</h3>
            
            <div className="flex items-center gap-3 text-sm text-slate-300">
              <Shield className="w-4 h-4 text-slate-500 shrink-0" />
              <span className="truncate">{user.email}</span>
            </div>

            {user.phone && (
              <div className="flex items-center gap-3 text-sm text-slate-300">
                <Phone className="w-4 h-4 text-slate-500 shrink-0" />
                <span>{user.phone}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Role Specific Details */}
        <div className="md:col-span-2 space-y-6">
          
          {user.role === 'OWNER' && user.organization && (
            <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-800/80 p-6 rounded-3xl space-y-6 shadow-xl">
              <div className="flex items-center gap-3 border-b border-slate-800/80 pb-4">
                <Building className="w-5 h-5 text-indigo-400" />
                <h2 className="text-lg font-bold text-slate-200">Institute Details</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-1">
                  <span className="text-xxs font-semibold text-slate-500 uppercase">School Logo</span>
                  <div className="w-16 h-16 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-center overflow-hidden">
                    {user.organization.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={user.organization.logoUrl} alt="Logo" className="w-full h-full object-cover" />
                    ) : (
                      <Building className="w-6 h-6 text-slate-700" />
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-xxs font-semibold text-slate-500 uppercase">Institute Name</span>
                  <p className="text-sm font-medium text-slate-300">{user.organization.name}</p>
                </div>

                {user.organization.phone && (
                  <div className="space-y-1">
                    <span className="text-xxs font-semibold text-slate-500 uppercase">Contact Phone</span>
                    <p className="text-sm text-slate-300">{user.organization.phone}</p>
                  </div>
                )}

                {user.organization.address && (
                  <div className="space-y-1">
                    <span className="text-xxs font-semibold text-slate-500 uppercase">Address</span>
                    <p className="text-sm text-slate-300">{user.organization.address}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {(user.role === 'OWNER' || user.role === 'ADMIN') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <a 
                href="/dashboard/enrollment-periods" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-indigo-400 uppercase tracking-widest">Setup & Share</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-indigo-400 transition">Enrollment Periods</h3>
                  <p className="text-xs text-slate-500">Create enrollment campaigns, generate signed share links and QR codes.</p>
                </div>
              </a>
              <a 
                href="/dashboard/enrollments" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-purple-400 uppercase tracking-widest">Applications</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-purple-400 transition">Enrollment Requests</h3>
                  <p className="text-xs text-slate-500">Manage parent submissions grouped by status, approve, reject, and waitlist.</p>
                </div>
              </a>
              <a 
                href="/dashboard/grades" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-sky-400 uppercase tracking-widest">Structure</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-sky-400 transition">Grades & Classes</h3>
                  <p className="text-xs text-slate-500">Configure class rooms, capacity, assign children and teachers.</p>
                </div>
              </a>
              <a 
                href="/dashboard/staff" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-rose-400 uppercase tracking-widest">Management</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-rose-400 transition">Staff Directory</h3>
                  <p className="text-xs text-slate-500">Invite staff, assign roles (Teachers, Accountants, Admins) and view status.</p>
                </div>
              </a>
              <a 
                href="/dashboard/invoices" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-emerald-400 uppercase tracking-widest">Billing & Fees</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-emerald-400 transition">Invoices & Payments</h3>
                  <p className="text-xs text-slate-500">Configure fees, auto-generate invoices, download PDFs, and record manual payments.</p>
                </div>
              </a>
              <a 
                href="/dashboard/chat" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-indigo-400 uppercase tracking-widest">Real-time</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-indigo-400 transition">Admissions Chat</h3>
                  <p className="text-xs text-slate-500">Communicate directly with parents or check active class and grade channels.</p>
                </div>
              </a>
              <a 
                href="/dashboard/attendance" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-indigo-400 uppercase tracking-widest">Daily Operations</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-indigo-400 transition">Attendance Sheets</h3>
                  <p className="text-xs text-slate-500">View daily class attendance sheets, check check-in/out progress.</p>
                </div>
              </a>
              <a 
                href="/dashboard/incidents" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-rose-400 uppercase tracking-widest">Safety & Care</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-rose-400 transition">Incident Management</h3>
                  <p className="text-xs text-slate-500">File incident reports, review details, check parent acknowledgment logs.</p>
                </div>
              </a>
              <a 
                href="/dashboard/documents" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-indigo-400 uppercase tracking-widest">Records & Forms</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-indigo-400 transition">Document Center</h3>
                  <p className="text-xs text-slate-500">Request forms (e.g. vaccination reports) from parents, and verify submissions.</p>
                </div>
              </a>
              <a 
                href="/dashboard/calendar" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-purple-400 uppercase tracking-widest">Events & Consent</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-purple-400 transition">School Calendar</h3>
                  <p className="text-xs text-slate-500">Publish holidays, trips, and parent meetings, and view RSVP permission slips.</p>
                </div>
              </a>
              <a 
                href="/dashboard/analytics" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-indigo-400 uppercase tracking-widest">Business Intel</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-indigo-400 transition">Analytics metrics</h3>
                  <p className="text-xs text-slate-500">View enrollment rates, daily attendance charts, revenue status, and download CSV/PDF exports.</p>
                </div>
              </a>
              <a 
                href="/dashboard/audit" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-amber-400 uppercase tracking-widest">Security & Compliance</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-amber-400 transition">Audit Logs</h3>
                  <p className="text-xs text-slate-500">Audit system operations, database edits, user logins, and view changes diffs.</p>
                </div>
              </a>
              {user.role === 'OWNER' && (
                <a 
                  href="/dashboard/branches" 
                  className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
                >
                  <div className="space-y-2">
                    <span className="text-xxs font-semibold text-purple-400 uppercase tracking-widest">Multi-Branch</span>
                    <h3 className="text-lg font-bold text-slate-200 group-hover:text-purple-400 transition">Manage Branches</h3>
                    <p className="text-xs text-slate-500">Create additional institute branches and view consolidated reports across locations.</p>
                  </div>
                </a>
              )}
            </div>
          )}
 
          {user.role === 'TEACHER' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <a 
                href="/dashboard/grades" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-indigo-400 uppercase tracking-widest">My Classes</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-indigo-400 transition">Assigned Classes</h3>
                  <p className="text-xs text-slate-500">View your assigned classes, list of students, and class capacity.</p>
                </div>
              </a>
              <a 
                href="/dashboard/attendance" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-indigo-400 uppercase tracking-widest">Daily Operations</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-indigo-400 transition">Attendance Sheet</h3>
                  <p className="text-xs text-slate-500">Mark daily student attendance (Present, Absent, Late) and check-ins.</p>
                </div>
              </a>
              <a 
                href="/dashboard/activity" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-indigo-400 uppercase tracking-widest">Feed Updates</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-indigo-400 transition">Activity Feed Log</h3>
                  <p className="text-xs text-slate-500">Post daily activity feed details, nap records, milestones and photos.</p>
                </div>
              </a>
              <a 
                href="/dashboard/incidents" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-rose-400 uppercase tracking-widest">Safety & Care</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-rose-400 transition">Incident Logs</h3>
                  <p className="text-xs text-slate-500">File and manage incident sheets, log staff witnesses, and track parent signatures.</p>
                </div>
              </a>
              <a 
                href="/dashboard/chat" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-indigo-400 uppercase tracking-widest">Real-time</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-indigo-400 transition">Admissions Chat</h3>
                  <p className="text-xs text-slate-500">Chat with class parents or coordinate with administration channels.</p>
                </div>
              </a>
              <a 
                href="/dashboard/documents" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-indigo-400 uppercase tracking-widest">Records & Forms</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-indigo-400 transition">Document Center</h3>
                  <p className="text-xs text-slate-500">View and verify children documents, vaccination reports, and waivers.</p>
                </div>
              </a>
              <a 
                href="/dashboard/calendar" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-purple-400 uppercase tracking-widest">Events</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-purple-400 transition">School Calendar</h3>
                  <p className="text-xs text-slate-500">View upcoming school activities, schedules, and RSVP summaries.</p>
                </div>
              </a>
            </div>
          )}

          {user.role === 'ACCOUNTANT' && (
            <div className="grid grid-cols-1 gap-4">
              <a 
                href="/dashboard/invoices" 
                className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
              >
                <div className="space-y-2">
                  <span className="text-xxs font-semibold text-emerald-400 uppercase tracking-widest">Billing & Fees</span>
                  <h3 className="text-lg font-bold text-slate-200 group-hover:text-emerald-400 transition">Invoices & Payments</h3>
                  <p className="text-xs text-slate-500">Configure fees, auto-generate invoices, download PDFs, and record manual payments.</p>
                </div>
              </a>
            </div>
          )}

          {user.role === 'PARENT' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <a 
                  href="/dashboard/invoices" 
                  className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
                >
                  <div className="space-y-2">
                    <span className="text-xxs font-semibold text-emerald-400 uppercase tracking-widest">Payments</span>
                    <h3 className="text-lg font-bold text-slate-200 group-hover:text-emerald-400 transition">My Invoices</h3>
                    <p className="text-xs text-slate-500">View statement of accounts, download PDF invoices, and review payment history.</p>
                  </div>
                </a>
                <a 
                  href="/dashboard/activity" 
                  className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
                >
                  <div className="space-y-2">
                    <span className="text-xxs font-semibold text-indigo-400 uppercase tracking-widest">Feed Timeline</span>
                    <h3 className="text-lg font-bold text-slate-200 group-hover:text-indigo-400 transition">Child Activity Feed</h3>
                    <p className="text-xs text-slate-500">Track daily check-ins, meals, nap updates, milestones, and pictures.</p>
                  </div>
                </a>
                <a 
                  href="/dashboard/incidents" 
                  className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
                >
                  <div className="space-y-2">
                    <span className="text-xxs font-semibold text-rose-400 uppercase tracking-widest">Safety & Care</span>
                    <h3 className="text-lg font-bold text-slate-200 group-hover:text-rose-400 transition">Incident Reports</h3>
                    <p className="text-xs text-slate-500">View medical or incident updates for your children and sign acknowledgment logs.</p>
                  </div>
                </a>
                <a 
                  href="/dashboard/chat" 
                  className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
                >
                  <div className="space-y-2">
                    <span className="text-xxs font-semibold text-indigo-400 uppercase tracking-widest">Real-time</span>
                    <h3 className="text-lg font-bold text-slate-200 group-hover:text-indigo-400 transition">Admissions Chat</h3>
                    <p className="text-xs text-slate-500">Coordinate directly with administrators, teachers, and class group channels.</p>
                  </div>
                </a>
                <a 
                  href="/dashboard/documents" 
                  className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
                >
                  <div className="space-y-2">
                    <span className="text-xxs font-semibold text-indigo-400 uppercase tracking-widest">Forms & Uploads</span>
                    <h3 className="text-lg font-bold text-slate-200 group-hover:text-indigo-400 transition">My Documents</h3>
                    <p className="text-xs text-slate-500">Upload requested documents, vaccination reports, and sign digital waivers.</p>
                  </div>
                </a>
                <a 
                  href="/dashboard/calendar" 
                  className="bg-slate-900/40 hover:bg-slate-900/60 transition duration-200 border border-slate-800/80 p-6 rounded-3xl flex flex-col justify-between group shadow-xl"
                >
                  <div className="space-y-2">
                    <span className="text-xxs font-semibold text-purple-400 uppercase tracking-widest">Schedule & RSVPs</span>
                    <h3 className="text-lg font-bold text-slate-200 group-hover:text-purple-400 transition">School Calendar</h3>
                    <p className="text-xs text-slate-500">Check school events, holidays, and RSVP to field trip consent forms.</p>
                  </div>
                </a>
              </div>

              <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-800/80 p-6 rounded-3xl space-y-6 shadow-xl">
                <div className="flex items-center gap-3 border-b border-slate-800/80 pb-4">
                  <Users className="w-5 h-5 text-purple-400" />
                  <h2 className="text-lg font-bold text-slate-200">Spouse & Emergency Contacts</h2>
                </div>

                {/* Spouse card */}
                {(user.profile?.spouseFirstName || user.profile?.spouseLastName) && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Spouse / Partner</h3>
                    <div className="grid grid-cols-2 gap-4 bg-slate-950/40 p-4 rounded-2xl border border-slate-900">
                      <div>
                        <span className="text-xxs text-slate-500 uppercase block">Name</span>
                        <span className="text-sm text-slate-300">
                          {`${user.profile.spouseFirstName || ''} ${user.profile.spouseLastName || ''}`.trim()}
                        </span>
                      </div>
                      {user.profile.spousePhone && (
                        <div>
                          <span className="text-xxs text-slate-500 uppercase block">Phone</span>
                          <span className="text-sm text-slate-300">{user.profile.spousePhone}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Emergency contacts list */}
                <div className="space-y-3 pt-2">
                  <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Emergency Contacts</h3>
                  
                  {contactsList.length > 0 ? (
                    <div className="space-y-2">
                      {contactsList.map((c: { name: string; phone: string; relationship: string }, i: number) => (
                        <div key={i} className="flex justify-between items-center bg-slate-950/40 px-4 py-3 rounded-2xl border border-slate-900 text-sm">
                          <div>
                            <span className="font-semibold text-slate-300 block">{c.name}</span>
                            <span className="text-xxs text-slate-500 uppercase">{c.relationship}</span>
                          </div>
                          <span className="text-slate-400 text-xs font-mono">{c.phone}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 italic">No emergency contacts registered.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Verification spotlight */}
          <div className="bg-slate-900/20 border border-slate-800/60 p-6 rounded-3xl flex items-center justify-between shadow-inner">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-300">Authorization Verification</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Your authorization tokens are securely stored and rotate automatically using standard RFC 6749 protocols.
              </p>
            </div>
            <span className="shrink-0 ml-4 px-3 py-1 bg-green-500/10 text-green-400 border border-green-500/20 rounded-full text-xxs font-medium">
              Active Session
            </span>
          </div>

        </div>
      </section>
    </main>
  );
}
