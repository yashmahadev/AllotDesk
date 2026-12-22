import {
  AccountPerformanceSummary,
  AccountProfile,
  AnalyticsAccountStat,
  AnalyticsIpoStat,
  AnalyticsMonthlyPoint,
  AnalyticsSegmentStat,
  AnalyticsStatusSlice,
  AnalyticsSummary,
  AnalyticsTimeRange,
  AnalyticsTimelinePoint,
  AnalyticsUpiStat,
  ApplicationStatus,
  CapitalStageBreakdown,
  IpoApplication,
  IpoComputedPhase,
  IpoEvent,
  MilestoneType,
  TimelineMilestoneItem,
  UpiBlockedSummary,
  UpiMasterItem,
} from '../types/ipo';

export function formatInr(amount: number, showSign = false): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = abs.toLocaleString('en-IN');
  if (amount < 0) return `-₹${formatted}`;
  if (showSign && amount > 0) return `+₹${formatted}`;
  return `₹${formatted}`;
}

export function formatIndianDate(isoDate: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatShortDateWithWeekday(isoDate: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dateObj = new Date(y, m - 1, d);
  return dateObj.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

export function getRelativeDateLabel(isoDate: string, referenceIso: string): string {
  if (!isoDate || !referenceIso) return '';
  const [y1, m1, d1] = isoDate.split('-').map(Number);
  const [y2, m2, d2] = referenceIso.split('-').map(Number);
  const target = new Date(y1, m1 - 1, d1).getTime();
  const ref = new Date(y2, m2 - 1, d2).getTime();
  const diffDays = Math.round((target - ref) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays === -1) return 'Yesterday';
  if (diffDays > 1) return `In ${diffDays} days`;
  return `${Math.abs(diffDays)} days ago`;
}

export function computeIpoPhase(ipo: IpoEvent, referenceDateIso: string): IpoComputedPhase {
  if (referenceDateIso < ipo.openDate) {
    return 'UPCOMING';
  }
  if (referenceDateIso >= ipo.openDate && referenceDateIso <= ipo.closeDate) {
    return 'OPEN';
  }
  if (referenceDateIso > ipo.closeDate && referenceDateIso < ipo.allotmentDate) {
    return 'CLOSED_AWAITING_ALLOTMENT';
  }
  if (referenceDateIso >= ipo.allotmentDate && referenceDateIso < ipo.listingDate) {
    return 'ALLOTMENT_OUT';
  }
  return 'LISTED';
}

export function getPhaseStepIndex(phase: IpoComputedPhase): number {
  switch (phase) {
    case 'UPCOMING':
      return 0;
    case 'OPEN':
      return 1;
    case 'CLOSED_AWAITING_ALLOTMENT':
      return 2;
    case 'ALLOTMENT_OUT':
      return 3;
    case 'LISTED':
      return 5;
  }
}

export function getPhaseLabel(phase: IpoComputedPhase, ipo: IpoEvent, referenceDateIso: string): string {
  switch (phase) {
    case 'UPCOMING':
      return `Upcoming · Opens ${formatShortDateWithWeekday(ipo.openDate)}`;
    case 'OPEN':
      return ipo.closeDate === referenceDateIso
        ? 'Open Now · Closing Today (5 PM)'
        : 'Open for Subscription';
    case 'CLOSED_AWAITING_ALLOTMENT':
      return 'Closed · Awaiting Allotment';
    case 'ALLOTMENT_OUT':
      if (ipo.allotmentDate === referenceDateIso) return 'Allotment Out Today';
      if (ipo.refundDate === referenceDateIso) return 'Refund & Unblock Day';
      return 'Allotment Out · Pre-Listing';
    case 'LISTED':
      return ipo.listingDate === referenceDateIso ? 'Listing Today' : 'Listed on Exchange';
  }
}

export function getLotAmountRs(ipo: IpoEvent): number {
  return ipo.issuePrice * ipo.lotSize;
}

export function getApplicationAppliedAmountRs(app: IpoApplication, ipo: IpoEvent): number {
  return app.lotsApplied * ipo.lotSize * ipo.issuePrice;
}

export function getApplicationAllottedAmountRs(app: IpoApplication, ipo: IpoEvent): number {
  const effectiveLots =
    app.lotsAllotted > 0
      ? app.lotsAllotted
      : app.status === 'ALLOTTED' ||
        app.status === 'LISTED_HOLDING' ||
        app.status === 'LISTED_SOLD'
      ? app.lotsApplied || 1
      : 0;
  return effectiveLots * ipo.lotSize * ipo.issuePrice;
}

/**
 * Computes how much money is currently blocked in the bank / ASBA / UPI mandate
 * for a specific application right now.
 */
export function getApplicationCurrentlyBlockedRs(app: IpoApplication, ipo: IpoEvent): number {
  const fullAppliedRs = getApplicationAppliedAmountRs(app, ipo);
  switch (app.status) {
    case 'MANDATE_APPROVED':
      return fullAppliedRs;
    case 'ALLOTTED':
      return getApplicationAllottedAmountRs(app, ipo);
    case 'NOT_ALLOTTED_REFUND_PENDING':
      return fullAppliedRs;
    case 'MANDATE_PENDING':
    case 'REFUNDED':
    case 'LISTED_HOLDING':
    case 'LISTED_SOLD':
    default:
      return 0;
  }
}

/**
 * Computes how much money is currently committed/tied up in the IPO ecosystem
 * (including Mandate Pending, Active Blocked, Allotted Deployed, and Unblock Pending)
 * so we can calculate exact Remaining Available Balance.
 */
export function getApplicationCommittedCapitalRs(app: IpoApplication, ipo: IpoEvent): number {
  const fullAppliedRs = getApplicationAppliedAmountRs(app, ipo);
  switch (app.status) {
    case 'MANDATE_PENDING':
    case 'MANDATE_APPROVED':
    case 'NOT_ALLOTTED_REFUND_PENDING':
      return fullAppliedRs;
    case 'ALLOTTED':
    case 'LISTED_HOLDING':
      return getApplicationAllottedAmountRs(app, ipo);
    case 'REFUNDED':
    case 'LISTED_SOLD':
    default:
      return 0;
  }
}

/**
 * Computes realized or unrealized Listing Gain P&L (Rs and %) for an allotted application.
 */
export function computeApplicationPnL(
  app: IpoApplication,
  ipo: IpoEvent
): {
  isAllotted: boolean;
  sharesAllotted: number;
  investedRs: number;
  effectiveExitPriceRs: number;
  currentOrExitValueRs: number;
  netGainRs: number;
  roiPercent: number;
  isEstimatedFromGmp: boolean;
} {
  const isAllotted =
    app.status === 'ALLOTTED' ||
    app.status === 'LISTED_HOLDING' ||
    app.status === 'LISTED_SOLD';

  if (!isAllotted) {
    return {
      isAllotted: false,
      sharesAllotted: 0,
      investedRs: 0,
      effectiveExitPriceRs: 0,
      currentOrExitValueRs: 0,
      netGainRs: 0,
      roiPercent: 0,
      isEstimatedFromGmp: false,
    };
  }

  const lots = app.lotsAllotted > 0 ? app.lotsAllotted : app.lotsApplied || 1;
  const sharesAllotted = lots * ipo.lotSize;
  const investedRs = sharesAllotted * ipo.issuePrice;

  const hasExplicitExit = typeof app.exitPriceRs === 'number' && app.exitPriceRs > 0;
  const hasIpoListing = typeof ipo.listingPriceRs === 'number' && ipo.listingPriceRs > 0;

  const effectiveExitPriceRs = hasExplicitExit
    ? app.exitPriceRs!
    : hasIpoListing
    ? ipo.listingPriceRs!
    : ipo.issuePrice + (ipo.gmpRs || 0);

  const isEstimatedFromGmp = !hasExplicitExit && !hasIpoListing;
  const currentOrExitValueRs = sharesAllotted * effectiveExitPriceRs;
  const netGainRs = currentOrExitValueRs - investedRs;
  const roiPercent = investedRs > 0 ? (netGainRs / investedRs) * 100 : 0;

  return {
    isAllotted: true,
    sharesAllotted,
    investedRs,
    effectiveExitPriceRs,
    currentOrExitValueRs,
    netGainRs,
    roiPercent,
    isEstimatedFromGmp,
  };
}

export function getStatusLabel(status: ApplicationStatus): string {
  switch (status) {
    case 'MANDATE_PENDING':
      return 'Mandate Pending';
    case 'MANDATE_APPROVED':
      return 'Mandate Approved (Blocked)';
    case 'ALLOTTED':
      return 'Allotted';
    case 'NOT_ALLOTTED_REFUND_PENDING':
      return 'Not Allotted · Unblock Pending';
    case 'REFUNDED':
      return 'Not Allotted · Refunded';
    case 'LISTED_HOLDING':
      return 'Listed · Holding Shares';
    case 'LISTED_SOLD':
      return 'Listed · Sold (Booked)';
  }
}

export function computeCapitalStageBreakdown(
  upiMaster: UpiMasterItem[],
  customTotalPoolRs: number,
  ipos: IpoEvent[],
  applications: IpoApplication[]
): CapitalStageBreakdown {
  const ipoMap = new Map(ipos.map((i) => [i.id, i]));
  const sumOfUpiLimits = upiMaster.reduce(
    (sum, u) => sum + (Number(u.totalCapitalLimitRs) || 0),
    0
  );

  const totalCapitalPoolRs =
    customTotalPoolRs > 0 ? customTotalPoolRs : sumOfUpiLimits;

  let stageMandatePendingRs = 0;
  let stageMandatePendingCount = 0;
  let stageActiveBlockedRs = 0;
  let stageActiveBlockedCount = 0;
  let stageAllottedDeployedRs = 0;
  let stageAllottedDeployedCount = 0;
  let stageUnblockPendingRs = 0;
  let stageUnblockPendingCount = 0;
  let stageRefundedFreeRs = 0;
  let stageRefundedFreeCount = 0;
  let stageSoldRealizedCapitalRs = 0;
  let stageSoldRealizedCount = 0;

  for (const app of applications) {
    const ipo = ipoMap.get(app.ipoId);
    if (!ipo) continue;
    const appliedRs = getApplicationAppliedAmountRs(app, ipo);
    const allottedRs = getApplicationAllottedAmountRs(app, ipo);

    switch (app.status) {
      case 'MANDATE_PENDING':
        stageMandatePendingRs += appliedRs;
        stageMandatePendingCount += 1;
        break;
      case 'MANDATE_APPROVED':
        stageActiveBlockedRs += appliedRs;
        stageActiveBlockedCount += 1;
        break;
      case 'ALLOTTED':
      case 'LISTED_HOLDING':
        stageAllottedDeployedRs += allottedRs;
        stageAllottedDeployedCount += 1;
        break;
      case 'NOT_ALLOTTED_REFUND_PENDING':
        stageUnblockPendingRs += appliedRs;
        stageUnblockPendingCount += 1;
        break;
      case 'REFUNDED':
        stageRefundedFreeRs += appliedRs;
        stageRefundedFreeCount += 1;
        break;
      case 'LISTED_SOLD':
        stageSoldRealizedCapitalRs += allottedRs;
        stageSoldRealizedCount += 1;
        break;
    }
  }

  const totalCommittedOrBlockedRs =
    stageMandatePendingRs +
    stageActiveBlockedRs +
    stageAllottedDeployedRs +
    stageUnblockPendingRs;

  const remainingAvailableBalanceRs =
    totalCapitalPoolRs - totalCommittedOrBlockedRs;

  return {
    totalCapitalPoolRs,
    stageMandatePendingRs,
    stageMandatePendingCount,
    stageActiveBlockedRs,
    stageActiveBlockedCount,
    stageAllottedDeployedRs,
    stageAllottedDeployedCount,
    stageUnblockPendingRs,
    stageUnblockPendingCount,
    stageRefundedFreeRs,
    stageRefundedFreeCount,
    stageSoldRealizedCapitalRs,
    stageSoldRealizedCount,
    totalCommittedOrBlockedRs,
    remainingAvailableBalanceRs,
  };
}

export function buildDateWiseTimeline(
  ipos: IpoEvent[],
  applications: IpoApplication[],
  referenceDateIso: string
): TimelineMilestoneItem[] {
  const items: TimelineMilestoneItem[] = [];

  for (const ipo of ipos) {
    const ipoApps = applications.filter((a) => a.ipoId === ipo.id);
    const computedPhase = computeIpoPhase(ipo, referenceDateIso);

    const schedule: Array<{ type: MilestoneType; date: string }> = [
      { type: 'OPEN', date: ipo.openDate },
      { type: 'CLOSE', date: ipo.closeDate },
      { type: 'ALLOTMENT', date: ipo.allotmentDate },
      { type: 'REFUND', date: ipo.refundDate },
      { type: 'LISTING', date: ipo.listingDate },
    ];

    for (const entry of schedule) {
      if (!entry.date) continue;
      items.push({
        id: `${ipo.id}-${entry.type}-${entry.date}`,
        date: entry.date,
        milestoneType: entry.type,
        ipo,
        computedPhase,
        applications: ipoApps,
      });
    }
  }

  const orderWeight: Record<MilestoneType, number> = {
    OPEN: 1,
    CLOSE: 2,
    ALLOTMENT: 3,
    REFUND: 4,
    LISTING: 5,
  };

  items.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return orderWeight[a.milestoneType] - orderWeight[b.milestoneType];
  });

  return items;
}

