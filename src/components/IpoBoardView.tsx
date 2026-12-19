import React, { useMemo, useState } from 'react';
import { Edit3, Plus, Search, Trash2 } from 'lucide-react';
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
  formatInr,
  getApplicationAppliedAmountRs,
  getApplicationCurrentlyBlockedRs,
  getLotAmountRs,
  getPhaseLabel,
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

type PhaseFilter =
  | 'ALL'
  | 'OPEN'
  | 'UPCOMING'
  | 'AWAITING_ALLOTMENT'
  | 'ALLOTMENT_AND_LISTED';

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
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [listingPriceInputs, setListingPriceInputs] = useState<Record<string, string>>({});

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const enrichedIpos = useMemo(() => {
    return ipos
      .map((ipo) => {
        const phase = computeIpoPhase(ipo, referenceDateIso);
        const ipoApps = applications.filter((a) => a.ipoId === ipo.id);
        return { ipo, phase, ipoApps };
      })
      .sort((a, b) => {
        // Put OPEN first, then UPCOMING, then ALLOTMENT_OUT, then LISTED
        const rank: Record<IpoComputedPhase, number> = {
          OPEN: 1,
          CLOSED_AWAITING_ALLOTMENT: 2,
          ALLOTMENT_OUT: 3,
          UPCOMING: 4,
          LISTED: 5,
        };
        if (rank[a.phase] !== rank[b.phase]) {
          return rank[a.phase] - rank[b.phase];
        }
        return b.ipo.openDate.localeCompare(a.ipo.openDate);
      });
  }, [ipos, applications, referenceDateIso]);

  const filteredIpos = useMemo(() => {
    return enrichedIpos.filter(({ ipo, phase }) => {
      if (boardFilter !== 'ALL' && ipo.board !== boardFilter) return false;
      if (phaseFilter === 'OPEN' && phase !== 'OPEN') return false;
      if (phaseFilter === 'UPCOMING' && phase !== 'UPCOMING') return false;
      if (
        phaseFilter === 'AWAITING_ALLOTMENT' &&
        phase !== 'CLOSED_AWAITING_ALLOTMENT' &&
        phase !== 'ALLOTMENT_OUT'
      )
        return false;
      if (phaseFilter === 'ALLOTMENT_AND_LISTED' && phase !== 'LISTED')
        return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !ipo.name.toLowerCase().includes(q) &&
          !ipo.symbol.toLowerCase().includes(q) &&
          !ipo.registrar.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [enrichedIpos, boardFilter, phaseFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Filter & Action Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
          {/* Phase Segmented Filter (Swipeable on mobile) */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg overflow-x-auto no-scrollbar sm:flex-wrap">
            {[
              { id: 'ALL', label: 'All IPOs' },
              { id: 'OPEN', label: 'Open Now' },
              { id: 'UPCOMING', label: 'Upcoming' },
              { id: 'AWAITING_ALLOTMENT', label: 'Allotment / Refund' },
              { id: 'ALLOTMENT_AND_LISTED', label: 'Listed' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPhaseFilter(tab.id as PhaseFilter)}
                className={`min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  phaseFilter === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Board Filter (Mainboard / SME) */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg self-start sm:self-auto">
            {(['ALL', 'Mainboard', 'SME'] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBoardFilter(b)}
                className={`min-h-[36px] sm:min-h-0 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  boardFilter === b
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {b === 'ALL' ? 'All Boards' : b}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search IPO, symbol, registrar..."
              className="w-full min-h-[40px] sm:min-h-0 pl-8 pr-3 py-1.5 text-sm sm:text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            type="button"
            onClick={onOpenAddIpo}
            className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add IPO</span>
          </button>
        </div>
      </div>

      {/* IPO Cards List */}
      {filteredIpos.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No IPOs found for the selected filter
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Try clearing the filter or add a new Indian Mainboard or SME IPO from the preloaded list.
          </p>
          <button
            type="button"
            onClick={onOpenAddIpo}
            className="mt-4 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
          >
            + Add Indian IPO
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredIpos.map(({ ipo, phase, ipoApps }) => {
            const lotAmount = getLotAmountRs(ipo);
            const totalAppliedRs = ipoApps.reduce(
              (sum, a) => sum + getApplicationAppliedAmountRs(a, ipo),
              0
            );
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

            const phaseText = getPhaseLabel(phase, ipo, referenceDateIso);
            const phaseColor =
              phase === 'OPEN'
                ? 'text-emerald-700 dark:text-emerald-400'
                : phase === 'UPCOMING'
                ? 'text-blue-700 dark:text-blue-400'
                : phase === 'ALLOTMENT_OUT' || phase === 'CLOSED_AWAITING_ALLOTMENT'
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-slate-600 dark:text-slate-400';

            return (
              <article
                key={ipo.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1">
                    {/* Unboxed Kicker Metadata */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`font-semibold ${phaseColor}`}>
                        {phaseText}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {ipo.board}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Registrar: {ipo.registrar}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                        {ipo.name}
                      </h3>
                      <span className="font-mono text-xs text-slate-500">
                        ({ipo.symbol})
                      </span>
                    </div>

                    {/* Financial & Lot Metadata (Tabular Numerals) */}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                      <span>Cutoff Price: ₹{ipo.issuePrice}/sh</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Lot Size: {ipo.lotSize} sh ({formatInr(lotAmount)}/lot)
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        Live GMP: +₹{ipo.gmpRs}/sh (Est. ₹
                        {Number((ipo.issuePrice + ipo.gmpRs).toFixed(2))} ·{' '}
                        {ipo.gmpPercent !== undefined
                          ? `${ipo.gmpPercent}%`
                          : `${Math.round(
                              (ipo.gmpRs / ipo.issuePrice) * 100
                            )}%`}
                        )
                      </span>
                      {ipo.subscription &&
                        ipo.subscription !== '—' &&
                        ipo.subscription !== '-' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-blue-700 dark:text-blue-300 font-medium">
                              Sub: {ipo.subscription}
                            </span>
                          </>
                        )}
                      {ipo.ipoSizeCr && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Size: {ipo.ipoSizeCr}</span>
                        </>
                      )}
                      {ipo.gmpUpdatedOn && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-500">
                            GMP Updated: {ipo.gmpUpdatedOn}
                          </span>
                        </>
                      )}
                      {ipo.listingPriceRs && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-indigo-700 dark:text-indigo-400">
                            Listed @ ₹{ipo.listingPriceRs}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Right Action Buttons & Summary Stats */}
                  <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => onOpenBatchApply(ipo)}
                      className="flex-1 sm:flex-initial min-h-[40px] sm:min-h-0 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      {ipoApps.length > 0
                        ? `Manage (${ipoApps.length}/${accounts.length} Applied)`
                        : '+ Apply Across Accounts'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenEditIpo(ipo)}
                      className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800 rounded-lg transition-colors"
                      title="Edit IPO dates & details"
                      aria-label="Edit IPO dates and details"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteIpo(ipo.id)}
                      className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-2 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-800 rounded-lg transition-colors"
                      title="Delete IPO"
                      aria-label="Delete IPO"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* 5-Stage Lifecycle Stepper */}
                <IpoPhaseStepper ipo={ipo} referenceDateIso={referenceDateIso} />

                {/* Applied Accounts Summary Strip & Inline Table */}
                <div className="pt-2 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    <div className="flex flex-wrap items-center gap-2">
                      <span>
                        Applied Accounts:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {ipoApps.length} of {accounts.length}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Total Bid:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {formatInr(totalAppliedRs)}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Currently Blocked:{' '}
                        <strong className="text-amber-700 dark:text-amber-400">
                          {formatInr(totalBlockedRs)}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Allotted:{' '}
                        <strong className="text-emerald-700 dark:text-emerald-400">
                          {allottedApps.length} accounts
                        </strong>
                      </span>
                      {allottedApps.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            Net Gain:{' '}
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

                    {/* Quick Sync Listing/Exit Price for All Allotted Accounts */}
                    {allottedApps.length > 0 && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-sans text-slate-500">
                          Listing/Exit Price (₹):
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
                          className="w-24 px-2 py-1 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-slate-100"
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
                          className="px-2.5 py-1 text-xs font-sans font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/70 hover:bg-indigo-100 rounded transition-colors whitespace-nowrap"
                        >
                          Update P&amp;L
                        </button>
                      </div>
                    )}
                  </div>

                  {ipoApps.length > 0 && (
                    <>
                      {/* Mobile Card List */}
                      <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                        {ipoApps.map((app) => {
                          const acc = accountMap.get(app.accountId);
                          const blockedRs = getApplicationCurrentlyBlockedRs(
                            app,
                            ipo
                          );
                          const pnl = computeApplicationPnL(app, ipo);
                          return (
                            <div
                              key={app.id}
                              className="p-3 bg-white dark:bg-slate-900 space-y-2 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                    {acc?.nickname || 'Deleted Account'}
                                  </div>
                                  <div className="font-mono text-[11px] text-slate-500 truncate">
                                    {app.upiIdUsed} · {app.category} ·{' '}
                                    {app.lotsApplied}L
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
                                    {blockedRs > 0
                                      ? formatInr(blockedRs)
                                      : '₹0'}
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
                                <option value="MANDATE_PENDING">
                                  Mandate Pending
                                </option>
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
                                <option value="LISTED_HOLDING">
                                  Listed · Holding
                                </option>
                                <option value="LISTED_SOLD">
                                  Listed · Sold
                                </option>
                              </select>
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
                            <th className="py-2 px-3">Category · Lots</th>
                            <th className="py-2 px-3 text-right">Blocked ₹</th>
                            <th className="py-2 px-3">Status</th>
                            <th className="py-2 px-3 text-right">
                              Listing Gain P&amp;L
                            </th>
                            <th className="py-2 px-3 text-right">Update Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                          {ipoApps.map((app) => {
                            const acc = accountMap.get(app.accountId);
                            const blockedRs = getApplicationCurrentlyBlockedRs(
                              app,
                              ipo
                            );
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
                                        : app.status ===
                                          'NOT_ALLOTTED_REFUND_PENDING'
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
                                      {pnl.isEstimatedFromGmp && (
                                        <span className="text-[10px] text-slate-400 ml-1">
                                          est.
                                        </span>
                                      )}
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
                                    <option value="MANDATE_PENDING">
                                      Mandate Pending
                                    </option>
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
                                    <option value="LISTED_HOLDING">
                                      Listed · Holding
                                    </option>
                                    <option value="LISTED_SOLD">
                                      Listed · Sold
                                    </option>
                                  </select>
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
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
