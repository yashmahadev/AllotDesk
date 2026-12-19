export type IpoBoardType = 'Mainboard' | 'SME';

export type InvestorCategory = 'Retail' | 'sHNI' | 'bHNI' | 'Employee' | 'Shareholder';

export type ApplicationStatus =
  | 'MANDATE_PENDING'
  | 'MANDATE_APPROVED'
  | 'ALLOTTED'
  | 'NOT_ALLOTTED_REFUND_PENDING'
  | 'REFUNDED'
  | 'LISTED_HOLDING'
  | 'LISTED_SOLD';

export type IpoComputedPhase =
  | 'UPCOMING'
  | 'OPEN'
  | 'CLOSED_AWAITING_ALLOTMENT'
  | 'ALLOTMENT_OUT'
  | 'LISTED';

export type MilestoneType =
  | 'OPEN'
  | 'CLOSE'
  | 'ALLOTMENT'
  | 'REFUND'
  | 'LISTING';

export interface UpiMasterItem {
  id: string;
  upiId: string; // e.g. yash@okhdfcbank
  bankName: string; // e.g. HDFC Bank - Primary
  totalCapitalLimitRs: number; // Bank balance / capital budget allocated to this UPI handle
  createdAt: string;
}

export interface AccountProfile {
  id: string;
  nickname: string; // e.g. Yash Mahadevwala
  broker: string; // e.g. Zerodha, Groww, AngelOne, Dhan, Upstox
  upiId: string; // Default UPI ID selected from UpiMasterItem
  createdAt: string;
}

export interface IpoEvent {
  id: string;
  investorGainId?: number;
  name: string;
  symbol: string;
  board: IpoBoardType;
  issuePrice: number; // Rs per share (cutoff price)
  lotSize: number; // Shares per 1 lot
  gmpRs: number; // Expected Grey Market Premium per share (Rs)
  gmpPercent?: number; // Live GMP percentage from InvestorGain
  subscription?: string; // Live subscription e.g. "85.96x"
  ipoSizeCr?: string; // Issue size e.g. "₹1329.57 Cr"
  peRatio?: string; // P/E ratio from InvestorGain
  gmpUpdatedOn?: string; // Timestamp from InvestorGain e.g. "8-Dec 9:48"
  reportUrl?: string; // Direct link to InvestorGain GMP page
  isLiveSynced?: boolean;
  listingPriceRs?: number; // Actual or expected listing price per share
  registrar: string; // e.g. Link Intime, KFinTech, Bigshare
  openDate: string; // YYYY-MM-DD
  closeDate: string; // YYYY-MM-DD
  allotmentDate: string; // YYYY-MM-DD
  refundDate: string; // YYYY-MM-DD
  listingDate: string; // YYYY-MM-DD
  notes?: string;
}

export interface IpoApplication {
  id: string;
  ipoId: string;
  accountId: string;
  upiIdUsed: string;
  category: InvestorCategory;
  lotsApplied: number;
  lotsAllotted: number;
  status: ApplicationStatus;
  appliedDate: string; // YYYY-MM-DD
  exitPriceRs?: number; // Selling or current market price per share
  remarks?: string;
}

export interface TimelineMilestoneItem {
  id: string;
  date: string; // YYYY-MM-DD
  milestoneType: MilestoneType;
  ipo: IpoEvent;
  computedPhase: IpoComputedPhase;
  applications: IpoApplication[];
}

export interface CapitalStageBreakdown {
  totalCapitalPoolRs: number;
  stageMandatePendingRs: number;
  stageMandatePendingCount: number;
  stageActiveBlockedRs: number;
  stageActiveBlockedCount: number;
  stageAllottedDeployedRs: number;
  stageAllottedDeployedCount: number;
  stageUnblockPendingRs: number;
  stageUnblockPendingCount: number;
  stageRefundedFreeRs: number;
  stageRefundedFreeCount: number;
  stageSoldRealizedCapitalRs: number;
  stageSoldRealizedCount: number;
  totalCommittedOrBlockedRs: number; // Pending + Active Blocked + Allotted Deployed + Unblock Pending
  remainingAvailableBalanceRs: number; // totalCapitalPoolRs - totalCommittedOrBlockedRs
}

export interface UpiBlockedSummary {
  id?: string;
  upiId: string;
  bankName: string;
  totalCapitalLimitRs: number;
  linkedAccountNicknames: string[];
  pendingMandateCount: number;
  pendingMandateAmountRs: number;
  activeBlockedCount: number;
  activeBlockedAmountRs: number;
  allottedDeployedAmountRs: number;
  unblockPendingAmountRs: number;
  unblockedOrRefundedAmountRs: number;
  totalCommittedRs: number;
  remainingBalanceRs: number;
  totalApplicationsCount: number;
}

