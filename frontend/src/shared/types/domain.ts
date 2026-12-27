export type ItemType = "journal" | "grant" | "course" | "conference";
export type InteractionType = "view" | "save" | "apply" | "complete" | "rate";
export type Outcome = "success" | "fail";
export type Position = "assistant" | "seniorLecturer" | "associateProfessor" | "professor";
export type UserRole = "faculty" | "manager" | "admin";
export type ItemSortBy = "relevance" | "deadline" | "rating" | "popularity" | "newest";

export interface ApiErrorBody {
  message: string;
  errors?: Record<string, string[]>;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  fullName: string;
  department: string;
  position: Position;
  yearsOfExperience?: number;
  teachingLoadHours?: number;
  researchAreas?: string[];
  firstName?: string;
  lastName?: string;
}

export interface AuthResponse {
  token: string;
  expiresAt: string;
  user: User;
}

export interface KpiValue {
  name: string;
  value: number;
}

export interface FacultyProfile {
  fullName: string;
  school: string;
  department: string;
  position: Position;
  yearsOfExperience: number;
  teachingLoadHours: number;
  researchAreas: string[];
}

export interface KpiRecord {
  year: number;
  values: Record<string, number>;
}

export interface KpiHistoryRow {
  year: number;
  values: Record<string, number>;
  kpis: KpiValue[];
}

export interface User {
  id: string;
  email: string;
  role: string;
  profile: FacultyProfile;
  kpiHistory?: KpiHistoryRow[];
  createdAt?: string;
  lastLoginAt?: string;
  fullName?: string;
  firstName?: string;
  lastName?: string;
  department?: string;
  position?: Position;
  school?: string;
  yearsOfExperience?: number;
  teachingLoadHours?: number;
  researchAreas?: string[];
  kpis?: KpiValue[];
}

/** Row of the user administration list (GET /api/users). */
export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  department: string;
  role: UserRole;
  lastLoginAt?: string;
}

export interface UserListParams {
  q?: string;
  role?: UserRole;
  page?: number;
  pageSize?: number;
}

export interface UpdateUserRequest {
  fullName?: string;
  department?: string;
  position?: Position;
  yearsOfExperience?: number;
  teachingLoadHours?: number;
  researchAreas?: string[];
  firstName?: string;
  lastName?: string;
}

export interface KpiGapLine {
  kpi: string;
  description: string;
  target: number;
  actual: number;
  gap: number;
  completionPercent: number;
  met: boolean;
  name?: string;
  norm?: number;
}

export interface KpiGapResponse {
  userId: string;
  fullName: string;
  position: Position;
  year: number;
  isPartialYear: boolean;
  lines: KpiGapLine[];
  normsMet: number;
  normsTotal: number;
  overallCompletionPercent: number;
  kpisToImprove: string[];
  hint?: string;
  items?: KpiGapLine[];
}

export type KpiGap = KpiGapLine;

export interface KpiImpact {
  kpi: string;
  expectedGain: number;
  name?: string;
  value?: number;
}

export interface Eligibility {
  minPosition?: Position | null;
  minYearsOfExperience?: number | null;
}

export interface JournalDetails {
  quartile: string;
  publisher: string;
  issn?: string;
  indexing?: string[];
  reviewWeeks?: number;
  openAccess?: boolean;
}

export interface GrantDetails {
  funder: string;
  fundingAmount: number;
  durationMonths: number;
}

export interface CourseDetails {
  provider: string;
  hours: number;
  format?: string;
}

export interface ConferenceDetails {
  location: string;
  startDate: string;
  scopusIndexed?: boolean;
}

export interface ItemStats {
  views: number;
  saves: number;
  applications: number;
  completions: number;
  successes: number;
  ratingCount: number;
  avgRating: number;
  applies?: number;
}

export interface ItemStatistics {
  itemId: string;
  itemName: string;
  funnel: {
    views: number;
    uniqueViewers: number;
    saves: number;
    applications: number;
    completions: number;
    successes: number;
  };
  conversion: {
    viewToApplyPercent: number;
    applyToCompletePercent: number;
    successRatePercent: number;
  };
  rating: {
    average: number;
    count: number;
    distribution: Record<number, number>;
  };
  monthlyViews: Array<{ month: string; count: number }>;
  cachedCounters: ItemStats;
  views?: number;
  saves?: number;
  applies?: number;
  avgRating?: number;
  chart?: Array<{ date: string; views: number }>;
  history?: Array<{ date: string; views: number }>;
}

