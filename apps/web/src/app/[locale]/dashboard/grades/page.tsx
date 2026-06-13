'use client';

import { useState, useEffect } from 'react';
import { api, getUserContext } from '../../../../lib/api';
import { 
  Plus, 
  BookOpen, 
  School, 
  UserCheck, 
  UserPlus, 
  FolderPlus, 
  Users, 
  ArrowLeft,
  X,
  User,
  Hash
} from 'lucide-react';

interface Profile {
  firstName: string;
  lastName: string;
}

interface UserRecord {
  email: string;
  profile: Profile | null;
}

interface Staff {
  id: string;
  role: string;
  status: string;
  user: UserRecord;
}

interface Child {
  id: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
}

interface ClassRecord {
  id: string;
  name: string;
  room?: string | null;
  capacity: number;
  gradeId: string;
  teacherId?: string | null;
  teacher?: Staff | null;
  children?: Child[] | null;
  _count?: {
    children: number;
  } | null;
}

interface Grade {
  id: string;
  name: string;
  description?: string | null;
  classes: ClassRecord[];
  _count?: {
    children: number;
  } | null;
}

interface Enrollment {
  id: string;
  status: string;
  child: Child & {
    classId?: string | null;
    grade?: {
      name: string;
    } | null;
  };
}

export default function GradesClassesPage() {
  const [grades, setGrades] = useState<Grade[]>([]);
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [approvedChildren, setApprovedChildren] = useState<Child[]>([]);
  const [userRole, setUserRole] = useState<string | null>(null);
  
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  // Modals state
  const [showGradeModal, setShowGradeModal] = useState(false);
  const [showClassModal, setShowClassModal] = useState(false);
  const [showAssignTeacherModal, setShowAssignTeacherModal] = useState(false);
  const [showAssignChildModal, setShowAssignChildModal] = useState(false);

  // Form states
  const [gradeForm, setGradeForm] = useState({ name: '', description: '' });
  const [classForm, setClassForm] = useState({ name: '', room: '', capacity: 20, gradeId: '' });
  const [selectedClass, setSelectedClass] = useState<ClassRecord | null>(null);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('');
  const [selectedChildId, setSelectedChildId] = useState<string>('');
  
  const [formLoading, setFormLoading] = useState(false);

  useEffect(() => {
    const user = getUserContext();
    if (user) {
      setUserRole(user.role);
    }
    loadAllData();
  }, []);

  async function loadAllData() {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [gradesRes, staffRes, enrollmentsRes] = await Promise.all([
        api.get<Grade[]>('/grades'),
        api.get<Staff[]>('/staff'),
        api.get<Enrollment[]>('/enrollments')
      ]);

      if (gradesRes.success && gradesRes.data) {
        setGrades(gradesRes.data);
      } else {
        setErrorMsg(gradesRes.error?.message || 'Failed to load grades.');
      }

      if (staffRes.success && staffRes.data) {
        // filter active staff or teachers
        setStaffList(staffRes.data.filter(s => s.status === 'ACTIVE'));
      }

      if (enrollmentsRes.success && enrollmentsRes.data) {
        // Filter approved enrollments
        const approved = enrollmentsRes.data
          .filter(e => e.status === 'APPROVED')
          .map(e => e.child);
        setApprovedChildren(approved);
      }
    } catch (err) {
      setErrorMsg('An error occurred while loading dashboard data.');
    } finally {
      setLoading(false);
    }
  }

  const handleCreateGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormLoading(true);
    setErrorMsg(null);
    
    const res = await api.post('/grades', gradeForm);
    setFormLoading(false);
    
    if (res.success) {
      setGradeForm({ name: '', description: '' });
      setShowGradeModal(false);
      loadAllData();
    } else {
      setErrorMsg(res.error?.message || 'Failed to create grade.');
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormLoading(true);
    setErrorMsg(null);
    
    const res = await api.post('/classes', {
      ...classForm,
      capacity: Number(classForm.capacity)
    });
    setFormLoading(false);
    
    if (res.success) {
      setClassForm({ name: '', room: '', capacity: 20, gradeId: '' });
      setShowClassModal(false);
      loadAllData();
    } else {
      setErrorMsg(res.error?.message || 'Failed to create class.');
    }
  };

  const handleAssignTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClass) return;
    setFormLoading(true);
    setErrorMsg(null);

    const res = await api.put(`/classes/${selectedClass.id}/teacher`, {
      teacherId: selectedTeacherId || null
    });
    setFormLoading(false);

    if (res.success) {
      setSelectedClass(null);
      setSelectedTeacherId('');
      setShowAssignTeacherModal(false);
      loadAllData();
    } else {
      setErrorMsg(res.error?.message || 'Failed to assign teacher.');
    }
  };

  const handleAssignChild = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClass || !selectedChildId) return;
    setFormLoading(true);
    setErrorMsg(null);

    const res = await api.put(`/classes/${selectedClass.id}/assign-child`, {
      childId: selectedChildId
    });
    setFormLoading(false);

    if (res.success) {
      setSelectedClass(null);
      setSelectedChildId('');
      setShowAssignChildModal(false);
      loadAllData();
    } else {
      setErrorMsg(res.error?.message || 'Failed to assign child.');
    }
  };

  const getStaffName = (staff: Staff) => {
    if (staff.user.profile) {
      return `${staff.user.profile.firstName} ${staff.user.profile.lastName}`;
    }
    return staff.user.email;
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
            Grades & Classes
          </h1>
          <p className="text-sm text-slate-400">Structure grades, class rooms, and assign teachers & students</p>
        </div>

        {(userRole === 'OWNER' || userRole === 'ADMIN') && (
          <div className="flex gap-3">
            <button
              onClick={() => setShowGradeModal(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-slate-900 border border-slate-800 hover:bg-slate-900/60 rounded-xl text-xs font-semibold text-slate-300 hover:text-white transition duration-200"
            >
              <FolderPlus className="w-4 h-4 text-indigo-400" />
              Add Grade
            </button>
            <button
              onClick={() => {
                if (grades.length === 0) {
                  alert('Please create a grade first.');
                  return;
                }
                setClassForm(prev => ({ ...prev, gradeId: grades[0].id }));
                setShowClassModal(true);
              }}
              className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-tr from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 rounded-xl text-xs font-semibold text-white transition duration-200 shadow-md shadow-indigo-500/10"
            >
              <Plus className="w-4 h-4" />
              Add Class
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="relative z-10 bg-red-500/10 border border-red-500/20 text-red-400 text-xs px-4 py-3 rounded-xl mb-6 max-w-xl flex justify-between items-center">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)}><X className="w-4 h-4" /></button>
        </div>
      )}

      {loading ? (
        <div className="text-slate-500 italic">Loading grades & classes workspace...</div>
      ) : (
        <div className="relative z-10 space-y-8">
          {grades.length === 0 ? (
            <div className="bg-slate-900/20 border border-slate-800/80 p-8 rounded-3xl text-center max-w-xl mx-auto space-y-3">
              <School className="w-12 h-12 text-slate-700 mx-auto" />
              <h3 className="text-lg font-bold text-slate-300">No Grades Setup</h3>
              <p className="text-xs text-slate-500">Get started by adding a grade layer (e.g. Nursery, Toddlers) then subdivide into classes.</p>
              <button
                onClick={() => setShowGradeModal(true)}
                className="mt-2 inline-flex items-center gap-2 px-4 py-2 bg-indigo-500 hover:bg-indigo-600 rounded-xl text-xs font-semibold text-white transition duration-200"
              >
                <Plus className="w-3.5 h-3.5" /> Add Your First Grade
              </button>
            </div>
          ) : (
            grades.map((grade) => (
              <div key={grade.id} className="bg-slate-900/30 backdrop-blur-md border border-slate-800/60 rounded-3xl p-6 space-y-6 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800/60 pb-4 gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-5 h-5 text-indigo-400" />
                      <h2 className="text-xl font-bold text-slate-200">{grade.name}</h2>
                    </div>
                    {grade.description && (
                      <p className="text-xs text-slate-500">{grade.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-4 text-xs text-slate-400">
                    <span>Classes: <strong className="text-slate-200">{grade.classes.length}</strong></span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {grade.classes.length === 0 ? (
                    <div className="md:col-span-3 py-6 text-center border border-dashed border-slate-800/80 rounded-2xl">
                      <p className="text-xs text-slate-500 italic">No classes in this grade yet.</p>
                      <button
                        onClick={() => {
                          setClassForm(prev => ({ ...prev, gradeId: grade.id }));
                          setShowClassModal(true);
                        }}
                        className="mt-2 inline-flex items-center gap-1 text-xs text-indigo-400 hover:underline"
                      >
                        <Plus className="w-3 h-3" /> Create a class
                      </button>
                    </div>
                  ) : (
                    grade.classes.map((cls) => {
                      const childCount = cls._count?.children ?? cls.children?.length ?? 0;
                      return (
                        <div key={cls.id} className="bg-slate-950/50 border border-slate-800/80 rounded-2xl p-5 space-y-4 shadow-sm hover:border-slate-800 transition duration-200 flex flex-col justify-between">
                          <div className="space-y-3">
                            <div className="flex justify-between items-start">
                              <div>
                                <h3 className="font-bold text-slate-200 text-base">{cls.name}</h3>
                                {cls.room && (
                                  <span className="text-xxs text-slate-500 font-medium">Room: {cls.room}</span>
                                )}
                              </div>
                              <span className="px-2 py-0.5 bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 rounded-md text-xxs font-medium flex items-center gap-1">
                                <Users className="w-3 h-3" />
                                {childCount} / {cls.capacity}
                              </span>
                            </div>

                            {/* Teacher assignment */}
                            <div className="border-t border-slate-900 pt-3">
                              <span className="text-xxs font-semibold text-slate-500 uppercase block mb-1">Teacher Assigned</span>
                              {cls.teacher ? (
                                <div className="flex items-center justify-between gap-2 bg-slate-900/60 p-2.5 rounded-xl border border-slate-900">
                                  <div className="flex items-center gap-2">
                                    <div className="w-7 h-7 rounded-lg bg-indigo-500/10 flex items-center justify-center font-bold text-indigo-400 text-xs shrink-0">
                                      {cls.teacher.user.profile?.firstName?.[0] || 'T'}
                                    </div>
                                    <div className="text-xs">
                                      <p className="font-semibold text-slate-300 truncate max-w-[120px]">{getStaffName(cls.teacher)}</p>
                                      <p className="text-slate-500 scale-90 origin-left text-xxs capitalize">{cls.teacher.role.toLowerCase()}</p>
                                    </div>
                                  </div>
                                  {(userRole === 'OWNER' || userRole === 'ADMIN') && (
                                    <button
                                      onClick={() => {
                                        setSelectedClass(cls);
                                        setSelectedTeacherId('');
                                        setShowAssignTeacherModal(true);
                                      }}
                                      className="text-xxs text-slate-500 hover:text-indigo-400 hover:underline"
                                    >
                                      Change
                                    </button>
                                  )}
                                </div>
                              ) : (
                                (userRole === 'OWNER' || userRole === 'ADMIN') ? (
                                  <button
                                    onClick={() => {
                                      setSelectedClass(cls);
                                      setSelectedTeacherId('');
                                      setShowAssignTeacherModal(true);
                                    }}
                                    className="w-full flex items-center justify-center gap-1.5 py-2.5 bg-slate-900/20 hover:bg-slate-900/40 text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl transition duration-150"
                                  >
                                    <UserCheck className="w-3.5 h-3.5" />
                                    Assign Teacher
                                  </button>
                                ) : (
                                  <span className="text-xxs text-slate-500 italic block py-2">No teacher assigned</span>
                                )
                              )}
                            </div>
                          </div>

                          {/* Student assign / view */}
                          {(userRole === 'OWNER' || userRole === 'ADMIN') && (
                            <div className="border-t border-slate-900 pt-3 mt-3">
                              <button
                                onClick={() => {
                                  setSelectedClass(cls);
                                  setSelectedChildId(approvedChildren[0]?.id || '');
                                  setShowAssignChildModal(true);
                                }}
                                className="w-full flex items-center justify-center gap-1.5 py-2 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/20 rounded-xl text-xxs font-bold transition duration-150"
                              >
                                <UserPlus className="w-3.5 h-3.5" />
                                Assign Student
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* GRADE CREATION MODAL */}
      {showGradeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl relative">
            <button 
              onClick={() => setShowGradeModal(false)}
              className="absolute right-4 top-4 text-slate-500 hover:text-slate-300"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-bold text-slate-200 flex items-center gap-2">
              <FolderPlus className="w-5 h-5 text-indigo-400" /> Add New Grade
            </h3>
            <form onSubmit={handleCreateGrade} className="space-y-4 pt-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Grade Name</label>
                <input
                  type="text"
                  placeholder="e.g. Toddler, Kindergarten"
                  required
                  value={gradeForm.name}
                  onChange={(e) => setGradeForm(prev => ({ ...prev, name: e.target.value }))}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Description</label>
                <textarea
                  placeholder="e.g. Age range 2-3 years old"
                  value={gradeForm.description}
                  onChange={(e) => setGradeForm(prev => ({ ...prev, description: e.target.value }))}
                  rows={3}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={formLoading}
                className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-medium rounded-xl py-2.5 shadow-lg shadow-indigo-500/20 transition duration-200 text-sm"
              >
                {formLoading ? 'Creating...' : 'Create Grade'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* CLASS CREATION MODAL */}
      {showClassModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl relative">
            <button 
              onClick={() => setShowClassModal(false)}
              className="absolute right-4 top-4 text-slate-500 hover:text-slate-300"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-bold text-slate-200 flex items-center gap-2">
              <School className="w-5 h-5 text-indigo-400" /> Add New Class
            </h3>
            <form onSubmit={handleCreateClass} className="space-y-4 pt-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Grade Layer</label>
                <select
                  value={classForm.gradeId}
                  onChange={(e) => setClassForm(prev => ({ ...prev, gradeId: e.target.value }))}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                >
                  {grades.map(g => (
                    <option key={g.id} value={g.id} className="bg-slate-900 text-slate-200">{g.name}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Class Name</label>
                <input
                  type="text"
                  placeholder="e.g. Class A, Toddler Blue"
                  required
                  value={classForm.name}
                  onChange={(e) => setClassForm(prev => ({ ...prev, name: e.target.value }))}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Room / Space</label>
                  <input
                    type="text"
                    placeholder="e.g. Room 204"
                    value={classForm.room}
                    onChange={(e) => setClassForm(prev => ({ ...prev, room: e.target.value }))}
                    className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Capacity</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={classForm.capacity}
                    onChange={(e) => setClassForm(prev => ({ ...prev, capacity: Number(e.target.value) }))}
                    className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={formLoading}
                className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-medium rounded-xl py-2.5 shadow-lg shadow-indigo-500/20 transition duration-200 text-sm"
              >
                {formLoading ? 'Creating...' : 'Create Class'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ASSIGN TEACHER MODAL */}
      {showAssignTeacherModal && selectedClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl relative">
            <button 
              onClick={() => {
                setSelectedClass(null);
                setShowAssignTeacherModal(false);
              }}
              className="absolute right-4 top-4 text-slate-500 hover:text-slate-300"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-bold text-slate-200 flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-indigo-400" /> Assign Teacher
            </h3>
            <p className="text-xs text-slate-400">Assign a staff member as the main teacher for class <strong className="text-slate-300">{selectedClass.name}</strong>.</p>
            
            <form onSubmit={handleAssignTeacher} className="space-y-4 pt-2">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Select Staff</label>
                <select
                  value={selectedTeacherId}
                  onChange={(e) => setSelectedTeacherId(e.target.value)}
                  className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                >
                  <option value="" className="bg-slate-900 text-slate-500">Unassigned</option>
                  {staffList.map(s => (
                    <option key={s.id} value={s.id} className="bg-slate-900 text-slate-200">
                      {getStaffName(s)} ({s.role})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={formLoading}
                className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-medium rounded-xl py-2.5 shadow-lg shadow-indigo-500/20 transition duration-200 text-sm"
              >
                {formLoading ? 'Assigning...' : 'Assign Teacher'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ASSIGN CHILD MODAL */}
      {showAssignChildModal && selectedClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-2xl relative">
            <button 
              onClick={() => {
                setSelectedClass(null);
                setShowAssignChildModal(false);
              }}
              className="absolute right-4 top-4 text-slate-500 hover:text-slate-300"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-bold text-slate-200 flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-indigo-400" /> Assign Student
            </h3>
            <p className="text-xs text-slate-400">Assign an approved enrolled student to class <strong className="text-slate-300">{selectedClass.name}</strong>.</p>
            
            {approvedChildren.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500 italic">
                No approved enrolled children found. Please check your applications list.
              </div>
            ) : (
              <form onSubmit={handleAssignChild} className="space-y-4 pt-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Select Enrolled Student</label>
                  <select
                    value={selectedChildId}
                    onChange={(e) => setSelectedChildId(e.target.value)}
                    className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200 text-sm"
                  >
                    {approvedChildren.map(c => (
                      <option key={c.id} value={c.id} className="bg-slate-900 text-slate-200">
                        {c.firstName} {c.lastName}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={formLoading}
                  className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-medium rounded-xl py-2.5 shadow-lg shadow-indigo-500/20 transition duration-200 text-sm"
                >
                  {formLoading ? 'Assigning...' : 'Assign Student'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
