'use client';

import { useState, useEffect } from 'react';
import { api, UserContext } from '../../../../lib/api';
import {
  ArrowLeft,
  AlertTriangle,
  CheckCircle,
  Plus,
  Loader2,
  FileText,
  Clock,
  Check
} from 'lucide-react';

interface IncidentReportRecord {
  id: string;
  date: string;
  title: string;
  description: string;
  severity: string | null;
  actionTaken: string | null;
  staffWitnesses: string[] | null;
  status: string;
  acknowledgedAt: string | null;
  child: {
    id: string;
    firstName: string;
    lastName: string;
  };
}

interface StudentOption {
  id: string;
  firstName: string;
  lastName: string;
}

interface ClassOption {
  id: string;
  name: string;
  children?: StudentOption[];
}

export default function IncidentsPage() {
  const [currentUser, setCurrentUser] = useState<UserContext | null>(null);
  const [incidents, setIncidents] = useState<IncidentReportRecord[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form State
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<string>('LOW');
  const [actionTaken, setActionTaken] = useState('');
  const [witnessInput, setWitnessInput] = useState('');
  const [witnessesList, setWitnessesList] = useState<string[]>([]);
  const [incidentDate, setIncidentDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );

  // Selected details view
  const [viewingIncident, setViewingIncident] = useState<IncidentReportRecord | null>(null);

  useEffect(() => {
    async function init() {
      setLoading(true);
      const profileRes = await api.get<UserContext>('/profiles/me');
      if (profileRes.success && profileRes.data) {
        setCurrentUser(profileRes.data);
        await fetchIncidents();

        if (profileRes.data.role !== 'PARENT') {
          // Fetch classes to load students
          const classesRes = await api.get<ClassOption[]>('/classes');
          if (classesRes.success && classesRes.data) {
            setClasses(classesRes.data);
            if (classesRes.data.length > 0) {
              setSelectedClassId(classesRes.data[0].id);
            }
          }
        }
      } else {
        window.location.href = '/login';
      }
      setLoading(false);
    }
    init();
  }, []);

  // Sync children list whenever class selection changes
  useEffect(() => {
    if (selectedClassId && currentUser?.role !== 'PARENT') {
      const cls = classes.find(c => c.id === selectedClassId);
      if (cls && cls.children) {
        const studentList = cls.children.map((c) => ({
          id: c.id,
          firstName: c.firstName,
          lastName: c.lastName
        }));
        setStudents(studentList);
        if (studentList.length > 0) {
          setSelectedStudentId(studentList[0].id);
        } else {
          setSelectedStudentId('');
        }
      }
    }
  }, [selectedClassId, classes, currentUser]);

  async function fetchIncidents() {
    const res = await api.get<IncidentReportRecord[]>('/operations/incidents');
    if (res.success && res.data) {
      setIncidents(res.data);
    }
  }

  const handleAddWitness = () => {
    if (witnessInput.trim() && !witnessesList.includes(witnessInput.trim())) {
      setWitnessesList([...witnessesList, witnessInput.trim()]);
      setWitnessInput('');
    }
  };

  const handleRemoveWitness = (name: string) => {
    setWitnessesList(witnessesList.filter(w => w !== name));
  };

  const handleCreateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || !title.trim() || !description.trim()) return;

    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const payload = {
      childId: selectedStudentId,
      date: new Date(incidentDate).toISOString(),
      title: title.trim(),
      description: description.trim(),
      severity,
      actionTaken: actionTaken.trim() || undefined,
      staffWitnesses: witnessesList
    };

    const res = await api.post<unknown>('/operations/incidents', payload);
    setSubmitting(false);

    if (res.success) {
      setTitle('');
      setDescription('');
      setActionTaken('');
      setWitnessesList([]);
      setSuccessMsg('Incident report created and shared with parent successfully.');
      await fetchIncidents();
    } else {
      setErrorMsg(res.error?.message || 'Failed to submit incident report.');
    }
  };

  const handleAcknowledgeReport = async (reportId: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = await api.post<unknown>(`/operations/incidents/${reportId}/acknowledge`, {});
    if (res.success) {
      setSuccessMsg('Incident report successfully acknowledged.');
      if (viewingIncident && viewingIncident.id === reportId) {
        setViewingIncident({ ...viewingIncident, acknowledgedAt: new Date().toISOString() });
      }
      await fetchIncidents();
    } else {
      setErrorMsg(res.error?.message || 'Failed to acknowledge report.');
    }
  };

  const getSeverityBadge = (level: string | null) => {
    switch (level) {
      case 'HIGH':
        return <span className="px-2 py-0.5 bg-rose-500/10 border border-rose-500/20 text-rose-400 text-[9px] font-bold rounded-full">HIGH SEVERITY</span>;
      case 'MEDIUM':
        return <span className="px-2 py-0.5 bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[9px] font-bold rounded-full">MEDIUM SEVERITY</span>;
      default:
        return <span className="px-2 py-0.5 bg-sky-500/10 border border-sky-500/20 text-sky-400 text-[9px] font-bold rounded-full">LOW SEVERITY</span>;
    }
  };

  return (
    <main className="relative min-h-screen bg-slate-950 text-slate-100 p-6">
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
              Incident Reporting Center
            </h1>
            <p className="text-xs text-slate-500">Record child incidents, alert parents, and manage signatures / acknowledgments.</p>
          </div>
        </div>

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

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          
          {/* LEFT COLUMN: Create Incident Report (Teachers/Admins only) */}
          {currentUser && currentUser.role !== 'PARENT' && (
            <div className="lg:col-span-1 bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl backdrop-blur-xl shadow-xl space-y-4">
              <h2 className="text-sm font-bold text-slate-200">Submit Incident Report</h2>
              
              <form onSubmit={handleCreateReport} className="space-y-4">
                
                {/* Class & Student */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Class</label>
                    <select
                      value={selectedClassId}
                      onChange={(e) => setSelectedClassId(e.target.value)}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 w-full"
                    >
                      {classes.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Student</label>
                    <select
                      value={selectedStudentId}
                      onChange={(e) => setSelectedStudentId(e.target.value)}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 w-full"
                    >
                      {students.map(s => (
                        <option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Date and Severity */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Incident Date</label>
                    <input
                      type="date"
                      value={incidentDate}
                      onChange={(e) => setIncidentDate(e.target.value)}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 w-full"
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Severity</label>
                    <select
                      value={severity}
                      onChange={(e) => setSeverity(e.target.value)}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 w-full"
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                    </select>
                  </div>
                </div>

                {/* Title */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Incident Title</label>
                  <input
                    type="text"
                    placeholder="e.g. Scraped knee on playground"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                  />
                </div>

                {/* Description */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Description of Event</label>
                  <textarea
                    placeholder="Explain what happened in detail..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    required
                    rows={3}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                  />
                </div>

                {/* Action Taken */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">First Aid / Action Taken</label>
                  <textarea
                    placeholder="e.g. Cleaned with soap, applied ice pack, bandaged..."
                    value={actionTaken}
                    onChange={(e) => setActionTaken(e.target.value)}
                    rows={2}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                  />
                </div>

                {/* Witnesses list maker */}
                <div className="space-y-1.5">
                  <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Staff Witnesses</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Add witness name..."
                      value={witnessInput}
                      onChange={(e) => setWitnessInput(e.target.value)}
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                    />
                    <button
                      type="button"
                      onClick={handleAddWitness}
                      className="bg-slate-800 hover:bg-slate-700 text-indigo-400 p-2 rounded-xl transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {witnessesList.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1.5">
                      {witnessesList.map(name => (
                        <span key={name} className="flex items-center gap-1 bg-slate-950 border border-slate-800 px-2 py-0.5 rounded-lg text-[10px] text-slate-400">
                          {name}
                          <button type="button" onClick={() => handleRemoveWitness(name)} className="text-rose-400 hover:text-rose-300 font-bold ml-1">×</button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Submit button */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-gradient-to-tr from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 disabled:opacity-40 text-white rounded-xl py-2.5 text-xs font-bold transition flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/10"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <FileText className="w-3.5 h-3.5" /> File Report
                    </>
                  )}
                </button>

              </form>
            </div>
          )}

          {/* MIDDLE/RIGHT: Incident reports listing and details panel */}
          <div className={`${currentUser && currentUser.role !== 'PARENT' ? 'lg:col-span-2' : 'lg:col-span-3'} grid grid-cols-1 md:grid-cols-2 gap-6 items-start`}>
            
            {/* List block */}
            <div className="space-y-4">
              <h2 className="text-sm font-bold text-slate-200">Incident Logs</h2>

              {loading ? (
                <div className="flex h-32 items-center justify-center text-slate-500 italic text-xs">
                  <Loader2 className="w-5 h-5 animate-spin text-indigo-400 mr-2" /> Loading reports...
                </div>
              ) : incidents.length === 0 ? (
                <div className="bg-slate-900/20 border border-slate-800/80 rounded-3xl p-10 text-center text-slate-500 text-xs">
                  <CheckCircle className="w-8 h-8 mx-auto mb-2 text-slate-800" />
                  No incidents recorded.
                </div>
              ) : (
                <div className="space-y-3">
                  {incidents.map((inc) => {
                    const isAcked = !!inc.acknowledgedAt;
                    const isSelected = viewingIncident?.id === inc.id;

                    return (
                      <button
                        key={inc.id}
                        onClick={() => setViewingIncident(inc)}
                        className={`w-full flex items-center gap-3.5 p-4 rounded-2xl border text-left transition duration-200 group active:scale-[0.99] ${
                          isSelected
                            ? 'bg-indigo-500/10 border-indigo-500/30 text-slate-100 shadow-md shadow-indigo-500/5'
                            : 'bg-slate-900/30 border-slate-800/80 hover:bg-slate-900/40 hover:border-slate-800/40 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {/* Status Icon */}
                        <div className="w-8 h-8 shrink-0 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center">
                          {isAcked ? (
                            <CheckCircle className="w-4 h-4 text-emerald-400" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-amber-500 animate-pulse" />
                          )}
                        </div>

                        {/* Title and metadata */}
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-start mb-0.5">
                            <span className="font-semibold truncate text-xs text-slate-200 group-hover:text-white transition">
                              {inc.child.firstName} • {inc.title}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[9px] text-slate-500 font-mono">
                            <span>{new Date(inc.date).toLocaleDateString()}</span>
                            <span>•</span>
                            <span>{inc.severity}</span>
                          </div>
                        </div>

                        {/* Acknowledgment Warning Badge */}
                        {!isAcked && currentUser?.role === 'PARENT' && (
                          <span className="px-2 py-0.5 bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[9px] font-bold rounded-full animate-bounce">
                            Requires Sign
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Details panel */}
            <div className="space-y-4">
              <h2 className="text-sm font-bold text-slate-200">Details View</h2>

              {viewingIncident ? (
                <div className="bg-slate-900/40 border border-slate-800/80 rounded-3xl p-6 backdrop-blur-xl shadow-xl space-y-5">
                  
                  {/* Title Header */}
                  <div className="border-b border-slate-800 pb-4 space-y-2">
                    <div className="flex justify-between items-start gap-2">
                      <h3 className="text-base font-bold text-slate-200">{viewingIncident.title}</h3>
                      {getSeverityBadge(viewingIncident.severity)}
                    </div>
                    <div className="flex items-center gap-2 text-xxs text-slate-500 font-mono">
                      <span>Student: <strong>{viewingIncident.child.firstName} {viewingIncident.child.lastName}</strong></span>
                      <span>•</span>
                      <span>Date: {new Date(viewingIncident.date).toLocaleDateString()}</span>
                    </div>
                  </div>

                  {/* Description */}
                  <div className="space-y-1.5">
                    <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold block">Incident Description</span>
                    <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/40 border border-slate-900 p-4 rounded-2xl">
                      {viewingIncident.description}
                    </p>
                  </div>

                  {/* Action Taken */}
                  {viewingIncident.actionTaken && (
                    <div className="space-y-1.5">
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold block">Action / First Aid Administered</span>
                      <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/40 border border-slate-900 p-4 rounded-2xl">
                        {viewingIncident.actionTaken}
                      </p>
                    </div>
                  )}

                  {/* Staff Witnesses */}
                  {viewingIncident.staffWitnesses && viewingIncident.staffWitnesses.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold block">Staff Witnesses</span>
                      <div className="flex flex-wrap gap-1.5">
                        {viewingIncident.staffWitnesses.map((name: string) => (
                          <span key={name} className="bg-slate-950 border border-slate-800 px-2.5 py-1 rounded-xl text-xxs text-slate-400">
                            {name}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Sign / Acknowledgment Block */}
                  <div className="border-t border-slate-800/60 pt-4 flex flex-col gap-3">
                    {viewingIncident.acknowledgedAt ? (
                      <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-4 flex items-center gap-3">
                        <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0" />
                        <div>
                          <p className="text-xs font-semibold text-emerald-400">Report Acknowledged</p>
                          <span className="text-[10px] text-slate-500 font-mono">
                            Signed on {new Date(viewingIncident.acknowledgedAt).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    ) : currentUser?.role === 'PARENT' ? (
                      <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4 space-y-3">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                          <span className="text-xs font-semibold text-amber-400">Acknowledgment Required</span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          Please review the details above. By clicking acknowledge, you confirm that you have read and been informed of the incident.
                        </p>
                        <button
                          type="button"
                          onClick={() => handleAcknowledgeReport(viewingIncident.id)}
                          className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl py-2 text-xs font-bold transition flex items-center justify-center gap-1.5"
                        >
                          <Check className="w-4 h-4" /> Acknowledge & Sign Report
                        </button>
                      </div>
                    ) : (
                      <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4 flex items-center gap-2 text-xs text-slate-500 italic">
                        <Clock className="w-4 h-4 text-slate-600" /> Waiting for parent acknowledgment...
                      </div>
                    )}
                  </div>

                </div>
              ) : (
                <div className="bg-slate-900/20 border border-slate-800/80 rounded-3xl p-10 text-center text-slate-500 text-xs italic">
                  Select an incident from the logs to view detailed information.
                </div>
              )}
            </div>

          </div>

        </div>

      </div>
    </main>
  );
}