export interface Item {
  id: string;
  name: string;
  description: string;
  type: ItemType;
  category: string;
  tags?: string[];
  cost?: number;
  deadline?: string;
  kpiTargets: KpiImpact[];
  eligibility?: Eligibility | string;
  journal?: JournalDetails;
  grant?: GrantDetails;
  course?: CourseDetails;
  conference?: ConferenceDetails;
  stats?: ItemStats;
  createdAt?: string;
  updatedAt?: string;
  score?: number;
  isSaved?: boolean;
  isApplied?: boolean;
  isCompleted?: boolean;
  userRating?: number;
  userOutcome?: Outcome;
  title?: string;
  quartile?: string;
  publisher?: string;
  impactFactor?: number;
  amount?: number;
  currency?: string;
  hours?: number;
  startDate?: string;
  endDate?: string;
  location?: string;
  url?: string;
  kpiImpacts?: KpiValue[];
  kpis?: string[];
  [key: string]: unknown;
}

export interface UpsertItemRequest {
  name: string;
  type: ItemType;
  category: string;
  description: string;
  cost?: number | null;
  deadline?: string | null;
  kpiTargets: Array<{ kpi: string; expectedGain: number }>;
  eligibility?: Eligibility | null;
  journal?: JournalDetails;
  grant?: GrantDetails;
  course?: CourseDetails;
  conference?: ConferenceDetails;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages?: number;
}

export interface ItemSearchParams {
  q?: string;
  type?: ItemType;
  category?: string;
  kpi?: string;
  quartile?: string;
  maxCost?: number;
  openOnly?: boolean;
  eligibleOnly?: boolean;
  sort?: ItemSortBy;
  sortBy?: string;
  page?: number;
  pageSize?: number;
}

export interface InteractionRequest {
  itemId: string;
  type: InteractionType;
  rating?: number;
  outcome?: Outcome;
  note?: string;
}

export interface Interaction {
  id: string;
  interactionId?: string;
  itemId: string;
  item?: Item;
  itemName?: string;
  itemType?: ItemType;
  category?: string;
  type: InteractionType;
  outcome?: Outcome;
  rating?: number;
  note?: string;
  timestamp?: string;
  createdAt?: string;
  message?: string;
  kpiChanges?: Array<{ kpi: string; before: number; after: number }>;
}

export type HistoryEntry = Interaction;

export interface Recommendation {
  item: Item;
  score: number;
  reason: string;
  closesKpis: string[];
}

export interface RecommendationsResponse {
  strategy: "cf" | "popular";
  generatedAt: string;
  fromCache: boolean;
  items: Recommendation[];
}

export interface RebuildResult {
  items: number;
  pairs: number;
  durationMs: number;
  completedAt?: string;
}

export interface EvaluationMetrics {
  precision: number;
  recall: number;
  ndcg: number;
  [key: string]: number;
}

export interface EvaluationResult {
  k: number;
  usersEvaluated?: number;
  testInteractionsCount?: number;
  collaborativeFiltering?: EvaluationMetrics;
  popularBaseline?: EvaluationMetrics;
  durationMs?: number;
  cf?: EvaluationMetrics;
  popular?: EvaluationMetrics;
  [key: string]: unknown;
}

export interface KpiAggregate {
  school?: string;
  department?: string;
  facultyCount: number;
  averages: Record<string, number>;
  totals: Record<string, number>;
  normCompliancePercent: Record<string, number>;
  fullCompliancePercent: number;
  totalFaculty?: number;
  kpis?: Array<{ name: string; meetingNorm: number; total?: number; share?: number }>;
  [key: string]: unknown;
}

export interface DepartmentAnalyticsResponse {
  year: number;
  university: KpiAggregate;
  departments: KpiAggregate[];
  totalFaculty?: number;
}

export type DepartmentAnalytics = KpiAggregate;

export interface NormRevision {
  targets: Record<string, number>;
  validFrom: string;
  validTo: string;
  changedBy: string;
}

export interface KpiNorm {
  position: Position | string;
  title: string;
  targets: Record<string, number>;
  validFrom?: string;
  updatedBy?: string;
  history?: NormRevision[];
  values?: Record<string, number>;
  kpis?: KpiValue[];
  [key: string]: unknown;
}

export interface UpdateKpiNormRequest {
  targets: Record<string, number>;
}
