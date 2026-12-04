import React, { useMemo, useState } from 'react';
import {
  Search,
  ThumbsUp,
  MessageSquare,
  MapPin,
  ShieldCheck,
  Sparkles,
  Film,
} from 'lucide-react';
import type { AuthUser, Category, Report } from '../types';

interface CommunityFeedProps {
  reports: Report[];
  categories: Category[];
  user: AuthUser | null;
  initialCategory?: string;
  onSelectReport: (report: Report) => void;
  onToggleSupport: (reportId: string) => Promise<void>;
  onReportNew: () => void;
}

export function CommunityFeed({
  reports,
  categories,
  initialCategory = 'all',
  onSelectReport,
  onToggleSupport,
  onReportNew,
}: CommunityFeedProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(initialCategory);
  const [severityFilter, setSeverityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState('all');

  const cities = useMemo(() => {
    const set = new Set(reports.map((r) => r.city).filter(Boolean));
    return Array.from(set).sort();
  }, [reports]);

  const filtered = useMemo(() => {
    return reports.filter((r) => {
      if (categoryFilter !== 'all' && r.categoryId !== categoryFilter) return false;
      if (severityFilter !== 'all' && r.severity !== severityFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (cityFilter !== 'all' && r.city !== cityFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hit =
          r.title.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.publicLocationLabel.toLowerCase().includes(q) ||
          r.reportCode.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [reports, categoryFilter, severityFilter, statusFilter, cityFilter, search]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Community Feed
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Support local reports, confirm active issues, suggest practical fixes, and follow resolution progress.
          </p>
        </div>
        <button
          type="button"
          onClick={onReportNew}
          className="px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
        >
          + Report a Problem
        </button>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, area, or ID..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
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
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="all">All Statuses</option>
          {['Submitted', 'Under Review', 'Verified', 'Forwarded to Organization', 'In Progress', 'Resolved', 'Reopened'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
        >
          <option value="all">All Cities / Towns</option>
          {cities.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {/* Feed Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No matching community reports found
          </p>
          <p className="text-xs text-slate-500">
            Adjust your filters or submit a new report for your neighbourhood.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((rep) => {
            const firstMedia = rep.media[0];
            return (
              <article
                key={rep.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectReport(rep)}
                    className="w-full text-left cursor-pointer group"
                  >
                    <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 relative overflow-hidden">
                      {firstMedia ? (
                        firstMedia.media_type === 'video' ? (
                          <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900 text-white gap-2">
                            <Film className="w-8 h-8 text-sky-400" />
                            <span className="text-xs">Video Evidence Attached</span>
                          </div>
                        ) : (
                          <img
                            src={firstMedia.url}
                            alt={rep.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                          />
                        )
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-400">
                          <MapPin className="w-8 h-8" />
                        </div>
                      )}
                    </div>
                  </button>

                  <div className="p-5 space-y-2.5">
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5 font-mono">
                      <span>{rep.reportCode}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans font-medium text-slate-700 dark:text-slate-300">
                        {rep.status}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-sans font-semibold ${
                          rep.severity === 'Critical'
                            ? 'text-red-600 dark:text-red-400'
                            : rep.severity === 'Serious'
                            ? 'text-orange-600 dark:text-orange-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {rep.severity}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectReport(rep)}
                      className="text-left block w-full cursor-pointer"
                    >
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white hover:text-emerald-700 dark:hover:text-emerald-400 leading-snug">
                        {rep.title}
                      </h3>
                    </button>

                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {rep.category?.name || rep.categoryId} · {rep.publicLocationLabel}
                    </div>

                    <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                      {rep.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-500 dark:text-slate-400">
                      {rep.humanVerified ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                          <ShieldCheck className="w-3.5 h-3.5" /> Human Verified
                        </span>
                      ) : rep.aiAnalysis ? (
                        <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400">
                          <Sparkles className="w-3.5 h-3.5" /> AI-Assisted Draft
                        </span>
                      ) : null}
                      <span>{new Date(rep.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>

                <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void onToggleSupport(rep.id)}
                      className={`inline-flex items-center gap-1.5 font-medium cursor-pointer ${
                        rep.userSupported
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span className="tabular-nums">{rep.supportCount}</span> Support
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectReport(rep)}
                      className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span className="tabular-nums">{rep.commentCount}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectReport(rep)}
                    className="font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Inspect →
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
