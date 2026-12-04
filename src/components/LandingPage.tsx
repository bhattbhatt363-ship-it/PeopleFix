import React from 'react';
import {
  Camera,
  Sparkles,
  MapPin,
  Users,
  CheckCircle2,
  ArrowRight,
  Building2,
  ShieldCheck,
  Calendar,
} from 'lucide-react';
import { CategoryIcon } from './CategoryIcon';
import type {
  AppPage,
  Category,
  CommunityEvent,
  ImpactStats,
  Organization,
  Report,
} from '../types';

interface LandingPageProps {
  categories: Category[];
  reports: Report[];
  organizations: Organization[];
  events: CommunityEvent[];
  stats: ImpactStats | null;
  onNavigate: (page: AppPage, extra?: { category?: string; reportId?: string }) => void;
}

export function LandingPage({
  categories,
  reports,
  organizations,
  events,
  stats,
  onNavigate,
}: LandingPageProps) {
  const recentReports = reports.slice(0, 3);
  const featuredOrgs = organizations.filter((o) => o.verified === 1).slice(0, 3);
  const upcomingEvents = events.slice(0, 3);

  return (
    <div className="space-y-20 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 dark:border-slate-800 bg-gradient-to-b from-slate-50 to-white dark:from-slate-900 dark:to-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                See It. Report It. Fix It Together.
              </div>
              <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08] text-balance">
                Your Community Deserves Better.
              </h1>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
                Spot a problem? Capture it, report it, and bring people together to solve it. Upload photos or videos for structured Gemini AI analysis, map issues across Indian cities and towns, and verify real Before-and-After repairs.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('report')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Camera className="w-4 h-4" /> Report a Problem
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('feed')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Explore Community
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('volunteers')}
                  className="inline-flex items-center gap-2 px-4 py-3 text-sm font-medium text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Join as Volunteer <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 flex">
              <div className="w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 relative min-h-[300px]">
                <img
                  src="/src/assets/images/hero_civic_reporting_1796376007736.jpg"
                  alt="Citizen capturing a damaged road pothole on a smartphone in an Indian neighbourhood"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-5 text-white">
                  <p className="text-xs text-emerald-300 font-medium">
                    Photo & Video Evidence · Google Gemini Multimodal Analysis
                  </p>
                  <p className="text-sm font-semibold mt-0.5">
                    From neighbourhood capture to verified municipal & NGO resolution
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Live Impact KPI Strip (100% Database-Backed) */}
          <div className="mt-12 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-slate-200 dark:border-slate-800 pt-8">
            <div>
              <div className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                {stats ? stats.totals.totalReports : '—'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Total Reports Submitted
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-bold text-sky-700 dark:text-sky-400 tabular-nums">
                {stats ? stats.totals.verifiedReports : '—'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Human-Verified Reports
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {stats ? stats.totals.resolvedReports : '—'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Problems Resolved
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                {stats ? stats.totals.verifiedOrganizations : '—'}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Verified Organizations
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              How CommunityFix AI Works
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Transparent workflow connecting citizens, AI evidence analysis, volunteers, and verified authorities.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('impact')}
            className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Live Impact Dashboard →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
          {[
            {
              step: '01. Capture Evidence',
              desc: 'Take photos or record video directly in the app, or upload gallery files with location privacy protection.',
              icon: Camera,
            },
            {
              step: '02. Gemini AI Analysis',
              desc: 'Multimodal AI identifies visible conditions, safety risks, and practical steps—never fabricating unseen facts.',
              icon: Sparkles,
            },
            {
              step: '03. Community & Map',
              desc: 'Neighbours confirm issues still exist, add support, and track nearby reports on the interactive map.',
              icon: MapPin,
            },
            {
              step: '04. Verified Resolution',
              desc: 'Partner NGOs and authorities act and upload Before-and-After evidence confirmed by the community.',
              icon: CheckCircle2,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
              >
                <Icon className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">{item.step}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent Reports & Nearby Problems */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Recent Reports & Active Neighbourhoods
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Live civic submissions across roads, sanitation, drainage, and public infrastructure.
            </p>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Interactive Map
            </button>
            <button
              type="button"
              onClick={() => onNavigate('feed')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Browse All Reports →
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {recentReports.map((rep) => (
            <button
              key={rep.id}
              type="button"
              onClick={() => onNavigate('report-details', { reportId: rep.id })}
              className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:border-emerald-500/60 transition-colors cursor-pointer flex flex-col"
            >
              <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                {rep.media[0] ? (
                  <img
                    src={rep.media[0].url}
                    alt={rep.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                    <MapPin className="w-8 h-8" />
                  </div>
                )}
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-1.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {rep.reportCode} · {rep.status} · {rep.severity}
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
                    {rep.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                    {rep.description}
                  </p>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <span className="truncate">{rep.publicLocationLabel}</span>
                  <span className="tabular-nums shrink-0">{rep.supportCount} supporters</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Problem Categories Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Community Problem Categories
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Select any category to inspect reported issues or submit new evidence.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('categories')}
            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            All 15 Categories →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.slice(0, 9).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onNavigate('feed', { category: cat.id })}
              className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-sky-500/60 transition-colors flex items-start gap-3.5 cursor-pointer"
            >
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 text-white"
                style={{ backgroundColor: cat.color }}
              >
                <CategoryIcon name={cat.icon} className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{cat.name}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">
                  {cat.description}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Volunteer Opportunities & Featured Organizations */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Volunteer Opportunities
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('volunteers')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Explore All Drives →
            </button>
          </div>
          <div className="space-y-3">
            {upcomingEvents.map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center"
              >
                <div className="space-y-1">
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{ev.event_date} · {ev.city}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{ev.title}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{ev.location_label}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('volunteers')}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View Drive
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Featured Organizations
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('organizations')}
              className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
            >
              Partner Directory →
            </button>
          </div>
          <div className="space-y-3">
            {featuredOrgs.map((org) => (
              <div
                key={org.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-sky-600 shrink-0" />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{org.name}</h3>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                    <ShieldCheck className="w-3.5 h-3.5" /> Verified
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">{org.description}</p>
                <div className="text-xs text-slate-500">
                  {org.type} · {org.city}, {org.country}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Voices from Partner Neighbourhoods
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              quote:
                'Before CommunityFix AI, residents sent blurry WhatsApp photos with no ward location. Now every storm drain report arrives with structured visual condition notes and a map pin.',
              name: 'Kavitha Deshmukh',
              role: 'Program Coordinator, Green Pune Swachh Collective',
            },
            {
              quote:
                'The Before-and-After comparison lets our ward residents confirm when a pothole or footpath has truly been repaired rather than marked closed on paper.',
              name: 'Raghavendra Rao',
              role: 'Civic Volunteer Lead, Indiranagar Civic Action Trust',
            },
            {
              quote:
                'Video evidence analysis saves our field team hours of triage each week while keeping human verification as the final authority.',
              name: 'Meenakshi Sharma',
              role: 'Operations Lead, Jaipur Jal & Street Care',
            },
          ].map((t) => (
            <div
              key={t.name}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900 p-6 space-y-4"
            >
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                “{t.quote}”
              </p>
              <div className="text-xs">
                <div className="font-semibold text-slate-900 dark:text-white">{t.name}</div>
                <div className="text-slate-500 dark:text-slate-400">{t.role}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-gradient-to-r from-emerald-700 to-sky-700 p-8 sm:p-10 text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Ready to document an issue in your neighbourhood?
            </h2>
            <p className="text-sm text-emerald-50">
              Capture photos or video, review Gemini AI observations, and track transparent resolution from submission to completion.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('report')}
              className="px-5 py-3 text-sm font-semibold rounded-xl bg-white text-emerald-800 hover:bg-emerald-50 cursor-pointer whitespace-nowrap"
            >
              Report a Problem
            </button>
            <button
              type="button"
              onClick={() => onNavigate('signup')}
              className="px-5 py-3 text-sm font-semibold rounded-xl border border-white/40 text-white hover:bg-white/10 cursor-pointer whitespace-nowrap"
            >
              <Users className="w-4 h-4 inline mr-1.5" /> Create Account
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