export function computeUpiBlockedSummaries(
  upiMaster: UpiMasterItem[],
  accounts: AccountProfile[],
  ipos: IpoEvent[],
  applications: IpoApplication[]
): UpiBlockedSummary[] {
  const ipoMap = new Map(ipos.map((i) => [i.id, i]));
  const accMap = new Map(accounts.map((a) => [a.id, a]));
  const mapByUpi = new Map<string, UpiBlockedSummary>();

  // 1. Seed from UPI Master first
  for (const upiItem of upiMaster) {
    const normalizedUpi = upiItem.upiId.trim().toLowerCase();
    if (!normalizedUpi) continue;
    mapByUpi.set(normalizedUpi, {
      id: upiItem.id,
      upiId: upiItem.upiId.trim(),
      bankName: upiItem.bankName || 'Linked Bank',
      totalCapitalLimitRs: Number(upiItem.totalCapitalLimitRs) || 0,
      linkedAccountNicknames: [],
      pendingMandateCount: 0,
      pendingMandateAmountRs: 0,
      activeBlockedCount: 0,
      activeBlockedAmountRs: 0,
      allottedDeployedAmountRs: 0,
      unblockPendingAmountRs: 0,
      unblockedOrRefundedAmountRs: 0,
      totalCommittedRs: 0,
      remainingBalanceRs: Number(upiItem.totalCapitalLimitRs) || 0,
      totalApplicationsCount: 0,
    });
  }

  // 2. Link saved Demat Accounts
  for (const acc of accounts) {
    const normalizedUpi = acc.upiId.trim().toLowerCase();
    if (!normalizedUpi) continue;
    const existing = mapByUpi.get(normalizedUpi);
    if (existing) {
      if (!existing.linkedAccountNicknames.includes(acc.nickname)) {
        existing.linkedAccountNicknames.push(acc.nickname);
      }
    } else {
      mapByUpi.set(normalizedUpi, {
        upiId: acc.upiId.trim(),
        bankName: 'Unregistered UPI',
        totalCapitalLimitRs: 0,
        linkedAccountNicknames: [acc.nickname],
        pendingMandateCount: 0,
        pendingMandateAmountRs: 0,
        activeBlockedCount: 0,
        activeBlockedAmountRs: 0,
        allottedDeployedAmountRs: 0,
        unblockPendingAmountRs: 0,
        unblockedOrRefundedAmountRs: 0,
        totalCommittedRs: 0,
        remainingBalanceRs: 0,
        totalApplicationsCount: 0,
      });
    }
  }

  // 3. Aggregate across all applications
  for (const app of applications) {
    const ipo = ipoMap.get(app.ipoId);
    if (!ipo) continue;
    const acc = accMap.get(app.accountId);
    const upiKey = (app.upiIdUsed || acc?.upiId || 'unknown@upi').trim().toLowerCase();
    let record = mapByUpi.get(upiKey);
    if (!record) {
      record = {
        upiId: app.upiIdUsed || acc?.upiId || 'unknown@upi',
        bankName: 'Ad-hoc UPI',
        totalCapitalLimitRs: 0,
        linkedAccountNicknames: acc ? [acc.nickname] : [],
        pendingMandateCount: 0,
        pendingMandateAmountRs: 0,
        activeBlockedCount: 0,
        activeBlockedAmountRs: 0,
        allottedDeployedAmountRs: 0,
        unblockPendingAmountRs: 0,
        unblockedOrRefundedAmountRs: 0,
        totalCommittedRs: 0,
        remainingBalanceRs: 0,
        totalApplicationsCount: 0,
      };
      mapByUpi.set(upiKey, record);
    } else if (acc && !record.linkedAccountNicknames.includes(acc.nickname)) {
      record.linkedAccountNicknames.push(acc.nickname);
    }

    record.totalApplicationsCount += 1;
    const appliedRs = getApplicationAppliedAmountRs(app, ipo);
    const allottedRs = getApplicationAllottedAmountRs(app, ipo);

    switch (app.status) {
      case 'MANDATE_PENDING':
        record.pendingMandateCount += 1;
        record.pendingMandateAmountRs += appliedRs;
        record.totalCommittedRs += appliedRs;
        break;
      case 'MANDATE_APPROVED':
        record.activeBlockedCount += 1;
        record.activeBlockedAmountRs += appliedRs;
        record.totalCommittedRs += appliedRs;
        break;
      case 'ALLOTTED':
      case 'LISTED_HOLDING':
        record.activeBlockedCount += 1;
        record.allottedDeployedAmountRs += allottedRs;
        record.totalCommittedRs += allottedRs;
        break;
      case 'NOT_ALLOTTED_REFUND_PENDING':
        record.activeBlockedCount += 1;
        record.unblockPendingAmountRs += appliedRs;
        record.totalCommittedRs += appliedRs;
        break;
      case 'REFUNDED':
      case 'LISTED_SOLD':
        record.unblockedOrRefundedAmountRs += appliedRs;
        break;
    }
  }

  for (const rec of mapByUpi.values()) {
    rec.remainingBalanceRs = rec.totalCapitalLimitRs - rec.totalCommittedRs;
  }

  return Array.from(mapByUpi.values()).sort(
    (a, b) =>
      b.totalCapitalLimitRs +
      b.totalCommittedRs -
      (a.totalCapitalLimitRs + a.totalCommittedRs)
  );
}

