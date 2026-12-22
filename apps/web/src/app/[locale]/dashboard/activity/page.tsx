'use client';

import { useState, useEffect } from 'react';
import { api, UserContext } from '../../../../lib/api';
import {
  ArrowLeft,
  Camera,
  Heart,
  Loader2,
  Users,
  User,
  Coffee,
  Bed,
  Smile,
  Image as ImageIcon,
  Compass,
  Send,
  X
} from 'lucide-react';

interface ActivityFeedRecord {
  id: string;
  type: 'MEAL' | 'NAP' | 'BATHROOM' | 'ACTIVITY' | 'PHOTO' | 'MILESTONE';
  title: string;
  description: string | null;
  payload: { photoUrl?: string } | null;
  createdAt: string;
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

export default function ActivityPage() {
  const [currentUser, setCurrentUser] = useState<UserContext | null>(null);
  const [activities, setActivities] = useState<ActivityFeedRecord[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form State
  const [scope, setScope] = useState<'CLASS' | 'STUDENT'>('CLASS');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [activityType, setActivityType] = useState<'MEAL' | 'NAP' | 'BATHROOM' | 'ACTIVITY' | 'PHOTO' | 'MILESTONE'>('ACTIVITY');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  
  // Attachments
  const [attachment, setAttachment] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    async function init() {
      setLoading(true);
      const profileRes = await api.get<UserContext>('/profiles/me');
      if (profileRes.success && profileRes.data) {
        setCurrentUser(profileRes.data);
        await fetchActivities();

        if (profileRes.data.role !== 'PARENT') {
          // Fetch classes for teacher/admin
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

  // Sync children whenever class changes in STUDENT scope
  useEffect(() => {
    if (selectedClassId && currentUser?.role !== 'PARENT') {
      fetchClassStudents(selectedClassId);
    }
  }, [selectedClassId, currentUser]);

  async function fetchClassStudents(classId: string) {
    const res = await api.get<ClassOption[]>(`/classes`);
    if (res.success && res.data) {
      const cls = res.data.find((c) => c.id === classId);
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
  }

  async function fetchActivities() {
    const res = await api.get<ActivityFeedRecord[]>('/operations/activity');
    if (res.success && res.data) {
      setActivities(res.data);
    }
  }

  // Upload attachment helper (reusing presigned + local fallback)
  const uploadAttachment = async (file: File): Promise<string> => {
    setUploading(true);
    const res = await api.get<{ uploadUrl: string; fileUrl: string; isMock?: boolean }>(`/chat/presigned-url?filename=${encodeURIComponent(file.name)}&contentType=${encodeURIComponent(file.type)}`);
    if (!res.success || !res.data) {
      throw new Error(res.error?.message || 'Failed to sign attachment upload');
    }
    const { uploadUrl, fileUrl, isMock } = res.data;

    if (isMock) {
      // Mock File Upload (multipart POST to local directory)
      const token = localStorage.getItem('accessToken');
      const formData = new FormData();
      formData.append('file', file);

      const mockRes = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      });

      const mockData = await mockRes.json();
      setUploading(false);
      if (!mockData.success) {
        throw new Error('Local file upload failed.');
      }
      return mockData.data.fileUrl;
    } else {
      // Spaces Upload
      const s3Res = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': file.type
        },
        body: file
      });
      setUploading(false);
      if (!s3Res.ok) {
        throw new Error('Spaces storage upload rejected.');
      }
      return fileUrl;
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setAttachment(file);
    }
  };

  const handlePostActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setSubmitting(true);
    setErrorMsg(null);

    let photoUrl: string | undefined = undefined;

    try {
      if (attachment) {
        photoUrl = await uploadAttachment(attachment);
      }

      const payload = {
        childId: scope === 'STUDENT' ? selectedStudentId : undefined,
        classId: scope === 'CLASS' ? selectedClassId : undefined,
        type: activityType,
        title: title.trim(),
        description: description.trim() || undefined,
        photoUrl
      };

      const res = await api.post<unknown>('/operations/activity', payload);
      if (res.success) {
        setTitle('');
        setDescription('');
        setAttachment(null);
        await fetchActivities();
      } else {
        setErrorMsg(res.error?.message || 'Failed to post activity.');
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'File upload or submission failed.';
      setErrorMsg(message);
    } finally {
      setSubmitting(false);
    }
  };

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'MEAL':
        return <Coffee className="w-4 h-4 text-emerald-400" />;
      case 'NAP':
        return <Bed className="w-4 h-4 text-sky-400" />;
      case 'BATHROOM':
        return <Smile className="w-4 h-4 text-purple-400" />;
      case 'PHOTO':
        return <Camera className="w-4 h-4 text-amber-400" />;
      case 'MILESTONE':
        return <Heart className="w-4 h-4 text-rose-400" />;
      default:
        return <Smile className="w-4 h-4 text-indigo-400" />;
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
              Child Activity Feed
            </h1>
            <p className="text-xs text-slate-500">Chronological daily updates, naps, milestones, and progress summaries.</p>
          </div>
        </div>

        {errorMsg && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs rounded-2xl p-4 flex justify-between items-center">
            <span>{errorMsg}</span>
            <button onClick={() => setErrorMsg(null)} className="text-xxs uppercase tracking-wider hover:underline">Dismiss</button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          
          {/* LEFT COLUMN: Create Feed Update (Teachers/Admins only) */}
          {currentUser && currentUser.role !== 'PARENT' && (
            <div className="lg:col-span-1 bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl backdrop-blur-xl shadow-xl space-y-4">
              <h2 className="text-sm font-bold text-slate-200">Log Activity Update</h2>
              
              <form onSubmit={handlePostActivity} className="space-y-4">
                
                {/* Scope selector */}
                <div className="flex bg-slate-950 p-1 border border-slate-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setScope('CLASS')}
                    className={`flex-1 text-center py-1.5 rounded-lg text-xxs font-bold uppercase transition ${
                      scope === 'CLASS' ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <Users className="w-3 h-3 inline mr-1" /> Class
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope('STUDENT')}
                    className={`flex-1 text-center py-1.5 rounded-lg text-xxs font-bold uppercase transition ${
                      scope === 'STUDENT' ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <User className="w-3 h-3 inline mr-1" /> Student
                  </button>
                </div>

                {/* Class selector */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Select Class</label>
                  <select
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                  >
                    {classes.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                {/* Student selector (scoped) */}
                {scope === 'STUDENT' && (
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Select Student</label>
                    <select
                      value={selectedStudentId}
                      onChange={(e) => setSelectedStudentId(e.target.value)}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                    >
                      {students.map(s => (
                        <option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Activity Type */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Activity Type</label>
                  <select
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value as ActivityFeedRecord['type'])}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                  >
                    <option value="ACTIVITY">Activity Update</option>
                    <option value="MEAL">Meal / Food</option>
                    <option value="NAP">Nap / Rest</option>
                    <option value="BATHROOM">Bathroom Check</option>
                    <option value="PHOTO">Photo Share</option>
                    <option value="MILESTONE">Milestone Achievement</option>
                  </select>
                </div>

                {/* Title */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Title</label>
                  <input
                    type="text"
                    placeholder="e.g. Afternoon Nap or Fun Painting"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                  />
                </div>

                {/* Description */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Details / Comments</label>
                  <textarea
                    placeholder="Add details about meals, naps duration, or activity updates..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={3}
                    className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                  />
                </div>

                {/* Attachment Upload Badge / Action */}
                <div className="space-y-2">
                  <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold block">Attach Photo (Optional)</label>
                  {attachment ? (
                    <div className="flex items-center gap-2 p-2 bg-indigo-500/10 border border-indigo-500/20 rounded-xl text-xxs text-indigo-300 font-mono w-fit">
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span className="truncate max-w-xs">{attachment.name}</span>
                      <button 
                        type="button" 
                        onClick={() => setAttachment(null)}
                        className="p-0.5 hover:bg-indigo-500/20 rounded-lg text-rose-400"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-2 w-full border border-dashed border-slate-800 hover:border-slate-700 hover:bg-slate-900/40 rounded-xl py-3 cursor-pointer text-slate-400 hover:text-slate-200 transition text-xs select-none">
                      <Camera className="w-4 h-4" /> Add Photo
                      <input
                        type="file"
                        className="hidden"
                        accept="image/*"
                        onChange={handleFileChange}
                      />
                    </label>
                  )}
                </div>

                {/* Submit button */}
                <button
                  type="submit"
                  disabled={submitting || uploading}
                  className="w-full bg-gradient-to-tr from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 disabled:opacity-40 text-white rounded-xl py-2.5 text-xs font-bold transition flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/10"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" /> Post Update
                    </>
                  )}
                </button>

              </form>
            </div>
          )}

          {/* RIGHT COLUMN: Chronological Timeline Feed */}
          <div className={`${currentUser && currentUser.role !== 'PARENT' ? 'lg:col-span-2' : 'lg:col-span-3'} space-y-4`}>
            <h2 className="text-sm font-bold text-slate-200">Activity Timeline</h2>

            {loading ? (
              <div className="flex h-40 items-center justify-center text-slate-500 italic text-xs">
                <Loader2 className="w-6 h-6 animate-spin text-indigo-400 mr-2" />
                Loading activity logs...
              </div>
            ) : activities.length === 0 ? (
              <div className="bg-slate-900/20 border border-slate-800/80 rounded-3xl p-12 text-center text-slate-500 text-xs">
                <Compass className="w-8 h-8 mx-auto mb-2 text-slate-800 animate-spin" />
                No daily updates logged yet. Check back soon!
              </div>
            ) : (
              <div className="space-y-4">
                {activities.map((act) => {
                  const hasPhoto = act.payload && act.payload.photoUrl;

                  return (
                    <div 
                      key={act.id}
                      className="bg-slate-900/30 border border-slate-800/80 rounded-2xl p-5 md:p-6 backdrop-blur-xl shadow-xl flex gap-4 hover:border-slate-700/60 transition duration-200"
                    >
                      {/* Icon circle */}
                      <div className="w-10 h-10 shrink-0 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center font-bold shadow-inner">
                        {getActivityIcon(act.type)}
                      </div>

                      {/* Content block */}
                      <div className="flex-1 space-y-2 min-w-0">
                        
                        {/* Top meta info */}
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                              {act.type} • {act.child.firstName} {act.child.lastName}
                            </span>
                            <h3 className="text-sm font-semibold text-slate-200 mt-0.5">
                              {act.title}
                            </h3>
                          </div>
                          <span className="shrink-0 text-[10px] text-slate-600 font-mono">
                            {new Date(act.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>

                        {/* Description */}
                        {act.description && (
                          <p className="text-xs text-slate-400 leading-relaxed whitespace-pre-wrap">
                            {act.description}
                          </p>
                        )}

                        {/* Optional photo rendering */}
                        {hasPhoto && (
                          <div className="rounded-xl overflow-hidden border border-slate-950/20 max-w-sm bg-slate-950/40">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img 
                              src={act.payload?.photoUrl} 
                              alt="Activity attachment" 
                              className="max-h-60 w-full object-cover hover:scale-[1.02] transition duration-200" 
                            />
                          </div>
                        )}
                      </div>

                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>

      </div>
    </main>
  );
}
