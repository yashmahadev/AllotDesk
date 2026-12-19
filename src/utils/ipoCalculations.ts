import {
  AccountPerformanceSummary,
  AccountProfile,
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