export function computeAccountPerformanceSummaries(
  accounts: AccountProfile[],
  ipos: IpoEvent[],
  applications: IpoApplication[]
): AccountPerformanceSummary[] {
  const ipoMap = new Map(ipos.map((i) => [i.id, i]));

  return accounts.map((account) => {
    const accApps = applications.filter((a) => a.accountId === account.id);
    let allottedCount = 0;
    let rejectedCount = 0;
    let awaitingCount = 0;
    let currentlyBlockedRs = 0;
    let allottedDeployedRs = 0;
    let pendingMandateCount = 0;
    let realizedAndUnrealizedGainRs = 0;
    let totalAllottedCapitalRs = 0;

    for (const app of accApps) {
      const ipo = ipoMap.get(app.ipoId);
      if (!ipo) continue;

      currentlyBlockedRs += getApplicationCurrentlyBlockedRs(app, ipo);

      if (app.status === 'MANDATE_PENDING') {
        pendingMandateCount += 1;
        awaitingCount += 1;
      } else if (app.status === 'MANDATE_APPROVED') {
        awaitingCount += 1;
      } else if (
        app.status === 'NOT_ALLOTTED_REFUND_PENDING' ||
        app.status === 'REFUNDED'
      ) {
        rejectedCount += 1;
      } else if (
        app.status === 'ALLOTTED' ||
        app.status === 'LISTED_HOLDING' ||
        app.status === 'LISTED_SOLD'
      ) {
        allottedCount += 1;
        const pnl = computeApplicationPnL(app, ipo);
        realizedAndUnrealizedGainRs += pnl.netGainRs;
        totalAllottedCapitalRs += pnl.investedRs;
        if (app.status !== 'LISTED_SOLD') {
          allottedDeployedRs += pnl.investedRs;
        }
      }
    }

    const decidedCount = allottedCount + rejectedCount;
    const hitRatePercent = decidedCount > 0 ? (allottedCount / decidedCount) * 100 : 0;

    return {
      account,
      totalAppliedCount: accApps.length,
      allottedCount,
      rejectedCount,
      awaitingCount,
      hitRatePercent,
      currentlyBlockedRs,
      allottedDeployedRs,
      pendingMandateCount,
      realizedAndUnrealizedGainRs,
      totalAllottedCapitalRs,
    };
  });
}

