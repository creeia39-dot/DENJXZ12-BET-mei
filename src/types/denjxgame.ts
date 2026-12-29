export type DenjxGameModuleKind =
  | 'AVIATOR'
  | 'FORTUNE_POMME'
  | 'CRASH'
  | 'CUSTOM_MULTIPLIER'
  | 'CUSTOM_ROUND';

export type DenjxGameReliabilityLevel =
  | 'INSUFFICIENT'
  | 'LOW'
  | 'MEDIUM'
  | 'HIGH';

export type DenjxGameSourceStatus =
  | 'CONNECTED_MODELED'
  | 'USER_HISTORY'
  | 'PARTIAL'
  | 'UNAVAILABLE'
  | 'NO_DATA';

export interface DenjxGameModuleConfig {
  id: string;
  slug: string;
  name: string;
  shortTag: string;
  provider: string;
  kind: DenjxGameModuleKind;
  description: string;
  enabled: boolean;
  isCore: boolean;
  order: number;
  linkedAppTab?: 'aviator' | 'fortune_pomme' | 'fortune' | 'crash';
  publicSourceId?: 'aviator' | 'jetx' | 'spaceman';
  theoreticalRtpPct: number | null;
  officialSourceConnected: boolean;
  sourceLabel: string;
  sourceNotice: string;
  createdAt: string;
  updatedAt: string;
}

export interface DenjxGameIndicator {
  key: string;
  label: string;
  value: string;
  unit?: string;
  context: string;
  kind: 'OBSERVED' | 'ESTIMATED' | 'THEORETICAL';
}

export interface DenjxGameAnomaly {
  id: string;
  severity: 'INFO' | 'ATTENTION' | 'CRITIQUE';
  title: string;
  detail: string;
  metricValue?: string;
  detectedAt: string;
}

export interface DenjxGameHistoryEntry {
  id: string;
  timestamp: string;
  label: string;
  valueText: string;
  numericValue?: number;
  category: string;
  source: string;
  isOutlier?: boolean;
}

export interface DenjxGameDistributionItem {
  label: string;
  count: number;
  percent: number;
}

export interface DenjxGameAnalysisSnapshot {
  id: string;
  gameId: string;
  gameName: string;
  userId: string;
  analyzedAt: string;
  engineMode: 'STATISTICAL_LOCAL' | 'GEMINI_ASSISTED';
  sampleSize: number;
  sourceStatus: DenjxGameSourceStatus;
  sourceLabel: string;
  dataAvailabilityNotice: string;
  reliabilityLevel: DenjxGameReliabilityLevel;
  reliabilityLabel: string;
  reliabilityScore: number | null;
  reliabilityReason: string;
  trendLabel: string;
  trendDirection: 'UP' | 'DOWN' | 'STABLE' | 'UNKNOWN';
  summary: string;
  aiCommentary: string | null;
  observations: string[];
  estimations: string[];
  limits: string[];
  anomalies: DenjxGameAnomaly[];
  indicators: DenjxGameIndicator[];
  distribution: DenjxGameDistributionItem[];
  latestResults: DenjxGameHistoryEntry[];
  history: DenjxGameHistoryEntry[];
  disclaimer: string;
}

export interface DenjxGameModuleOverview {
  module: DenjxGameModuleConfig;
  sourceStatus: DenjxGameSourceStatus;
  sourceStatusLabel: string;
  sampleSize: number;
  latestResultText: string | null;
  lastAnalyzedAt: string | null;
  reliabilityLevel: DenjxGameReliabilityLevel;
  reliabilityLabel: string;
  anomalyCount: number;
  latestAnalysis: DenjxGameAnalysisSnapshot | null;
}

export interface DenjxGameOverviewResponse {
  success: boolean;
  generatedAt: string;
  modules: DenjxGameModuleOverview[];
  totalEnabled: number;
  globalNotice: string;
}

export interface DenjxGameAdminUserActivity {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  lastActiveAt: string | null;
  crashEntriesCount: number;
  fortuneRoundsCount: number;
  denjxCustomEntriesCount: number;
  analysesCount: number;
}

export interface DenjxGameAdminOverviewResponse {
  success: boolean;
  generatedAt: string;
  modules: DenjxGameModuleConfig[];
  analyses: DenjxGameAnalysisSnapshot[];
  users: DenjxGameAdminUserActivity[];
  stats: {
    totalModules: number;
    enabledModules: number;
    totalAnalyses: number;
    totalUsers: number;
    activeUsersWithGameData: number;
  };
}
