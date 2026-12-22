import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Edit3,
  ExternalLink,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  AccountProfile,
  ApplicationStatus,
  IpoApplication,
  IpoBoardType,
  IpoComputedPhase,
  IpoEvent,
} from '../types/ipo';
import {
  computeApplicationPnL,
  computeIpoPhase,
  deduplicateIposWithRemap,
  formatInr,
  getApplicationCurrentlyBlockedRs,
  getLotAmountRs,
  getStatusLabel,
} from '../utils/ipoCalculations';
import { IpoPhaseStepper } from './IpoPhaseStepper';

interface IpoBoardViewProps {
  ipos: IpoEvent[];
  accounts: AccountProfile[];
  applications: IpoApplication[];
  referenceDateIso: string;
  onOpenBatchApply: (ipo: IpoEvent) => void;
  onOpenAddIpo: () => void;
  onOpenEditIpo: (ipo: IpoEvent) => void;
  onDeleteIpo: (ipoId: string) => void;
  onUpdateApplicationStatus: (
    appId: string,
    status: ApplicationStatus,
    extra?: { lotsAllotted?: number; exitPriceRs?: number }
  ) => void;
  onSyncListingPriceForIpo: (ipoId: string, listingPriceRs: number) => void;
}

type PhaseFilter = 'ALL' | 'OPEN' | 'UPCOMING' | 'ALLOTMENT' | 'LISTED';
type SortOption = 'SMART' | 'NEWEST' | 'GMP_HIGH' | 'NAME_ASC';

