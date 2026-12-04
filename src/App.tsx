import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import { apiFetch, setAuthToken } from './lib/api';
import { CommunityFixLogo } from './components/Logo';
import { LandingPage } from './components/LandingPage';
import { ReportStudio } from './components/ReportStudio';
import { CommunityFeed } from './components/CommunityFeed';
import { ReportDetailsView } from './components/ReportDetailsView';
import { AuthViews } from './components/AuthViews';
import {
  ExploreMapView,
  CategoriesView,
  VolunteerConnectView,
  OrganizationDashboardView,
  AboutView,
} from './components/CommunityHubViews';
import {
  ImpactDashboardView,
  AdminDashboardView,
  CitizenDashboardAndReportsView,
  NotificationsView,
  ProfileAndSettingsView,
} from './components/AdminAndAnalyticsViews';
import type {
  AppPage,
  AuthUser,
  Category,
  CommunityEvent,
  ImpactStats,
  NotificationItem,
  Organization,
  Report,
} from './types';

export default function App() {
  const [page, setPage] = useState<AppPage>('landing');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [feedCategory, setFeedCategory] = useState<string>('all');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [events, setEvents] = useState<CommunityEvent[]>([]);
  const [stats, setStats] = useState<ImpactStats | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  // Sync theme with <html class="dark">
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Listen for Google Maps demo quota errors
  useEffect(() => {
    const handler = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  const refreshAllData = useCallback(async () => {
    try {
      const [catRes, repRes, orgRes, evtRes, statRes] = await Promise.all([
        apiFetch<{ categories: Category[] }>('/api/categories'),
        apiFetch<{ reports: Report[] }>('/api/reports'),
        apiFetch<{ organizations: Organization[] }>('/api/organizations'),
        apiFetch<{ events: CommunityEvent[] }>('/api/events'),
        apiFetch<ImpactStats>('/api/stats/impact'),
      ]);
      setCategories(catRes.categories);
      setReports(repRes.reports);
      setOrganizations(orgRes.organizations);
      setEvents(evtRes.events);
      setStats(statRes);
    } catch (err) {
      console.error('Failed to load CommunityFix data:', err);
    }
  }, []);

  const refreshNotifications = useCallback(async (activeUser: AuthUser | null) => {
    if (!activeUser) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    try {
      const res = await apiFetch<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications');
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  useEffect(() => {
    void refreshAllData();
  }, [refreshAllData]);

  useEffect(() => {
    void refreshNotifications(user);
  }, [user, refreshNotifications]);

  const navigate = (target: AppPage, extra?: { category?: string; reportId?: string }) => {
    if (extra?.category) setFeedCategory(extra.category);
    else if (target === 'feed' && !extra?.category) setFeedCategory('all');
    if (extra?.reportId) setSelectedReportId(extra.reportId);
    setPage(target);
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleSupport = async (reportId: string) => {
    if (!user) {
      navigate('login');
      return;
    }
    const res = await apiFetch<{ supported: boolean; supportCount: number }>(
      `/api/reports/${reportId}/support`,
      { method: 'POST' }
    );
    setReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? { ...r, userSupported: res.supported, supportCount: res.supportCount }
          : r
      )
    );
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setAccountMenuOpen(false);
    navigate('landing');
  };

  const handleMarkAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    setUnreadCount(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
  };

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Top Navigation Bar (Strict 3-Zone Single-Row Contract) */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('landing')}
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CommunityFixLogo className="w-7 h-7" />
            <span>CommunityFix AI</span>
          </button>

          {/* Zone 2: 5 Concise Single-Line Navigation Links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => navigate('map')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                page === 'map' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : ''
              }`}
            >
              Explore Map
            </button>
            <button
              type="button"
              onClick={() => navigate('feed')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                page === 'feed' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : ''
              }`}
            >
              Community Feed
            </button>
            <button
              type="button"
              onClick={() => navigate('volunteers')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                page === 'volunteers' || page === 'projects' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : ''
              }`}
            >
              Volunteers
            </button>
            <button
              type="button"
              onClick={() => navigate('organizations')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                page === 'organizations' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : ''
              }`}
            >
              Organizations
            </button>
            <button
              type="button"
              onClick={() => navigate('impact')}
              className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                page === 'impact' ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : ''
              }`}
            >
              Impact
            </button>
          </nav>

          {/* Zone 3: Primary Action + Account/Menu */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label="Toggle dark or light theme"
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((o) => !o)}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span className="max-w-[110px] truncate">{user.fullName}</span>
                  {unreadCount > 0 && (
                    <span className="px-1.5 py-0.2 text-[10px] font-bold rounded bg-emerald-600 text-white tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                {accountMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg py-1.5 text-xs z-50">
                    <button type="button" onClick={() => navigate('citizen-dashboard')} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                      Citizen Dashboard
                    </button>
                    <button type="button" onClick={() => navigate('my-reports')} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                      My Reports
                    </button>
                    <button type="button" onClick={() => navigate('notifications')} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer">
                      <span>Notifications</span>
                      {unreadCount > 0 && <span className="font-mono font-semibold text-emerald-600">{unreadCount}</span>}
                    </button>
                    <button type="button" onClick={() => navigate('profile')} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                      User Profile
                    </button>
                    <button type="button" onClick={() => navigate('settings')} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                      Settings
                    </button>
                    {user.roles.includes('admin') && (
                      <button type="button" onClick={() => navigate('admin')} className="w-full text-left px-4 py-2 font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                        Admin Dashboard
                      </button>
                    )}
                    <div className="border-t border-slate-100 dark:border-slate-800 my-1" />
                    <button type="button" onClick={() => void handleLogout()} className="w-full text-left px-4 py-2 text-red-600 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer">
                      <LogOut className="w-3.5 h-3.5" /> Sign Out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => navigate('login')}
                className="hidden sm:inline-flex px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('report')}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Report a Problem
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-4 space-y-2 text-sm">
            {[
              { label: 'Explore Map', target: 'map' as AppPage },
              { label: 'Community Feed', target: 'feed' as AppPage },
              { label: 'Categories', target: 'categories' as AppPage },
              { label: 'Volunteers & Projects', target: 'volunteers' as AppPage },
              { label: 'Organizations', target: 'organizations' as AppPage },
              { label: 'Impact Dashboard', target: 'impact' as AppPage },
              { label: 'About CommunityFix AI', target: 'about' as AppPage },
            ].map((item) => (
              <button
                key={item.target}
                type="button"
                onClick={() => navigate(item.target)}
                className="block w-full text-left py-2 font-medium text-slate-700 dark:text-slate-200"
              >
                {item.label}
              </button>
            ))}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
              {user ? (
                <>
                  <button type="button" onClick={() => navigate('citizen-dashboard')} className="block w-full text-left py-1.5 text-xs font-semibold">
                    Citizen Dashboard ({user.fullName})
                  </button>
                  <button type="button" onClick={() => navigate('notifications')} className="block w-full text-left py-1.5 text-xs">
                    Notifications ({unreadCount})
                  </button>
                  {user.roles.includes('admin') && (
                    <button type="button" onClick={() => navigate('admin')} className="block w-full text-left py-1.5 text-xs font-semibold text-emerald-600">
                      Admin Dashboard
                    </button>
                  )}
                  <button type="button" onClick={() => void handleLogout()} className="block w-full text-left py-1.5 text-xs text-red-600">
                    Sign Out
                  </button>
                </>
              ) : (
                <div className="flex gap-3">
                  <button type="button" onClick={() => navigate('login')} className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700">
                    Login
                  </button>
                  <button type="button" onClick={() => navigate('signup')} className="px-3 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900">
                    Sign Up
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {page === 'landing' && (
          <LandingPage
            categories={categories}
            reports={reports}
            organizations={organizations}
            events={events}
            stats={stats}
            onNavigate={navigate}
          />
        )}

        {page === 'report' && (
          <ReportStudio
            user={user}
            categories={categories}
            onRequireAuth={() => navigate('login')}
            onReportSubmitted={(rep) => {
              void refreshAllData();
              void refreshNotifications(user);
              navigate('report-details', { reportId: rep.id });
            }}
          />
        )}

        {page === 'feed' && (
          <CommunityFeed
            reports={reports}
            categories={categories}
            user={user}
            initialCategory={feedCategory}
            onSelectReport={(rep) => navigate('report-details', { reportId: rep.id })}
            onToggleSupport={handleToggleSupport}
            onReportNew={() => navigate('report')}
          />
        )}

        {page === 'report-details' && selectedReportId && (
          <ReportDetailsView
            reportId={selectedReportId}
            user={user}
            onBack={() => navigate('feed')}
            onRequireAuth={() => navigate('login')}
            onUpdated={() => void refreshAllData()}
          />
        )}

        {page === 'map' && (
          <ExploreMapView
            reports={reports}
            categories={categories}
            events={events}
            onSelectReport={(rep) => navigate('report-details', { reportId: rep.id })}
            onNavigate={navigate}
          />
        )}

        {page === 'categories' && (
          <CategoriesView
            categories={categories}
            reports={reports}
            onSelectCategory={(catId) => navigate('feed', { category: catId })}
          />
        )}

        {(page === 'volunteers' || page === 'projects') && (
          <VolunteerConnectView
            user={user}
            events={events}
            onRequireAuth={() => navigate('login')}
            onRefresh={() => void refreshAllData()}
            onUserUpdated={setUser}
          />
        )}

        {page === 'organizations' && (
          <OrganizationDashboardView
            user={user}
            organizations={organizations}
            onRequireAuth={() => navigate('login')}
            onRefresh={() => void refreshAllData()}
            onUserUpdated={setUser}
          />
        )}

        {page === 'impact' && <ImpactDashboardView stats={stats} />}

        {page === 'admin' && (
          <AdminDashboardView
            user={user}
            reports={reports}
            organizations={organizations}
            onSelectReport={(rep) => navigate('report-details', { reportId: rep.id })}
            onRefresh={() => void refreshAllData()}
          />
        )}

        {(page === 'citizen-dashboard' || page === 'my-reports') && (
          <CitizenDashboardAndReportsView
            user={user}
            reports={reports}
            onlyMine={page === 'my-reports'}
            onSelectReport={(rep) => navigate('report-details', { reportId: rep.id })}
            onNavigate={navigate}
          />
        )}

        {page === 'notifications' && (
          <NotificationsView
            notifications={notifications}
            onMarkAllRead={() => void handleMarkAllRead()}
          />
        )}

        {(page === 'profile' || page === 'settings') && (
          <ProfileAndSettingsView
            user={user}
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            onUserUpdated={setUser}
            mode={page}
          />
        )}

        {(page === 'login' || page === 'signup') && (
          <AuthViews
            initialMode={page}
            onSuccess={(u) => {
              setUser(u);
              navigate(u.roles.includes('admin') ? 'admin' : 'citizen-dashboard');
            }}
            onCancel={() => navigate('landing')}
          />
        )}

        {page === 'about' && <AboutView onNavigate={navigate} />}
      </main>

      {/* Quiet Civic Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 py-10 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs text-slate-600 dark:text-slate-400">
          <div className="space-y-1">
            <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <CommunityFixLogo className="w-5 h-5" /> CommunityFix AI
            </div>
            <p>See It. Report It. Fix It Together. Built for Indian cities, towns, and global communities.</p>
          </div>
          <div className="flex flex-wrap gap-5">
            <button type="button" onClick={() => navigate('categories')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">Categories</button>
            <button type="button" onClick={() => navigate('impact')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">Live Impact</button>
            <button type="button" onClick={() => navigate('about')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">About</button>
            <button type="button" onClick={() => navigate('login')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">Account</button>
            <button type="button" onClick={() => navigate('admin')} className="hover:text-slate-900 dark:hover:text-white cursor-pointer">Admin Console</button>
          </div>
          <div className="text-[11px] text-slate-500">
            Emergencies: Dial 112 (India) or local emergency services.
          </div>
        </div>
      </footer>
    </div>
  );
}
