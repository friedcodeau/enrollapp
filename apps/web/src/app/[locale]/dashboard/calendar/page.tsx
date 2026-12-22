'use client';

import { useState, useEffect } from 'react';
import { api, UserContext } from '../../../../lib/api';
import {
  ArrowLeft,
  Calendar,
  Plus,
  Check,
  X,
  AlertCircle,
  Loader2,
  Clock,
  CheckCircle2,
  XCircle
} from 'lucide-react';

interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  dateTime: string;
  type: 'HOLIDAY' | 'TRIP' | 'MEETING' | 'OTHER';
  yesCount: number;
  noCount: number;
  myRsvps?: { childId: string; response: 'YES' | 'NO'; notes: string | null }[];
}

interface RSVPRecord {
  id: string;
  response: 'YES' | 'NO';
  notes: string | null;
  child: { firstName: string; lastName: string };
  parentUser: { email: string; profile?: { firstName: string; lastName: string } };
}

interface ChildOption {
  id: string;
  firstName: string;
  lastName: string;
}

export default function CalendarPage() {
  const [currentUser, setCurrentUser] = useState<UserContext | null>(null);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [children, setChildren] = useState<ChildOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form State: Create Event (Staff)
  const [evtTitle, setEvtTitle] = useState('');
  const [evtDescription, setEvtDescription] = useState('');
  const [evtDateTime, setEvtDateTime] = useState('');
  const [evtType, setEvtType] = useState<'HOLIDAY' | 'TRIP' | 'MEETING' | 'OTHER'>('MEETING');

  // Detailed RSVP Modal State (Staff)
  const [activeEventDetails, setActiveEventDetails] = useState<(CalendarEvent & { rsvps?: RSVPRecord[] }) | null>(null);
  const [detailedRsvps, setDetailedRsvps] = useState<RSVPRecord[]>([]);

  // RSVP Form State for Parents
  const [selectedChildId, setSelectedChildId] = useState('');
  const [rsvpResponse, setRsvpResponse] = useState<'YES' | 'NO'>('YES');
  const [rsvpNotes, setRsvpNotes] = useState('');

  useEffect(() => {
    async function init() {
      setLoading(true);
      const profileRes = await api.get<UserContext>('/profiles/me');
      if (profileRes.success && profileRes.data) {
        setCurrentUser(profileRes.data);
        await fetchEvents();
        
        if (profileRes.data.role === 'PARENT') {
          const childrenRes = await api.get<ChildOption[]>('/children');
          if (childrenRes.success && childrenRes.data) {
            setChildren(childrenRes.data);
            if (childrenRes.data.length > 0) setSelectedChildId(childrenRes.data[0].id);
          }
        }
      } else {
        window.location.href = '/login';
      }
      setLoading(false);
    }
    init();
  }, []);

  async function fetchEvents() {
    const res = await api.get<CalendarEvent[]>('/operations/calendar');
    if (res.success && res.data) {
      setEvents(res.data);
    }
  }

  // Fetch RSVP detail logs (Staff only)
  async function viewEventDetails(eventId: string) {
    setActionLoading(true);
    const res = await api.get<CalendarEvent & { rsvps?: RSVPRecord[] }>(`/operations/calendar/${eventId}`);
    setActionLoading(false);

    if (res.success && res.data) {
      setActiveEventDetails(res.data);
      setDetailedRsvps(res.data.rsvps || []);
    } else {
      setErrorMsg(res.error?.message || 'Failed to retrieve event RSVP logs.');
    }
  }

  // Submit RSVP (Parent)
  const handleSubmitRsvp = async (e: React.FormEvent, eventId: string) => {
    e.preventDefault();
    if (!selectedChildId || !rsvpResponse) return;

    setActionLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const res = await api.post<unknown>(`/operations/calendar/${eventId}/rsvp`, {
      childId: selectedChildId,
      response: rsvpResponse,
      notes: rsvpNotes.trim() || undefined
    });
    setActionLoading(false);

    if (res.success) {
      setSuccessMsg('Your RSVP response was saved successfully.');
      setRsvpNotes('');
      await fetchEvents();
    } else {
      setErrorMsg(res.error?.message || 'Failed to register RSVP.');
    }
  };

  // Submit Event (Staff)
  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evtTitle.trim() || !evtDateTime) return;

    setActionLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const payload = {
      title: evtTitle.trim(),
      description: evtDescription.trim() || undefined,
      dateTime: new Date(evtDateTime).toISOString(),
      type: evtType
    };

    const res = await api.post<unknown>('/operations/calendar', payload);
    setActionLoading(false);

    if (res.success) {
      setSuccessMsg(`Event "${evtTitle}" scheduled successfully.`);
      setEvtTitle('');
      setEvtDescription('');
      setEvtDateTime('');
      await fetchEvents();
    } else {
      setErrorMsg(res.error?.message || 'Failed to create calendar event.');
    }
  };

  const getEventBorderColor = (type: string) => {
    switch (type) {
      case 'HOLIDAY':
        return 'border-l-emerald-500';
      case 'TRIP':
        return 'border-l-sky-500';
      case 'MEETING':
        return 'border-l-purple-500';
      default:
        return 'border-l-slate-500';
    }
  };

  const getEventBgTag = (type: string) => {
    switch (type) {
      case 'HOLIDAY':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
      case 'TRIP':
        return 'bg-sky-500/10 text-sky-400 border-sky-500/20';
      case 'MEETING':
        return 'bg-purple-500/10 text-purple-400 border-purple-500/20';
      default:
        return 'bg-slate-500/10 text-slate-400 border-slate-500/20';
    }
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
              School Calendar & Events
            </h1>
            <p className="text-xs text-slate-500">View upcoming holidays, field trips, parent-teacher meetings, and consent forms.</p>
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
            Loading Calendar...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            
            {/* LEFT COLUMN: Create Event (Staff) or Children RSVPs (Parent) */}
            {currentUser && currentUser.role !== 'PARENT' ? (
              <div className="lg:col-span-1 bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl backdrop-blur-xl shadow-xl space-y-4">
                <h2 className="text-sm font-bold text-slate-200 flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-indigo-400" /> Schedule Event
                </h2>

                <form onSubmit={handleCreateEvent} className="space-y-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Event Title</label>
                    <input
                      type="text"
                      placeholder="e.g. Autumn Field Trip or Thanksgiving Holiday"
                      value={evtTitle}
                      onChange={(e) => setEvtTitle(e.target.value)}
                      required
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Details / Location</label>
                    <textarea
                      placeholder="Specify timing details, pick up spots, checklists..."
                      value={evtDescription}
                      onChange={(e) => setEvtDescription(e.target.value)}
                      rows={3}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Date & Time</label>
                    <input
                      type="datetime-local"
                      value={evtDateTime}
                      onChange={(e) => setEvtDateTime(e.target.value)}
                      required
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Event Type</label>
                    <select
                      value={evtType}
                      onChange={(e) => setEvtType(e.target.value as CalendarEvent['type'])}
                      className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                    >
                      <option value="MEETING">Parent-Teacher Meeting</option>
                      <option value="TRIP">Class / School Trip</option>
                      <option value="HOLIDAY">Holiday (Closed)</option>
                      <option value="OTHER">Other Event</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="w-full bg-gradient-to-tr from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 disabled:opacity-45 text-white rounded-xl py-2.5 text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-lg shadow-indigo-500/10"
                  >
                    {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Publish Event'}
                  </button>
                </form>
              </div>
            ) : (
              <div className="lg:col-span-1 bg-slate-900/40 border border-slate-800/80 p-5 rounded-3xl backdrop-blur-xl shadow-xl space-y-3">
                <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">RSVP & Consent</h2>
                <p className="text-[10px] text-slate-500 leading-relaxed">
                  Field Trips and Meetings require RSVP or formal parental consent response. Select your child and submit YES/NO consent toggles directly on event cards.
                </p>
                {children.length > 0 && (
                  <div className="pt-2">
                    <label className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold block mb-1">Acting Child Profile</label>
                    <select
                      value={selectedChildId}
                      onChange={(e) => setSelectedChildId(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none"
                    >
                      {children.map(c => (
                        <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {/* RIGHT COLUMN: Calendar List & Detailed Modals */}
            <div className="lg:col-span-2 space-y-6">
              
              {/* Event Detailed RSVPs Modal (Staff only) */}
              {activeEventDetails && (
                <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-4 shadow-2xl relative">
                  <button onClick={() => setActiveEventDetails(null)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-200">
                    <X className="w-4 h-4" />
                  </button>
                  <div>
                    <span className={`text-[9px] border px-2 py-0.5 rounded-full font-bold uppercase ${getEventBgTag(activeEventDetails.type)}`}>
                      {activeEventDetails.type}
                    </span>
                    <h3 className="text-sm font-bold text-slate-200 mt-2">{activeEventDetails.title}</h3>
                    <p className="text-[10px] text-slate-500">{new Date(activeEventDetails.dateTime).toLocaleString()}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 border-y border-slate-800 py-3 text-center">
                    <div className="bg-emerald-500/5 p-2.5 rounded-2xl border border-emerald-500/10">
                      <span className="text-emerald-400 font-bold text-lg">{activeEventDetails.yesCount}</span>
                      <p className="text-[9px] text-slate-500 uppercase tracking-wider font-bold">Attending / Consented</p>
                    </div>
                    <div className="bg-rose-500/5 p-2.5 rounded-2xl border border-rose-500/10">
                      <span className="text-rose-400 font-bold text-lg">{activeEventDetails.noCount}</span>
                      <p className="text-[9px] text-slate-500 uppercase tracking-wider font-bold">Declined</p>
                    </div>
                  </div>

                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    <h4 className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">Parent Responses</h4>
                    {detailedRsvps.length === 0 ? (
                      <div className="text-[10px] text-slate-500 italic text-center py-4">No RSVP submissions recorded.</div>
                    ) : (
                      <div className="space-y-2">
                        {detailedRsvps.map(r => (
                          <div key={r.id} className="bg-slate-950 p-2.5 rounded-xl border border-slate-800/80 flex items-start justify-between gap-3 text-xxs">
                            <div>
                              <p className="font-bold text-slate-300">Child: {r.child.firstName} {r.child.lastName}</p>
                              <p className="text-slate-500">Parent: {r.parentUser.profile ? `${r.parentUser.profile.firstName} ${r.parentUser.profile.lastName}` : r.parentUser.email}</p>
                              {r.notes && <p className="mt-1 text-slate-400 italic font-serif">Note: "{r.notes}"</p>}
                            </div>
                            <span className={`shrink-0 font-bold px-1.5 py-0.5 rounded-md ${
                              r.response === 'YES' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
                            }`}>{r.response === 'YES' ? 'Attending' : 'Declined'}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Event list */}
              <div className="space-y-4">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Upcoming Calendar Events</h3>

                {events.length === 0 ? (
                  <div className="bg-slate-900/20 border border-slate-800/80 rounded-3xl p-12 text-center text-slate-500 text-xs">
                    <Calendar className="w-8 h-8 mx-auto mb-2 text-slate-800" />
                    No upcoming events scheduled.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {events.map(event => {
                      const requiresRsvp = event.type === 'TRIP' || event.type === 'MEETING';
                      
                      // Check parent's children RSVPs for this event
                      const childRsvps = event.myRsvps || [];

                      return (
                        <div 
                          key={event.id}
                          className={`bg-slate-900/30 border-l-4 ${getEventBorderColor(event.type)} border border-slate-800/80 p-5 rounded-2xl backdrop-blur-xl shadow-xl space-y-4`}
                        >
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className={`text-[9px] border px-2 py-0.5 rounded-md font-bold uppercase ${getEventBgTag(event.type)}`}>
                                  {event.type}
                                </span>
                                <span className="flex items-center gap-1 text-[10px] text-slate-500 font-mono">
                                  <Clock className="w-3.5 h-3.5 text-slate-600" />
                                  {new Date(event.dateTime).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                                </span>
                              </div>
                              <h4 className="text-xs md:text-sm font-bold text-slate-200 mt-1">{event.title}</h4>
                            </div>
                            
                            {/* Staff RSVP quick stats */}
                            {currentUser && currentUser.role !== 'PARENT' && requiresRsvp && (
                              <button
                                onClick={() => viewEventDetails(event.id)}
                                className="bg-slate-950 border border-slate-800 hover:border-slate-700 text-xxs font-bold uppercase px-3 py-1.5 rounded-xl transition text-indigo-400 hover:text-indigo-300"
                              >
                                RSVPs: {event.yesCount} Yes / {event.noCount} No
                              </button>
                            )}
                          </div>

                          {event.description && (
                            <p className="text-xxs md:text-xs text-slate-400 leading-relaxed font-medium">
                              {event.description}
                            </p>
                          )}

                          {/* RSVP Form Widget for Parents */}
                          {currentUser && currentUser.role === 'PARENT' && requiresRsvp && children.length > 0 && (
                            <div className="pt-3 border-t border-slate-800/60 space-y-3">
                              <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Submit RSVP Consent</h5>
                              
                              {/* Show current RSVPs */}
                              {childRsvps.length > 0 && (
                                <div className="space-y-1.5">
                                  {childRsvps.map((r, i) => {
                                    const matchingChild = children.find(c => c.id === r.childId);
                                    return (
                                      <div key={i} className="flex items-center gap-1.5 text-xxs text-slate-500">
                                        {r.response === 'YES' 
                                          ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                          : <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                                        }
                                        <span>
                                          RSVP for <strong className="text-slate-300">{matchingChild ? `${matchingChild.firstName} ${matchingChild.lastName}` : 'Child'}</strong>: 
                                          <strong className={r.response === 'YES' ? 'text-emerald-400' : 'text-rose-400'}> {r.response === 'YES' ? 'Attending' : 'Declined'}</strong>
                                          {r.notes && <span className="text-slate-600 italic"> - "{r.notes}"</span>}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              <form onSubmit={(e) => handleSubmitRsvp(e, event.id)} className="flex flex-col md:flex-row md:items-end gap-2.5 bg-slate-950 p-3 rounded-2xl border border-slate-800">
                                <div className="flex-1 space-y-1">
                                  <label className="text-[9px] text-slate-500 uppercase tracking-wider font-semibold">Consent Note (Allergies, details)</label>
                                  <input
                                    type="text"
                                    placeholder="Optional note or permission details..."
                                    value={rsvpNotes}
                                    onChange={(e) => setRsvpNotes(e.target.value)}
                                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xxs text-slate-200 focus:outline-none"
                                  />
                                </div>
                                <div className="flex gap-2">
                                  <button
                                    type="submit"
                                    onClick={() => setRsvpResponse('YES')}
                                    disabled={actionLoading}
                                    className="bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 hover:border-emerald-500/40 text-emerald-400 px-3 py-1.5 rounded-xl text-xxs font-bold uppercase transition flex items-center gap-1"
                                  >
                                    Accept / Consent
                                  </button>
                                  <button
                                    type="submit"
                                    onClick={() => setRsvpResponse('NO')}
                                    disabled={actionLoading}
                                    className="bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 hover:border-rose-500/40 text-rose-400 px-3 py-1.5 rounded-xl text-xxs font-bold uppercase transition flex items-center gap-1"
                                  >
                                    Decline
                                  </button>
                                </div>
                              </form>

                            </div>
                          )}

                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

            </div>

          </div>
        )}

      </div>
    </main>
  );
}
