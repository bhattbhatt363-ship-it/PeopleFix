import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  CheckCircle2,
  Shield,
  Sliders,
  User as UserIcon,
  Sun,
  Moon,
  Upload,
} from 'lucide-react';
import { apiFetch, uploadMediaWithProgress } from '../lib/api';
import type {
  AppPage,
  AuthUser,
  ImpactStats,
  NotificationItem,
  Organization,
  Report,
  UploadLimits,
} from '../types';

export function ImpactDashboardView({ stats }: { stats: ImpactStats | null }) {
  if (!stats) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 text-sm text-slate-500">
        Loading live database impact metrics...
      </div>
    );
  }

  const maxCat = Math.max(1, ...stats.topCategories.map((c) => c.count));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Community Impact Dashboard
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Live counts aggregated directly from verified database records.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-4">
        {[
          { label: 'Reports Submitted', val: stats.totals.totalReports },
          { label: 'Human Verified', val: stats.totals.verifiedReports },
          { label: 'Resolved', val: stats.totals.resolvedReports },
          { label: 'In Progress', val: stats.totals.inProgressReports },
          { label: 'Active Volunteers', val: stats.totals.activeVolunteers },
          { label: 'Verified Orgs', val: stats.totals.verifiedOrganizations },
          { label: 'Community Drives', val: stats.totals.communityProjects },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">{item.val}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{item.label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-emerald-600" /> Most Reported Categories
          </h2>
          <div className="space-y-3">
            {stats.topCategories.map((c) => (
              <div key={c.id} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-700 dark:text-slate-300">{c.name}</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-white">{c.count}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${(c.count / maxCat) * 100}%`, backgroundColor: c.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Area-Wise Community Impact & Monthly Trend
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-4">City / Area</th>
                  <th className="py-2 pr-4 text-right">Total</th>
                  <th className="py-2 pr-4 text-right">Active</th>
                  <th className="py-2 text-right">Resolved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {stats.areaImpact.map((a) => (
                  <tr key={a.city}>
                    <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-white">{a.city}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{a.total}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums text-sky-700 dark:text-sky-400">{a.active}</td>
                    <td className="py-2.5 text-right tabular-nums text-emerald-700 dark:text-emerald-400">{a.resolved}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Monthly Resolution Log</div>
            {stats.monthlyResolution.map((m) => (
              <div key={m.month} className="flex justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                <span className="font-mono">{m.month}</span>
                <span>{m.submitted} submitted · {m.resolved} resolved</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminDashboardView({
  user,
  reports,
  organizations,
  onSelectReport,
  onRefresh,
}: {
  user: AuthUser | null;
  reports: Report[];
  organizations: Organization[];
  onSelectReport: (r: Report) => void;
  onRefresh: () => void;
}) {
  const [overview, setOverview] = useState<{
    users: Array<{ id: string; email: string; full_name: string; city: string; suspended: number; roles_csv: string }>;
    pendingVerifications: Array<{ id: string; organization_id: string; org_name: string; city: string; registration_number: string; document_name: string; status: string }>;
    flaggedComments: Array<{ id: string; body: string; author_name: string; report_code: string; is_hidden: number }>;
    auditLogs: Array<{ id: string; action: string; target_type: string; target_id: string; details: string; actor_name: string; created_at: string }>;
    duplicateClusters: Array<{ primary: string; candidate: string; categoryId: string; city: string }>;
  } | null>(null);
  const [limits, setLimits] = useState<UploadLimits | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const loadAdmin = () => {
    if (!user?.roles.includes('admin')) return;
    apiFetch<typeof overview>('/api/admin/overview').then(setOverview).catch(() => {});
    apiFetch<UploadLimits>('/api/config/upload-limits').then(setLimits).catch(() => {});
  };

  useEffect(() => {
    loadAdmin();
  }, [user]);

  if (!user || !user.roles.includes('admin')) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 p-6 text-sm text-amber-900 dark:text-amber-200">
          Administrator access is required to view moderation queues, user governance, and audit logs.
        </div>
      </div>
    );
  }

  const verifyOrg = async (orgId: string, approved: boolean) => {
    await apiFetch(`/api/organizations/${orgId}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ approved }),
    });
    setMsg(`Organization verification ${approved ? 'approved' : 'rejected'}.`);
    loadAdmin();
    onRefresh();
  };

  const assignReport = async (reportId: string, organizationId: string) => {
    await apiFetch(`/api/admin/reports/${reportId}/assign`, {
      method: 'PATCH',
      body: JSON.stringify({ organizationId, humanVerified: true }),
    });
    setMsg('Report verified and assigned.');
    loadAdmin();
    onRefresh();
  };

  const updateUser = async (userId: string, payload: { suspended?: boolean; grantRole?: string }) => {
    await apiFetch(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    loadAdmin();
  };

  const saveLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!limits) return;
    const saved = await apiFetch<UploadLimits>('/api/config/upload-limits', {
      method: 'PATCH',
      body: JSON.stringify(limits),
    });
    setLimits(saved);
    setMsg('Upload size and video duration limits updated.');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Shield className="w-6 h-6 text-emerald-600" /> Administration & Moderation Console
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Verify reports, review AI evidence, resolve duplicates, approve organizations, and inspect audit logs.
          </p>
        </div>
      </div>

      {msg && (
        <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-300">
          {msg}
        </div>
      )}

      {/* Report Verification & Org Assignment Queue */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Report Verification & Organization Assignment
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 pr-3">Code</th>
                <th className="py-2 pr-3">Title</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Assign Organization</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {reports.slice(0, 15).map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-3 font-mono">{r.reportCode}</td>
                  <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white max-w-xs truncate">
                    {r.title}
                  </td>
                  <td className="py-2.5 pr-3">{r.status}</td>
                  <td className="py-2.5 pr-3">
                    <select
                      defaultValue={r.assignedOrg?.id || ''}
                      onChange={(e) => void assignReport(r.id, e.target.value)}
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="">Unassigned</option>
                      {organizations.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name} {o.verified ? '(Verified)' : '(Pending)'}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5">
                    <button
                      type="button"
                      onClick={() => onSelectReport(r)}
                      className="text-sky-700 dark:text-sky-400 font-semibold hover:underline cursor-pointer"
                    >
                      Review Media & AI
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Organization Verification */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Organization Verification Applications
          </h2>
          {!overview?.pendingVerifications.length ? (
            <p className="text-xs text-slate-500">No verification applications submitted.</p>
          ) : (
            overview.pendingVerifications.map((ov) => (
              <div key={ov.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{ov.org_name} ({ov.city})</div>
                  <div className="text-slate-500">Reg: {ov.registration_number} · Doc: {ov.document_name} · Status: {ov.status}</div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void verifyOrg(ov.organization_id, true)}
                    className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void verifyOrg(ov.organization_id, false)}
                    className="px-2.5 py-1 rounded bg-red-600 text-white font-semibold cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </section>

        {/* Duplicate Detection & Upload Limits */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Duplicate Clusters & Upload Limits
          </h2>
          {overview?.duplicateClusters.length ? (
            <div className="space-y-2 text-xs">
              {overview.duplicateClusters.map((d, idx) => (
                <div key={idx} className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
                  Possible duplicate in {d.city}: <strong>{d.primary}</strong> ↔ <strong>{d.candidate}</strong>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">No nearby duplicate report clusters detected.</p>
          )}

          {limits && (
            <form onSubmit={(e) => void saveLimits(e)} className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div>
                <label className="block text-slate-500 mb-1">Max Image MB</label>
                <input
                  type="number"
                  value={limits.maxImageMb}
                  onChange={(e) => setLimits({ ...limits, maxImageMb: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Max Video MB</label>
                <input
                  type="number"
                  value={limits.maxVideoMb}
                  onChange={(e) => setLimits({ ...limits, maxVideoMb: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-slate-500 mb-1">Max Video Sec</label>
                <input
                  type="number"
                  value={limits.maxVideoSeconds}
                  onChange={(e) => setLimits({ ...limits, maxVideoSeconds: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="flex items-end">
                <button type="submit" className="w-full py-1.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold cursor-pointer">
                  Save Limits
                </button>
              </div>
            </form>
          )}
        </section>
      </div>

      {/* User Governance & Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">User Management & Roles</h2>
          <div className="space-y-2 text-xs max-h-72 overflow-y-auto">
            {overview?.users.map((u) => (
              <div key={u.id} className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{u.full_name}</div>
                  <div className="text-slate-500">{u.email} · {u.roles_csv}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void updateUser(u.id, { grantRole: 'verified_authority' })}
                    className="text-sky-700 dark:text-sky-400 font-semibold hover:underline cursor-pointer"
                  >
                    +Authority
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateUser(u.id, { suspended: !u.suspended })}
                    className={`font-semibold hover:underline cursor-pointer ${u.suspended ? 'text-emerald-600' : 'text-red-600'}`}
                  >
                    {u.suspended ? 'Unsuspend' : 'Suspend'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Administrative Audit Log</h2>
          <div className="space-y-2 text-xs max-h-72 overflow-y-auto">
            {overview?.auditLogs.map((a) => (
              <div key={a.id} className="pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="font-mono text-slate-900 dark:text-white">
                  {a.action} · {a.target_type}:{a.target_id}
                </div>
                <div className="text-slate-500">
                  {a.actor_name || 'System'} · {a.details} · {new Date(a.created_at).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export function CitizenDashboardAndReportsView({
  user,
  reports,
  onlyMine,
  onSelectReport,
  onNavigate,
}: {
  user: AuthUser | null;
  reports: Report[];
  onlyMine?: boolean;
  onSelectReport: (r: Report) => void;
  onNavigate: (page: AppPage) => void;
}) {
  const myReports = user ? reports.filter((r) => r.reporterId === user.id) : [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {onlyMine ? 'My Submitted Reports' : `Citizen Dashboard · ${user?.fullName || 'Guest'}`}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {user ? `Roles: ${user.roles.join(', ')} · ${user.city}, ${user.country}` : 'Sign in to track your personal reports and notifications.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('report')}
          className="px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer whitespace-nowrap"
        >
          + Report a Problem
        </button>
      </div>

      {myReports.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">No personal reports submitted yet</p>
          <p className="text-xs text-slate-500">Capture a photograph or video of a civic issue to start your first report.</p>
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white cursor-pointer"
          >
            Start Reporting
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {myReports.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectReport(r)}
              className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2 hover:border-emerald-500 cursor-pointer"
            >
              <div className="text-xs font-mono text-slate-500">{r.reportCode} · {r.status}</div>
              <div className="text-base font-semibold text-slate-900 dark:text-white">{r.title}</div>
              <div className="text-xs text-slate-500">{r.publicLocationLabel} · {r.supportCount} supporters</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function NotificationsView({
  notifications,
  onMarkAllRead,
}: {
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
}) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Bell className="w-5 h-5 text-emerald-600" /> Notifications
        </h1>
        <button
          type="button"
          onClick={onMarkAllRead}
          className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
        >
          Mark all as read
        </button>
      </div>
      {notifications.length === 0 ? (
        <p className="text-sm text-slate-500">No notifications yet.</p>
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`rounded-xl border p-4 space-y-1 ${
                n.is_read
                  ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/20'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">{n.title}</span>
                <span className="text-slate-500">{new Date(n.created_at).toLocaleString()}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">{n.message}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProfileAndSettingsView({
  user,
  theme,
  onToggleTheme,
  onUserUpdated,
  mode,
}: {
  user: AuthUser | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onUserUpdated: (u: AuthUser) => void;
  mode: 'profile' | 'settings';
}) {
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [city, setCity] = useState(user?.city || '');
  const [country, setCountry] = useState(user?.country || 'India');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [notifPrefs, setNotifPrefs] = useState({ email: true, statusUpdates: true, comments: true, volunteer: true });
  const [privacyPrefs, setPrivacyPrefs] = useState({ hideExactAddress: true, anonymousDefault: false });
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ profile: { bio: string; avatar_url: string; notificationPrefs: typeof notifPrefs; privacyPrefs: typeof privacyPrefs } }>('/api/auth/me')
      .then((res) => {
        setBio(res.profile.bio || '');
        setAvatarUrl(res.profile.avatar_url || '');
        if (res.profile.notificationPrefs) setNotifPrefs({ ...notifPrefs, ...res.profile.notificationPrefs });
        if (res.profile.privacyPrefs) setPrivacyPrefs({ ...privacyPrefs, ...res.profile.privacyPrefs });
      })
      .catch(() => {});
  }, [user]);

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    const uploaded = await uploadMediaWithProgress(file, { stage: 'original' });
    setAvatarUrl(uploaded.url);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<{ user: AuthUser }>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({
        fullName,
        city,
        country,
        bio,
        avatarUrl,
        notificationPrefs: notifPrefs,
        privacyPrefs,
      }),
    });
    onUserUpdated(res.user);
    setSavedMsg('Preferences saved successfully.');
    setTimeout(() => setSavedMsg(null), 3000);
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-sm text-slate-600 dark:text-slate-400">
        Please sign in to manage your profile and settings.
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          {mode === 'profile' ? <UserIcon className="w-5 h-5 text-emerald-600" /> : <Sliders className="w-5 h-5 text-sky-600" />}
          {mode === 'profile' ? 'User Profile' : 'Account & Notification Settings'}
        </h1>
        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
        </button>
      </div>

      {savedMsg && (
        <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {savedMsg}
        </div>
      )}

      <form onSubmit={(e) => void handleSave(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center border border-slate-200 dark:border-slate-700">
            {avatarUrl ? (
              <img src={avatarUrl} alt={user.fullName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            ) : (
              <UserIcon className="w-7 h-7 text-slate-400" />
            )}
          </div>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
            <Upload className="w-3.5 h-3.5" /> Upload Profile Picture
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void handleAvatarUpload(e.target.files?.[0])} />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">City</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Country</label>
            <input
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Assigned Roles</label>
            <input
              type="text"
              disabled
              value={user.roles.join(', ')}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-500"
            />
          </div>
        </div>

        <textarea
          rows={2}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Community bio..."
          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
        />

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
          <div className="font-semibold text-slate-900 dark:text-white">Notification & Privacy Preferences</div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={notifPrefs.statusUpdates}
              onChange={(e) => setNotifPrefs({ ...notifPrefs, statusUpdates: e.target.checked })}
            />
            Notify me on report verification and status changes
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={notifPrefs.comments}
              onChange={(e) => setNotifPrefs({ ...notifPrefs, comments: e.target.checked })}
            />
            Notify me on new comments and community support
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={notifPrefs.volunteer}
              onChange={(e) => setNotifPrefs({ ...notifPrefs, volunteer: e.target.checked })}
            />
            Notify me on volunteer opportunities and event reminders
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={privacyPrefs.hideExactAddress}
              onChange={(e) => setPrivacyPrefs({ ...privacyPrefs, hideExactAddress: e.target.checked })}
            />
            Hide exact residential coordinates on public maps by default
          </label>
        </div>

        <button
          type="submit"
          className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
        >
          Save Profile & Settings
        </button>
      </form>
    </div>
  );
}
