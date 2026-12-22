import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  Search,
  SlidersHorizontal,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  AccountProfile,
  ApplicationStatus,
  IpoApplication,
  IpoEvent,
  MilestoneType,
  TimelineMilestoneItem,
} from '../types/ipo';
import {
  buildDateWiseTimeline,
  computeApplicationPnL,
  formatIndianDate,
  formatInr,
  formatShortDateWithWeekday,
  getApplicationAppliedAmountRs,
  getApplicationCurrentlyBlockedRs,
  getLotAmountRs,
  getRelativeDateLabel,
  getStatusLabel,
} from '../utils/ipoCalculations';
import { IpoPhaseStepper } from './IpoPhaseStepper';

interface TimelineViewProps {
  ipos: IpoEvent[];
  accounts: AccountProfile[];
  applications: IpoApplication[];
  referenceDateIso: string;
  onOpenBatchApply: (ipo: IpoEvent) => void;
  onUpdateApplicationStatus: (
    appId: string,
    status: ApplicationStatus,
    extra?: { lotsAllotted?: number; exitPriceRs?: number }
  ) => void;
  onBulkApproveMandatesForIpo: (ipoId: string) => void;
  onOpenAddIpo: () => void;
}

type TimelineFilterMode =
  | 'ALL'
  | 'TODAY_AND_UPCOMING'
  | 'OPEN_CLOSE'
  | 'ALLOTMENT_REFUND'
  | 'LISTING';

