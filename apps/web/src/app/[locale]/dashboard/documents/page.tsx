'use client';

import { useState, useEffect } from 'react';
import { api, UserContext } from '../../../../lib/api';
import {
  ArrowLeft,
  FileText,
  UploadCloud,
  Check,
  X,
  AlertCircle,
  Download,
  Loader2,
  Plus,
  File,
  Users,
  User,
  ExternalLink,
  Calendar
} from 'lucide-react';

interface DocumentRequest {
  id: string;
  name: string;
  description: string | null;
  dueDate: string | null;
  childId: string | null;
  classId: string | null;
  child?: { firstName: string; lastName: string };
  class?: { name: string };
  submissions?: DocumentRecord[];
}

interface DocumentRecord {
  id: string;
  name: string;
  url: string;
  fileType: string;
  size: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  rejectionReason: string | null;
  uploadedAt: string;
  child: {
    firstName: string;
    lastName: string;
  };
  user?: {
    email: string;
    profile?: {
      firstName: string;
      lastName: string;
    };
  };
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

export default function DocumentsPage() {
  const [currentUser, setCurrentUser] = useState<UserContext | null>(null);
  const [requests, setRequests] = useState<DocumentRequest[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [children, setChildren] = useState<ChildOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form State: Create Request
  const [reqName, setReqName] = useState('');
  const [reqDescription, setReqDescription] = useState('');
  const [reqDueDate, setReqDueDate] = useState('');
  const [reqTargetType, setReqTargetType] = useState<'CLASS' | 'CHILD'>('CLASS');
  const [reqClassId, setReqClassId] = useState('');
  const [reqChildId, setReqChildId] = useState('');

  // Upload Modal/Section State for Parent
  const [selectedRequest, setSelectedRequest] = useState<DocumentRequest | null>(null);
  const [selectedChildId, setSelectedChildId] = useState('');
  const [fileToUpload, setFileToUpload] = useState<File | null>(null);

  // Rejection State for Staff
  const [rejectingDocId, setRejectingDocId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  useEffect(() => {
    async function init() {
      setLoading(true);
      const profileRes = await api.get<UserContext>('/profiles/me');
      if (profileRes.success && profileRes.data) {
        setCurrentUser(profileRes.data);
        await fetchData(profileRes.data.role);
      } else {
        window.location.href = '/login';
      }
      setLoading(false);
    }
    init();
  }, []);

  async function fetchData(role: string) {
    const requestsRes = await api.get<DocumentRequest[]>('/operations/documents/requests');
    if (requestsRes.success && requestsRes.data) {
      setRequests(requestsRes.data);
    }

    const docsRes = await api.get<DocumentRecord[]>('/operations/documents');
    if (docsRes.success && docsRes.data) {
      setDocuments(docsRes.data);
    }

    if (role !== 'PARENT') {
      const classesRes = await api.get<ClassOption[]>('/classes');
      if (classesRes.success && classesRes.data) {
        setClasses(classesRes.data);
        if (classesRes.data.length > 0) setReqClassId(classesRes.data[0].id);
      }

      // Fetch all children for child-specific requests
      const childrenRes = await api.get<ChildOption[]>('/children');
      if (childrenRes.success && childrenRes.data) {
        setChildren(childrenRes.data);
        if (childrenRes.data.length > 0) setReqChildId(childrenRes.data[0].id);
      }
    } else {
      // Fetch parent's children
      const childrenRes = await api.get<ChildOption[]>('/children');
      if (childrenRes.success && childrenRes.data) {
        setChildren(childrenRes.data);
        if (childrenRes.data.length > 0) setSelectedChildId(childrenRes.data[0].id);
      }
    }
  }

  // Handle Create Document Request (Staff)
  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqName.trim()) return;

    setActionLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const payload = {
      name: reqName.trim(),
      description: reqDescription.trim() || undefined,
      dueDate: reqDueDate || undefined,
      classId: reqTargetType === 'CLASS' ? reqClassId : undefined,
      childId: reqTargetType === 'CHILD' ? reqChildId : undefined
    };

    const res = await api.post<unknown>('/operations/documents/requests', payload);
    setActionLoading(false);

    if (res.success) {
      setSuccessMsg(`Document request "${reqName}" created successfully.`);
      setReqName('');
      setReqDescription('');
      setReqDueDate('');
      if (currentUser) await fetchData(currentUser.role);
    } else {
      setErrorMsg(res.error?.message || 'Failed to create document request.');
    }
  };

  // Upload File (Parent)
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setFileToUpload(file);
    }
  };

  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileToUpload || !selectedChildId) return;

    setUploading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      // Get presigned URL
      const presignRes = await api.get<{ uploadUrl: string; fileUrl: string; isMock?: boolean }>(
        `/operations/documents/presigned-url?filename=${encodeURIComponent(
          fileToUpload.name
        )}&contentType=${encodeURIComponent(fileToUpload.type)}`
      );

      if (!presignRes.success || !presignRes.data) {
        throw new Error(presignRes.error?.message || 'Failed to sign file upload.');
      }

      const { uploadUrl, fileUrl, isMock } = presignRes.data;
      let finalUrl = fileUrl;

      if (isMock) {
        // Multipart POST to mock API upload endpoint
        const token = localStorage.getItem('accessToken');
        const formData = new FormData();
        formData.append('file', fileToUpload);

        const mockRes = await fetch(uploadUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`
          },
          body: formData
        });

        const mockData = await mockRes.json();
        if (!mockData.success) {
          throw new Error('Local file upload failed.');
        }
        finalUrl = mockData.data.fileUrl;
      } else {
        // Upload directly to DigitalOcean Spaces
        const s3Res = await fetch(uploadUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': fileToUpload.type
          },
          body: fileToUpload
        });

        if (!s3Res.ok) {
          throw new Error('Storage upload rejected by S3/Spaces.');
        }
      }

      // Save document record
      const payload = {
        documentRequestId: selectedRequest?.id || undefined,
        childId: selectedChildId,
        name: selectedRequest ? selectedRequest.name : fileToUpload.name.split('.')[0],
        url: finalUrl,
        fileType: fileToUpload.type,
        size: fileToUpload.size
      };

      const saveRes = await api.post<unknown>('/operations/documents', payload);
      if (saveRes.success) {
        setSuccessMsg(`Document "${payload.name}" uploaded successfully and is pending review.`);
        setFileToUpload(null);
        setSelectedRequest(null);
        if (currentUser) await fetchData(currentUser.role);
      } else {
        setErrorMsg(saveRes.error?.message || 'Failed to record document metadata.');
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'File upload failed.';
      setErrorMsg(message);
    } finally {
      setUploading(false);
    }
  };

  // Review status: Approve (Staff)
  const handleApproveDocument = async (docId: string) => {
    setActionLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const res = await api.put<unknown>(`/operations/documents/${docId}/status`, {
      status: 'APPROVED'
    });
    setActionLoading(false);

    if (res.success) {
      setSuccessMsg('Document approved successfully.');
      if (currentUser) await fetchData(currentUser.role);
    } else {
      setErrorMsg(res.error?.message || 'Failed to approve document.');
    }
  };

  // Review status: Reject (Staff)
  const handleRejectDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingDocId || !rejectionReason.trim()) return;

    setActionLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const res = await api.put<unknown>(`/operations/documents/${rejectingDocId}/status`, {
      status: 'REJECTED',
      rejectionReason: rejectionReason.trim()
    });
    setActionLoading(false);

    if (res.success) {
      setSuccessMsg('Document rejected successfully. Rejection feedback sent to parent.');
      setRejectingDocId(null);
      setRejectionReason('');
      if (currentUser) await fetchData(currentUser.role);
    } else {
      setErrorMsg(res.error?.message || 'Failed to reject document.');
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = 2;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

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
            <h1 className="text-2xl font-bold bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
              Document Management Center
            </h1>
            <p className="text-xs text-slate-500">Create, upload, review, and organize school records, forms, and certifications.</p>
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

        {loading ? (
          <div className="flex h-60 items-center justify-center text-slate-500 italic text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-400 mr-2" />
            Loading Document Center...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            
            {/* ========================================================
                STAFF WORKFLOW
                ======================================================== */}
            {currentUser && currentUser.role !== 'PARENT' && (
              <>
                {/* Left Column: Create Request Form */}
                <div className="lg:col-span-1 bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl backdrop-blur-xl shadow-xl space-y-4">
                  <h2 className="text-sm font-bold text-slate-200 flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-indigo-400" /> New Document Request
                  </h2>

                  <form onSubmit={handleCreateRequest} className="space-y-4">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Document Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Immunization Form or Field Trip Waiver"
                        value={reqName}
                        onChange={(e) => setReqName(e.target.value)}
                        required
                        className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Instructions / Details</label>
                      <textarea
                        placeholder="Provide details on where parents can retrieve the template or what specific details are needed..."
                        value={reqDescription}
                        onChange={(e) => setReqDescription(e.target.value)}
                        rows={3}
                        className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Due Date (Optional)</label>
                      <input
                        type="date"
                        value={reqDueDate}
                        onChange={(e) => setReqDueDate(e.target.value)}
                        className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                      />
                    </div>

                    {/* Scope: Class or Child */}
                    <div className="flex bg-slate-950 p-1 border border-slate-800 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setReqTargetType('CLASS')}
                        className={`flex-1 text-center py-1.5 rounded-lg text-xxs font-bold uppercase transition ${
                          reqTargetType === 'CLASS' ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' : 'text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        <Users className="w-3 h-3 inline mr-1" /> All Class
                      </button>
                      <button
                        type="button"
                        onClick={() => setReqTargetType('CHILD')}
                        className={`flex-1 text-center py-1.5 rounded-lg text-xxs font-bold uppercase transition ${
                          reqTargetType === 'CHILD' ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' : 'text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        <User className="w-3 h-3 inline mr-1" /> Specific Child
                      </button>
                    </div>

                    {reqTargetType === 'CLASS' ? (
                      <div className="flex flex-col gap-1.5">
                        <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Select Class</label>
                        <select
                          value={reqClassId}
                          onChange={(e) => setReqClassId(e.target.value)}
                          className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                        >
                          {classes.map(c => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Select Child Profile</label>
                        <select
                          value={reqChildId}
                          onChange={(e) => setReqChildId(e.target.value)}
                          className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                        >
                          {children.map(c => (
                            <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>
                          ))}
                        </select>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={actionLoading}
                      className="w-full bg-gradient-to-tr from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 disabled:opacity-45 text-white rounded-xl py-2.5 text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-lg shadow-indigo-500/10"
                    >
                      {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Dispatch Request'}
                    </button>
                  </form>
                </div>

                {/* Right Column: Pending Submissions & Requests List */}
                <div className="lg:col-span-2 space-y-6">
                  
                  {/* Rejection input overlay */}
                  {rejectingDocId && (
                    <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-3 shadow-2xl relative">
                      <button onClick={() => setRejectingDocId(null)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-200">
                        <X className="w-4 h-4" />
                      </button>
                      <h3 className="text-xs font-bold text-rose-400 uppercase tracking-wider">Provide Rejection Feedback</h3>
                      <form onSubmit={handleRejectDocument} className="space-y-3">
                        <textarea
                          placeholder="Provide the reason for rejecting this document (e.g., Incomplete signature, illegible photo, expired date)..."
                          value={rejectionReason}
                          onChange={(e) => setRejectionReason(e.target.value)}
                          required
                          rows={2}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                        />
                        <div className="flex gap-2">
                          <button
                            type="submit"
                            disabled={actionLoading}
                            className="bg-rose-500 hover:bg-rose-600 text-white text-xxs font-bold uppercase px-4 py-2 rounded-xl transition"
                          >
                            Confirm Rejection
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectingDocId(null)}
                            className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xxs font-bold uppercase px-4 py-2 rounded-xl transition"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    </div>
                  )}

                  {/* Documents Pending Review */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Submissions Pending Verification</h3>
                    
                    {documents.filter(d => d.status === 'PENDING').length === 0 ? (
                      <div className="bg-slate-900/20 border border-slate-800/80 rounded-3xl p-8 text-center text-slate-500 text-xs italic">
                        All uploaded documents are verified. Zero items in queue.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {documents.filter(d => d.status === 'PENDING').map(doc => (
                          <div key={doc.id} className="bg-slate-900/30 border border-slate-800/80 p-5 rounded-2xl backdrop-blur-xl flex gap-3 hover:border-slate-700/60 transition">
                            <div className="w-10 h-10 shrink-0 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center">
                              <FileText className="w-5 h-5 text-indigo-400" />
                            </div>
                            <div className="flex-1 min-w-0 space-y-1.5">
                              <div className="flex justify-between items-start gap-1">
                                <h4 className="text-xs font-bold text-slate-200 truncate">{doc.name}</h4>
                                <span className="shrink-0 text-xxs text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded-md font-bold uppercase">Pending</span>
                              </div>
                              <p className="text-[10px] text-slate-400">Child: <strong className="text-slate-300">{doc.child.firstName} {doc.child.lastName}</strong></p>
                              <p className="text-[10px] text-slate-500 font-mono">{formatBytes(doc.size)} • {new Date(doc.uploadedAt).toLocaleDateString()}</p>
                              
                              <div className="flex items-center gap-2 pt-2 border-t border-slate-800/60 mt-2">
                                <a
                                  href={doc.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-1 text-[10px] font-bold uppercase text-indigo-400 hover:text-indigo-300 transition"
                                >
                                  <Download className="w-3.5 h-3.5" /> View
                                </a>
                                <button
                                  onClick={() => handleApproveDocument(doc.id)}
                                  disabled={actionLoading}
                                  className="flex items-center gap-1 text-[10px] font-bold uppercase text-emerald-400 hover:text-emerald-300 transition ml-auto"
                                >
                                  <Check className="w-3.5 h-3.5" /> Approve
                                </button>
                                <button
                                  onClick={() => setRejectingDocId(doc.id)}
                                  disabled={actionLoading}
                                  className="flex items-center gap-1 text-[10px] font-bold uppercase text-rose-400 hover:text-rose-300 transition"
                                >
                                  <X className="w-3.5 h-3.5" /> Reject
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Active Document Requests */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Active Document Requests</h3>
                    
                    {requests.length === 0 ? (
                      <div className="bg-slate-900/20 border border-slate-800/80 rounded-3xl p-8 text-center text-slate-500 text-xs italic">
                        No active document requests dispatched yet.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {requests.map(req => (
                          <div key={req.id} className="bg-slate-900/30 border border-slate-800/80 p-5 rounded-2xl backdrop-blur-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="space-y-1.5">
                              <h4 className="text-xs font-bold text-slate-200">{req.name}</h4>
                              {req.description && <p className="text-[10px] text-slate-400 max-w-xl">{req.description}</p>}
                              <div className="flex gap-3 text-[10px] text-slate-500 font-medium">
                                <span>Target: <strong className="text-slate-300">{req.child ? `Child: ${req.child.firstName} ${req.child.lastName}` : `Class: ${req.class?.name}`}</strong></span>
                                {req.dueDate && (
                                  <span className="flex items-center gap-1 text-rose-400/80"><Calendar className="w-3 h-3" /> Due: {new Date(req.dueDate).toLocaleDateString()}</span>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                </div>
              </>
            )}

            {/* ========================================================
                PARENT WORKFLOW
                ======================================================== */}
            {currentUser && currentUser.role === 'PARENT' && (
              <>
                {/* Left Column: Pending Requests & Upload form */}
                <div className="lg:col-span-1 space-y-4">
                  
                  {/* Upload dialog */}
                  {selectedRequest ? (
                    <div className="bg-slate-900 border border-indigo-500/20 p-5 rounded-3xl shadow-xl space-y-4 relative">
                      <button onClick={() => { setSelectedRequest(null); setFileToUpload(null); }} className="absolute top-4 right-4 text-slate-400 hover:text-slate-200">
                        <X className="w-4 h-4" />
                      </button>
                      <h3 className="text-xs font-bold text-indigo-400 uppercase tracking-wider">Submit Requested Document</h3>
                      <p className="text-[10px] text-slate-400">Request: <strong className="text-slate-300">{selectedRequest.name}</strong></p>

                      <form onSubmit={handleUploadDocument} className="space-y-4">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Select Child</label>
                          <select
                            value={selectedChildId}
                            onChange={(e) => setSelectedChildId(e.target.value)}
                            className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                          >
                            {children.map(c => (
                              <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-2">
                          <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold block">Select File</label>
                          {fileToUpload ? (
                            <div className="flex items-center gap-2 p-3 bg-indigo-500/10 border border-indigo-500/20 rounded-xl text-xxs text-indigo-300 font-mono w-full">
                              <File className="w-4 h-4 shrink-0" />
                              <span className="truncate flex-1">{fileToUpload.name}</span>
                              <span className="shrink-0 text-slate-500">({formatBytes(fileToUpload.size)})</span>
                              <button 
                                type="button" 
                                onClick={() => setFileToUpload(null)}
                                className="p-0.5 hover:bg-indigo-500/20 rounded-lg text-rose-400"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <label className="flex flex-col items-center justify-center gap-2 w-full border border-dashed border-slate-800 hover:border-slate-700 hover:bg-slate-900/40 rounded-2xl py-6 cursor-pointer text-slate-400 hover:text-slate-200 transition text-xs select-none">
                              <UploadCloud className="w-8 h-8 text-indigo-400" />
                              <span>Select Document File</span>
                              <span className="text-[9px] text-slate-500">PDF, PNG, JPG, DOCX up to 10MB</span>
                              <input
                                type="file"
                                className="hidden"
                                accept="application/pdf,image/*,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                                onChange={handleFileChange}
                              />
                            </label>
                          )}
                        </div>

                        <button
                          type="submit"
                          disabled={uploading || !fileToUpload}
                          className="w-full bg-gradient-to-tr from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 disabled:opacity-40 text-white rounded-xl py-2.5 text-xs font-bold transition flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/10"
                        >
                          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Upload & Submit'}
                        </button>
                      </form>
                    </div>
                  ) : null}

                  {/* Pending requests list */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Pending Document Requests</h3>
                    
                    {requests.filter(req => !req.submissions || req.submissions.length === 0 || req.submissions.some(s => s.status === 'REJECTED')).length === 0 ? (
                      <div className="bg-slate-900/20 border border-slate-800/80 rounded-3xl p-8 text-center text-slate-500 text-xs italic">
                        All document requests completed!
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {requests.filter(req => !req.submissions || req.submissions.length === 0 || req.submissions.some(s => s.status === 'REJECTED')).map(req => {
                          const rejectedSub = req.submissions?.find(s => s.status === 'REJECTED');
                          
                          return (
                            <div key={req.id} className="bg-slate-900/30 border border-slate-800/80 p-5 rounded-2xl backdrop-blur-xl space-y-3">
                              <div className="space-y-1">
                                <h4 className="text-xs font-bold text-slate-200">{req.name}</h4>
                                {req.description && <p className="text-[10px] text-slate-400">{req.description}</p>}
                                <div className="flex gap-3 text-[9px] text-slate-500 font-semibold uppercase">
                                  {req.dueDate && <span className="text-rose-400">Due: {new Date(req.dueDate).toLocaleDateString()}</span>}
                                </div>
                              </div>

                              {rejectedSub && (
                                <div className="p-2.5 bg-rose-500/10 border border-rose-500/20 rounded-xl space-y-1 text-xxs text-rose-400">
                                  <p className="font-bold">⚠️ Submission Rejected</p>
                                  {rejectedSub.rejectionReason && <p className="italic">Reason: {rejectedSub.rejectionReason}</p>}
                                </div>
                              )}

                              <button
                                onClick={() => setSelectedRequest(req)}
                                className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700 text-indigo-400 hover:text-indigo-300 py-2 rounded-xl text-xxs font-bold uppercase transition"
                              >
                                Upload Document
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                </div>

                {/* Right Column: Submission History */}
                <div className="lg:col-span-2 space-y-3">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Upload History</h3>

                  {documents.length === 0 ? (
                    <div className="bg-slate-900/20 border border-slate-800/80 rounded-3xl p-12 text-center text-slate-500 text-xs italic">
                      No documents uploaded yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {documents.map(doc => (
                        <div key={doc.id} className="bg-slate-900/30 border border-slate-800/80 p-5 rounded-2xl backdrop-blur-xl flex gap-3 hover:border-slate-700/60 transition">
                          <div className="w-10 h-10 shrink-0 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center">
                            <FileText className="w-5 h-5 text-indigo-400" />
                          </div>
                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex justify-between items-start gap-1">
                              <h4 className="text-xs font-bold text-slate-200 truncate">{doc.name}</h4>
                              <span className={`shrink-0 text-xxs px-1.5 py-0.5 rounded-md font-bold uppercase ${
                                doc.status === 'APPROVED'
                                  ? 'bg-emerald-500/10 text-emerald-400'
                                  : doc.status === 'REJECTED'
                                  ? 'bg-rose-500/10 text-rose-400'
                                  : 'bg-amber-500/10 text-amber-400'
                              }`}>{doc.status}</span>
                            </div>
                            <p className="text-[10px] text-slate-400">Child: <strong className="text-slate-300">{doc.child.firstName} {doc.child.lastName}</strong></p>
                            <p className="text-[10px] text-slate-500 font-mono">{formatBytes(doc.size)} • {new Date(doc.uploadedAt).toLocaleDateString()}</p>
                            
                            {doc.status === 'REJECTED' && doc.rejectionReason && (
                              <p className="p-2 bg-rose-500/5 border border-rose-500/10 text-rose-400 text-xxs italic rounded-lg">
                                Feedback: {doc.rejectionReason}
                              </p>
                            )}

                            <div className="pt-2 border-t border-slate-800/60 mt-2 flex justify-between items-center">
                              <a
                                href={doc.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-1 text-[10px] font-bold uppercase text-indigo-400 hover:text-indigo-300 transition"
                              >
                                <ExternalLink className="w-3.5 h-3.5" /> Download / View
                              </a>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

          </div>
        )}

      </div>
    </main>
  );
}
