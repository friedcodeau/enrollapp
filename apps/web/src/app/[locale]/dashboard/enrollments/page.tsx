'use client';

import { useState, useEffect } from 'react';
import { api } from '../../../../lib/api';
import { CheckCircle, AlertTriangle, XCircle, Clock, User, Phone, Shield, Calendar } from 'lucide-react';

interface Enrollment {
  id: string;
  status: 'PENDING' | 'APPROVED' | 'WAITLISTED' | 'REJECTED' | 'WITHDRAWN';
  submittedAt: string;
  enrollmentPeriod: {
    name: string;
  };
  child: {
    firstName: string;
    lastName: string;
    dateOfBirth: string;
    gender: string;
    allergies?: string | null;
    medicalInfo?: string | null;
    grade?: {
      name: string;
    } | null;
    parents: Array<{
      parent: {
        email: string;
        phone: string | null;
        profile: {
          firstName: string;
          lastName: string;
        } | null;
      };
    }>;
  };
}

export default function EnrollmentsPage() {
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    loadEnrollments();
  }, []);

  async function loadEnrollments() {
    setLoading(true);
    const res = await api.get<Enrollment[]>('/enrollments');
    if (res.success && res.data) {
      setEnrollments(res.data);
    } else {
      setErrorMsg(res.error?.message || 'Failed to load enrollment applications.');
    }
    setLoading(false);
  }

  const handleStatusChange = async (id: string, newStatus: 'APPROVED' | 'WAITLISTED' | 'REJECTED') => {
    setActionLoading(id);
    setErrorMsg(null);

    const res = await api.put(`/enrollments/${id}/status`, { status: newStatus });
    setActionLoading(null);

    if (res.success) {
      loadEnrollments();
    } else {
      setErrorMsg(res.error?.message || `Failed to update enrollment status to ${newStatus}.`);
    }
  };

  const getAge = (dobString: string) => {
    const dob = new Date(dobString);
    const diffMs = Date.now() - dob.getTime();
    const ageDate = new Date(diffMs);
    const years = Math.abs(ageDate.getUTCFullYear() - 1970);
    const months = ageDate.getUTCMonth();
    if (years === 0) {
      return `${months}m`;
    }
    return `${years}y ${months}m`;
  };

  const filterByStatus = (status: 'PENDING' | 'APPROVED' | 'WAITLISTED' | 'REJECTED') => {
    return enrollments.filter((e) => e.status === status);
  };

  return (
    <main className="relative flex min-h-screen flex-col bg-slate-950 text-slate-100 p-6 md:p-8">
      {/* Background spotlights */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-indigo-500/5 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-purple-500/5 blur-[120px] rounded-full pointer-events-none" />

      {/* Top Header */}
      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <a href="/dashboard" className="text-xs text-indigo-400 hover:underline">← Back to Dashboard</a>
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent mt-1">
            Enrollment Requests
          </h1>
          <p className="text-sm text-slate-400">View and manage admission requests submitted by parents</p>
        </div>
      </div>

      {errorMsg && (
        <div className="relative z-10 bg-red-500/10 border border-red-500/20 text-red-400 text-xs px-4 py-3 rounded-xl mb-6 max-w-xl">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="text-slate-500 italic">Loading requests...</div>
      ) : (
        <div className="relative z-10 grid grid-cols-1 xl:grid-cols-4 gap-6">
          
          {/* PENDING COLUMN */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-800/80 pb-3">
              <Clock className="w-4 h-4 text-amber-400" />
              <h2 className="font-bold text-slate-300">Pending ({filterByStatus('PENDING').length})</h2>
            </div>
            <div className="space-y-4">
              {filterByStatus('PENDING').map((e) => (
                <EnrollmentCard key={e.id} enrollment={e} actionLoading={actionLoading} getAge={getAge} onStatusChange={handleStatusChange} />
              ))}
            </div>
          </div>

          {/* APPROVED COLUMN */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-800/80 pb-3">
              <CheckCircle className="w-4 h-4 text-green-400" />
              <h2 className="font-bold text-slate-300">Approved ({filterByStatus('APPROVED').length})</h2>
            </div>
            <div className="space-y-4">
              {filterByStatus('APPROVED').map((e) => (
                <EnrollmentCard key={e.id} enrollment={e} actionLoading={actionLoading} getAge={getAge} onStatusChange={handleStatusChange} />
              ))}
            </div>
          </div>

          {/* WAITLISTED COLUMN */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-800/80 pb-3">
              <AlertTriangle className="w-4 h-4 text-indigo-400" />
              <h2 className="font-bold text-slate-300">Waitlisted ({filterByStatus('WAITLISTED').length})</h2>
            </div>
            <div className="space-y-4">
              {filterByStatus('WAITLISTED').map((e) => (
                <EnrollmentCard key={e.id} enrollment={e} actionLoading={actionLoading} getAge={getAge} onStatusChange={handleStatusChange} />
              ))}
            </div>
          </div>

          {/* REJECTED COLUMN */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-800/80 pb-3">
              <XCircle className="w-4 h-4 text-red-500" />
              <h2 className="font-bold text-slate-300">Rejected ({filterByStatus('REJECTED').length})</h2>
            </div>
            <div className="space-y-4">
              {filterByStatus('REJECTED').map((e) => (
                <EnrollmentCard key={e.id} enrollment={e} actionLoading={actionLoading} getAge={getAge} onStatusChange={handleStatusChange} />
              ))}
            </div>
          </div>

        </div>
      )}
    </main>
  );
}

interface CardProps {
  enrollment: Enrollment;
  actionLoading: string | null;
  getAge: (dob: string) => string;
  onStatusChange: (id: string, status: 'APPROVED' | 'WAITLISTED' | 'REJECTED') => void;
}

function EnrollmentCard({ enrollment, actionLoading, getAge, onStatusChange }: CardProps) {
  const { id, child, enrollmentPeriod, status } = enrollment;
  const isPending = status === 'PENDING';
  const isApproved = status === 'APPROVED';
  const isWaitlisted = status === 'WAITLISTED';
  const isLoading = actionLoading === id;

  const parent = child.parents[0]?.parent;

  return (
    <div className="bg-slate-900/40 border border-slate-800 p-5 rounded-2xl space-y-4 shadow-md backdrop-blur-md">
      {/* Header Info */}
      <div className="space-y-1">
        <h3 className="font-bold text-slate-200">{child.firstName} {child.lastName}</h3>
        <div className="flex flex-wrap gap-1.5 pt-1">
          <span className="px-2 py-0.5 bg-slate-950 text-slate-400 border border-slate-800/80 rounded-md text-xxs font-medium">
            Age: {getAge(child.dateOfBirth)}
          </span>
          <span className="px-2 py-0.5 bg-slate-950 text-slate-400 border border-slate-800/80 rounded-md text-xxs font-medium capitalize">
            {child.gender}
          </span>
          {child.grade && (
            <span className="px-2 py-0.5 bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 rounded-md text-xxs font-medium">
              Grade: {child.grade.name}
            </span>
          )}
        </div>
      </div>

      {/* Allergies / Medical warnings */}
      {(child.allergies || child.medicalInfo) && (
        <div className="bg-red-500/5 border border-red-500/10 p-2.5 rounded-xl text-xxs space-y-1">
          {child.allergies && (
            <p className="text-red-400 font-medium">
              <span className="uppercase font-bold tracking-wider">Allergies:</span> {child.allergies}
            </p>
          )}
          {child.medicalInfo && (
            <p className="text-slate-400">
              <span className="uppercase font-bold tracking-wider text-slate-500">Medical:</span> {child.medicalInfo}
            </p>
          )}
        </div>
      )}

      {/* Parent contacts */}
      {parent && (
        <div className="border-t border-slate-800/60 pt-3 space-y-1 text-xxs text-slate-400">
          <div className="flex items-center gap-1.5">
            <User className="w-3 h-3 text-slate-600" />
            <span className="font-medium text-slate-300">
              {parent.profile ? `${parent.profile.firstName} ${parent.profile.lastName}` : 'Parent'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Shield className="w-3 h-3 text-slate-600" />
            <span className="truncate">{parent.email}</span>
          </div>
          {parent.phone && (
            <div className="flex items-center gap-1.5">
              <Phone className="w-3 h-3 text-slate-600" />
              <span>{parent.phone}</span>
            </div>
          )}
        </div>
      )}

      {/* Campaign Details */}
      <div className="flex items-center gap-1.5 border-t border-slate-800/60 pt-3 text-xxs text-slate-500">
        <Calendar className="w-3 h-3 text-slate-600" />
        <span>Applied for: {enrollmentPeriod.name}</span>
      </div>

      {/* Action buttons */}
      <div className="flex gap-2 pt-2 border-t border-slate-800/60">
        {isPending && (
          <>
            <button
              onClick={() => onStatusChange(id, 'APPROVED')}
              disabled={isLoading}
              className="flex-1 bg-green-500/10 hover:bg-green-500/20 text-green-400 border border-green-500/20 py-2 rounded-xl text-xxs font-bold transition duration-150 disabled:opacity-50"
            >
              Approve
            </button>
            <button
              onClick={() => onStatusChange(id, 'WAITLISTED')}
              disabled={isLoading}
              className="flex-1 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/20 py-2 rounded-xl text-xxs font-bold transition duration-150 disabled:opacity-50"
            >
              Waitlist
            </button>
            <button
              onClick={() => onStatusChange(id, 'REJECTED')}
              disabled={isLoading}
              className="bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 px-3 py-2 rounded-xl text-xxs font-bold transition duration-150 disabled:opacity-50"
            >
              Reject
            </button>
          </>
        )}

        {isApproved && (
          <button
            onClick={() => onStatusChange(id, 'REJECTED')}
            disabled={isLoading}
            className="w-full bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 py-2 rounded-xl text-xxs font-bold transition duration-150 disabled:opacity-50"
          >
            Reject / Open Spot
          </button>
        )}

        {isWaitlisted && (
          <>
            <button
              onClick={() => onStatusChange(id, 'APPROVED')}
              disabled={isLoading}
              className="flex-1 bg-green-500/10 hover:bg-green-500/20 text-green-400 border border-green-500/20 py-2 rounded-xl text-xxs font-bold transition duration-150 disabled:opacity-50"
            >
              Approve
            </button>
            <button
              onClick={() => onStatusChange(id, 'REJECTED')}
              disabled={isLoading}
              className="flex-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 py-2 rounded-xl text-xxs font-bold transition duration-150 disabled:opacity-50"
            >
              Reject
            </button>
          </>
        )}

        {!isPending && !isApproved && !isWaitlisted && (
          <span className="text-xxs text-slate-600 italic">No actions available</span>
        )}
      </div>
    </div>
  );
}
