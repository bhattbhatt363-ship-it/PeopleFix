import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ThumbsUp,
  Share2,
  ShieldCheck,
  Sparkles,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Upload,
  Flag,
  MessageSquare,
  Loader2,
} from 'lucide-react';
import { apiFetch, uploadMediaWithProgress } from '../lib/api';
import type {
  AuthUser,
  Report,
  ReportComment,
  ResolutionEvidenceItem,
  StatusUpdate,
} from '../types';

interface ReportDetailsViewProps {
  reportId: string;
  user: AuthUser | null;
  onBack: () => void;
  onRequireAuth: () => void;
  onUpdated: () => void;
}

export function ReportDetailsView({
  reportId,
  user,
  onBack,
  onRequireAuth,
  onUpdated,
}: ReportDetailsViewProps) {
  const [report, setReport] = useState<Report | null>(null);
  const [comments, setComments] = useState<ReportComment[]>([]);
  const [timeline, setTimeline] = useState<StatusUpdate[]>([]);
  const [evidence, setEvidence] = useState<ResolutionEvidenceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shareMsg, setShareMsg] = useState<string | null>(null);

  // Comment state
  const [commentBody, setCommentBody] = useState('');
  const [commentType, setCommentType] = useState<'comment' | 'solution_suggestion' | 'still_exists' | 'abuse_flag'>('comment');
  const [postingComment, setPostingComment] = useState(false);

  // Authorized status update state
  const [nextStatus, setNextStatus] = useState('Under Review');
  const [statusNote, setStatusNote] = useState('');
  const [statusOrgName, setStatusOrgName] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Before/After resolution evidence upload
  const [evidenceStage, setEvidenceStage] = useState<'original' | 'progress' | 'completion'>('progress');
  const [evidenceCaption, setEvidenceCaption] = useState('');
  const [uploadingEvidence, setUploadingEvidence] = useState(false);

  const loadDetails = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<{
        report: Report;
        comments: ReportComment[];
        timeline: StatusUpdate[];
        resolutionEvidence: ResolutionEvidenceItem[];
      }>(`/api/reports/${reportId}`);
      setReport(data.report);
      setComments(data.comments);
      setTimeline(data.timeline);
      setEvidence(data.resolutionEvidence);
      setNextStatus(data.report.status);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load report details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDetails();
  }, [reportId]);

  const handleSupport = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const res = await apiFetch<{ supported: boolean; supportCount: number }>(
      `/api/reports/${reportId}/support`,
      { method: 'POST' }
    );
    setReport((prev) =>
      prev ? { ...prev, userSupported: res.supported, supportCount: res.supportCount } : prev
    );
    onUpdated();
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!commentBody.trim()) return;
    setPostingComment(true);
    try {
      await apiFetch(`/api/reports/${reportId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: commentBody, commentType }),
      });
      setCommentBody('');
      await loadDetails();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post comment.');
    } finally {
      setPostingComment(false);
    }
  };

  const handleStatusUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpdatingStatus(true);
    try {
      await apiFetch(`/api/reports/${reportId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          note: statusNote,
          organizationName: statusOrgName,
        }),
      });
      setStatusNote('');
      await loadDetails();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleUploadResolutionEvidence = async (file: File | undefined) => {
    if (!file) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    setUploadingEvidence(true);
    try {
      const uploaded = await uploadMediaWithProgress(file, { stage: evidenceStage });
      await apiFetch(`/api/reports/${reportId}/evidence`, {
        method: 'POST',
        body: JSON.stringify({
          mediaId: uploaded.id,
          stage: evidenceStage,
          caption: evidenceCaption || `${evidenceStage} evidence`,
        }),
      });
      setEvidenceCaption('');
      await loadDetails();
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload resolution evidence.');
    } finally {
      setUploadingEvidence(false);
    }
  };

  const handleResolutionVote = async (vote: 'confirm' | 'challenge') => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const res = await apiFetch<{ resolved_confirmations: number; resolved_challenges: number }>(
      `/api/reports/${reportId}/resolution-vote`,
      {
        method: 'POST',
        body: JSON.stringify({ vote }),
      }
    );
    setReport((prev) =>
      prev
        ? {
            ...prev,
            resolvedConfirmations: res.resolved_confirmations,
            resolvedChallenges: res.resolved_challenges,
          }
        : prev
    );
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-600" /> Loading report details...
      </div>
    );
  }

  if (!report) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 space-y-4">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-sky-700 hover:underline cursor-pointer">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="p-6 rounded-xl border border-red-200 bg-red-50 text-sm text-red-700">
          {error || 'Report not found.'}
        </div>
      </div>
    );
  }

  const canUpdateStatus = user?.roles.some((r) => ['admin', 'verified_authority', 'organization'].includes(r));
  const beforeItems = evidence.filter((e) => e.stage === 'original');
  const progressItems = evidence.filter((e) => e.stage === 'progress');
  const afterItems = evidence.filter((e) => e.stage === 'completion');

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Community Feed
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleSupport()}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
              report.userSupported
                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <ThumbsUp className="w-3.5 h-3.5" />
            Support (<span className="tabular-nums">{report.supportCount}</span>)
          </button>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(`${window.location.origin}/?report=${report.reportCode}`);
              setShareMsg('Report link copied');
              setTimeout(() => setShareMsg(null), 2500);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" /> {shareMsg || 'Share'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div>
      )}

      {/* Header & Core Info */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
          <span>{report.reportCode}</span>
          <span aria-hidden="true">·</span>
          <span className="font-sans font-semibold text-slate-900 dark:text-white">{report.status}</span>
          <span aria-hidden="true">·</span>
          <span className="font-sans">{report.category?.name}</span>
          <span aria-hidden="true">·</span>
          <span className="font-sans">Severity: {report.severity}</span>
          <span aria-hidden="true">·</span>
          <span className="font-sans">{new Date(report.createdAt).toLocaleString()}</span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
          {report.title}
        </h1>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
          <span>Location: <strong className="text-slate-900 dark:text-white">{report.publicLocationLabel}</strong> ({report.city}, {report.country})</span>
          <span>Reporter: <strong className="text-slate-900 dark:text-white">{report.reporterName}</strong></span>
          {report.humanVerified ? (
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
              <ShieldCheck className="w-4 h-4" /> Human Verified
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
              <Clock className="w-4 h-4" /> Awaiting Official Human Verification
            </span>
          )}
        </div>

        <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
          {report.description}
        </p>

        {/* Uploaded Photos & Videos */}
        {report.media.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            {report.media.map((m) => (
              <div key={m.id} className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
                {m.media_type === 'video' ? (
                  <video src={m.url} controls className="w-full h-56 object-cover" />
                ) : (
                  <img
                    src={m.url}
                    alt={m.original_name}
                    referrerPolicy="no-referrer"
                    className="w-full h-56 object-cover"
                  />
                )}
              </div>
            ))}
          </div>
        )}

        {/* Structured Assessment & AI Disclaimer */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-sm">
          <div className="space-y-1">
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Visible Condition</h3>
            <p className="text-slate-800 dark:text-slate-200">{report.visibleCondition || 'Documented in submitted media.'}</p>
          </div>
          <div className="space-y-1">
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Potential Risks</h3>
            <p className="text-slate-800 dark:text-slate-200">{report.potentialRisks || 'Pending safety review.'}</p>
          </div>
          <div className="space-y-1">
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Suggested Solution</h3>
            <p className="text-slate-800 dark:text-slate-200">{report.suggestedSolution || 'Pending authority inspection.'}</p>
          </div>
          <div className="space-y-1">
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Responsible Organization</h3>
            <p className="text-slate-800 dark:text-slate-200">
              {report.assignedOrg ? `${report.assignedOrg.name} (${report.assignedOrg.verified ? 'Verified Partner' : 'Unverified'})` : report.suggestedOrgType || 'Unassigned'}
            </p>
          </div>
        </div>

        {report.aiAnalysis && (
          <div className="rounded-xl border border-sky-200 dark:border-sky-900 bg-sky-50/70 dark:bg-sky-950/30 p-4 text-xs text-sky-900 dark:text-sky-200 flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-sky-600" />
            <div>
              <strong>AI-Assisted Analysis ({report.aiAnalysis.modelName}):</strong> {report.aiAnalysis.confidenceNote}
            </div>
          </div>
        )}
      </div>

      {/* Before & After Resolution Verification */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Before & After Resolution Evidence
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Visual proof from initial report through repair progress and final completion.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => void handleResolutionVote('confirm')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Fixed ({report.resolvedConfirmations})
            </button>
            <button
              type="button"
              onClick={() => void handleResolutionVote('challenge')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5" /> Challenge ({report.resolvedChallenges})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { label: 'Before (Original)', items: beforeItems },
            { label: 'During Repair (Progress)', items: progressItems },
            { label: 'After (Completion)', items: afterItems },
          ].map((col) => (
            <div key={col.label} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-3">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">{col.label}</div>
              {col.items.length === 0 ? (
                <div className="h-36 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-xs text-slate-400 text-center px-3">
                  No {col.label.toLowerCase()} media uploaded yet
                </div>
              ) : (
                col.items.map((ev) => (
                  <div key={ev.id} className="space-y-1.5">
                    {ev.media_type === 'video' ? (
                      <video src={ev.media_url} controls className="w-full h-40 object-cover rounded-lg" />
                    ) : (
                      <img
                        src={ev.media_url}
                        alt={ev.caption}
                        referrerPolicy="no-referrer"
                        className="w-full h-40 object-cover rounded-lg"
                      />
                    )}
                    <p className="text-xs text-slate-600 dark:text-slate-400">{ev.caption}</p>
                  </div>
                ))
              )}
            </div>
          ))}
        </div>

        {user && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <select
              value={evidenceStage}
              onChange={(e) => setEvidenceStage(e.target.value as 'original' | 'progress' | 'completion')}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="original">Additional Original Evidence</option>
              {(canUpdateStatus || user.roles.includes('volunteer') || report.reporterId === user.id) && (
                <>
                  <option value="progress">Repair Progress Evidence</option>
                  <option value="completion">Final Completion Evidence</option>
                </>
              )}
            </select>
            <input
              type="text"
              value={evidenceCaption}
              onChange={(e) => setEvidenceCaption(e.target.value)}
              placeholder="Caption describing this photo or video..."
              className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-sky-600 text-white hover:bg-sky-700 cursor-pointer whitespace-nowrap">
              {uploadingEvidence ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              Upload Evidence
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm"
                className="hidden"
                onChange={(e) => void handleUploadResolutionEvidence(e.target.files?.[0])}
              />
            </label>
          </div>
        )}
      </section>

      {/* Transparent Status Timeline & Authorized Status Update */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Status Timeline
          </h2>
          <div className="space-y-4">
            {timeline.map((step) => (
              <div key={step.id} className="pb-4 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">{step.status}</span>
                  <span className="text-slate-500 tabular-nums">{new Date(step.created_at).toLocaleDateString()}</span>
                </div>
                {step.organization_name && (
                  <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    {step.organization_name}
                  </div>
                )}
                <p className="text-xs text-slate-600 dark:text-slate-400">{step.note}</p>
              </div>
            ))}
          </div>

          {canUpdateStatus && (
            <form onSubmit={(e) => void handleStatusUpdate(e)} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Authorized Status Update
              </div>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {['Submitted', 'Under Review', 'Verified', 'Forwarded to Organization', 'In Progress', 'Resolved', 'Reopened'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <input
                type="text"
                value={statusOrgName}
                onChange={(e) => setStatusOrgName(e.target.value)}
                placeholder="Responsible organization / department"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <textarea
                rows={2}
                required
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                placeholder="Progress description..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={updatingStatus}
                className="w-full py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
              >
                {updatingStatus ? 'Updating...' : 'Save Status Update'}
              </button>
            </form>
          )}
        </section>

        {/* Community Discussion, Confirmations & Abuse Reporting */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-sky-600" /> Community Discussion ({comments.length})
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {report.stillExistsConfirmations} confirmed still exists
            </span>
          </div>

          <form onSubmit={(e) => void handlePostComment(e)} className="space-y-2.5">
            <div className="flex flex-wrap gap-2">
              <select
                value={commentType}
                onChange={(e) => setCommentType(e.target.value as typeof commentType)}
                className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="comment">General Comment</option>
                <option value="solution_suggestion">Suggest Solution</option>
                <option value="still_exists">Confirm Issue Still Exists</option>
                <option value="abuse_flag">Report Abusive Content / Duplicate</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder={user ? 'Add an observation, solution idea, or update...' : 'Sign in to comment or confirm...'}
                className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <button
                type="submit"
                disabled={postingComment}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 whitespace-nowrap cursor-pointer"
              >
                {postingComment ? 'Posting...' : 'Post'}
              </button>
            </div>
          </form>

          <div className="space-y-3 pt-2">
            {comments.length === 0 ? (
              <p className="text-xs text-slate-500">No comments yet. Be the first to contribute.</p>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white">{c.author_name || 'Member'}</span>
                    <span className="text-slate-500">
                      {c.comment_type === 'solution_suggestion' && 'Solution Idea · '}
                      {c.comment_type === 'still_exists' && 'Confirmed Still Exists · '}
                      {c.comment_type === 'abuse_flag' && (
                        <span className="text-red-600 inline-flex items-center gap-1 mr-1">
                          <Flag className="w-3 h-3" /> Flagged ·
                        </span>
                      )}
                      {new Date(c.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300">{c.body}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
