export type UserRole = 'citizen' | 'volunteer' | 'organization' | 'verified_authority' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string;
  city: string;
  country: string;
  roles: UserRole[];
  suspended: boolean;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  color: string;
  sort_order: number;
}

export interface UploadLimits {
  maxImageMb: number;
  maxVideoMb: number;
  maxVideoSeconds: number;
  videoSampleFps: number;
}

export interface UploadedMedia {
  id: string;
  mediaType: 'image' | 'video';
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  durationSeconds?: number;
  url: string;
  stage: 'original' | 'progress' | 'completion';
}

export interface AiAnalysisData {
  problemTitle: string;
  categoryId: string;
  visibleCondition: string;
  visibleDamage: string;
  severity: 'Low' | 'Moderate' | 'Serious' | 'Critical';
  potentialRisks: string;
  suggestedCauses: string;
  suggestedSolution: string;
  suggestedOrgType: string;
  summaryDescription: string;
  videoTimelineSummary: string;
  evidenceLimitationsNote: string;
}

export type ReportStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Verified'
  | 'Forwarded to Organization'
  | 'In Progress'
  | 'Resolved'
  | 'Reopened';

export interface Report {
  id: string;
  reportCode: string;
  reporterId: string | null;
  reporterName: string;
  isAnonymous: boolean;
  title: string;
  categoryId: string;
  category?: Category;
  description: string;
  visibleCondition: string;
  severity: 'Low' | 'Moderate' | 'Serious' | 'Critical';
  potentialRisks: string;
  suggestedSolution: string;
  suggestedOrgType: string;
  assignedOrg?: { id: string; name: string; verified: number; type: string } | null;
  status: ReportStatus;
  latitude: number;
  longitude: number;
  publicLocationLabel: string;
  city: string;
  country: string;
  hideExactLocation: boolean;
  humanVerified: boolean;
  stillExistsConfirmations: number;
  resolvedConfirmations: number;
  resolvedChallenges: number;
  isFlagged: boolean;
  supportCount: number;
  commentCount: number;
  userSupported: boolean;
  media: Array<{
    id: string;
    media_type: 'image' | 'video';
    url: string;
    original_name: string;
    stage: string;
  }>;
  aiAnalysis?: {
    modelName: string;
    analysisType: string;
    status: string;
    confidenceNote: string;
    data: AiAnalysisData;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReportComment {
  id: string;
  report_id: string;
  user_id: string;
  author_name: string;
  author_avatar?: string;
  body: string;
  comment_type: 'comment' | 'solution_suggestion' | 'still_exists' | 'abuse_flag';
  created_at: string;
}

export interface StatusUpdate {
  id: string;
  report_id: string;
  updated_by_name?: string;
  status: string;
  organization_name: string;
  note: string;
  evidence_url: string;
  created_at: string;
}

export interface ResolutionEvidenceItem {
  id: string;
  report_id: string;
  uploaded_by_name?: string;
  stage: 'original' | 'progress' | 'completion';
  media_type: 'image' | 'video';
  media_url: string;
  caption: string;
  created_at: string;
}

export interface Organization {
  id: string;
  owner_user_id?: string;
  name: string;
  type: string;
  description: string;
  city: string;
  country: string;
  website: string;
  contact_email: string;
  verified: number;
  focus_categories: string;
  assigned_reports?: number;
  resolved_reports?: number;
  created_at: string;
}

export interface CommunityEvent {
  id: string;
  organization_id?: string;
  organization_name?: string;
  organization_verified?: number;
  title: string;
  category: string;
  description: string;
  location_label: string;
  city: string;
  event_date: string;
  max_participants: number;
  participant_count: number;
  safety_guidelines: string;
  image_url: string;
  status: string;
  myStatus?: string | null;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link_target: string;
  is_read: number;
  created_at: string;
}

export interface ImpactStats {
  totals: {
    totalReports: number;
    verifiedReports: number;
    resolvedReports: number;
    inProgressReports: number;
    activeVolunteers: number;
    verifiedOrganizations: number;
    communityProjects: number;
  };
  topCategories: Array<{ id: string; name: string; color: string; count: number }>;
  areaImpact: Array<{ city: string; total: number; resolved: number; active: number }>;
  monthlyResolution: Array<{ month: string; submitted: number; resolved: number }>;
}

export type AppPage =
  | 'landing'
  | 'login'
  | 'signup'
  | 'citizen-dashboard'
  | 'report'
  | 'report-details'
  | 'feed'
  | 'map'
  | 'categories'
  | 'volunteers'
  | 'projects'
  | 'organizations'
  | 'my-reports'
  | 'notifications'
  | 'profile'
  | 'admin'
  | 'settings'
  | 'about'
  | 'impact';