export function exportApplicationsToCsv(
  ipos: IpoEvent[],
  accounts: AccountProfile[],
  applications: IpoApplication[]
): string {
  const ipoMap = new Map(ipos.map((i) => [i.id, i]));
  const accMap = new Map(accounts.map((a) => [a.id, a]));

  const headers = [
    'IPO Name',
    'Board',
    'Open Date',
    'Close Date',
    'Allotment Date',
    'Refund Date',
    'Listing Date',
    'Demat Account Name',
    'Broker',
    'UPI ID Used',
    'Category',
    'Lots Applied',
    'Issue Price (Rs)',
    'Lot Size',
    'Applied Amount (Rs)',
    'Currently Blocked (Rs)',
    'Status',
    'Lots Allotted',
    'Exit / Listing Price (Rs)',
    'Net Listing Gain (Rs)',
    'ROI (%)',
    'Remarks',
  ];

  const escapeCsv = (val: string | number | undefined) => {
    const str = val === undefined || val === null ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = applications.map((app) => {
    const ipo = ipoMap.get(app.ipoId);
    const acc = accMap.get(app.accountId);
    if (!ipo) return [];

    const appliedRs = getApplicationAppliedAmountRs(app, ipo);
    const blockedRs = getApplicationCurrentlyBlockedRs(app, ipo);
    const pnl = computeApplicationPnL(app, ipo);

    return [
      ipo.name,
      ipo.board,
      ipo.openDate,
      ipo.closeDate,
      ipo.allotmentDate,
      ipo.refundDate,
      ipo.listingDate,
      acc?.nickname || 'Deleted Account',
      acc?.broker || '',
      app.upiIdUsed,
      app.category,
      app.lotsApplied,
      ipo.issuePrice,
      ipo.lotSize,
      appliedRs,
      blockedRs,
      getStatusLabel(app.status),
      pnl.isAllotted ? (app.lotsAllotted || 1) : 0,
      pnl.isAllotted ? pnl.effectiveExitPriceRs : '',
      pnl.isAllotted ? Math.round(pnl.netGainRs) : 0,
      pnl.isAllotted ? pnl.roiPercent.toFixed(2) : '0.00',
      app.remarks || '',
    ].map(escapeCsv);
  });

  return [
    headers.map(escapeCsv).join(','),
    ...rows.filter((r) => r.length > 0).map((r) => r.join(',')),
  ].join('\n');
}

function getCutoffIsoDate(referenceIso: string, range: AnalyticsTimeRange): string | null {
  if (range === 'ALL') return null;
  const [y, m, d] = referenceIso.split('-').map(Number);
  const base = y && m && d ? new Date(y, m - 1, d) : new Date();
  if (range === 'THIS_YEAR') {
    return `${base.getFullYear()}-01-01`;
  }
  const offsetDays = range === 'LAST_30D' ? 30 : 90;
  base.setDate(base.getDate() - offsetDays);
  const yyyy = base.getFullYear();
  const mm = String(base.getMonth() + 1).padStart(2, '0');
  const dd = String(base.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function computeAnalyticsSummary(params: {
  ipos: IpoEvent[];
  accounts: AccountProfile[];
  upiMaster: UpiMasterItem[];
  applications: IpoApplication[];
  referenceDateIso: string;
  timeRange: AnalyticsTimeRange;
  boardFilter: 'ALL' | 'Mainboard' | 'SME';
  categoryFilter: string;
  accountFilter: string;
  includeGmpEstimates: boolean;
}): AnalyticsSummary {
  const {
    ipos,
    accounts,
    upiMaster,
    applications,
    referenceDateIso,
    timeRange,
    boardFilter,
    categoryFilter,
    accountFilter,
    includeGmpEstimates,
  } = params;

  const ipoMap = new Map(ipos.map((i) => [i.id, i]));
  const accMap = new Map(accounts.map((a) => [a.id, a]));
  const upiBankMap = new Map(
    upiMaster.map((u) => [u.upiId.trim().toLowerCase(), u.bankName || 'Linked Bank'])
  );

  const cutoffDate = getCutoffIsoDate(referenceDateIso, timeRange);

  const filteredApps = applications.filter((app) => {
    const ipo = ipoMap.get(app.ipoId);
    if (!ipo) return false;
    if (boardFilter !== 'ALL' && ipo.board !== boardFilter) return false;
    if (categoryFilter !== 'ALL' && app.category !== categoryFilter) return false;
    if (accountFilter !== 'ALL' && app.accountId !== accountFilter) return false;
    if (cutoffDate) {
      const eventDate = ipo.listingDate || ipo.closeDate || app.appliedDate;
      if (eventDate && eventDate < cutoffDate) return false;
    }
    return true;
  });

  // Helper to resolve P&L respecting includeGmpEstimates toggle
  const resolveAppPnL = (app: IpoApplication, ipo: IpoEvent) => {
    const pnl = computeApplicationPnL(app, ipo);
    if (!pnl.isAllotted) {
      return { ...pnl, countedPnLRs: 0, isExcludedEstimate: false };
    }
    if (pnl.isEstimatedFromGmp && !includeGmpEstimates) {
      return { ...pnl, countedPnLRs: 0, isExcludedEstimate: true };
    }
    return { ...pnl, countedPnLRs: pnl.netGainRs, isExcludedEstimate: false };
  };

  let allottedCount = 0;
  let soldCount = 0;
  let holdingCount = 0;
  let allottedPendingListingCount = 0;
  let rejectedCount = 0;
  let refundPendingCount = 0;
  let refundedCount = 0;
  let awaitingCount = 0;
  let mandatePendingCount = 0;
  let mandateApprovedCount = 0;
  let totalLotsApplied = 0;
  let totalLotsAllotted = 0;
  let totalAppliedCapitalRs = 0;
  let totalAllottedCapitalRs = 0;
  let realizedPnLRs = 0;
  let unrealizedPnLRs = 0;
  let grossProfitRs = 0;
  let grossLossRs = 0;
  let winningAllotmentsCount = 0;
  let losingAllotmentsCount = 0;
  let countedInvestedCapitalRs = 0;

  const uniqueIpoIds = new Set<string>();
  const uniqueAccountIds = new Set<string>();

  const accountAggMap = new Map<
    string,
    AnalyticsAccountStat & { ipoIds: Set<string> }
  >();

  // Seed accounts when showing all (or selected account) so 0-allotment accounts show up in least-allotted rankings
  for (const acc of accounts) {
    if (accountFilter !== 'ALL' && acc.id !== accountFilter) continue;
    accountAggMap.set(acc.id, {
      accountId: acc.id,
      nickname: acc.nickname,
      broker: acc.broker || '—',
      totalApplied: 0,
      uniqueIposApplied: 0,
      allotted: 0,
      sold: 0,
      holding: 0,
      rejected: 0,
      awaiting: 0,
      mandatePending: 0,
      decided: 0,
      hitRatePercent: 0,
      lotsApplied: 0,
      lotsAllotted: 0,
      totalAppliedCapitalRs: 0,
      totalAllottedCapitalRs: 0,
      realizedPnLRs: 0,
      unrealizedPnLRs: 0,
      netPnLRs: 0,
      grossProfitRs: 0,
      grossLossRs: 0,
      roiPercent: 0,
      ipoIds: new Set<string>(),
    });
  }

  const ipoAggMap = new Map<string, AnalyticsIpoStat>();
  const boardAggMap = new Map<string, AnalyticsSegmentStat>();
  const categoryAggMap = new Map<string, AnalyticsSegmentStat>();
  const upiAggMap = new Map<string, AnalyticsUpiStat>();
  const monthlyAggMap = new Map<string, AnalyticsMonthlyPoint>();

  const ensureSegment = (
    map: Map<string, AnalyticsSegmentStat>,
    label: string
  ): AnalyticsSegmentStat => {
    let seg = map.get(label);
    if (!seg) {
      seg = {
        label,
        applied: 0,
        allotted: 0,
        rejected: 0,
        awaiting: 0,
        hitRatePercent: 0,
        investedRs: 0,
        netPnLRs: 0,
        roiPercent: 0,
      };
      map.set(label, seg);
    }
    return seg;
  };

  for (const app of filteredApps) {
    const ipo = ipoMap.get(app.ipoId);
    if (!ipo) continue;
    const acc = accMap.get(app.accountId);
    const appliedRs = getApplicationAppliedAmountRs(app, ipo);
    const pnl = resolveAppPnL(app, ipo);
    const isAllotted = pnl.isAllotted;
    const isRejected =
      app.status === 'NOT_ALLOTTED_REFUND_PENDING' || app.status === 'REFUNDED';
    const isAwaiting =
      app.status === 'MANDATE_PENDING' || app.status === 'MANDATE_APPROVED';
    const isRealized = app.status === 'LISTED_SOLD';
    const effLotsAllotted = isAllotted
      ? app.lotsAllotted > 0
        ? app.lotsAllotted
        : app.lotsApplied || 1
      : 0;

    uniqueIpoIds.add(ipo.id);
    uniqueAccountIds.add(app.accountId);

    totalLotsApplied += app.lotsApplied || 0;
    totalAppliedCapitalRs += appliedRs;

    if (isAllotted) {
      allottedCount += 1;
      totalLotsAllotted += effLotsAllotted;
      totalAllottedCapitalRs += pnl.investedRs;
      if (isRealized) {
        soldCount += 1;
        realizedPnLRs += pnl.countedPnLRs;
      } else if (app.status === 'LISTED_HOLDING') {
        holdingCount += 1;
        unrealizedPnLRs += pnl.countedPnLRs;
      } else {
        allottedPendingListingCount += 1;
        unrealizedPnLRs += pnl.countedPnLRs;
      }

      if (!pnl.isExcludedEstimate) {
        countedInvestedCapitalRs += pnl.investedRs;
        if (pnl.countedPnLRs > 0) {
          grossProfitRs += pnl.countedPnLRs;
          winningAllotmentsCount += 1;
        } else if (pnl.countedPnLRs < 0) {
          grossLossRs += pnl.countedPnLRs; // negative value
          losingAllotmentsCount += 1;
        }
      }
    } else if (isRejected) {
      rejectedCount += 1;
      if (app.status === 'NOT_ALLOTTED_REFUND_PENDING') {
        refundPendingCount += 1;
      } else {
        refundedCount += 1;
      }
    } else if (isAwaiting) {
      awaitingCount += 1;
      if (app.status === 'MANDATE_PENDING') {
        mandatePendingCount += 1;
      } else {
        mandateApprovedCount += 1;
      }
    }

    // Account aggregate
    let accStat = accountAggMap.get(app.accountId);
    if (!accStat) {
      accStat = {
        accountId: app.accountId,
        nickname: acc?.nickname || 'Deleted Account',
        broker: acc?.broker || '—',
        totalApplied: 0,
        uniqueIposApplied: 0,
        allotted: 0,
        sold: 0,
        holding: 0,
        rejected: 0,
        awaiting: 0,
        mandatePending: 0,
        decided: 0,
        hitRatePercent: 0,
        lotsApplied: 0,
        lotsAllotted: 0,
        totalAppliedCapitalRs: 0,
        totalAllottedCapitalRs: 0,
        realizedPnLRs: 0,
        unrealizedPnLRs: 0,
        netPnLRs: 0,
        grossProfitRs: 0,
        grossLossRs: 0,
        roiPercent: 0,
        ipoIds: new Set<string>(),
      };
      accountAggMap.set(app.accountId, accStat);
    }
    accStat.totalApplied += 1;
    accStat.ipoIds.add(ipo.id);
    accStat.lotsApplied += app.lotsApplied || 0;
    accStat.totalAppliedCapitalRs += appliedRs;
    if (isAllotted) {
      accStat.allotted += 1;
      accStat.lotsAllotted += effLotsAllotted;
      accStat.totalAllottedCapitalRs += pnl.investedRs;
      if (isRealized) {
        accStat.sold += 1;
        accStat.realizedPnLRs += pnl.countedPnLRs;
      } else {
        if (app.status === 'LISTED_HOLDING') accStat.holding += 1;
        accStat.unrealizedPnLRs += pnl.countedPnLRs;
      }
      accStat.netPnLRs += pnl.countedPnLRs;
      if (!pnl.isExcludedEstimate) {
        if (pnl.countedPnLRs > 0) accStat.grossProfitRs += pnl.countedPnLRs;
        if (pnl.countedPnLRs < 0) accStat.grossLossRs += pnl.countedPnLRs;
      }
    } else if (isRejected) {
      accStat.rejected += 1;
    } else if (isAwaiting) {
      accStat.awaiting += 1;
      if (app.status === 'MANDATE_PENDING') accStat.mandatePending += 1;
    }

    // Per-IPO aggregate
    let ipoStat = ipoAggMap.get(ipo.id);
    if (!ipoStat) {
      ipoStat = {
        ipo,
        accountsApplied: 0,
        allotted: 0,
        rejected: 0,
        awaiting: 0,
        decided: 0,
        hitRatePercent: 0,
        investedRs: 0,
        netPnLRs: 0,
        roiPercent: 0,
        isEstimatedFromGmp: false,
        sortDate: ipo.listingDate || ipo.closeDate || app.appliedDate || '',
      };
      ipoAggMap.set(ipo.id, ipoStat);
    }
    ipoStat.accountsApplied += 1;
    if (isAllotted) {
      ipoStat.allotted += 1;
      ipoStat.investedRs += pnl.investedRs;
      ipoStat.netPnLRs += pnl.countedPnLRs;
      if (pnl.isEstimatedFromGmp && !pnl.isExcludedEstimate) {
        ipoStat.isEstimatedFromGmp = true;
      }
    } else if (isRejected) {
      ipoStat.rejected += 1;
    } else {
      ipoStat.awaiting += 1;
    }

    // Board segment aggregate
    const bSeg = ensureSegment(boardAggMap, ipo.board);
    bSeg.applied += 1;
    if (isAllotted) {
      bSeg.allotted += 1;
      bSeg.investedRs += pnl.investedRs;
      bSeg.netPnLRs += pnl.countedPnLRs;
    } else if (isRejected) {
      bSeg.rejected += 1;
    } else {
      bSeg.awaiting += 1;
    }

    // Category aggregate
    const cSeg = ensureSegment(categoryAggMap, app.category);
    cSeg.applied += 1;
    if (isAllotted) {
      cSeg.allotted += 1;
      cSeg.investedRs += pnl.investedRs;
      cSeg.netPnLRs += pnl.countedPnLRs;
    } else if (isRejected) {
      cSeg.rejected += 1;
    } else {
      cSeg.awaiting += 1;
    }

    // UPI handle aggregate
    const upiDisplay = (app.upiIdUsed || acc?.upiId || 'unknown@upi').trim();
    const upiKey = upiDisplay.toLowerCase();
    let uStat = upiAggMap.get(upiKey);
    if (!uStat) {
      uStat = {
        upiId: upiDisplay,
        bankName: upiBankMap.get(upiKey) || 'Linked Bank',
        applied: 0,
        allotted: 0,
        rejected: 0,
        awaiting: 0,
        hitRatePercent: 0,
        netPnLRs: 0,
      };
      upiAggMap.set(upiKey, uStat);
    }
    uStat.applied += 1;
    if (isAllotted) {
      uStat.allotted += 1;
      uStat.netPnLRs += pnl.countedPnLRs;
    } else if (isRejected) {
      uStat.rejected += 1;
    } else {
      uStat.awaiting += 1;
    }

    // Monthly aggregate (based on listingDate -> closeDate -> appliedDate)
    const refIso = ipo.listingDate || ipo.closeDate || app.appliedDate || referenceDateIso;
    const monthKey = refIso.slice(0, 7); // YYYY-MM
    let mStat = monthlyAggMap.get(monthKey);
    if (!mStat) {
      const [yy, mm] = monthKey.split('-').map(Number);
      const label =
        yy && mm
          ? new Date(yy, mm - 1, 1).toLocaleDateString('en-IN', {
              month: 'short',
              year: '2-digit',
            })
          : monthKey;
      mStat = {
        monthKey,
        label,
        applied: 0,
        allotted: 0,
        rejected: 0,
        netPnLRs: 0,
      };
      monthlyAggMap.set(monthKey, mStat);
    }
    mStat.applied += 1;
    if (isAllotted) {
      mStat.allotted += 1;
      mStat.netPnLRs += pnl.countedPnLRs;
    } else if (isRejected) {
      mStat.rejected += 1;
    }
  }

  // Finalize account stats
  const accountStats: AnalyticsAccountStat[] = Array.from(accountAggMap.values())
    .map(({ ipoIds, ...rest }) => {
      const decided = rest.allotted + rest.rejected;
      const hitRatePercent = decided > 0 ? (rest.allotted / decided) * 100 : 0;
      const roiPercent =
        rest.totalAllottedCapitalRs > 0
          ? (rest.netPnLRs / rest.totalAllottedCapitalRs) * 100
          : 0;
      return {
        ...rest,
        uniqueIposApplied: ipoIds.size,
        decided,
        hitRatePercent,
        roiPercent,
      };
    })
    .sort((a, b) => {
      if (b.allotted !== a.allotted) return b.allotted - a.allotted;
      if (b.netPnLRs !== a.netPnLRs) return b.netPnLRs - a.netPnLRs;
      return b.totalApplied - a.totalApplied;
    });

  // Finalize IPO stats
  const ipoStats: AnalyticsIpoStat[] = Array.from(ipoAggMap.values())
    .map((s) => {
      const decided = s.allotted + s.rejected;
      const hitRatePercent = decided > 0 ? (s.allotted / decided) * 100 : 0;
      const roiPercent = s.investedRs > 0 ? (s.netPnLRs / s.investedRs) * 100 : 0;
      return { ...s, decided, hitRatePercent, roiPercent };
    })
    .sort((a, b) => b.sortDate.localeCompare(a.sortDate));

  // Finalize segments
  const finalizeSegments = (map: Map<string, AnalyticsSegmentStat>) =>
    Array.from(map.values())
      .map((s) => {
        const decided = s.allotted + s.rejected;
        return {
          ...s,
          hitRatePercent: decided > 0 ? (s.allotted / decided) * 100 : 0,
          roiPercent: s.investedRs > 0 ? (s.netPnLRs / s.investedRs) * 100 : 0,
        };
      })
      .sort((a, b) => b.applied - a.applied);

  const boardStats = finalizeSegments(boardAggMap);
  const categoryStats = finalizeSegments(categoryAggMap);

  // Finalize UPI stats
  const upiStats: AnalyticsUpiStat[] = Array.from(upiAggMap.values())
    .map((u) => {
      const decided = u.allotted + u.rejected;
      return {
        ...u,
        hitRatePercent: decided > 0 ? (u.allotted / decided) * 100 : 0,
      };
    })
    .sort((a, b) => b.applied - a.applied);

  // Cumulative P&L timeline across IPOs with allotted shares
  const allottedIposChronological = [...ipoStats]
    .filter((s) => s.allotted > 0)
    .sort((a, b) => a.sortDate.localeCompare(b.sortDate));

  let runningPnL = 0;
  const pnlTimeline: AnalyticsTimelinePoint[] = allottedIposChronological.map((s) => {
    runningPnL += s.netPnLRs;
    const [yy, mm, dd] = (s.sortDate || '').split('-').map(Number);
    const label =
      yy && mm && dd
        ? new Date(yy, mm - 1, dd).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
          })
        : s.ipo.symbol;
    return {
      date: s.sortDate,
      label,
      ipoName: s.ipo.name,
      symbol: s.ipo.symbol,
      pnlRs: Math.round(s.netPnLRs),
      cumulativePnLRs: Math.round(runningPnL),
    };
  });

  const monthlySeries: AnalyticsMonthlyPoint[] = Array.from(monthlyAggMap.values()).sort(
    (a, b) => a.monthKey.localeCompare(b.monthKey)
  );

  // Status donut slices (only non-zero)
  const statusSlices: AnalyticsStatusSlice[] = [
    {
      key: 'sold',
      name: 'Listed · Sold',
      value: soldCount,
      color: '#10b981', // emerald-500
    },
    {
      key: 'holding',
      name: 'Listed · Holding',
      value: holdingCount,
      color: '#6366f1', // indigo-500
    },
    {
      key: 'allotted',
      name: 'Allotted (Pre-List)',
      value: allottedPendingListingCount,
      color: '#14b8a6', // teal-500
    },
    {
      key: 'refunded',
      name: 'Not Allotted (Refunded)',
      value: refundedCount,
      color: '#f43f5e', // rose-500
    },
    {
      key: 'refundPending',
      name: 'Unblock Pending',
      value: refundPendingCount,
      color: '#fb923c', // orange-400
    },
    {
      key: 'mandateApproved',
      name: 'Mandate Approved',
      value: mandateApprovedCount,
      color: '#3b82f6', // blue-500
    },
    {
      key: 'mandatePending',
      name: 'Mandate Pending',
      value: mandatePendingCount,
      color: '#eab308', // yellow-500
    },
  ].filter((slice) => slice.value > 0);

  const activeAccounts = accountStats.filter((a) => a.totalApplied > 0);
  const decidedAccounts = activeAccounts.filter((a) => a.decided > 0);

  const bestAccountMostAllotted =
    activeAccounts.length > 0
      ? [...activeAccounts].sort(
          (a, b) =>
            b.allotted - a.allotted ||
            b.hitRatePercent - a.hitRatePercent ||
            b.totalApplied - a.totalApplied
        )[0]
      : null;

  const leastPool = decidedAccounts.length > 0 ? decidedAccounts : activeAccounts;
  const worstAccountLeastAllotted =
    leastPool.length > 0
      ? [...leastPool].sort(
          (a, b) =>
            a.allotted - b.allotted ||
            a.hitRatePercent - b.hitRatePercent ||
            b.decided - a.decided
        )[0]
      : null;

  const bestAccountHighestPnL =
    activeAccounts.some((a) => a.allotted > 0)
      ? [...activeAccounts]
          .filter((a) => a.allotted > 0)
          .sort((a, b) => b.netPnLRs - a.netPnLRs)[0]
      : null;

  const worstAccountLowestPnL =
    activeAccounts.length > 0
      ? [...activeAccounts].sort(
          (a, b) => a.netPnLRs - b.netPnLRs || b.rejected - a.rejected
        )[0]
      : null;

  const bestAccountHitRate =
    decidedAccounts.length > 0
      ? [...decidedAccounts].sort(
          (a, b) => b.hitRatePercent - a.hitRatePercent || b.allotted - a.allotted
        )[0]
      : null;

  const allottedIpos = ipoStats.filter((s) => s.allotted > 0);
  const bestIpo =
    allottedIpos.length > 0
      ? [...allottedIpos].sort((a, b) => b.netPnLRs - a.netPnLRs)[0]
      : null;
  const worstIpo =
    allottedIpos.length > 1
      ? [...allottedIpos].sort((a, b) => a.netPnLRs - b.netPnLRs)[0]
      : ipoStats.length > 0 && allottedIpos.length === 0
      ? [...ipoStats].sort((a, b) => b.rejected - a.rejected)[0]
      : null;

  const decidedCount = allottedCount + rejectedCount;
  const hitRatePercent = decidedCount > 0 ? (allottedCount / decidedCount) * 100 : 0;
  const netPnLRs = realizedPnLRs + unrealizedPnLRs;
  const overallRoiPercent =
    countedInvestedCapitalRs > 0 ? (netPnLRs / countedInvestedCapitalRs) * 100 : 0;
  const avgGainPerAllottedRs =
    allottedCount > 0 ? netPnLRs / allottedCount : 0;

  return {
    totalApplications: filteredApps.length,
    uniqueIposApplied: uniqueIpoIds.size,
    uniqueAccountsUsed: uniqueAccountIds.size,
    allottedCount,
    soldCount,
    holdingCount,
    allottedPendingListingCount,
    rejectedCount,
    refundPendingCount,
    refundedCount,
    awaitingCount,
    mandatePendingCount,
    mandateApprovedCount,
    decidedCount,
    hitRatePercent,
    totalLotsApplied,
    totalLotsAllotted,
    totalAppliedCapitalRs,
    totalAllottedCapitalRs,
    realizedPnLRs,
    unrealizedPnLRs,
    netPnLRs,
    grossProfitRs,
    grossLossRs,
    winningAllotmentsCount,
    losingAllotmentsCount,
    overallRoiPercent,
    avgGainPerAllottedRs,
    bestAccountMostAllotted,
    worstAccountLeastAllotted,
    bestAccountHighestPnL,
    worstAccountLowestPnL,
    bestAccountHitRate,
    bestIpo,
    worstIpo,
    accountStats,
    ipoStats,
    boardStats,
    categoryStats,
    upiStats,
    statusSlices,
    pnlTimeline,
    monthlySeries,
  };
}

export function exportAnalyticsLeaderboardToCsv(summary: AnalyticsSummary): string {
  const headers = [
    'Rank',
    'Account Holder',
    'Broker',
    'Applications',
    'Unique IPOs',
    'Allotted',
    'Not Allotted',
    'Awaiting',
    'Hit Rate (%)',
    'Lots Applied',
    'Lots Allotted',
    'Allotted Capital (Rs)',
    'Realized PnL (Rs)',
    'Unrealized / Est. PnL (Rs)',
    'Net PnL (Rs)',
    'ROI (%)',
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = summary.accountStats.map((a, idx) =>
    [
      idx + 1,
      a.nickname,
      a.broker,
      a.totalApplied,
      a.uniqueIposApplied,
      a.allotted,
      a.rejected,
      a.awaiting,
      a.hitRatePercent.toFixed(1),
      a.lotsApplied,
      a.lotsAllotted,
      Math.round(a.totalAllottedCapitalRs),
      Math.round(a.realizedPnLRs),
      Math.round(a.unrealizedPnLRs),
      Math.round(a.netPnLRs),
      a.roiPercent.toFixed(2),
    ].map(escapeCsv)
  );

  return [headers.map(escapeCsv).join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function normalizeIpoName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(
      /\b(ltd|limited|private|pvt|india|indian|ipo|sme|nse|bse|mainboard|upcoming|open|close|listed)\b/g,
      ' '
    )
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function daysBetweenIso(a: string, b: string): number {
  if (!a || !b || !/^\d{4}-\d{2}-\d{2}$/.test(a) || !/^\d{4}-\d{2}-\d{2}$/.test(b)) {
    return 0;
  }
  const t1 = new Date(`${a}T00:00:00Z`).getTime();
  const t2 = new Date(`${b}T00:00:00Z`).getTime();
  return Math.abs(Math.round((t1 - t2) / (1000 * 60 * 60 * 24)));
}

function isGenericRegistrar(registrar?: string): boolean {
  if (!registrar) return true;
  const r = registrar.trim().toLowerCase();
  return (
    r === '' ||
    r === '—' ||
    r === 'link intime / kfintech' ||
    r === 'bigshare / link intime'
  );
}

export function areIposDuplicate(a: IpoEvent, b: IpoEvent): boolean {
  if (a.id === b.id) return true;
  if (
    a.investorGainId &&
    b.investorGainId &&
    a.investorGainId > 0 &&
    a.investorGainId === b.investorGainId
  ) {
    return true;
  }

  const normA = normalizeIpoName(a.name);
  const normB = normalizeIpoName(b.name);
  if (normA.length >= 3 && normA === normB) {
    // Allow re-IPOs only if open dates are more than 90 days apart
    if (a.openDate && b.openDate && daysBetweenIso(a.openDate, b.openDate) > 90) {
      return false;
    }
    return true;
  }

  return false;
}

export function mergeDuplicateIpoRecords(primary: IpoEvent, secondary: IpoEvent): IpoEvent {
  // Prefer the record that carries live InvestorGain ID & canonical ig-* id
  const keepPrimaryAsBase =
    (primary.isLiveSynced && !secondary.isLiveSynced) ||
    (Boolean(primary.investorGainId) && !secondary.investorGainId) ||
    (primary.id.startsWith('ig-') && !secondary.id.startsWith('ig-'));

  const live = primary.isLiveSynced ? primary : secondary.isLiveSynced ? secondary : primary;
  const base = keepPrimaryAsBase ? primary : secondary;
  const other = keepPrimaryAsBase ? secondary : primary;

  const registrar = !isGenericRegistrar(base.registrar)
    ? base.registrar
    : !isGenericRegistrar(other.registrar)
    ? other.registrar
    : base.registrar || other.registrar;

  return {
    ...other,
    ...base,
    id: base.id,
    investorGainId: live.investorGainId || base.investorGainId || other.investorGainId,
    issuePrice: live.issuePrice || base.issuePrice || other.issuePrice,
    lotSize: live.lotSize || base.lotSize || other.lotSize,
    gmpRs: live.isLiveSynced ? live.gmpRs : base.gmpRs || other.gmpRs,
    gmpPercent: live.isLiveSynced ? live.gmpPercent : base.gmpPercent ?? other.gmpPercent,
    subscription:
      live.subscription && live.subscription !== '—'
        ? live.subscription
        : base.subscription || other.subscription,
    ipoSizeCr: live.ipoSizeCr || base.ipoSizeCr || other.ipoSizeCr,
    peRatio: live.peRatio || base.peRatio || other.peRatio,
    registrar,
    openDate: live.openDate || base.openDate || other.openDate,
    closeDate: live.closeDate || base.closeDate || other.closeDate,
    allotmentDate: live.allotmentDate || base.allotmentDate || other.allotmentDate,
    refundDate: live.refundDate || base.refundDate || other.refundDate,
    listingDate: live.listingDate || base.listingDate || other.listingDate,
    listingPriceRs: base.listingPriceRs || other.listingPriceRs,
    gmpUpdatedOn: live.gmpUpdatedOn || base.gmpUpdatedOn || other.gmpUpdatedOn,
    reportUrl: live.reportUrl || base.reportUrl || other.reportUrl,
    isLiveSynced: Boolean(base.isLiveSynced || other.isLiveSynced),
  };
}

export function deduplicateIposWithRemap(rawIpos: IpoEvent[]): {
  ipos: IpoEvent[];
  idRemap: Record<string, string>;
  removedCount: number;
} {
  const unique: IpoEvent[] = [];
  const idRemap: Record<string, string> = {};
  let removedCount = 0;

  for (const candidate of rawIpos) {
    if (!candidate || !candidate.name?.trim()) continue;
    const matchIdx = unique.findIndex((existing) => areIposDuplicate(existing, candidate));
    if (matchIdx === -1) {
      unique.push(candidate);
    } else {
      removedCount += 1;
      const existing = unique[matchIdx];
      const merged = mergeDuplicateIpoRecords(existing, candidate);
      if (existing.id !== merged.id) {
        idRemap[existing.id] = merged.id;
      }
      if (candidate.id !== merged.id) {
        idRemap[candidate.id] = merged.id;
      }
      unique[matchIdx] = merged;
    }
  }

  return { ipos: unique, idRemap, removedCount };
}

export function remapApplicationsIpoIds(
  apps: IpoApplication[],
  idRemap: Record<string, string>
): IpoApplication[] {
  const entries = Object.keys(idRemap);
  if (entries.length === 0) return apps;

  const seenByIpoAccount = new Set<string>();
  const result: IpoApplication[] = [];

  for (const app of apps) {
    let targetIpoId = app.ipoId;
    const visited = new Set<string>();
    while (idRemap[targetIpoId] && !visited.has(targetIpoId)) {
      visited.add(targetIpoId);
      targetIpoId = idRemap[targetIpoId];
    }

    const dedupeKey = `${targetIpoId}::${app.accountId}`;
    if (seenByIpoAccount.has(dedupeKey)) {
      continue;
    }
    seenByIpoAccount.add(dedupeKey);
    result.push(targetIpoId === app.ipoId ? app : { ...app, ipoId: targetIpoId });
  }

  return result;
}