export interface AccountPerformanceSummary {
  account: AccountProfile;
  totalAppliedCount: number;
  allottedCount: number;
  rejectedCount: number;
  awaitingCount: number;
  hitRatePercent: number;
  currentlyBlockedRs: number;
  allottedDeployedRs: number;
  pendingMandateCount: number;
  realizedAndUnrealizedGainRs: number;
  totalAllottedCapitalRs: number;
}

export type AnalyticsTimeRange = 'ALL' | 'THIS_YEAR' | 'LAST_90D' | 'LAST_30D';

export interface AnalyticsAccountStat {
  accountId: string;
  nickname: string;
  broker: string;
  totalApplied: number;
  uniqueIposApplied: number;
  allotted: number;
  sold: number;
  holding: number;
  rejected: number;
  awaiting: number;
  mandatePending: number;
  decided: number;
  hitRatePercent: number;
  lotsApplied: number;
  lotsAllotted: number;
  totalAppliedCapitalRs: number;
  totalAllottedCapitalRs: number;
  realizedPnLRs: number;
  unrealizedPnLRs: number;
  netPnLRs: number;
  grossProfitRs: number;
  grossLossRs: number;
  roiPercent: number;
}

export interface AnalyticsIpoStat {
  ipo: IpoEvent;
  accountsApplied: number;
  allotted: number;
  rejected: number;
  awaiting: number;
  decided: number;
  hitRatePercent: number;
  investedRs: number;
  netPnLRs: number;
  roiPercent: number;
  isEstimatedFromGmp: boolean;
  sortDate: string;
}

export interface AnalyticsSegmentStat {
  label: string;
  applied: number;
  allotted: number;
  rejected: number;
  awaiting: number;
  hitRatePercent: number;
  investedRs: number;
  netPnLRs: number;
  roiPercent: number;
}

export interface AnalyticsTimelinePoint {
  date: string;
  label: string;
  ipoName: string;
  symbol: string;
  pnlRs: number;
  cumulativePnLRs: number;
}

export interface AnalyticsMonthlyPoint {
  monthKey: string;
  label: string;
  applied: number;
  allotted: number;
  rejected: number;
  netPnLRs: number;
}

export interface AnalyticsUpiStat {
  upiId: string;
  bankName: string;
  applied: number;
  allotted: number;
  rejected: number;
  awaiting: number;
  hitRatePercent: number;
  netPnLRs: number;
}

export interface AnalyticsStatusSlice {
  key: string;
  name: string;
  value: number;
  color: string;
}

export interface AnalyticsSummary {
  totalApplications: number;
  uniqueIposApplied: number;
  uniqueAccountsUsed: number;
  allottedCount: number;
  soldCount: number;
  holdingCount: number;
  allottedPendingListingCount: number;
  rejectedCount: number;
  refundPendingCount: number;
  refundedCount: number;
  awaitingCount: number;
  mandatePendingCount: number;
  mandateApprovedCount: number;
  decidedCount: number;
  hitRatePercent: number;
  totalLotsApplied: number;
  totalLotsAllotted: number;
  totalAppliedCapitalRs: number;
  totalAllottedCapitalRs: number;
  realizedPnLRs: number;
  unrealizedPnLRs: number;
  netPnLRs: number;
  grossProfitRs: number;
  grossLossRs: number;
  winningAllotmentsCount: number;
  losingAllotmentsCount: number;
  overallRoiPercent: number;
  avgGainPerAllottedRs: number;
  bestAccountMostAllotted: AnalyticsAccountStat | null;
  worstAccountLeastAllotted: AnalyticsAccountStat | null;
  bestAccountHighestPnL: AnalyticsAccountStat | null;
  worstAccountLowestPnL: AnalyticsAccountStat | null;
  bestAccountHitRate: AnalyticsAccountStat | null;
  bestIpo: AnalyticsIpoStat | null;
  worstIpo: AnalyticsIpoStat | null;
  accountStats: AnalyticsAccountStat[];
  ipoStats: AnalyticsIpoStat[];
  boardStats: AnalyticsSegmentStat[];
  categoryStats: AnalyticsSegmentStat[];
  upiStats: AnalyticsUpiStat[];
  statusSlices: AnalyticsStatusSlice[];
  pnlTimeline: AnalyticsTimelinePoint[];
  monthlySeries: AnalyticsMonthlyPoint[];
}