export const TimelineView: React.FC<TimelineViewProps> = ({
  ipos,
  accounts,
  applications,
  referenceDateIso,
  onOpenBatchApply,
  onUpdateApplicationStatus,
  onBulkApproveMandatesForIpo,
  onOpenAddIpo,
}) => {
  const [filterMode, setFilterMode] = useState<TimelineFilterMode>('TODAY_AND_UPCOMING');
  const [onlyMyAppliedIpos, setOnlyMyAppliedIpos] = useState<boolean>(false);
  const [selectedDateFilter, setSelectedDateFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const allTimelineItems = useMemo(
    () => buildDateWiseTimeline(ipos, applications, referenceDateIso),
    [ipos, applications, referenceDateIso]
  );

  // Action Radar: items specifically happening on referenceDateIso (Today) or requiring urgent user action
  const todayActionRadar = useMemo(() => {
    const closingToday = ipos.filter((i) => i.closeDate === referenceDateIso);
    const allotmentToday = ipos.filter((i) => i.allotmentDate === referenceDateIso);
    const refundToday = ipos.filter((i) => i.refundDate === referenceDateIso);
    const listingToday = ipos.filter((i) => i.listingDate === referenceDateIso);

    const pendingMandateApps = applications.filter((a) => a.status === 'MANDATE_PENDING');
    const awaitingAllotmentMarkApps = applications.filter((a) => {
      const ipo = ipos.find((i) => i.id === a.ipoId);
      if (!ipo) return false;
      return (
        ipo.allotmentDate <= referenceDateIso &&
        (a.status === 'MANDATE_APPROVED' || a.status === 'MANDATE_PENDING')
      );
    });

    return {
      closingToday,
      allotmentToday,
      refundToday,
      listingToday,
      pendingMandateApps,
      awaitingAllotmentMarkApps,
    };
  }, [ipos, applications, referenceDateIso]);

  // Distinct dates strip around reference date for 1-click date jumping
  const distinctDates = useMemo(() => {
    const set = new Set<string>();
    for (const item of allTimelineItems) {
      set.add(item.date);
    }
    return Array.from(set).sort();
  }, [allTimelineItems]);

  const filteredItems = useMemo(() => {
    return allTimelineItems.filter((item) => {
      if (onlyMyAppliedIpos && item.applications.length === 0) {
        return false;
      }

      if (selectedDateFilter && item.date !== selectedDateFilter) {
        return false;
      }

      if (!selectedDateFilter) {
        if (filterMode === 'TODAY_AND_UPCOMING' && item.date < referenceDateIso) {
          return false;
        }
        if (
          filterMode === 'OPEN_CLOSE' &&
          item.milestoneType !== 'OPEN' &&
          item.milestoneType !== 'CLOSE'
        ) {
          return false;
        }
        if (
          filterMode === 'ALLOTMENT_REFUND' &&
          item.milestoneType !== 'ALLOTMENT' &&
          item.milestoneType !== 'REFUND'
        ) {
          return false;
        }
        if (filterMode === 'LISTING' && item.milestoneType !== 'LISTING') {
          return false;
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesIpo =
          item.ipo.name.toLowerCase().includes(q) ||
          item.ipo.symbol.toLowerCase().includes(q);
        const matchesAccount = item.applications.some((app) => {
          const acc = accountMap.get(app.accountId);
          return (
            acc?.nickname.toLowerCase().includes(q) ||
            app.upiIdUsed.toLowerCase().includes(q)
          );
        });
        if (!matchesIpo && !matchesAccount) return false;
      }

      return true;
    });
  }, [
    allTimelineItems,
    onlyMyAppliedIpos,
    selectedDateFilter,
    filterMode,
    referenceDateIso,
    searchQuery,
    accountMap,
  ]);

  // Group filtered items by date (YYYY-MM-DD)
  const groupedByDate = useMemo(() => {
    const map = new Map<string, TimelineMilestoneItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.date) || [];
      list.push(item);
      map.set(item.date, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredItems]);

  const getMilestoneDescriptor = (type: MilestoneType) => {
    switch (type) {
      case 'OPEN':
        return {
          title: 'IPO Subscription Opens',
          actionHint: 'Select accounts & submit UPI applications',
          toneClass: 'text-emerald-700 dark:text-emerald-400',
        };
      case 'CLOSE':
        return {
          title: 'IPO Subscription Closes (5:00 PM Cutoff)',
          actionHint: 'Final day to apply & approve pending UPI mandates',
          toneClass: 'text-amber-700 dark:text-amber-400',
        };
      case 'ALLOTMENT':
        return {
          title: 'Basis of Allotment Out',
          actionHint: 'Mark each applied account as Allotted or Not Allotted',
          toneClass: 'text-blue-700 dark:text-blue-400',
        };
      case 'REFUND':
        return {
          title: 'ASBA / UPI Mandate Revocation & Refund',
          actionHint: 'Verify unblocked bank funds for non-allotted accounts',
          toneClass: 'text-slate-700 dark:text-slate-300',
        };
      case 'LISTING':
        return {
          title: 'Stock Exchange Listing Day (NSE / BSE)',
          actionHint: 'Enter listing or selling price to calculate account P&L',
          toneClass: 'text-indigo-700 dark:text-indigo-400',
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Today's Action Radar Strip */}
      <section
        aria-label="Daily IPO Action Radar"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Daily Action Checklist · {formatIndianDate(referenceDateIso)}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Grouped by event date — each IPO appears on its Open, Close, Allotment, Refund &amp; Listing dates. For a single clean list, use IPO List.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
            <span>Closing Today: {todayActionRadar.closingToday.length}</span>
            <span aria-hidden="true">·</span>
            <span>Allotment: {todayActionRadar.allotmentToday.length}</span>
            <span aria-hidden="true">·</span>
            <span>Pending Mandates: {todayActionRadar.pendingMandateApps.length}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
          {/* Card 1: Pending UPI Mandates */}
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                  1. UPI Mandates Awaiting Approval
                </span>
                <span className="font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-slate-100">
                  {todayActionRadar.pendingMandateApps.length} pending
                </span>
              </div>
              {todayActionRadar.pendingMandateApps.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                  All submitted applications have approved UPI mandates.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-1.5">
                  {todayActionRadar.pendingMandateApps.slice(0, 4).map((app) => {
                    const ipo = ipos.find((i) => i.id === app.ipoId);
                    const acc = accountMap.get(app.accountId);
                    if (!ipo) return null;
                    return (
                      <li
                        key={app.id}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {acc?.nickname}
                          </span>
                          <span className="text-slate-400 mx-1">·</span>
                          <span className="text-slate-600 dark:text-slate-400 truncate">
                            {ipo.symbol}
                          </span>
                          <div className="font-mono text-[11px] text-slate-500 truncate">
                            UPI: {app.upiIdUsed}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateApplicationStatus(app.id, 'MANDATE_APPROVED')
                          }
                          className="px-2.5 py-1 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-100/80 dark:bg-emerald-950/80 hover:bg-emerald-200 dark:hover:bg-emerald-900 rounded transition-colors whitespace-nowrap shrink-0"
                        >
                          Mark Approved
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Card 2: Allotments to Check Today */}
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                  2. Allotments Ready to Record
                </span>
                <span className="font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-slate-100">
                  {todayActionRadar.awaitingAllotmentMarkApps.length} accounts
                </span>
              </div>
              {todayActionRadar.awaitingAllotmentMarkApps.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                  All past-allotment applications have their results logged.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-1.5">
                  {todayActionRadar.awaitingAllotmentMarkApps.slice(0, 4).map((app) => {
                    const ipo = ipos.find((i) => i.id === app.ipoId);
                    const acc = accountMap.get(app.accountId);
                    if (!ipo) return null;
                    return (
                      <li
                        key={app.id}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {acc?.nickname}
                          </span>
                          <span className="text-slate-400 mx-1">·</span>
                          <span className="text-slate-600 dark:text-slate-400">
                            {ipo.symbol}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateApplicationStatus(app.id, 'ALLOTTED', {
                                lotsAllotted: app.lotsApplied,
                              })
                            }
                            className="px-2 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-100/80 dark:bg-emerald-950/80 hover:bg-emerald-200 rounded transition-colors whitespace-nowrap"
                          >
                            Allotted
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateApplicationStatus(
                                app.id,
                                'NOT_ALLOTTED_REFUND_PENDING',
                                { lotsAllotted: 0 }
                              )
                            }
                            className="px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 rounded transition-colors whitespace-nowrap"
                          >
                            No
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Card 3: Closing & Opening Today */}
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  3. Open / Closing Window Today
                </span>
                <span className="font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-slate-100">
                  {
                    ipos.filter(
                      (i) =>
                        i.openDate <= referenceDateIso &&
                        i.closeDate >= referenceDateIso
                    ).length
                  }{' '}
                  active IPOs
                </span>
              </div>
              <ul className="mt-2.5 space-y-2">
                {ipos
                  .filter(
                    (i) =>
                      i.openDate <= referenceDateIso &&
                      i.closeDate >= referenceDateIso
                  )
                  .slice(0, 3)
                  .map((ipo) => {
                    const appliedCount = applications.filter(
                      (a) => a.ipoId === ipo.id
                    ).length;
                    const isClosingToday = ipo.closeDate === referenceDateIso;
                    return (
                      <li
                        key={ipo.id}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {ipo.name}
                          </span>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {isClosingToday ? 'Closes Today 5 PM' : `Closes ${formatShortDateWithWeekday(ipo.closeDate)}`} · {appliedCount}/{accounts.length} accts applied
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenBatchApply(ipo)}
                          className="px-2.5 py-1 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/70 hover:bg-blue-100 dark:hover:bg-blue-900 rounded transition-colors whitespace-nowrap shrink-0"
                        >
                          Apply / Edit
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Date-Wise Filter Bar & Quick Date Strip */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 space-y-3.5 sm:space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Segmented Phase Filters (Swipeable on mobile) */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg overflow-x-auto no-scrollbar sm:flex-wrap">
            {[
              { id: 'TODAY_AND_UPCOMING', label: 'Today & Upcoming' },
              { id: 'ALL', label: 'All Dates' },
              { id: 'OPEN_CLOSE', label: 'Open & Close' },
              { id: 'ALLOTMENT_REFUND', label: 'Allotment & Refund' },
              { id: 'LISTING', label: 'Listing' },
            ].map((tab) => {
              const active = !selectedDateFilter && filterMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSelectedDateFilter(null);
                    setFilterMode(tab.id as TimelineFilterMode);
                  }}
                  className={`min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
            {/* Toggle only my applied IPOs */}
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none min-h-[36px] sm:min-h-0">
              <input
                type="checkbox"
                checked={onlyMyAppliedIpos}
                onChange={(e) => setOnlyMyAppliedIpos(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Only Applied IPOs</span>
            </label>

            {/* Search Input */}
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search IPO, account, or UPI ID..."
                className="w-full min-h-[40px] sm:min-h-0 pl-8 pr-3 py-1.5 text-sm sm:text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Horizontal Date Strip for 1-click datewise filtering */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Jump to Specific Date (Date-Wise Calendar Strip):
            </span>
            {selectedDateFilter && (
              <button
                type="button"
                onClick={() => setSelectedDateFilter(null)}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Clear date filter ({formatIndianDate(selectedDateFilter)})
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar snap-x pb-1">
            {distinctDates.map((d) => {
              const isToday = d === referenceDateIso;
              const isSelected = selectedDateFilter === d;
              const eventsCount = allTimelineItems.filter((i) => i.date === d).length;

              return (
                <button
                  key={d}
                  type="button"
                  onClick={() =>
                    setSelectedDateFilter(isSelected ? null : d)
                  }
                  className={`px-3 py-1.5 rounded-lg border text-left transition-colors shrink-0 ${
                    isSelected
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : isToday
                      ? 'bg-blue-50/80 dark:bg-blue-950/50 border-blue-400 dark:border-blue-500 text-blue-900 dark:text-blue-200'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <span className="font-semibold">
                      {formatShortDateWithWeekday(d)}
                    </span>
                    <span
                      className={
                        isSelected
                          ? 'text-blue-100'
                          : 'text-slate-400 dark:text-slate-500'
                      }
                    >
                      ({eventsCount})
                    </span>
                  </div>
                  <div
                    className={`text-[10px] ${
                      isSelected
                        ? 'text-blue-100 font-medium'
                        : isToday
                        ? 'text-blue-700 dark:text-blue-300 font-semibold'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {getRelativeDateLabel(d, referenceDateIso)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Chronological Date-Wise Timeline Stream */}
      {groupedByDate.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <Calendar className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No IPO milestones match your current date filter
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Switch to &ldquo;All Dates (Full History)&rdquo; or add a new Indian IPO to track its Open, Close, Allotment, Refund, and Listing dates.
          </p>
          <div className="mt-4 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedDateFilter(null);
                setFilterMode('ALL');
                setOnlyMyAppliedIpos(false);
                setSearchQuery('');
              }}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              Show All Dates
            </button>
            <button
              type="button"
              onClick={onOpenAddIpo}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
            >
              + Add IPO
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByDate.map(([dateIso, dateItems]) => {
            const isToday = dateIso === referenceDateIso;
            const relLabel = getRelativeDateLabel(dateIso, referenceDateIso);

            return (
              <div
                key={dateIso}
                className={`rounded-xl border transition-colors ${
                  isToday
                    ? 'border-blue-500/80 dark:border-blue-500/70 bg-white dark:bg-slate-900 shadow-xs'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                }`}
              >
                {/* Date Header Bar */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b ${
                    isToday
                      ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-200 dark:border-blue-900/60'
                      : 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800'
                  } rounded-t-xl`}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-slate-100">
                      {formatIndianDate(dateIso)}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span
                      className={`text-xs font-semibold ${
                        isToday
                          ? 'text-blue-700 dark:text-blue-300'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {formatShortDateWithWeekday(dateIso)} ({relLabel})
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {dateItems.length}{' '}
                    {dateItems.length === 1 ? 'phase event' : 'phase events'} scheduled
                  </div>
                </div>

                {/* Milestones occurring on this date */}
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {dateItems.map((item) => {
                    const descriptor = getMilestoneDescriptor(item.milestoneType);
                    const lotAmount = getLotAmountRs(item.ipo);
                    const totalBlockedOnIpo = item.applications.reduce(
                      (sum, a) =>
                        sum + getApplicationCurrentlyBlockedRs(a, item.ipo),
                      0
                    );
                    const pendingMandatesOnIpo = item.applications.filter(
                      (a) => a.status === 'MANDATE_PENDING'
                    ).length;

                    return (
                      <div key={item.id} className="p-5 space-y-4">
                        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                          <div className="space-y-1">
                            {/* Unboxed Kicker Metadata */}
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className={`font-semibold ${descriptor.toneClass}`}>
                                {descriptor.title}
                              </span>
                              <span className="text-slate-400" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-slate-600 dark:text-slate-400 font-medium">
                                {item.ipo.board} IPO
                              </span>
                              <span className="text-slate-400" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-slate-500 dark:text-slate-400">
                                Registrar: {item.ipo.registrar}
                              </span>
                            </div>

                            {/* IPO Title & Pricing Metadata */}
                            <div className="flex flex-wrap items-baseline gap-3">
                              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                                {item.ipo.name}
                              </h3>
                              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                                ({item.ipo.symbol})
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                              <span>Issue Price: ₹{item.ipo.issuePrice}/sh</span>
                              <span aria-hidden="true">·</span>
                              <span>
                                1 Lot: {item.ipo.lotSize} sh ({formatInr(lotAmount)})
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                Live GMP: +₹{item.ipo.gmpRs}/sh (Est. ₹
                                {Number((item.ipo.issuePrice + item.ipo.gmpRs).toFixed(2))}{' '}
                                ·{' '}
                                {item.ipo.gmpPercent !== undefined
                                  ? `${item.ipo.gmpPercent}%`
                                  : `${Math.round(
                                      (item.ipo.gmpRs / item.ipo.issuePrice) * 100
                                    )}%`}
                                )
                              </span>
                              {item.ipo.subscription &&
                                item.ipo.subscription !== '—' &&
                                item.ipo.subscription !== '-' && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-blue-700 dark:text-blue-300 font-medium">
                                      Sub: {item.ipo.subscription}
                                    </span>
                                  </>
                                )}
                              {item.ipo.ipoSizeCr && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Size: {item.ipo.ipoSizeCr}</span>
                                </>
                              )}
                              {item.ipo.gmpUpdatedOn && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-slate-500">
                                    GMP Updated: {item.ipo.gmpUpdatedOn}
                                  </span>
                                </>
                              )}
                              {totalBlockedOnIpo > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-slate-900 dark:text-slate-200">
                                    Blocked: {formatInr(totalBlockedOnIpo)}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Primary Actions for this IPO Milestone */}
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {pendingMandatesOnIpo > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  onBulkApproveMandatesForIpo(item.ipo.id)
                                }
                                className="px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-100/80 dark:bg-emerald-950/70 hover:bg-emerald-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                              >
                                Approve All {pendingMandatesOnIpo} Pending Mandates
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenBatchApply(item.ipo)}
                              className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                            >
                              {item.applications.length > 0
                                ? `Manage Accounts (${item.applications.length}/${accounts.length} Applied)`
                                : '+ Apply from Accounts'}
                            </button>
                          </div>
                        </div>

                        {/* 5-Stage Lifecycle Stepper */}
                        <IpoPhaseStepper
                          ipo={item.ipo}
                          referenceDateIso={referenceDateIso}
                          highlightedMilestone={item.milestoneType}
                        />

                        {/* Account-wise Application Rows for this IPO */}
                        {item.applications.length === 0 ? (
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 sm:px-4 py-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
                            <span>
                              No accounts logged for {item.ipo.name} yet. Tap{' '}
                              <strong className="text-slate-700 dark:text-slate-300">
                                + Apply from Accounts
                              </strong>{' '}
                              to select your accounts &amp; UPI IDs.
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenBatchApply(item.ipo)}
                              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto"
                            >
                              Quick Batch Apply →
                            </button>
                          </div>
                        ) : (
                          <>
                            {/* Mobile Card List */}
                            <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                              {item.applications.map((app) => {
                                const acc = accountMap.get(app.accountId);
                                const appliedRs = getApplicationAppliedAmountRs(
                                  app,
                                  item.ipo
                                );
                                const blockedRs =
                                  getApplicationCurrentlyBlockedRs(
                                    app,
                                    item.ipo
                                  );
                                const pnl = computeApplicationPnL(
                                  app,
                                  item.ipo
                                );
                                return (
                                  <div
                                    key={app.id}
                                    className="p-3 bg-white dark:bg-slate-900 space-y-2.5 text-xs"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                          {acc?.nickname || 'Unknown Account'}
                                        </div>
                                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                          {app.upiIdUsed} · {app.category} ·{' '}
                                          {app.lotsApplied}L
                                        </div>
                                      </div>
                                      <div className="text-right font-mono tabular-nums shrink-0">
                                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                                          {formatInr(appliedRs)}
                                        </div>
                                        {blockedRs > 0 ? (
                                          <div className="text-[11px] text-amber-700 dark:text-amber-400">
                                            Blocked: {formatInr(blockedRs)}
                                          </div>
                                        ) : (
                                          <div className="text-[11px] text-slate-400">
                                            Unblocked
                                          </div>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                      <span
                                        className={`font-medium ${
                                          app.status === 'ALLOTTED' ||
                                          app.status === 'LISTED_SOLD' ||
                                          app.status === 'LISTED_HOLDING'
                                            ? 'text-emerald-700 dark:text-emerald-400'
                                            : app.status === 'MANDATE_PENDING'
                                            ? 'text-amber-700 dark:text-amber-400'
                                            : app.status ===
                                              'NOT_ALLOTTED_REFUND_PENDING'
                                            ? 'text-rose-700 dark:text-rose-400'
                                            : 'text-slate-700 dark:text-slate-300'
                                        }`}
                                      >
                                        {getStatusLabel(app.status)}
                                      </span>
                                      {pnl.isAllotted && (
                                        <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                                          P&amp;L:{' '}
                                          {formatInr(pnl.netGainRs, true)} (
                                          {pnl.roiPercent >= 0 ? '+' : ''}
                                          {pnl.roiPercent.toFixed(1)}%)
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                      {app.status === 'MANDATE_PENDING' && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onUpdateApplicationStatus(
                                              app.id,
                                              'MANDATE_APPROVED'
                                            )
                                          }
                                          className="flex-1 min-h-[38px] px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-100/80 dark:bg-emerald-950/80 rounded-lg"
                                        >
                                          Approve Mandate
                                        </button>
                                      )}
                                      {(app.status === 'MANDATE_APPROVED' ||
                                        item.milestoneType === 'ALLOTMENT') &&
                                        app.status !== 'ALLOTTED' &&
                                        app.status !== 'LISTED_SOLD' &&
                                        app.status !== 'LISTED_HOLDING' && (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                onUpdateApplicationStatus(
                                                  app.id,
                                                  'ALLOTTED',
                                                  {
                                                    lotsAllotted:
                                                      app.lotsApplied,
                                                  }
                                                )
                                              }
                                              className="flex-1 min-h-[38px] px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-100/80 dark:bg-emerald-950/80 rounded-lg"
                                            >
                                              Allotted
                                            </button>
                                            {app.status !==
                                              'NOT_ALLOTTED_REFUND_PENDING' &&
                                              app.status !== 'REFUNDED' && (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    onUpdateApplicationStatus(
                                                      app.id,
                                                      'NOT_ALLOTTED_REFUND_PENDING',
                                                      { lotsAllotted: 0 }
                                                    )
                                                  }
                                                  className="flex-1 min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg"
                                                >
                                                  Not Allotted
                                                </button>
                                              )}
                                          </>
                                        )}
                                      {app.status ===
                                        'NOT_ALLOTTED_REFUND_PENDING' && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onUpdateApplicationStatus(
                                              app.id,
                                              'REFUNDED'
                                            )
                                          }
                                          className="flex-1 min-h-[38px] px-3 py-1.5 text-xs font-medium text-blue-800 dark:text-blue-200 bg-blue-100/80 dark:bg-blue-950/80 rounded-lg"
                                        >
                                          Confirm Unblocked
                                        </button>
                                      )}
                                      <select
                                        aria-label="Change status"
                                        value={app.status}
                                        onChange={(e) =>
                                          onUpdateApplicationStatus(
                                            app.id,
                                            e.target.value as ApplicationStatus
                                          )
                                        }
                                        className="w-full min-h-[38px] px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300"
                                      >
                                        <option value="MANDATE_PENDING">
                                          Mandate Pending
                                        </option>
                                        <option value="MANDATE_APPROVED">
                                          Mandate Approved
                                        </option>
                                        <option value="ALLOTTED">
                                          Allotted
                                        </option>
                                        <option value="NOT_ALLOTTED_REFUND_PENDING">
                                          Not Allotted (Blocked)
                                        </option>
                                        <option value="REFUNDED">
                                          Not Allotted (Refunded)
                                        </option>
                                        <option value="LISTED_HOLDING">
                                          Listed · Holding
                                        </option>
                                        <option value="LISTED_SOLD">
                                          Listed · Sold
                                        </option>
                                      </select>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Desktop Table */}
                            <div className="hidden md:block overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                              <table className="w-full text-left border-collapse">
                                <thead>
                                  <tr className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    <th className="py-2 px-3">Account Nickname</th>
                                    <th className="py-2 px-3">UPI ID Used</th>
                                  <th className="py-2 px-3">Category &amp; Lots</th>
                                  <th className="py-2 px-3 text-right">
                                    Applied / Blocked ₹
                                  </th>
                                  <th className="py-2 px-3">Current Status</th>
                                  <th className="py-2 px-3 text-right">
                                    Quick Date-Wise Action
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                                {item.applications.map((app) => {
                                  const acc = accountMap.get(app.accountId);
                                  const appliedRs = getApplicationAppliedAmountRs(
                                    app,
                                    item.ipo
                                  );
                                  const blockedRs =
                                    getApplicationCurrentlyBlockedRs(app, item.ipo);
                                  const pnl = computeApplicationPnL(app, item.ipo);

                                  return (
                                    <tr
                                      key={app.id}
                                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                                    >
                                      <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                        {acc?.nickname || 'Unknown Account'}
                                      </td>
                                      <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                        {app.upiIdUsed}
                                      </td>
                                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap">
                                        {app.category} · {app.lotsApplied}{' '}
                                        {app.lotsApplied === 1 ? 'lot' : 'lots'}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                        <span className="text-slate-900 dark:text-slate-100 font-medium">
                                          {formatInr(appliedRs)}
                                        </span>
                                        {blockedRs > 0 ? (
                                          <span className="block text-[11px] text-amber-700 dark:text-amber-400">
                                            Blocked: {formatInr(blockedRs)}
                                          </span>
                                        ) : (
                                          <span className="block text-[11px] text-slate-400">
                                            Unblocked
                                          </span>
                                        )}
                                      </td>
                                      <td className="py-2.5 px-3 whitespace-nowrap">
                                        <span
                                          className={`font-medium ${
                                            app.status === 'ALLOTTED' ||
                                            app.status === 'LISTED_SOLD' ||
                                            app.status === 'LISTED_HOLDING'
                                              ? 'text-emerald-700 dark:text-emerald-400'
                                              : app.status === 'MANDATE_PENDING'
                                              ? 'text-amber-700 dark:text-amber-400'
                                              : app.status ===
                                                'NOT_ALLOTTED_REFUND_PENDING'
                                              ? 'text-rose-700 dark:text-rose-400'
                                              : 'text-slate-700 dark:text-slate-300'
                                          }`}
                                        >
                                          {getStatusLabel(app.status)}
                                        </span>
                                        {pnl.isAllotted && (
                                          <span className="block font-mono tabular-nums text-[11px] text-emerald-700 dark:text-emerald-400">
                                            P&amp;L: {formatInr(pnl.netGainRs, true)} (
                                            {pnl.roiPercent >= 0 ? '+' : ''}
                                            {pnl.roiPercent.toFixed(1)}%)
                                          </span>
                                        )}
                                      </td>
                                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                        <div className="inline-flex items-center justify-end gap-1.5">
                                          {app.status === 'MANDATE_PENDING' && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                onUpdateApplicationStatus(
                                                  app.id,
                                                  'MANDATE_APPROVED'
                                                )
                                              }
                                              className="px-2.5 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-100/80 dark:bg-emerald-950/80 hover:bg-emerald-200 rounded transition-colors"
                                            >
                                              Approve Mandate
                                            </button>
                                          )}

                                          {(app.status === 'MANDATE_APPROVED' ||
                                            item.milestoneType === 'ALLOTMENT') &&
                                            app.status !== 'ALLOTTED' &&
                                            app.status !== 'LISTED_SOLD' &&
                                            app.status !== 'LISTED_HOLDING' && (
                                              <>
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    onUpdateApplicationStatus(
                                                      app.id,
                                                      'ALLOTTED',
                                                      {
                                                        lotsAllotted:
                                                          app.lotsApplied,
                                                      }
                                                    )
                                                  }
                                                  className="px-2.5 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-100/80 dark:bg-emerald-950/80 hover:bg-emerald-200 rounded transition-colors"
                                                >
                                                  Mark Allotted
                                                </button>
                                                {app.status !==
                                                  'NOT_ALLOTTED_REFUND_PENDING' &&
                                                  app.status !== 'REFUNDED' && (
                                                    <button
                                                      type="button"
                                                      onClick={() =>
                                                        onUpdateApplicationStatus(
                                                          app.id,
                                                          'NOT_ALLOTTED_REFUND_PENDING',
                                                          { lotsAllotted: 0 }
                                                        )
                                                      }
                                                      className="px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded transition-colors"
                                                    >
                                                      Not Allotted
                                                    </button>
                                                  )}
                                              </>
                                            )}

                                          {app.status ===
                                            'NOT_ALLOTTED_REFUND_PENDING' && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                onUpdateApplicationStatus(
                                                  app.id,
                                                  'REFUNDED'
                                                )
                                              }
                                              className="px-2.5 py-1 text-[11px] font-medium text-blue-800 dark:text-blue-200 bg-blue-100/80 dark:bg-blue-950/80 hover:bg-blue-200 rounded transition-colors"
                                            >
                                              Confirm UPI Unblocked
                                            </button>
                                          )}

                                          {app.status === 'ALLOTTED' && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                onUpdateApplicationStatus(
                                                  app.id,
                                                  'LISTED_SOLD',
                                                  {
                                                    exitPriceRs:
                                                      item.ipo.listingPriceRs ||
                                                      item.ipo.issuePrice +
                                                        item.ipo.gmpRs,
                                                  }
                                                )
                                              }
                                              className="px-2.5 py-1 text-[11px] font-medium text-indigo-800 dark:text-indigo-200 bg-indigo-100/80 dark:bg-indigo-950/80 hover:bg-indigo-200 rounded transition-colors"
                                            >
                                              Book Listing Exit
                                            </button>
                                          )}

                                          {/* Status dropdown fallback for full flexibility */}
                                          <select
                                            aria-label="Change status"
                                            value={app.status}
                                            onChange={(e) =>
                                              onUpdateApplicationStatus(
                                                app.id,
                                                e.target.value as ApplicationStatus
                                              )
                                            }
                                            className="px-2 py-1 text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                          >
                                            <option value="MANDATE_PENDING">
                                              Mandate Pending
                                            </option>
                                            <option value="MANDATE_APPROVED">
                                              Mandate Approved
                                            </option>
                                            <option value="ALLOTTED">
                                              Allotted
                                            </option>
                                            <option value="NOT_ALLOTTED_REFUND_PENDING">
                                              Not Allotted (Blocked)
                                            </option>
                                            <option value="REFUNDED">
                                              Not Allotted (Refunded)
                                            </option>
                                            <option value="LISTED_HOLDING">
                                              Listed · Holding
                                            </option>
                                            <option value="LISTED_SOLD">
                                              Listed · Sold
                                            </option>
                                          </select>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
