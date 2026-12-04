import React, { useEffect, useMemo, useState } from 'react';
import {
  MapPin,
  ShieldCheck,
  Calendar,
  Users,
  Building2,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Loader2,
} from 'lucide-react';
import { InteractiveCommunityMap } from './GoogleMapsView';
import { CategoryIcon } from './CategoryIcon';
import { apiFetch } from '../lib/api';
import type {
  AppPage,
  AuthUser,
  Category,
  CommunityEvent,
  Organization,
  Report,
} from '../types';

export function ExploreMapView({
  reports,
  categories,
  events,
  onSelectReport,
  onNavigate,
}: {
  reports: Report[];
  categories: Category[];
  events: CommunityEvent[];
  onSelectReport: (report: Report) => void;
  onNavigate: (page: AppPage) => void;
}) {
  const [catFilter, setCatFilter] = useState('all');
  const [sevFilter, setSevFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const filtered = useMemo(() => {
    return reports.filter((r) => {
      if (catFilter !== 'all' && r.categoryId !== catFilter) return false;
      if (sevFilter !== 'all' && r.severity !== sevFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      return true;
    });
  }, [reports, catFilter, sevFilter, statusFilter]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Explore Community Map
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Inspect reported issues and nearby initiatives. Public pins protect exact residential privacy.
          </p>
        </div>
        <div className="text-xs text-slate-500 tabular-nums">
          Showing {filtered.length} of {reports.length} reports
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select
          value={sevFilter}
          onChange={(e) => setSevFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="all">All Severities</option>
          <option value="Low">Low</option>
          <option value="Moderate">Moderate</option>
          <option value="Serious">Serious</option>
          <option value="Critical">Critical</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          <option value="all">All Statuses</option>
          {['Submitted', 'Under Review', 'Verified', 'Forwarded to Organization', 'In Progress', 'Resolved', 'Reopened'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <InteractiveCommunityMap
        reports={filtered}
        heightClass="h-[520px]"
        onSelectReport={onSelectReport}
      />

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Nearby Community Initiatives ({events.length})
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('volunteers')}
            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            Join Volunteer Drives →
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {events.slice(0, 3).map((ev) => (
            <div key={ev.id} className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="text-xs text-slate-500">{ev.city} · {ev.event_date}</div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">{ev.title}</div>
              <div className="text-xs text-slate-600 dark:text-slate-400">{ev.location_label}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CategoriesView({
  categories,
  reports,
  onSelectCategory,
}: {
  categories: Category[];
  reports: Report[];
  onSelectCategory: (catId: string) => void;
}) {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Problem Categories
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Explore all 15 civic, environmental, and social welfare categories tracked on CommunityFix AI.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {categories.map((cat) => {
          const count = reports.filter((r) => r.categoryId === cat.id).length;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.id)}
              className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-emerald-500/60 transition-colors flex items-start gap-4 cursor-pointer"
            >
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-white"
                style={{ backgroundColor: cat.color }}
              >
                <CategoryIcon name={cat.icon} className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{cat.name}</h3>
                  <span className="text-xs text-slate-500 tabular-nums shrink-0">{count} reports</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{cat.description}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function VolunteerConnectView({
  user,
  events,
  onRequireAuth,
  onRefresh,
  onUserUpdated,
}: {
  user: AuthUser | null;
  events: CommunityEvent[];
  onRequireAuth: () => void;
  onRefresh: () => void;
  onUserUpdated: (u: AuthUser) => void;
}) {
  const [skillsText, setSkillsText] = useState('Neighborhood Cleanup, Tree Plantation, Civic Survey');
  const [availability, setAvailability] = useState('Weekends');
  const [city, setCity] = useState(user?.city || 'Bengaluru');
  const [bio, setBio] = useState('');
  const [safetyConfirmed, setSafetyConfirmed] = useState(true);
  const [history, setHistory] = useState<Array<{ id: string; event_title: string; event_date: string; city: string; status: string }>>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      apiFetch<{ volunteer: { skills: string; availability: string; city: string; bio: string } | null; participations: typeof history }>(
        '/api/volunteers/profile'
      )
        .then((res) => {
          setHistory(res.participations || []);
          if (res.volunteer) {
            try {
              const arr = JSON.parse(res.volunteer.skills) as string[];
              setSkillsText(arr.join(', '));
            } catch {
              // keep default
            }
            setAvailability(res.volunteer.availability || 'Weekends');
            setCity(res.volunteer.city || user.city);
            setBio(res.volunteer.bio || '');
          }
        })
        .catch(() => {});
    }
  }, [user]);

  const handleRegisterVolunteer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      const res = await apiFetch<{ user: AuthUser }>('/api/volunteers/register', {
        method: 'POST',
        body: JSON.stringify({
          skills: skillsText.split(',').map((s) => s.trim()).filter(Boolean),
          availability,
          city,
          bio,
          emergencyContactVerified: safetyConfirmed,
        }),
      });
      onUserUpdated(res.user);
      setMsg('Volunteer profile saved. You can now join local drives.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Unable to save volunteer profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleJoinEvent = async (eventId: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    try {
      await apiFetch(`/api/events/${eventId}/join`, { method: 'POST', body: JSON.stringify({}) });
      setMsg('Volunteer registration submitted for organizer approval.');
      onRefresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Could not join event.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Volunteer Connect & Community Projects
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Join neighbourhood cleanup drives, elderly assistance, education support, and verified civic campaigns.
        </p>
      </div>

      {msg && (
        <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-300">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-5">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Active Local Drives & Events ({events.length})
          </h2>
          <div className="space-y-4">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden grid grid-cols-1 sm:grid-cols-12"
              >
                <div className="sm:col-span-4 bg-slate-100 dark:bg-slate-800 min-h-[160px]">
                  <img
                    src={ev.image_url || '/src/assets/images/volunteer_cleanup_drive_1796376009054.jpg'}
                    alt={ev.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="sm:col-span-8 p-5 space-y-3 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                      <span>{ev.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" /> {ev.event_date}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{ev.city}</span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">{ev.title}</h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{ev.description}</p>
                    <div className="text-xs text-slate-500">
                      <MapPin className="w-3.5 h-3.5 inline mr-1 text-emerald-600" />
                      {ev.location_label}
                      {ev.organization_name && ` · Organizer: ${ev.organization_name}`}
                    </div>
                    <div className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 rounded-lg p-2">
                      <strong>Safety Guidelines:</strong> {ev.safety_guidelines}
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-xs text-slate-500 tabular-nums">
                      <Users className="w-3.5 h-3.5 inline mr-1" />
                      {ev.participant_count} / {ev.max_participants} registered
                    </span>
                    {ev.myStatus ? (
                      <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 capitalize">
                        Status: {ev.myStatus}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleJoinEvent(ev.id)}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        Request to Join
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 space-y-6">
          <form
            onSubmit={(e) => void handleRegisterVolunteer(e)}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Volunteer Profile & Registration
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Skills & Interests</label>
              <input
                type="text"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Availability</label>
                <select
                  value={availability}
                  onChange={(e) => setAvailability(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="Weekends">Weekends</option>
                  <option value="Weekday Mornings">Weekday Mornings</option>
                  <option value="Flexible">Flexible</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Short volunteer bio..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={safetyConfirmed}
                onChange={(e) => setSafetyConfirmed(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-emerald-600"
              />
              <span>I agree to community participant safety rules and organizer check-in guidelines.</span>
            </label>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 cursor-pointer"
            >
              {saving ? 'Saving...' : user ? 'Save Volunteer Profile' : 'Sign In to Register'}
            </button>
          </form>

          {user && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                My Participation History
              </h3>
              {history.length === 0 ? (
                <p className="text-xs text-slate-500">You have not joined any volunteer events yet.</p>
              ) : (
                <ul className="space-y-2 text-xs">
                  {history.map((h) => (
                    <li key={h.id} className="pb-2 border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                      <div className="font-medium text-slate-900 dark:text-white">{h.event_title}</div>
                      <div className="text-slate-500">{h.event_date} · {h.city} · Status: {h.status}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function OrganizationDashboardView({
  user,
  organizations,
  onRequireAuth,
  onRefresh,
  onUserUpdated,
}: {
  user: AuthUser | null;
  organizations: Organization[];
  onRequireAuth: () => void;
  onRefresh: () => void;
  onUserUpdated: (u: AuthUser) => void;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState('Civic NGO');
  const [description, setDescription] = useState('');
  const [city, setCity] = useState(user?.city || 'Bengaluru');
  const [contactEmail, setContactEmail] = useState(user?.email || '');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [documentName, setDocumentName] = useState('NGO_Registration_Certificate.pdf');

  // Create event state
  const [eventTitle, setEventTitle] = useState('');
  const [eventCategory, setEventCategory] = useState('Environmental Pollution');
  const [eventDesc, setEventDesc] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [eventDate, setEventDate] = useState('2026-12-20 08:00');

  const [myOrgsData, setMyOrgsData] = useState<{
    organizations: Organization[];
    participants: Array<{ id: string; event_id: string; user_id: string; event_title: string; volunteer_name: string; volunteer_city: string; status: string }>;
  }>({ organizations: [], participants: [] });
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadMine = () => {
    if (!user) return;
    apiFetch<typeof myOrgsData>('/api/organizations/mine')
      .then(setMyOrgsData)
      .catch(() => {});
  };

  useEffect(() => {
    loadMine();
  }, [user]);

  const handleRegisterOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setLoading(true);
    setMsg(null);
    try {
      const res = await apiFetch<{ id: string; user: AuthUser }>('/api/organizations', {
        method: 'POST',
        body: JSON.stringify({
          name,
          type,
          description,
          city,
          contactEmail,
          registrationNumber,
          documentName,
        }),
      });
      onUserUpdated(res.user);
      setName('');
      setDescription('');
      setRegistrationNumber('');
      setMsg('Organization registered and verification documents submitted for admin review.');
      loadMine();
      onRefresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to register organization.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMsg(null);
    try {
      await apiFetch('/api/events', {
        method: 'POST',
        body: JSON.stringify({
          title: eventTitle,
          category: eventCategory,
          description: eventDesc,
          locationLabel: eventLocation,
          city,
          eventDate,
        }),
      });
      setEventTitle('');
      setEventDesc('');
      setEventLocation('');
      setMsg('Community project / event published.');
      onRefresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Could not publish event.');
    } finally {
      setLoading(false);
    }
  };

  const handleParticipantAction = async (eventId: string, userId: string, status: 'approved' | 'declined' | 'attended') => {
    await apiFetch(`/api/events/${eventId}/participants/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    loadMine();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Organizations & NGO Partner Hub
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Verified organizations coordinate neighborhood repairs, host volunteer drives, and publish completion evidence.
        </p>
      </div>

      {msg && (
        <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-300">
          {msg}
        </div>
      )}

      {/* Partner Directory */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {organizations.map((org) => (
          <div key={org.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-sky-600 shrink-0" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{org.name}</h3>
              </div>
              {org.verified ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" /> Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400 shrink-0">
                  <AlertTriangle className="w-3.5 h-3.5" /> Unverified
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">{org.description}</p>
            <div className="text-xs text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-between">
              <span>{org.type} · {org.city}</span>
              <span className="tabular-nums">{org.resolved_reports || 0} resolved</span>
            </div>
          </div>
        ))}
      </div>

      {/* Register Org + Organizer Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={(e) => void handleRegisterOrg(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Register Organization & Apply for Verification
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Organization Name"
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="Civic NGO">Civic NGO</option>
              <option value="Environmental NGO">Environmental NGO</option>
              <option value="Resident Welfare Association">Resident Welfare Association</option>
              <option value="Municipal / Local Authority">Municipal / Local Authority</option>
            </select>
          </div>
          <textarea
            rows={2}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Mission and civic focus areas..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="email"
              required
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="Official Contact Email"
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={registrationNumber}
              onChange={(e) => setRegistrationNumber(e.target.value)}
              placeholder="Trust / Society Reg. Number"
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="text"
              value={documentName}
              onChange={(e) => setDocumentName(e.target.value)}
              placeholder="Verification Document Ref"
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-sky-600 text-white hover:bg-sky-700 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin inline mr-1" /> : null}
            Submit Organization Application
          </button>
        </form>

        <div className="space-y-6">
          {user && user.roles.some((r) => ['organization', 'verified_authority', 'admin'].includes(r)) ? (
            <>
              <form onSubmit={(e) => void handleCreateEvent(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-emerald-600" /> Publish Community Event / Project
                </h2>
                <input
                  type="text"
                  required
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="Event Title"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={eventCategory}
                    onChange={(e) => setEventCategory(e.target.value)}
                    placeholder="Category"
                    className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <input
                    type="text"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    placeholder="YYYY-MM-DD HH:MM"
                    className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <input
                  type="text"
                  required
                  value={eventLocation}
                  onChange={(e) => setEventLocation(e.target.value)}
                  placeholder="Meeting Point / Area"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <textarea
                  rows={2}
                  required
                  value={eventDesc}
                  onChange={(e) => setEventDesc(e.target.value)}
                  placeholder="Event activities & volunteer instructions..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                >
                  Publish Event
                </button>
              </form>

              {myOrgsData.participants.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Volunteer Signups Awaiting Organizer Approval
                  </h3>
                  {myOrgsData.participants.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 text-xs border-b border-slate-100 dark:border-slate-800 pb-2">
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-white">{p.volunteer_name}</span>
                        <span className="text-slate-500"> · {p.event_title} ({p.status})</span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleParticipantAction(p.event_id, p.user_id, 'approved')}
                          className="text-emerald-700 font-semibold hover:underline cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleParticipantAction(p.event_id, p.user_id, 'attended')}
                          className="text-sky-700 font-semibold hover:underline cursor-pointer"
                        >
                          Mark Attended
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-6 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
              <p className="font-semibold text-slate-900 dark:text-white">How Organization Verification Works</p>
              <p className="text-xs leading-relaxed">
                Every registered NGO or local authority displays its verification state transparently. Once an administrator reviews your registration document, your organization receives Verified Partner status and can be assigned civic reports directly.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function AboutView({ onNavigate }: { onNavigate: (page: AppPage) => void }) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="space-y-3">
        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          About CommunityFix AI
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
          See It. Report It. Fix It Together.
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          CommunityFix AI bridges citizens, volunteers, NGOs, and verified local authorities across Indian cities, towns, and rural wards. Using structured photo and video evidence analyzed by Google Gemini AI, communities turn everyday civic challenges into documented, trackable resolutions.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Responsible AI Principles</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Gemini AI analyzes only visible evidence in uploaded media, avoids fabricated measurements or causes, and never marks a report officially verified or resolved. Every official milestone requires human verification.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Privacy & Safety First</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Reporters can obscure exact residential coordinates on public maps, submit anonymously, and report abusive or duplicate entries. Life-threatening emergencies are always directed to official emergency responders.
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onNavigate('report')}
        className="px-5 py-3 text-sm font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
      >
        Report a Community Problem
      </button>
    </div>
  );
}