function formatShortDayMonth(isoDate: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

function getSimpleStatusLabel(
  phase: IpoComputedPhase,
  ipo: IpoEvent,
  referenceDateIso: string
): { label: string; className: string } {
  switch (phase) {
    case 'OPEN':
      return {
        label: ipo.closeDate === referenceDateIso ? 'Closes Today' : 'Open',
        className: 'text-emerald-700 dark:text-emerald-400',
      };
    case 'UPCOMING':
      return {
        label: 'Upcoming',
        className: 'text-blue-700 dark:text-blue-400',
      };
    case 'CLOSED_AWAITING_ALLOTMENT':
      return {
        label: 'Allotment Soon',
        className: 'text-amber-700 dark:text-amber-400',
      };
    case 'ALLOTMENT_OUT':
      return {
        label:
          ipo.allotmentDate === referenceDateIso ? 'Allotment Today' : 'Allotment Out',
        className: 'text-amber-700 dark:text-amber-400',
      };
    case 'LISTED':
      return {
        label: ipo.listingDate === referenceDateIso ? 'Listing Today' : 'Listed',
        className: 'text-slate-500 dark:text-slate-400',
      };
  }
}

export const IpoBoardView: React.FC<IpoBoardViewProps> = ({
  ipos,
  accounts,
  applications,
  referenceDateIso,
  onOpenBatchApply,
  onOpenAddIpo,
  onOpenEditIpo,
  onDeleteIpo,
  onUpdateApplicationStatus,
  onSyncListingPriceForIpo,
}) => {
  const [phaseFilter, setPhaseFilter] = useState<PhaseFilter>('ALL');
  const [boardFilter, setBoardFilter] = useState<'ALL' | IpoBoardType>('ALL');
  const [onlyApplied, setOnlyApplied] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<SortOption>('SMART');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [listingPriceInputs, setListingPriceInputs] = useState<Record<string, string>>({});

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  // Guarantee zero duplicate IPOs ever render in the list
  const { ipos: uniqueIpos } = useMemo(() => deduplicateIposWithRemap(ipos), [ipos]);

  const enrichedIpos = useMemo(() => {
    const appsByIpo = new Map<string, IpoApplication[]>();
    for (const app of applications) {
      const list = appsByIpo.get(app.ipoId) || [];
      list.push(app);
      appsByIpo.set(app.ipoId, list);
    }

    return uniqueIpos.map((ipo) => {
      const phase = computeIpoPhase(ipo, referenceDateIso);
      const ipoApps = appsByIpo.get(ipo.id) || [];
      const gmpPct =
        ipo.gmpPercent !== undefined && !Number.isNaN(ipo.gmpPercent)
          ? ipo.gmpPercent
          : ipo.issuePrice > 0
          ? Number(((ipo.gmpRs / ipo.issuePrice) * 100).toFixed(1))
          : 0;
      return { ipo, phase, ipoApps, gmpPct };
    });
  }, [uniqueIpos, applications, referenceDateIso]);

  // Tab counts respect board + applied + search filters? Keep simple: overall counts across unique IPOs
  const counts = useMemo(() => {
    let open = 0;
    let upcoming = 0;
    let allotment = 0;
    let listed = 0;
    let applied = 0;
    for (const item of enrichedIpos) {
      if (item.phase === 'OPEN') open += 1;
      else if (item.phase === 'UPCOMING') upcoming += 1;
      else if (
        item.phase === 'CLOSED_AWAITING_ALLOTMENT' ||
        item.phase === 'ALLOTMENT_OUT'
      ) {
        allotment += 1;
      } else {
        listed += 1;
      }
      if (item.ipoApps.length > 0) applied += 1;
    }
    return {
      all: enrichedIpos.length,
      open,
      upcoming,
      allotment,
      listed,
      applied,
    };
  }, [enrichedIpos]);

  const filteredIpos = useMemo(() => {
    const list = enrichedIpos.filter(({ ipo, phase, ipoApps }) => {
      if (boardFilter !== 'ALL' && ipo.board !== boardFilter) return false;
      if (onlyApplied && ipoApps.length === 0) return false;

      if (phaseFilter === 'OPEN' && phase !== 'OPEN') return false;
      if (phaseFilter === 'UPCOMING' && phase !== 'UPCOMING') return false;
      if (
        phaseFilter === 'ALLOTMENT' &&
        phase !== 'CLOSED_AWAITING_ALLOTMENT' &&
        phase !== 'ALLOTMENT_OUT'
      ) {
        return false;
      }
      if (phaseFilter === 'LISTED' && phase !== 'LISTED') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !ipo.name.toLowerCase().includes(q) &&
          !ipo.symbol.toLowerCase().includes(q) &&
          !ipo.board.toLowerCase().includes(q) &&
          !ipo.registrar.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });

    const rank: Record<IpoComputedPhase, number> = {
      OPEN: 1,
      ALLOTMENT_OUT: 2,
      CLOSED_AWAITING_ALLOTMENT: 3,
      UPCOMING: 4,
      LISTED: 5,
    };

    return list.sort((a, b) => {
      if (sortBy === 'NEWEST') {
        return b.ipo.openDate.localeCompare(a.ipo.openDate);
      }
      if (sortBy === 'GMP_HIGH') {
        return b.gmpPct - a.gmpPct;
      }
      if (sortBy === 'NAME_ASC') {
        return a.ipo.name.localeCompare(b.ipo.name);
      }
      // SMART: Open -> Allotment -> Upcoming -> Listed, then newest openDate
      if (rank[a.phase] !== rank[b.phase]) {
        return rank[a.phase] - rank[b.phase];
      }
      return b.ipo.openDate.localeCompare(a.ipo.openDate);
    });
  }, [enrichedIpos, boardFilter, onlyApplied, phaseFilter, searchQuery, sortBy]);

  const hasActiveFilters =
    phaseFilter !== 'ALL' ||
    boardFilter !== 'ALL' ||
    onlyApplied ||
    sortBy !== 'SMART' ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setPhaseFilter('ALL');
    setBoardFilter('ALL');
    setOnlyApplied(false);
    setSortBy('SMART');
    setSearchQuery('');
  };

  const toggleExpand = (ipoId: string) => {
    setExpandedIds((prev) => ({ ...prev, [ipoId]: !prev[ipoId] }));
  };

  return (
    <div className="space-y-4">
      {/* Simple, Clean Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 space-y-3">
        {/* Row 1: Simple Status Tabs with Counts */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'ALL', label: `All (${counts.all})` },
                { id: 'OPEN', label: `Open (${counts.open})` },
                { id: 'UPCOMING', label: `Upcoming (${counts.upcoming})` },
                { id: 'ALLOTMENT', label: `Allotment (${counts.allotment})` },
                { id: 'LISTED', label: `Listed (${counts.listed})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPhaseFilter(tab.id)}
                className={`min-h-[34px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  phaseFilter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenAddIpo}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add IPO</span>
          </button>
        </div>

        {/* Row 2: Search + Board + Applied Only + Sort */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search IPO name..."
              className="w-full min-h-[38px] sm:min-h-0 pl-8 pr-3 py-1.5 text-sm sm:text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by board"
              value={boardFilter}
              onChange={(e) => setBoardFilter(e.target.value as 'ALL' | IpoBoardType)}
              className="min-h-[38px] sm:min-h-0 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="ALL">All Boards</option>
              <option value="Mainboard">Mainboard</option>
              <option value="SME">SME</option>
            </select>

            <select
              aria-label="Sort IPOs"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="min-h-[38px] sm:min-h-0 px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="SMART">Sort: Open First</option>
              <option value="NEWEST">Sort: Latest Date</option>
              <option value="GMP_HIGH">Sort: Highest GMP %</option>
              <option value="NAME_ASC">Sort: Name A–Z</option>
            </select>

            <button
              type="button"
              onClick={() => setOnlyApplied((v) => !v)}
              className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap tabular-nums ${
                onlyApplied
                  ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-400 dark:border-blue-600 text-blue-700 dark:text-blue-300'
                  : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              Applied Only ({counts.applied})
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 min-h-[38px] sm:min-h-0 px-2.5 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Simple Result Count Line */}
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800/80">
          <span className="tabular-nums">
            Showing <strong className="text-slate-800 dark:text-slate-200">{filteredIpos.length}</strong> of{' '}
            {uniqueIpos.length} unique IPOs
          </span>
          <span className="hidden sm:inline text-[11px]">
            Tap <strong className="font-medium text-slate-700 dark:text-slate-300">Details</strong> on any IPO for full dates &amp; account status
          </span>
        </div>
      </div>

      {/* Empty State */}
      {filteredIpos.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No IPOs match this filter
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Clear your filters to see all IPOs, or add a custom IPO manually.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              >
                Clear Filters
              </button>
            )}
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
        /* Clean, Compact, Scannable List (1 IPO = 1 Card) */
        <div className="space-y-3">
          {filteredIpos.map(({ ipo, phase, ipoApps, gmpPct }) => {
            const lotAmount = getLotAmountRs(ipo);
            const isExpanded = Boolean(expandedIds[ipo.id]);
            const statusMeta = getSimpleStatusLabel(phase, ipo, referenceDateIso);

            const totalBlockedRs = ipoApps.reduce(
              (sum, a) => sum + getApplicationCurrentlyBlockedRs(a, ipo),
              0
            );
            const allottedApps = ipoApps.filter(
              (a) =>
                a.status === 'ALLOTTED' ||
                a.status === 'LISTED_HOLDING' ||
                a.status === 'LISTED_SOLD'
            );
            const totalIpoGainRs = ipoApps.reduce(
              (sum, a) => sum + computeApplicationPnL(a, ipo).netGainRs,
              0
            );

            const hasListingPrice =
              typeof ipo.listingPriceRs === 'number' && ipo.listingPriceRs > 0;
            const listingDiff = hasListingPrice
              ? ipo.listingPriceRs! - ipo.issuePrice
              : 0;
            const listingPct =
              hasListingPrice && ipo.issuePrice > 0
                ? (listingDiff / ipo.issuePrice) * 100
                : 0;

            const hasSub =
              Boolean(ipo.subscription) &&
              ipo.subscription !== '—' &&
              ipo.subscription !== '-';

            return (
              <article
                key={ipo.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden transition-colors hover:border-slate-300 dark:hover:border-slate-700"
              >
                <div className="p-4 sm:px-5 sm:py-4 space-y-3">
                  {/* Top Row: Status + Title + Primary CTA */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className={`font-semibold ${statusMeta.className}`}>
                          {statusMeta.label}
                        </span>
                        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-slate-600 dark:text-slate-400">
                          {ipo.board}
                        </span>
                        {ipoApps.length > 0 && (
                          <>
                            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                              Applied ({ipoApps.length}/{accounts.length || ipoApps.length})
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug truncate">
                        {ipo.name}
                      </h3>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenBatchApply(ipo)}
                        className={`flex-1 sm:flex-initial min-h-[38px] sm:min-h-0 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                          ipoApps.length > 0
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100'
                            : 'bg-blue-600 text-white hover:bg-blue-700'
                        }`}
                      >
                        {ipoApps.length > 0 ? `Manage (${ipoApps.length})` : 'Apply'}
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleExpand(ipo.id)}
                        aria-expanded={isExpanded}
                        className="inline-flex items-center gap-1 min-h-[38px] sm:min-h-0 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <span>{isExpanded ? 'Hide' : 'Details'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Clean 4-Column Key Info Grid (No clutter) */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Open – Close
                      </div>
                      <div className="mt-0.5 font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatShortDayMonth(ipo.openDate)} –{' '}
                        {formatShortDayMonth(ipo.closeDate)}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        Lists {formatShortDayMonth(ipo.listingDate)}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Price &amp; 1 Lot
                      </div>
                      <div className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        ₹{ipo.issuePrice}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatInr(lotAmount)} ({ipo.lotSize} sh)
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {hasListingPrice ? 'Listed Price' : 'Live GMP'}
                      </div>
                      {hasListingPrice ? (
                        <>
                          <div
                            className={`mt-0.5 font-mono font-semibold tabular-nums ${
                              listingDiff >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            ₹{ipo.listingPriceRs} ({listingPct >= 0 ? '+' : ''}
                            {listingPct.toFixed(1)}%)
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {listingDiff >= 0 ? '+' : ''}₹{listingDiff.toFixed(1)}/sh
                          </div>
                        </>
                      ) : (
                        <>
                          <div
                            className={`mt-0.5 font-mono font-semibold tabular-nums ${
                              ipo.gmpRs > 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : ipo.gmpRs < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {ipo.gmpRs > 0 ? '+' : ''}₹{ipo.gmpRs} ({gmpPct > 0 ? '+' : ''}
                            {gmpPct}%)
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            Est. ₹{Number((ipo.issuePrice + ipo.gmpRs).toFixed(1))}
                          </div>
                        </>
                      )}
                    </div>

                    <div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Subscription / Size
                      </div>
                      <div className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                        {hasSub ? ipo.subscription : '—'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                        {ipo.ipoSizeCr || '—'}
                      </div>
                    </div>
                  </div>

                  {/* Compact Applied Summary Strip (only when user applied) */}
                  {ipoApps.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        <span>
                          Blocked:{' '}
                          <strong className="text-amber-700 dark:text-amber-400">
                            {formatInr(totalBlockedRs)}
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Allotted:{' '}
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {allottedApps.length}/{ipoApps.length}
                          </strong>
                        </span>
                        {allottedApps.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              P&amp;L:{' '}
                              <strong
                                className={
                                  totalIpoGainRs >= 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }
                              >
                                {formatInr(totalIpoGainRs, true)}
                              </strong>
                            </span>
                          </>
                        )}
                      </div>
                      {!isExpanded && (
                        <button
                          type="button"
                          onClick={() => toggleExpand(ipo.id)}
                          className="font-sans text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          Update status →
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Expandable Details Drawer */}
                {isExpanded && (
                  <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-4">
                    {/* 5-Stage Lifecycle Stepper */}
                    <IpoPhaseStepper ipo={ipo} referenceDateIso={referenceDateIso} />

                    {/* Meta + Edit / Delete / External Link */}
                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span>Registrar: {ipo.registrar}</span>
                        {ipo.gmpUpdatedOn && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>GMP updated: {ipo.gmpUpdatedOn}</span>
                          </>
                        )}
                        {ipo.reportUrl && (
                          <>
                            <span aria-hidden="true">·</span>
                            <a
                              href={ipo.reportUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                            >
                              <span>InvestorGain</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenEditIpo(ipo)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteIpo(ipo.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>

                    {/* Quick Listing / Exit Price Update */}
                    {allottedApps.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-slate-600 dark:text-slate-400">
                          Listing / Exit Price (₹):
                        </span>
                        <input
                          type="number"
                          step="0.5"
                          placeholder={String(
                            ipo.listingPriceRs || ipo.issuePrice + ipo.gmpRs
                          )}
                          value={
                            listingPriceInputs[ipo.id] ??
                            (ipo.listingPriceRs ? String(ipo.listingPriceRs) : '')
                          }
                          onChange={(e) =>
                            setListingPriceInputs((prev) => ({
                              ...prev,
                              [ipo.id]: e.target.value,
                            }))
                          }
                          className="w-24 px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const val = parseFloat(
                              listingPriceInputs[ipo.id] ||
                                String(
                                  ipo.listingPriceRs || ipo.issuePrice + ipo.gmpRs
                                )
                            );
                            if (!isNaN(val) && val > 0) {
                              onSyncListingPriceForIpo(ipo.id, val);
                            }
                          }}
                          className="px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/70 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap"
                        >
                          Update P&amp;L
                        </button>
                      </div>
                    )}

                    {/* Applied Accounts List */}
                    {ipoApps.length > 0 ? (
                      <>
                        {/* Mobile Cards */}
                        <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-white dark:bg-slate-900">
                          {ipoApps.map((app) => {
                            const acc = accountMap.get(app.accountId);
                            const blockedRs = getApplicationCurrentlyBlockedRs(app, ipo);
                            const pnl = computeApplicationPnL(app, ipo);
                            return (
                              <div key={app.id} className="p-3 space-y-2 text-xs">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                      {acc?.nickname || 'Deleted Account'}
                                    </div>
                                    <div className="font-mono text-[11px] text-slate-500 truncate">
                                      {app.upiIdUsed} · {app.category} · {app.lotsApplied}L
                                    </div>
                                  </div>
                                  <div className="text-right font-mono tabular-nums shrink-0">
                                    <div
                                      className={`font-semibold ${
                                        blockedRs > 0
                                          ? 'text-amber-700 dark:text-amber-400'
                                          : 'text-slate-400'
                                      }`}
                                    >
                                      {blockedRs > 0 ? formatInr(blockedRs) : '₹0'}
                                    </div>
                                    {pnl.isAllotted && (
                                      <div
                                        className={`text-[11px] font-semibold ${
                                          pnl.netGainRs >= 0
                                            ? 'text-emerald-700 dark:text-emerald-400'
                                            : 'text-rose-600 dark:text-rose-400'
                                        }`}
                                      >
                                        {formatInr(pnl.netGainRs, true)} (
                                        {pnl.roiPercent >= 0 ? '+' : ''}
                                        {pnl.roiPercent.toFixed(1)}%)
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <select
                                  aria-label="Update status"
                                  value={app.status}
                                  onChange={(e) =>
                                    onUpdateApplicationStatus(
                                      app.id,
                                      e.target.value as ApplicationStatus
                                    )
                                  }
                                  className="w-full min-h-[38px] px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300"
                                >
                                  <option value="MANDATE_PENDING">Mandate Pending</option>
                                  <option value="MANDATE_APPROVED">
                                    Mandate Approved (Blocked)
                                  </option>
                                  <option value="ALLOTTED">Allotted</option>
                                  <option value="NOT_ALLOTTED_REFUND_PENDING">
                                    Not Allotted (Blocked)
                                  </option>
                                  <option value="REFUNDED">
                                    Not Allotted (Refunded)
                                  </option>
                                  <option value="LISTED_HOLDING">Listed · Holding</option>
                                  <option value="LISTED_SOLD">Listed · Sold</option>
                                </select>
                              </div>
                            );
                          })}
                        </div>

                        {/* Desktop Table */}
                        <div className="hidden md:block overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                <th className="py-2 px-3">Account</th>
                                <th className="py-2 px-3">UPI ID</th>
                                <th className="py-2 px-3">Category · Lots</th>
                                <th className="py-2 px-3 text-right">Blocked ₹</th>
                                <th className="py-2 px-3">Status</th>
                                <th className="py-2 px-3 text-right">P&amp;L</th>
                                <th className="py-2 px-3 text-right">Update</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                              {ipoApps.map((app) => {
                                const acc = accountMap.get(app.accountId);
                                const blockedRs = getApplicationCurrentlyBlockedRs(app, ipo);
                                const pnl = computeApplicationPnL(app, ipo);
                                return (
                                  <tr
                                    key={app.id}
                                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                                  >
                                    <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                      {acc?.nickname || 'Deleted Account'}
                                    </td>
                                    <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                      {app.upiIdUsed}
                                    </td>
                                    <td className="py-2 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                      {app.category} · {app.lotsApplied}L
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                      {blockedRs > 0 ? (
                                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                                          {formatInr(blockedRs)}
                                        </span>
                                      ) : (
                                        <span className="text-slate-400">₹0</span>
                                      )}
                                    </td>
                                    <td className="py-2 px-3 whitespace-nowrap">
                                      <span
                                        className={`font-medium ${
                                          pnl.isAllotted
                                            ? 'text-emerald-700 dark:text-emerald-400'
                                            : app.status === 'MANDATE_PENDING'
                                            ? 'text-amber-700 dark:text-amber-400'
                                            : app.status === 'NOT_ALLOTTED_REFUND_PENDING'
                                            ? 'text-rose-700 dark:text-rose-400'
                                            : 'text-slate-700 dark:text-slate-300'
                                        }`}
                                      >
                                        {getStatusLabel(app.status)}
                                      </span>
                                    </td>
                                    <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                      {pnl.isAllotted ? (
                                        <span
                                          className={`font-semibold ${
                                            pnl.netGainRs >= 0
                                              ? 'text-emerald-700 dark:text-emerald-400'
                                              : 'text-rose-600 dark:text-rose-400'
                                          }`}
                                        >
                                          {formatInr(pnl.netGainRs, true)} (
                                          {pnl.roiPercent >= 0 ? '+' : ''}
                                          {pnl.roiPercent.toFixed(1)}%)
                                        </span>
                                      ) : (
                                        <span className="text-slate-400">—</span>
                                      )}
                                    </td>
                                    <td className="py-2 px-3 text-right whitespace-nowrap">
                                      <select
                                        aria-label="Update status"
                                        value={app.status}
                                        onChange={(e) =>
                                          onUpdateApplicationStatus(
                                            app.id,
                                            e.target.value as ApplicationStatus
                                          )
                                        }
                                        className="px-2 py-1 text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-700 dark:text-slate-300"
                                      >
                                        <option value="MANDATE_PENDING">Mandate Pending</option>
                                        <option value="MANDATE_APPROVED">
                                          Mandate Approved (Blocked)
                                        </option>
                                        <option value="ALLOTTED">Allotted</option>
                                        <option value="NOT_ALLOTTED_REFUND_PENDING">
                                          Not Allotted (Blocked)
                                        </option>
                                        <option value="REFUNDED">
                                          Not Allotted (Refunded)
                                        </option>
                                        <option value="LISTED_HOLDING">Listed · Holding</option>
                                        <option value="LISTED_SOLD">Listed · Sold</option>
                                      </select>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-slate-500 dark:text-slate-400 py-1">
                        You haven&apos;t applied to this IPO yet. Click{' '}
                        <button
                          type="button"
                          onClick={() => onOpenBatchApply(ipo)}
                          className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          Apply
                        </button>{' '}
                        to log accounts &amp; UPI IDs.
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
