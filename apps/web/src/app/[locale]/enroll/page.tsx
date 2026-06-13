'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { api, setTokens, setUserContext, getUserContext } from '../../../lib/api';
import { Calendar, Users, DollarSign, Award, LogIn, UserPlus, CheckCircle, Plus, Sparkles, Building, Phone, MapPin } from 'lucide-react';

interface Grade {
  id: string;
  name: string;
  description?: string | null;
}

interface PublicDetails {
  organization: {
    id: string;
    name: string;
    logoUrl?: string | null;
    address?: string | null;
    phone?: string | null;
  };
  enrollmentPeriod: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    capacity: number;
    feeStructure: {
      registrationFee?: number;
      monthlyTuition?: number;
      materialFee?: number;
    };
  };
  grades: Grade[];
}

interface Child {
  id: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  allergies?: string | null;
  medicalInfo?: string | null;
}

const getAge = (dobString: string) => {
  const dob = new Date(dobString);
  const diffMs = Date.now() - dob.getTime();
  const ageDate = new Date(diffMs);
  const years = Math.abs(ageDate.getUTCFullYear() - 1970);
  const months = ageDate.getUTCMonth();
  return years === 0 ? `${months}m` : `${years}y ${months}m`;
};

export default function PublicEnrollPage() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token');

  const [details, setDetails] = useState<PublicDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Parent authentication state
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authMode, setAuthMode] = useState<'LOGIN' | 'REGISTER'>('REGISTER');
  
  // Register inline state
  const [otpStep, setOtpStep] = useState<1 | 2>(1);
  const [authEmail, setAuthEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);

  // Wizard states
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1); // 1: Child details, 2: Submit confirmation, 3: Success
  const [childrenList, setChildrenList] = useState<Child[]>([]);
  const [childrenLoading, setChildrenLoading] = useState(false);
  const [selectedChildId, setSelectedChildId] = useState<string>('new');
  
  // New Child Form states
  const [childFirstName, setChildFirstName] = useState('');
  const [childLastName, setChildLastName] = useState('');
  const [childDob, setChildDob] = useState('');
  const [childGender, setChildGender] = useState('Male');
  const [childGradeId, setChildGradeId] = useState('');
  const [childAllergies, setChildAllergies] = useState('');
  const [childMedical, setChildMedical] = useState('');
  const [childFormLoading, setChildFormLoading] = useState(false);

  useEffect(() => {
    if (!token) {
      setErrorMsg('No enrollment token provided. Please use a valid enrollment link.');
      setLoading(false);
      return;
    }
    loadPublicDetails();
    checkAuth();
  }, [token]);

  async function loadPublicDetails() {
    setLoading(true);
    const res = await api.get<PublicDetails>(`/enrollment-periods/public?token=${token}`);
    if (res.success && res.data) {
      setDetails(res.data);
      if (res.data.grades.length > 0) {
        setChildGradeId(res.data.grades[0].id);
      }
    } else {
      setErrorMsg(res.error?.message || 'Failed to parse enrollment link.');
    }
    setLoading(false);
  }

  const checkAuth = () => {
    const user = getUserContext();
    if (user && user.role === 'PARENT') {
      setIsAuthenticated(true);
      loadChildren();
    } else {
      setIsAuthenticated(false);
    }
  };

  async function loadChildren() {
    setChildrenLoading(true);
    const res = await api.get<Child[]>('/children');
    if (res.success && res.data) {
      setChildrenList(res.data);
      if (res.data.length > 0) {
        setSelectedChildId(res.data[0].id);
      }
    }
    setChildrenLoading(false);
  }

  // Inline auth actions
  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    setAuthSuccess(null);

    const res = await api.post('/auth/otp/request', { email: authEmail });
    setAuthLoading(false);

    if (res.success) {
      setAuthSuccess('Verification code sent. Check developer logs if testing locally.');
      setOtpStep(2);
    } else {
      setAuthError(res.error?.message || 'Failed to request OTP code.');
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);

    const data = {
      email: authEmail,
      password,
      otpCode,
      firstName,
      lastName,
      phone: phone || undefined,
    };

    const res = await api.post<{ accessToken: string; refreshToken: string; user: any }>('/auth/register/parent', data);
    setAuthLoading(false);

    if (res.success && res.data) {
      setTokens(res.data.accessToken, res.data.refreshToken);
      setUserContext(res.data.user);
      setIsAuthenticated(true);
      loadChildren();
    } else {
      setAuthError(res.error?.message || 'Registration failed.');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);

    const res = await api.post<{ accessToken: string; refreshToken: string; user: any }>('/auth/login', {
      email: authEmail,
      password,
    });
    setAuthLoading(false);

    if (res.success && res.data) {
      setTokens(res.data.accessToken, res.data.refreshToken);
      setUserContext(res.data.user);
      setIsAuthenticated(true);
      loadChildren();
    } else {
      setAuthError(res.error?.message || 'Invalid email or password.');
    }
  };

  // Child and enrollment submission
  const handleProceedChild = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!details) return;

    if (selectedChildId !== 'new') {
      setWizardStep(2); // Go to confirm step
      return;
    }

    // Otherwise, create the child profile first
    setChildFormLoading(true);
    setAuthError(null);

    const childData = {
      firstName: childFirstName,
      lastName: childLastName,
      dateOfBirth: new Date(childDob).toISOString(),
      gender: childGender,
      gradeId: childGradeId || undefined,
      allergies: childAllergies || undefined,
      medicalInfo: childMedical || undefined,
      organizationId: details.organization.id,
      authorizedPickups: []
    };

    const res = await api.post<Child>('/children', childData);
    setChildFormLoading(false);

    if (res.success && res.data) {
      setSelectedChildId(res.data.id);
      setWizardStep(2);
    } else {
      setAuthError(res.error?.message || 'Failed to create child profile.');
    }
  };

  const handleSubmitEnrollment = async () => {
    if (!details || !selectedChildId) return;
    setChildFormLoading(true);
    setAuthError(null);

    const res = await api.post('/enrollments', {
      childId: selectedChildId,
      enrollmentPeriodId: details.enrollmentPeriod.id,
    });
    setChildFormLoading(false);

    if (res.success) {
      setWizardStep(3);
    } else {
      setAuthError(res.error?.message || 'Failed to submit admission application.');
    }
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400">
        Loading admission profile...
      </main>
    );
  }

  if (errorMsg || !details) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 p-6">
        <div className="bg-slate-900 border border-slate-800 p-8 rounded-3xl text-center max-w-md space-y-4">
          <h2 className="text-xl font-bold text-red-400">Admission Error</h2>
          <p className="text-sm text-slate-400">{errorMsg || 'The admission link is incorrect.'}</p>
        </div>
      </main>
    );
  }

  const { organization, enrollmentPeriod, grades } = details;

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center p-6 bg-slate-950 overflow-hidden text-slate-200">
      {/* Lights */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(99,102,241,0.04)_0%,transparent_60%)]" />

      <div className="relative z-10 w-full max-w-4xl grid grid-cols-1 lg:grid-cols-5 gap-8 items-start my-8">
        
        {/* LEFT SIDE: SCHOOL AND CAMPAIGN DETAILS (2 Cols) */}
        <div className="lg:col-span-2 bg-slate-900/40 backdrop-blur-xl p-6 rounded-3xl border border-slate-800/80 shadow-2xl space-y-6">
          <div className="flex flex-col items-center text-center space-y-4 border-b border-slate-800/80 pb-6">
            <div className="w-20 h-20 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-center overflow-hidden">
              {organization.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={organization.logoUrl} alt="School Logo" className="w-full h-full object-cover" />
              ) : (
                <Building className="w-8 h-8 text-slate-700" />
              )}
            </div>
            <div>
              <span className="text-xxs font-bold text-indigo-400 uppercase tracking-widest">ADMISSION PORTAL</span>
              <h2 className="text-xl font-extrabold text-slate-200">{organization.name}</h2>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-300">Campaign Period</h3>
              <div className="bg-slate-950/40 p-4 rounded-2xl border border-slate-900/80 space-y-3">
                <p className="text-xs text-indigo-400 font-bold">{enrollmentPeriod.name}</p>
                <div className="flex items-center gap-2 text-xxs text-slate-400">
                  <Calendar className="w-3.5 h-3.5 text-slate-600" />
                  <span>
                    {new Date(enrollmentPeriod.startDate).toLocaleDateString()} - {new Date(enrollmentPeriod.endDate).toLocaleDateString()}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xxs text-slate-400">
                  <Users className="w-3.5 h-3.5 text-slate-600" />
                  <span>Total Slots: {enrollmentPeriod.capacity} children</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-300">Preschool Profile</h3>
              <div className="space-y-2 text-xxs text-slate-400">
                {organization.address && (
                  <div className="flex gap-2">
                    <MapPin className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                    <span>{organization.address}</span>
                  </div>
                )}
                {organization.phone && (
                  <div className="flex gap-2">
                    <Phone className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                    <span>{organization.phone}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-slate-800/80 pt-4 space-y-2">
              <h3 className="text-sm font-semibold text-slate-300">Fee Structure</h3>
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs bg-slate-950/20 px-3 py-2 rounded-xl">
                  <span className="text-slate-500">Registration Fee</span>
                  <span className="font-semibold text-slate-200 font-mono">${enrollmentPeriod.feeStructure?.registrationFee ?? 0}</span>
                </div>
                <div className="flex justify-between items-center text-xs bg-slate-950/20 px-3 py-2 rounded-xl">
                  <span className="text-slate-500">Monthly Tuition</span>
                  <span className="font-semibold text-slate-200 font-mono">${enrollmentPeriod.feeStructure?.monthlyTuition ?? 0}</span>
                </div>
                <div className="flex justify-between items-center text-xs bg-slate-950/20 px-3 py-2 rounded-xl">
                  <span className="text-slate-500">Material Fee</span>
                  <span className="font-semibold text-slate-200 font-mono">${enrollmentPeriod.feeStructure?.materialFee ?? 0}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT SIDE: AUTH OR ADMISSION WIZARD (3 Cols) */}
        <div className="lg:col-span-3 bg-slate-900/40 backdrop-blur-xl p-6 md:p-8 rounded-3xl border border-slate-800/80 shadow-2xl space-y-6 min-h-[500px] flex flex-col justify-between">
          
          {authError && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-xs px-4 py-3 rounded-xl">
              {authError}
            </div>
          )}

          {/* NO AUTH: INLINE REGISTER / LOGIN FORM */}
          {!isAuthenticated ? (
            <div className="space-y-6 my-auto">
              <div className="flex bg-slate-950 border border-slate-800 p-1 rounded-2xl">
                <button
                  onClick={() => { setAuthMode('REGISTER'); setOtpStep(1); setAuthError(null); }}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold transition ${
                    authMode === 'REGISTER' ? 'bg-slate-900 text-white border border-slate-800' : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Create Account
                </button>
                <button
                  onClick={() => { setAuthMode('LOGIN'); setAuthError(null); }}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold transition ${
                    authMode === 'LOGIN' ? 'bg-slate-900 text-white border border-slate-800' : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign In
                </button>
              </div>

              {authMode === 'REGISTER' ? (
                otpStep === 1 ? (
                  <form onSubmit={handleRequestOtp} className="space-y-4">
                    <div className="text-center space-y-1">
                      <h3 className="text-md font-bold text-slate-200">Parent Registration</h3>
                      <p className="text-xxs text-slate-400">Request OTP to verify and sign up</p>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-300">Email Address</label>
                      <input
                        type="email"
                        required
                        placeholder="parent@example.com"
                        value={authEmail}
                        onChange={(e) => setAuthEmail(e.target.value)}
                        className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={authLoading}
                      className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 text-white font-medium rounded-xl py-3 shadow-lg shadow-indigo-500/20 transition text-sm"
                    >
                      {authLoading ? 'Requesting OTP...' : 'Get Verification Code'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleRegister} className="space-y-4">
                    {authSuccess && (
                      <div className="bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xxs px-4 py-2 rounded-xl">
                        {authSuccess}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-300">First Name</label>
                        <input
                          type="text"
                          required
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2.5 text-slate-200 text-xs focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-300">Last Name</label>
                        <input
                          type="text"
                          required
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2.5 text-slate-200 text-xs focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-300">Verification Code</label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        placeholder="6-digit code"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-200 text-sm tracking-widest text-center focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-300">Contact Phone (Optional)</label>
                      <input
                        type="text"
                        placeholder="+1 555-123-4567"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2.5 text-slate-200 text-xs focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-300">Password</label>
                      <input
                        type="password"
                        required
                        placeholder="Min 6 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2.5 text-slate-200 text-xs focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={authLoading}
                      className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 text-white font-medium rounded-xl py-3 shadow-lg shadow-indigo-500/20 transition text-sm"
                    >
                      {authLoading ? 'Registering Account...' : 'Complete Sign Up'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOtpStep(1)}
                      className="w-full text-center text-xs text-slate-500 hover:underline pt-2"
                    >
                      Change email address
                    </button>
                  </form>
                )
              ) : (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="text-center space-y-1">
                    <h3 className="text-md font-bold text-slate-200">Parent Login</h3>
                    <p className="text-xxs text-slate-400">Sign in to complete your child's registration</p>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-300">Email Address</label>
                    <input
                      type="email"
                      required
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none text-sm"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-300">Password</label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 text-white font-medium rounded-xl py-3 shadow-lg shadow-indigo-500/20 transition text-sm"
                  >
                    {authLoading ? 'Signing In...' : 'Sign In'}
                  </button>
                </form>
              )}
            </div>
          ) : (
            
            /* WIZARD STEP 1: CHILD PROFILE FORM / SELECT CHILD */
            wizardStep === 1 ? (
              <div className="space-y-6">
                <div>
                  <span className="text-xxs font-bold text-indigo-400 uppercase tracking-widest">STEP 1 OF 2</span>
                  <h2 className="text-xl font-bold text-slate-200">Child Admission Profile</h2>
                  <p className="text-xs text-slate-400 mt-1">Select an existing child profile or register a new one</p>
                </div>

                <form onSubmit={handleProceedChild} className="space-y-4">
                  {childrenList.length > 0 && (
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-slate-300">Select Child Profile</label>
                      <select
                        value={selectedChildId}
                        onChange={(e) => setSelectedChildId(e.target.value)}
                        className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 focus:outline-none text-sm"
                      >
                        <option value="new">+ Add a New Child Profile</option>
                        {childrenList.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.firstName} {c.lastName} ({getAge(c.dateOfBirth)})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {selectedChildId === 'new' && (
                    <div className="space-y-4 border-t border-slate-800/80 pt-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-300">First Name</label>
                          <input
                            type="text"
                            required
                            placeholder="John"
                            value={childFirstName}
                            onChange={(e) => setChildFirstName(e.target.value)}
                            className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2.5 text-slate-200 text-xs focus:outline-none"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-300">Last Name</label>
                          <input
                            type="text"
                            required
                            placeholder="Doe"
                            value={childLastName}
                            onChange={(e) => setChildLastName(e.target.value)}
                            className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2.5 text-slate-200 text-xs focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-300">Date of Birth</label>
                          <input
                            type="date"
                            required
                            value={childDob}
                            onChange={(e) => setChildDob(e.target.value)}
                            className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2.5 text-slate-200 text-xs focus:outline-none"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-300">Gender</label>
                          <select
                            value={childGender}
                            onChange={(e) => setChildGender(e.target.value)}
                            className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2.5 text-slate-200 text-xs focus:outline-none"
                          >
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                      </div>

                      {grades.length > 0 && (
                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-300">Target Grade Level</label>
                          <select
                            value={childGradeId}
                            onChange={(e) => setChildGradeId(e.target.value)}
                            className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-2.5 text-slate-200 text-xs focus:outline-none"
                          >
                            {grades.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.name} {g.description ? `(${g.description})` : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-300">Allergies (Optional)</label>
                        <input
                          type="text"
                          placeholder="Peanuts, milk, none"
                          value={childAllergies}
                          onChange={(e) => setChildAllergies(e.target.value)}
                          className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2.5 text-slate-200 text-xs focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-slate-300">Medical Notes (Optional)</label>
                        <textarea
                          placeholder="Asthma inhaler details, medical issues..."
                          value={childMedical}
                          onChange={(e) => setChildMedical(e.target.value)}
                          className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 text-xs focus:outline-none h-16 resize-none"
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={childFormLoading}
                    className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 text-white font-medium rounded-xl py-3 shadow-lg shadow-indigo-500/20 transition text-sm mt-4"
                  >
                    {childFormLoading ? 'Registering Child...' : 'Save & Continue'}
                  </button>
                </form>
              </div>
            ) :
            
            /* WIZARD STEP 2: CONFIRM SUBMISSION */
            wizardStep === 2 ? (
              <div className="space-y-6 my-auto text-center">
                <div className="w-16 h-16 bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center rounded-full mx-auto">
                  <Sparkles className="w-8 h-8" />
                </div>

                <div className="space-y-2">
                  <span className="text-xxs font-bold text-indigo-400 uppercase tracking-widest block">STEP 2 OF 2</span>
                  <h2 className="text-2xl font-bold text-slate-200">Confirm Admission Request</h2>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                    You are submitting an enrollment request to <strong>{organization.name}</strong> for the <strong>{enrollmentPeriod.name}</strong> campaign.
                  </p>
                </div>

                <div className="flex gap-4 max-w-sm mx-auto">
                  <button
                    onClick={() => setWizardStep(1)}
                    disabled={childFormLoading}
                    className="flex-1 py-3 bg-slate-950 hover:bg-slate-900 border border-slate-800 rounded-xl text-xs font-semibold transition"
                  >
                    Back
                  </button>
                  <button
                    onClick={handleSubmitEnrollment}
                    disabled={childFormLoading}
                    className="flex-1 py-3 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white text-xs font-semibold rounded-xl transition shadow-lg shadow-indigo-500/10"
                  >
                    {childFormLoading ? 'Submitting...' : 'Submit Application'}
                  </button>
                </div>
              </div>
            ) :
            
            /* WIZARD STEP 3: SUCCESS CONFIRMATION */
            (
              <div className="space-y-6 my-auto text-center">
                <div className="w-16 h-16 bg-green-500/10 border border-green-500/20 text-green-400 flex items-center justify-center rounded-full mx-auto animate-bounce">
                  <CheckCircle className="w-8 h-8" />
                </div>

                <div className="space-y-2">
                  <h2 className="text-2xl font-bold text-slate-200">Application Submitted!</h2>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                    Thank you! Your child's enrollment application has been successfully submitted and is currently in <strong>PENDING</strong> status.
                  </p>
                  <p className="text-xxs text-slate-500">
                    The administration office at {organization.name} will review your request shortly.
                  </p>
                </div>

                <div className="pt-4">
                  <a
                    href="/dashboard"
                    className="inline-block py-3 px-6 bg-slate-900 border border-slate-800 rounded-xl text-xs font-semibold text-slate-300 hover:text-white transition"
                  >
                    Go to Parent Dashboard
                  </a>
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </main>
  );
}
