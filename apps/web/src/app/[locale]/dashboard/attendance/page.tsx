'use client';

import { useState, useEffect } from 'react';
import { api, UserContext } from '../../../../lib/api';
import {
  ArrowLeft,
  Calendar,
  Clock,
  UserCheck,
  UserX,
  Loader2,
  Check,
  Plus,
  FileText,
  Inbox
} from 'lucide-react';

interface AttendanceRecord {
  id: string;
  status: 'PRESENT' | 'ABSENT' | 'TARDY';
  checkInTime: string | null;
  checkOutTime: string | null;
  notes: string | null;
}

interface StudentRow {
  child: {
    id: string;
    firstName: string;
    lastName: string;
    class: { id: string; name: string } | null;
    grade: { id: string; name: string } | null;
  };
  attendance: AttendanceRecord | null;
}

interface ClassOption {
  id: string;
  name: string;
}

interface ChildOption {
  id: string;
  firstName: string;
  lastName: string;
}

interface AbsenceRecord {
  id: string;
  startDate: string;
  endDate: string;
  reason: string;
  createdAt: string;
  child: {
    firstName: string;
    lastName: string;
  };
  parentUser?: {
    email: string;
    profile?: {
      firstName: string;
      lastName: string;
    };
  };
}

export default function AttendancePage() {
  const [currentUser, setCurrentUser] = useState<UserContext | null>(null);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [children, setChildren] = useState<ChildOption[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [absences, setAbsences] = useState<AbsenceRecord[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  
  // Tabs: ATTENDANCE vs ABSENCES
  const [activeTab, setActiveTab] = useState<'ATTENDANCE' | 'ABSENCES'>('ATTENDANCE');

  // Form State: Report Absence
  const [absChildId, setAbsChildId] = useState('');
  const [absStartDate, setAbsStartDate] = useState('');
  const [absEndDate, setAbsEndDate] = useState('');
  const [absReason, setAbsReason] = useState('');

  // Note editing state per student childId
  const [noteInputs, setNoteInputs] = useState<{ [key: string]: string }>({});
  const [updatingIds, setUpdatingIds] = useState<{ [key: string]: boolean }>({});

  useEffect(() => {
    async function init() {
      setLoading(true);
      const profileRes = await api.get<UserContext>('/profiles/me');
      if (profileRes.success && profileRes.data) {
        const user = profileRes.data;
        setCurrentUser(user);
        
        if (user.role === 'PARENT') {
          setActiveTab('ABSENCES');
          // Fetch parent's children
          const childrenRes = await api.get<ChildOption[]>('/children');
          if (childrenRes.success && childrenRes.data) {
            setChildren(childrenRes.data);
            if (childrenRes.data.length > 0) setAbsChildId(childrenRes.data[0].id);
          }
          await fetchAbsences();
        } else {
          // Fetch classes for staff
          const classesRes = await api.get<ClassOption[]>('/classes');
          if (classesRes.success && classesRes.data) {
            setClasses(classesRes.data);
            if (classesRes.data.length > 0) {
              setSelectedClassId(classesRes.data[0].id);
            }
          }
          await fetchAbsences();
        }
      } else {
        window.location.href = '/login';
      }
      setLoading(false);
    }
    init();
  }, []);

  // Fetch attendance sheet whenever class or date changes
  useEffect(() => {
    if (selectedClassId && selectedDate && currentUser?.role !== 'PARENT' && activeTab === 'ATTENDANCE') {
      fetchAttendanceSheet();
    }
  }, [selectedClassId, selectedDate, activeTab, currentUser]);

  async function fetchAttendanceSheet() {
    setLoading(true);
    setErrorMsg(null);
    const res = await api.get<StudentRow[]>(
      `/operations/attendance?date=${selectedDate}&classId=${selectedClassId}`
    );
    if (res.success && res.data) {
      setStudents(res.data);
      // Pre-fill notes
      const notes: { [key: string]: string } = {};
      res.data.forEach(row => {
        if (row.attendance?.notes) {
          notes[row.child.id] = row.attendance.notes;
        }
      });
      setNoteInputs(notes);
    } else {
      setErrorMsg(res.error?.message || 'Failed to fetch attendance sheet.');
    }
    setLoading(false);
  }

  async function fetchAbsences() {
    const res = await api.get<AbsenceRecord[]>('/operations/absences');
    if (res.success && res.data) {
      setAbsences(res.data);
    }
  }

  const handleUpdateStatus = async (childId: string, status: 'PRESENT' | 'ABSENT' | 'TARDY') => {
    setUpdatingIds(prev => ({ ...prev, [childId]: true }));
    const checkInTime = status !== 'ABSENT' ? new Date().toISOString() : undefined;
    
    const payload = {
      childId,
      date: selectedDate,
      status,
      checkInTime,
      notes: noteInputs[childId] || ''
    };

    const res = await api.post<unknown>('/operations/attendance', payload);
    setUpdatingIds(prev => ({ ...prev, [childId]: false }));

    if (res.success) {
      fetchAttendanceSheet();
    } else {
      setErrorMsg(res.error?.message || 'Failed to update attendance status.');
    }
  };

  const handleCheckOut = async (childId: string) => {
    const student = students.find(s => s.child.id === childId);
    if (!student || !student.attendance) return;

    setUpdatingIds(prev => ({ ...prev, [childId]: true }));

    const payload = {
      childId,
      date: selectedDate,
      status: student.attendance.status,
      checkOutTime: new Date().toISOString(),
      notes: noteInputs[childId] || ''
    };

    const res = await api.post<unknown>('/operations/attendance', payload);
    setUpdatingIds(prev => ({ ...prev, [childId]: false }));

    if (res.success) {
      fetchAttendanceSheet();
    } else {
      setErrorMsg(res.error?.message || 'Failed to record check-out.');
    }
  };

  const handleSaveNotes = async (childId: string) => {
    const student = students.find(s => s.child.id === childId);
    if (!student || !student.attendance) return;

    setUpdatingIds(prev => ({ ...prev, [childId]: true }));

    const payload = {
      childId,
      date: selectedDate,
      status: student.attendance.status,
      checkInTime: student.attendance.checkInTime || undefined,
      checkOutTime: student.attendance.checkOutTime || undefined,
      notes: noteInputs[childId] || ''
    };

    const res = await api.post<unknown>('/operations/attendance', payload);
    setUpdatingIds(prev => ({ ...prev, [childId]: false }));

    if (res.success) {
      fetchAttendanceSheet();
    } else {
      setErrorMsg(res.error?.message || 'Failed to save notes.');
    }
  };

  // Submit Absence
  const handleReportAbsence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!absChildId || !absStartDate || !absEndDate || !absReason.trim()) return;

    setActionLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const payload = {
      childId: absChildId,
      startDate: absStartDate,
      endDate: absEndDate,
      reason: absReason.trim()
    };

    const res = await api.post<unknown>('/operations/absences', payload);
    setActionLoading(false);

    if (res.success) {
      setSuccessMsg('Child absence reported successfully. Notification sent to class teacher.');
      setAbsReason('');
      setAbsStartDate('');
      setAbsEndDate('');
      await fetchAbsences();
    } else {
      setErrorMsg(res.error?.message || 'Failed to report child absence.');
    }
  };

  return (
    <main className="relative min-h-screen bg-slate-950 text-slate-100 overflow-x-hidden p-6">
      {/* Background glow */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-indigo-500/5 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-purple-500/5 blur-[120px] rounded-full pointer-events-none" />

      <div className="relative z-10 max-w-5xl mx-auto space-y-6">
        
        {/* Header navigation */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-800/60 pb-6 bg-slate-950/20 backdrop-blur-md">
          <div className="space-y-1">
            <a href="/dashboard" className="flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300 transition w-fit mb-2">
              <ArrowLeft className="w-3.5 h-3.5" /> Dashboard
            </a>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
              Attendance & Absences
            </h1>
            <p className="text-xs text-slate-500">Track and manage student check-ins, tardiness, and parent-reported absences.</p>
          </div>

          {/* Controls Bar for Staff (Attendance Tab only) */}
          {currentUser && currentUser.role !== 'PARENT' && activeTab === 'ATTENDANCE' && (
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              <div className="flex flex-col gap-1 w-full sm:w-44">
                <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Class</label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none"
                >
                  {classes.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1 w-full sm:w-40">
                <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Date</label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Tab Selection (Staff only) */}
        {currentUser && currentUser.role !== 'PARENT' && (
          <div className="flex bg-slate-900/50 p-1 border border-slate-800 rounded-2xl w-fit">
            <button
              onClick={() => setActiveTab('ATTENDANCE')}
              className={`px-5 py-2 rounded-xl text-xs font-bold uppercase transition ${
                activeTab === 'ATTENDANCE' ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              Attendance Grid
            </button>
            <button
              onClick={() => { setActiveTab('ABSENCES'); fetchAbsences(); }}
              className={`px-5 py-2 rounded-xl text-xs font-bold uppercase transition ${
                activeTab === 'ABSENCES' ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              Reported Absences
            </button>
          </div>
        )}

        {/* Status Alerts */}
        {errorMsg && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs rounded-2xl p-4 flex justify-between items-center">
            <span>{errorMsg}</span>
            <button onClick={() => setErrorMsg(null)} className="text-xxs uppercase tracking-wider hover:underline">Dismiss</button>
          </div>
        )}
        {successMsg && (
          <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs rounded-2xl p-4 flex justify-between items-center">
            <span>{successMsg}</span>
            <button onClick={() => setSuccessMsg(null)} className="text-xxs uppercase tracking-wider hover:underline">Dismiss</button>
          </div>
        )}

        {/* Loader */}
        {loading ? (
          <div className="flex flex-col justify-center items-center py-20 text-slate-500 text-sm italic">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-400 mb-2" />
            Loading attendance records...
          </div>
        ) : (
          <>
            {/* ========================================================
                ATTENDANCE GRID VIEW
                ======================================================== */}
            {activeTab === 'ATTENDANCE' && (
              <>
                {students.length === 0 ? (
                  <div className="bg-slate-900/20 border border-slate-800/80 rounded-3xl p-12 text-center text-slate-500 text-xs">
                    <Calendar className="w-12 h-12 mx-auto text-slate-800 mb-3" />
                    No active students found in this class.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4">
                    {students.map((student) => {
                      const childId = student.child.id;
                      const record = student.attendance;
                      const isUpdating = updatingIds[childId] || false;
                      const status = record?.status;

                      return (
                        <div 
                          key={childId}
                          className="bg-slate-900/30 border border-slate-800/80 rounded-2xl p-5 md:p-6 backdrop-blur-xl shadow-xl flex flex-col md:flex-row gap-5 items-stretch md:items-center justify-between hover:border-slate-700/60 transition duration-200"
                        >
                          {/* Student details */}
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center font-bold text-slate-300 text-sm shadow-inner">
                              {student.child.firstName[0]}{student.child.lastName[0]}
                            </div>
                            <div>
                              <h3 className="text-sm font-bold text-slate-200">
                                {student.child.firstName} {student.child.lastName}
                              </h3>
                              <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-500">
                                <span>{student.child.grade?.name}</span>
                                <span>•</span>
                                <span>{student.child.class?.name}</span>
                              </div>
                            </div>
                          </div>

                          {/* Attendance Controls */}
                          <div className="flex flex-wrap items-center gap-4 flex-1 md:justify-end">
                            <div className="flex items-center gap-1 bg-slate-950/60 p-1 border border-slate-800 rounded-xl shrink-0">
                              <button
                                onClick={() => handleUpdateStatus(childId, 'PRESENT')}
                                disabled={isUpdating}
                                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xxs font-bold uppercase transition ${
                                  status === 'PRESENT'
                                    ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400'
                                    : 'bg-transparent border border-transparent text-slate-500 hover:text-slate-300'
                                }`}
                              >
                                <UserCheck className="w-3.5 h-3.5" /> Present
                              </button>

                              <button
                                onClick={() => handleUpdateStatus(childId, 'TARDY')}
                                disabled={isUpdating}
                                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xxs font-bold uppercase transition ${
                                  status === 'TARDY'
                                    ? 'bg-amber-500/10 border border-amber-500/20 text-amber-400'
                                    : 'bg-transparent border border-transparent text-slate-500 hover:text-slate-300'
                                }`}
                              >
                                <Clock className="w-3.5 h-3.5" /> Late
                              </button>

                              <button
                                onClick={() => handleUpdateStatus(childId, 'ABSENT')}
                                disabled={isUpdating}
                                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xxs font-bold uppercase transition ${
                                  status === 'ABSENT'
                                    ? 'bg-rose-500/10 border border-rose-500/20 text-rose-400'
                                    : 'bg-transparent border border-transparent text-slate-500 hover:text-slate-300'
                                }`}
                              >
                                <UserX className="w-3.5 h-3.5" /> Absent
                              </button>
                            </div>

                            {(status === 'PRESENT' || status === 'TARDY') && (
                              <div className="flex items-center gap-2">
                                <div className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-[10px] font-mono text-slate-400 flex items-center gap-1">
                                  <span className="text-slate-600">IN:</span>
                                  {record?.checkInTime 
                                    ? new Date(record.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                    : 'N/A'
                                  }
                                </div>

                                {record?.checkOutTime ? (
                                  <div className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-[10px] font-mono text-slate-400 flex items-center gap-1">
                                    <span className="text-slate-600">OUT:</span>
                                    {new Date(record.checkOutTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => handleCheckOut(childId)}
                                    disabled={isUpdating}
                                    className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl px-3 py-1.5 text-xxs font-bold uppercase transition flex items-center gap-1"
                                  >
                                    Check Out
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Notes */}
                          {(status === 'PRESENT' || status === 'TARDY' || status === 'ABSENT') && (
                            <div className="w-full md:w-56 border-t md:border-t-0 md:border-l border-slate-800/80 pt-4 md:pt-0 md:pl-5 flex items-center gap-2">
                              <input
                                type="text"
                                placeholder="Add notes..."
                                value={noteInputs[childId] || ''}
                                onChange={(e) => setNoteInputs({ ...noteInputs, [childId]: e.target.value })}
                                disabled={isUpdating}
                                className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none text-[10px]"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveNotes(childId)}
                                disabled={isUpdating}
                                className="bg-slate-800 hover:bg-slate-700 p-2 rounded-xl text-indigo-400 transition"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* ========================================================
                ABSENCES WORKFLOW VIEW
                ======================================================== */}
            {activeTab === 'ABSENCES' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                
                {/* Left Column: Report Form (Parents only) */}
                {currentUser && currentUser.role === 'PARENT' ? (
                  <div className="lg:col-span-1 bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl backdrop-blur-xl shadow-xl space-y-4">
                    <h2 className="text-sm font-bold text-slate-200 flex items-center gap-1.5">
                      <Plus className="w-4 h-4 text-indigo-400" /> Report Child Absence
                    </h2>

                    <form onSubmit={handleReportAbsence} className="space-y-4">
                      <div className="flex flex-col gap-1.5">
                        <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Select Child</label>
                        <select
                          value={absChildId}
                          onChange={(e) => setAbsChildId(e.target.value)}
                          className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none"
                        >
                          {children.map(c => (
                            <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Start Date</label>
                        <input
                          type="date"
                          value={absStartDate}
                          onChange={(e) => setAbsStartDate(e.target.value)}
                          required
                          className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">End Date</label>
                        <input
                          type="date"
                          value={absEndDate}
                          onChange={(e) => setAbsEndDate(e.target.value)}
                          required
                          className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Reason for Absence</label>
                        <textarea
                          placeholder="Please provide details (e.g. Doctor's appointment, fever, family travel)..."
                          value={absReason}
                          onChange={(e) => setAbsReason(e.target.value)}
                          required
                          rows={3}
                          className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={actionLoading}
                        className="w-full bg-gradient-to-tr from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 disabled:opacity-45 text-white rounded-xl py-2.5 text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-lg shadow-indigo-500/10"
                      >
                        {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Submit Notification'}
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="lg:col-span-1 bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl backdrop-blur-xl shadow-xl space-y-3">
                    <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Absences Policy</h2>
                    <p className="text-[10px] text-slate-500 leading-relaxed">
                      Parents can report scheduled or unplanned child absences directly from their portals. Reporting an absence automatically triggers real-time socket events and email notifications to the assigned classroom teacher.
                    </p>
                  </div>
                )}

                {/* Right Column: Absences list */}
                <div className="lg:col-span-2 space-y-3">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Reported Absence Log</h3>

                  {absences.length === 0 ? (
                    <div className="bg-slate-900/20 border border-slate-800/80 rounded-3xl p-12 text-center text-slate-500 text-xs italic">
                      <Inbox className="w-8 h-8 mx-auto mb-2 text-slate-800" />
                      No absences reported.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {absences.map(abs => (
                        <div key={abs.id} className="bg-slate-900/30 border border-slate-800/80 p-5 rounded-2xl backdrop-blur-xl flex gap-3 hover:border-slate-700/60 transition">
                          <div className="w-10 h-10 shrink-0 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center">
                            <FileText className="w-5 h-5 text-indigo-400" />
                          </div>
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex justify-between items-start">
                              <h4 className="text-xs font-bold text-slate-200">
                                {abs.child.firstName} {abs.child.lastName}
                              </h4>
                              <span className="text-[9px] font-mono text-slate-500">
                                {new Date(abs.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                            <p className="text-[10px] text-indigo-400 font-bold">
                              From: {new Date(abs.startDate).toLocaleDateString()} • To: {new Date(abs.endDate).toLocaleDateString()}
                            </p>
                            <p className="text-[10px] text-slate-400 bg-slate-950/40 p-2.5 rounded-xl border border-slate-800/50 mt-1 italic font-serif">
                              "{abs.reason}"
                            </p>
                            {abs.parentUser && (
                              <p className="text-[9px] text-slate-600 mt-1.5">
                                Reported by parent: {abs.parentUser.profile ? `${abs.parentUser.profile.firstName} ${abs.parentUser.profile.lastName}` : abs.parentUser.email}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

              </div>
            )}
          </>
        )}

      </div>
    </main>
  );
}
