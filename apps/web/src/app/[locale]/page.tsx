'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { 
  ArrowRight, 
  Check, 
  Activity, 
  MessageSquare, 
  Users, 
  FileText, 
  Calendar, 
  Building, 
  Phone, 
  MapPin, 
  Sparkles, 
  ShieldCheck, 
  Clock, 
  ArrowUpRight,
  GraduationCap
} from 'lucide-react';
import { api } from '../../lib/api';

interface EnrollmentPeriod {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  capacity: number;
}

interface Organization {
  id: string;
  name: string;
  address?: string | null;
  phone?: string | null;
  logoUrl?: string | null;
  enrollmentPeriods: EnrollmentPeriod[];
}

export default function IndexPage() {
  const t = useTranslations('Index');
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loadingOrgs, setLoadingOrgs] = useState(true);
  const [activeStep, setActiveStep] = useState(0);

  // Mock organizations to display if DB is empty, guaranteeing a rich UI showcase
  const mockOrgs: Organization[] = [
    {
      id: 'mock-1',
      name: 'Sunny Days Early Learning Institute',
      address: '128 Sunshine Blvd, Boston, MA 02111',
      phone: '+1 (555) 304-9842',
      logoUrl: null,
      enrollmentPeriods: [
        {
          id: 'period-1',
          name: 'Fall 2026 Cohort (Toddler)',
          startDate: '2026-09-01T00:00:00.000Z',
          endDate: '2027-06-30T00:00:00.000Z',
          capacity: 12,
        }
      ]
    },
    {
      id: 'mock-2',
      name: 'Pinecone Early Learning Center',
      address: '404 Forest Ave, Seattle, WA 98101',
      phone: '+1 (555) 982-4112',
      logoUrl: null,
      enrollmentPeriods: [
        {
          id: 'period-2',
          name: 'Summer 2026 Prep',
          startDate: '2026-06-01T00:00:00.000Z',
          endDate: '2026-08-31T00:00:00.000Z',
          capacity: 8,
        }
      ]
    },
    {
      id: 'mock-3',
      name: 'Wonderland Montessori Institute',
      address: '89 Maple Road, Austin, TX 78701',
      phone: '+1 (555) 762-0941',
      logoUrl: null,
      enrollmentPeriods: [] // Closed enrollment representation
    }
  ];

  useEffect(() => {
    async function fetchOrgs() {
      try {
        const res = await api.get<Organization[]>('/auth/public/organizations');
        if (res.success && res.data && res.data.length > 0) {
          setOrganizations(res.data);
        } else {
          // Fallback to mock data if DB has no organizations
          setOrganizations(mockOrgs);
        }
      } catch (err) {
        setOrganizations(mockOrgs);
      } finally {
        setLoadingOrgs(false);
      }
    }
    fetchOrgs();
  }, []);

  const steps = [
    {
      title: '1. Institute Onboarding',
      summary: 'Register & configure facility',
      desc: 'Admins register their institute profile, set up age divisions (Toddlers, Preschoolers), invite staff members, and assign classes and rooms.',
      icon: Building,
      badge: 'Admin Flow'
    },
    {
      title: '2. Create Cohorts',
      summary: 'Define capacities & terms',
      desc: 'Facility directors configure active enrollment periods, detailing start and end dates, class sizes, pricing frameworks, and required forms.',
      icon: Calendar,
      badge: 'Admin Flow'
    },
    {
      title: '3. Parent Registration',
      summary: 'Input child profiles & apply',
      desc: 'Parents register, input comprehensive child details (medical info, allergies, emergencies), select an open cohort, and submit applications.',
      icon: Users,
      badge: 'Parent Flow'
    },
    {
      title: '4. Seamless Roster & Care',
      summary: 'Daily logs & automated billing',
      desc: 'Once approved, students are rostered. Teachers log daily activity feeds, parents chat with educators, and the platform automates monthly invoices.',
      icon: ShieldCheck,
      badge: 'Coordinated Flow'
    }
  ];

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 antialiased selection:bg-indigo-100 selection:text-indigo-900 font-sans">
      
      {/* Sticky Navigation Header */}
      <header className="sticky top-0 z-50 backdrop-blur-md bg-slate-950/80 border-b border-slate-900/60 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-500 via-indigo-600 to-violet-600 flex items-center justify-center font-bold text-white shadow-md shadow-indigo-500/10">
            E
          </div>
          <span className="font-bold tracking-tight text-lg text-slate-100">EnrollApp</span>
        </div>
        
        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-400">
          <a href="#features" className="hover:text-indigo-500 transition duration-200">Features</a>
          <a href="#coordination" className="hover:text-indigo-500 transition duration-200">Our Process</a>
          <a href="#showcase" className="hover:text-indigo-500 transition duration-200">Explore Institutes</a>
        </nav>

        <div className="flex items-center gap-3">
          <Link 
            href="/login"
            className="px-4 py-2 border border-slate-900 hover:bg-slate-900/50 rounded-xl text-xs font-semibold text-slate-300 hover:text-white transition duration-200"
          >
            Sign In
          </Link>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden py-24 sm:py-32 px-6">
        {/* Ambient glow backgrounds */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[300px] bg-indigo-500/5 blur-[120px] rounded-full pointer-events-none" />
        
        <div className="max-w-4xl mx-auto text-center space-y-8 relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-indigo-500/10 border border-indigo-500/20 rounded-full">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
            <span className="text-[10px] font-semibold text-indigo-400 tracking-wider uppercase">
              Next-Generation Institute Management
            </span>
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-slate-100 text-wrap balance leading-tight">
            {t('heroTitle')}
          </h1>
          
          <p className="text-base sm:text-lg text-slate-400 max-w-2xl mx-auto leading-relaxed text-wrap pretty">
            {t('heroSubtitle')}
          </p>

          <div className="flex flex-col sm:flex-row justify-center items-center gap-4 pt-4">
            <Link 
              href="/register/business"
              className="w-full sm:w-auto px-8 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm shadow-lg shadow-indigo-500/15 hover:shadow-indigo-500/25 transition duration-200 flex items-center justify-center gap-2 group"
            >
              <span>{t('heroCtaBusiness')}</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition duration-200" />
            </Link>
            <Link 
              href="/register/parent"
              className="w-full sm:w-auto px-8 py-3.5 border border-slate-800 hover:bg-slate-900/50 rounded-xl text-slate-300 hover:text-white font-bold text-sm transition duration-200 flex items-center justify-center gap-2"
            >
              <span>{t('heroCtaParent')}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Features Grid Section */}
      <section id="features" className="py-20 bg-slate-900/10 border-y border-slate-900/40 px-6">
        <div className="max-w-6xl mx-auto space-y-16">
          <div className="text-center max-w-xl mx-auto space-y-4">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-100 tracking-tight">
              {t('featuresTitle')}
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed text-wrap balance">
              {t('featuresSubtitle')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Feature 1 */}
            <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/80 p-6 rounded-3xl space-y-4 shadow-sm hover:border-slate-800 transition duration-200">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                <Activity className="w-5 h-5 text-indigo-400" />
              </div>
              <h3 className="font-bold text-slate-200">Real-Time Daily Logs</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Log activities including photos, meal times, sleep logs, and bathroom breaks. Keep parents connected directly in real time.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/80 p-6 rounded-3xl space-y-4 shadow-sm hover:border-slate-800 transition duration-200">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                <MessageSquare className="w-5 h-5 text-indigo-400" />
              </div>
              <h3 className="font-bold text-slate-200">Direct Family Messaging</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Integrated chat rooms for classes and direct messages with instructors. Simple, secure channels for family-educator messaging.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/80 p-6 rounded-3xl space-y-4 shadow-sm hover:border-slate-800 transition duration-200">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                <Users className="w-5 h-5 text-indigo-400" />
              </div>
              <h3 className="font-bold text-slate-200">Roster & Class Setup</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Easily set up preschool classrooms, assign educators, configure child ratios, and manage waitlists directly in the dashboard.
              </p>
            </div>

            {/* Feature 4 */}
            <div className="bg-slate-900/40 backdrop-blur-sm border border-slate-800/80 p-6 rounded-3xl space-y-4 shadow-sm hover:border-slate-800 transition duration-200">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                <FileText className="w-5 h-5 text-indigo-400" />
              </div>
              <h3 className="font-bold text-slate-200">Digital Invoices</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Generate monthly tuition plans and process payments digitally. Automatically issue itemized statements and checkouts.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Flow Diagram Section */}
      <section id="coordination" className="py-24 px-6 relative">
        <div className="max-w-6xl mx-auto space-y-16">
          <div className="text-center max-w-xl mx-auto space-y-4">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-100 tracking-tight">
              {t('diagramsTitle')}
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed text-wrap balance">
              {t('diagramsSubtitle')}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Diagram Navigation Sidebar */}
            <div className="lg:col-span-5 flex flex-col justify-center gap-3">
              {steps.map((s, index) => {
                const IconComponent = s.icon;
                const isActive = activeStep === index;
                return (
                  <button
                    key={index}
                    onClick={() => setActiveStep(index)}
                    className={`text-left p-5 rounded-2xl border transition duration-300 flex items-start gap-4 ${
                      isActive 
                        ? 'bg-slate-900 border-indigo-500/40 shadow-md shadow-indigo-500/5' 
                        : 'bg-slate-950/20 border-slate-900 hover:border-slate-800'
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition ${
                      isActive ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-slate-400'
                    }`}>
                      <IconComponent className="w-4 h-4" />
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] font-semibold text-indigo-400 uppercase tracking-wide block">
                        {s.badge}
                      </span>
                      <h4 className="font-bold text-sm text-slate-200">{s.title}</h4>
                      <p className="text-xs text-slate-400 leading-tight">{s.summary}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Interactive Visual Canvas Container */}
            <div className="lg:col-span-7 bg-slate-900/30 backdrop-blur-xl border border-slate-900 rounded-3xl p-6 md:p-8 flex flex-col justify-between shadow-xl relative overflow-hidden">
              <div className="absolute top-0 right-0 w-48 h-48 bg-indigo-500/5 blur-3xl rounded-full" />
              
              {/* Timeline diagram preview */}
              <div className="relative z-10 flex items-center justify-between mb-8 pb-4 border-b border-slate-900">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">Process Blueprint</span>
                </div>
                <span className="text-[10px] font-mono text-indigo-400 bg-indigo-500/10 px-2 py-0.5 border border-indigo-500/20 rounded-md">
                  Step {activeStep + 1} of 4
                </span>
              </div>

              {/* Dynamic Step description */}
              <div className="relative z-10 space-y-6 flex-1 flex flex-col justify-center py-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center text-indigo-400 shadow-inner">
                    {(() => {
                      const Icon = steps[activeStep].icon;
                      return <Icon className="w-6 h-6" />;
                    })()}
                  </div>
                  <div>
                    <span className="text-xxs font-semibold text-emerald-400 tracking-widest uppercase block">
                      {steps[activeStep].badge}
                    </span>
                    <h3 className="text-lg font-bold text-slate-100">{steps[activeStep].title}</h3>
                  </div>
                </div>

                <p className="text-sm text-slate-300 leading-relaxed font-light text-wrap pretty">
                  {steps[activeStep].desc}
                </p>

                {/* Progress bar visualizer */}
                <div className="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden mt-4">
                  <div 
                    className="bg-indigo-600 h-1.5 rounded-full transition-all duration-500 ease-out"
                    style={{ width: `${((activeStep + 1) / 4) * 100}%` }}
                  />
                </div>
              </div>

              {/* Step Controls */}
              <div className="relative z-10 flex items-center justify-between mt-8 pt-4 border-t border-slate-900/60">
                <button
                  disabled={activeStep === 0}
                  onClick={() => setActiveStep(prev => prev - 1)}
                  className="px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-slate-900 rounded-lg disabled:opacity-30 disabled:pointer-events-none transition"
                >
                  Previous
                </button>
                <button
                  disabled={activeStep === 3}
                  onClick={() => setActiveStep(prev => prev + 1)}
                  className="px-3.5 py-1.5 text-xs bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg disabled:opacity-30 disabled:pointer-events-none transition flex items-center gap-1.5 font-semibold"
                >
                  <span>Next Step</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Showcase / Active Cohorts Section */}
      <section id="showcase" className="py-24 bg-slate-900/10 border-t border-slate-900/40 px-6">
        <div className="max-w-6xl mx-auto space-y-16">
          <div className="text-center max-w-xl mx-auto space-y-4">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-100 tracking-tight">
              {t('showcaseTitle')}
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed text-wrap balance">
              {t('showcaseSubtitle')}
            </p>
          </div>

          {loadingOrgs ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <div className="w-6 h-6 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
              <span className="text-xs text-slate-400">Loading registered institutes...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {organizations.map((org) => {
                const hasActivePeriods = org.enrollmentPeriods && org.enrollmentPeriods.length > 0;
                
                return (
                  <div 
                    key={org.id}
                    className="bg-slate-950 border border-slate-900 hover:border-slate-800 rounded-3xl p-6 flex flex-col justify-between shadow-lg transition duration-200"
                  >
                    <div className="space-y-4">
                      {/* Logo and Status Badge */}
                      <div className="flex items-start justify-between">
                        <div className="w-11 h-11 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center font-bold text-indigo-400 shadow-inner">
                          {org.name.charAt(0)}
                        </div>
                        {hasActivePeriods ? (
                          <span className="px-2.5 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full text-[10px] font-semibold uppercase tracking-wider">
                            Enrollment Open
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 bg-slate-900 text-slate-400 border border-slate-800 rounded-full text-[10px] font-semibold uppercase tracking-wider">
                            Closed
                          </span>
                        )}
                      </div>

                      {/* Institute Info */}
                      <div>
                        <h3 className="font-bold text-slate-200 tracking-tight">{org.name}</h3>
                        
                        <div className="mt-3 space-y-1.5">
                          {org.address && (
                            <div className="flex items-start gap-2 text-xxs text-slate-400">
                              <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                              <span className="truncate">{org.address}</span>
                            </div>
                          )}
                          {org.phone && (
                            <div className="flex items-center gap-2 text-xxs text-slate-400">
                              <Phone className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              <span>{org.phone}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Cohort list if open */}
                      {hasActivePeriods && (
                        <div className="border-t border-slate-900 pt-4 space-y-3">
                          <h4 className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest">Active Cohorts</h4>
                          {org.enrollmentPeriods.map((p) => {
                            const spotsText = p.capacity > 0 ? `${p.capacity} total slots` : 'Flexible capacity';
                            const formattedStart = new Date(p.startDate).toLocaleDateString('en-US', {
                              month: 'short',
                              year: 'numeric'
                            });
                            
                            return (
                              <div key={p.id} className="bg-slate-900/30 border border-slate-900 p-3 rounded-xl space-y-1">
                                <div className="flex justify-between items-center text-xs">
                                  <span className="font-semibold text-slate-300 truncate">{p.name}</span>
                                </div>
                                <div className="flex items-center justify-between text-[10px] text-slate-400">
                                  <div className="flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-slate-500" />
                                    <span>Starts {formattedStart}</span>
                                  </div>
                                  <span>{spotsText}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Registration/Application Action Button */}
                    <div className="mt-6 pt-4 border-t border-slate-900/60">
                      {hasActivePeriods ? (
                        <Link
                          href={`/register/parent?orgId=${org.id}&periodId=${org.enrollmentPeriods[0].id}`}
                          className="w-full py-2.5 bg-indigo-600/10 hover:bg-indigo-600 border border-indigo-500/20 hover:border-transparent text-indigo-400 hover:text-white rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 group"
                        >
                          <span>Apply for Admission</span>
                          <ArrowUpRight className="w-3.5 h-3.5 text-indigo-400 group-hover:text-white transition" />
                        </Link>
                      ) : (
                        <button
                          disabled
                          className="w-full py-2.5 bg-slate-900/50 border border-slate-900 text-slate-500 rounded-xl text-xs font-medium cursor-not-allowed"
                        >
                          Enrollment Closed
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 border-t border-slate-900 bg-slate-950 text-slate-500 text-xs px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md bg-indigo-600 flex items-center justify-center font-bold text-white text-[10px]">
              E
            </div>
            <span className="font-semibold text-slate-400 tracking-tight">EnrollApp</span>
          </div>

          <p className="text-xxs text-slate-500 text-center md:text-right">
            &copy; {new Date().getFullYear()} EnrollApp. Built for premium early education coordination. All rights reserved.
          </p>
        </div>
      </footer>
    </main>
  );
}
