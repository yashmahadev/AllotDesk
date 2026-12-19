import React, { useMemo, useState } from 'react';
import { Download, Search, Trash2 } from 'lucide-react';
import {
  AccountProfile,
  ApplicationStatus,
  IpoApplication,
  IpoEvent,
} from '../types/ipo';
import {
  computeApplicationPnL,
  formatIndianDate,
  formatInr,
  getApplicationAppliedAmountRs,
  getApplicationCurrentlyBlockedRs,
  getStatusLabel,
} from '../utils/ipoCalculations';

interface ApplicationsMatrixViewProps {
  ipos: IpoEvent[];
  accounts: AccountProfile[];
  applications: IpoApplication[];
  onUpdateApplication: (
    appId: string,
    patch: Partial<IpoApplication>
  ) => void;
  onDeleteApplication: (appId: string) => void;
  onExportCsv: () => void;
}

export const ApplicationsMatrixView: React.FC<ApplicationsMatrixViewProps> = ({
  ipos,
  accounts,
  applications,
  onUpdateApplication,
  onDeleteApplication,
  onExportCsv,
}) => {
  const [selectedIpoId, setSelectedIpoId] = useState<string>('ALL');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const ipoMap = useMemo(() => new Map(ipos.map((i) => [i.id, i])), [ipos]);
  const accMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const filteredApps = useMemo(() => {
    return applications
      .filter((app) => {
        const ipo = ipoMap.get(app.ipoId);
        const acc = accMap.get(app.accountId);
        if (!ipo) return false;

        if (selectedIpoId !== 'ALL' && app.ipoId !== selectedIpoId) return false;
        if (selectedAccountId !== 'ALL' && app.accountId !== selectedAccountId)
          return false;

        if (selectedStatus !== 'ALL') {
          if (selectedStatus === 'BLOCKED') {
            if (getApplicationCurrentlyBlockedRs(app, ipo) <= 0) return false;
          } else if (selectedStatus === 'ALLOTTED_ANY') {
            if (
              app.status !== 'ALLOTTED' &&
              app.status !== 'LISTED_HOLDING' &&
              app.status !== 'LISTED_SOLD'
            )
              return false;
          } else if (app.status !== selectedStatus) {
            return false;
          }
        }

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchIpo =
            ipo.name.toLowerCase().includes(q) ||
            ipo.symbol.toLowerCase().includes(q);
          const matchAcc = acc?.nickname.toLowerCase().includes(q);
          const matchUpi = app.upiIdUsed.toLowerCase().includes(q);
          if (!matchIpo && !matchAcc && !matchUpi) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const ipoA = ipoMap.get(a.ipoId);
        const ipoB = ipoMap.get(b.ipoId);
        if (ipoA && ipoB && ipoA.closeDate !== ipoB.closeDate) {
          return ipoB.closeDate.localeCompare(ipoA.closeDate);
        }
        return b.appliedDate.localeCompare(a.appliedDate);
      });
  }, [
    applications,
    ipoMap,
    accMap,
    selectedIpoId,
    selectedAccountId,
    selectedStatus,
    searchQuery,
  ]);

  const totals = useMemo(() => {
    let appliedRs = 0;
    let blockedRs = 0;
    let netGainRs = 0;
    for (const app of filteredApps) {
      const ipo = ipoMap.get(app.ipoId);
      if (!ipo) continue;
      appliedRs += getApplicationAppliedAmountRs(app, ipo);
      blockedRs += getApplicationCurrentlyBlockedRs(app, ipo);
      netGainRs += computeApplicationPnL(app, ipo).netGainRs;
    }
    return { appliedRs, blockedRs, netGainRs };
  }, [filteredApps, ipoMap]);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {/* Filter by IPO */}
            <select
              aria-label="Filter by IPO"
              value={selectedIpoId}
              onChange={(e) => setSelectedIpoId(e.target.value)}
              className="w-full min-h-[40px] sm:min-h-0 px-3 py-1.5 text-sm sm:text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="ALL">All IPOs ({ipos.length})</option>
              {ipos.map((ipo) => (
                <option key={ipo.id} value={ipo.id}>
                  {ipo.name} ({ipo.symbol})
                </option>
              ))}
            </select>

            {/* Filter by Account */}
            <select
              aria-label="Filter by Account"
              value={selectedAccountId}
              onChange={(e) => setSelectedAccountId(e.target.value)}
              className="w-full min-h-[40px] sm:min-h-0 px-3 py-1.5 text-sm sm:text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="ALL">All Accounts ({accounts.length})</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.nickname} ({acc.upiId})
                </option>
              ))}
            </select>

            {/* Filter by Status */}
            <select
              aria-label="Filter by Application Status"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full min-h-[40px] sm:min-h-0 px-3 py-1.5 text-sm sm:text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="ALL">All Statuses</option>
              <option value="MANDATE_PENDING">Mandate Pending</option>
              <option value="BLOCKED">Currently Blocked Funds</option>
              <option value="ALLOTTED_ANY">Allotted (All)</option>
              <option value="NOT_ALLOTTED_REFUND_PENDING">
                Not Allotted · Unblock Pending
              </option>
              <option value="REFUNDED">Not Allotted · Refunded</option>
            </select>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
            <div className="relative flex-1 xl:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search UPI ID, account, IPO..."
                className="w-full min-h-[40px] sm:min-h-0 pl-8 pr-3 py-1.5 text-sm sm:text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="button"
              onClick={onExportCsv}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Summary Totals Bar for Filtered Rows */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
          <span>
            Showing{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {filteredApps.length}
            </strong>{' '}
            application entries
          </span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              Applied:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {formatInr(totals.appliedRs)}
              </strong>
            </span>
            <span className="hidden sm:inline" aria-hidden="true">
              ·
            </span>
            <span>
              Blocked:{' '}
              <strong className="text-amber-700 dark:text-amber-400">
                {formatInr(totals.blockedRs)}
              </strong>
            </span>
            <span className="hidden sm:inline" aria-hidden="true">
              ·
            </span>
            <span>
              Net P&amp;L:{' '}
              <strong
                className={
                  totals.netGainRs >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }
              >
                {formatInr(totals.netGainRs, true)}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* High-Density Ledger (Mobile Cards + Desktop Table) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {filteredApps.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No application entries match the selected filters.
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
              {filteredApps.map((app) => {
                const ipo = ipoMap.get(app.ipoId);
                const acc = accMap.get(app.accountId);
                if (!ipo) return null;

                const appliedRs = getApplicationAppliedAmountRs(app, ipo);
                const blockedRs = getApplicationCurrentlyBlockedRs(app, ipo);
                const pnl = computeApplicationPnL(app, ipo);

                return (
                  <div key={app.id} className="p-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                          {ipo.name}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {acc?.nickname || 'Deleted Account'}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono tabular-nums">
                            {app.category} · {app.lotsApplied}L
                          </span>
                        </div>
                        <div className="font-mono tabular-nums text-[11px] text-slate-500 mt-0.5">
                          Close {formatIndianDate(ipo.closeDate)} · Allot{' '}
                          {formatIndianDate(ipo.allotmentDate)} · List{' '}
                          {formatIndianDate(ipo.listingDate)}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteApplication(app.id)}
                        className="p-2 min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg shrink-0"
                        title="Delete application entry"
                        aria-label={`Delete application for ${ipo.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 font-mono tabular-nums">
                      <div>
                        <div className="text-[11px] font-sans text-slate-500">
                          Applied / Blocked
                        </div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatInr(appliedRs)}
                        </div>
                        {blockedRs > 0 ? (
                          <div className="text-[11px] text-amber-700 dark:text-amber-400">
                            Blocked {formatInr(blockedRs)}
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-400">
                            Unblocked
                          </div>
                        )}
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] font-sans text-slate-500">
                          Net Gain
                        </div>
                        {pnl.isAllotted ? (
                          <>
                            <div
                              className={`font-semibold ${
                                pnl.netGainRs >= 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {formatInr(pnl.netGainRs, true)}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {pnl.roiPercent >= 0 ? '+' : ''}
                              {pnl.roiPercent.toFixed(1)}%{' '}
                              {pnl.isEstimatedFromGmp ? '(GMP)' : ''}
                            </div>
                          </>
                        ) : (
                          <div className="text-slate-400">—</div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          UPI ID Used
                        </label>
                        <input
                          type="text"
                          value={app.upiIdUsed}
                          onChange={(e) =>
                            onUpdateApplication(app.id, {
                              upiIdUsed: e.target.value,
                            })
                          }
                          className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200"
                        />
                      </div>

                      <div
                        className={`grid gap-2 ${
                          pnl.isAllotted ? 'grid-cols-2' : 'grid-cols-1'
                        }`}
                      >
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            Status
                          </label>
                          <select
                            value={app.status}
                            aria-label={`Status for ${ipo.name}`}
                            onChange={(e) => {
                              const nextStatus = e.target
                                .value as ApplicationStatus;
                              onUpdateApplication(app.id, {
                                status: nextStatus,
                                lotsAllotted:
                                  nextStatus === 'ALLOTTED' ||
                                  nextStatus === 'LISTED_HOLDING' ||
                                  nextStatus === 'LISTED_SOLD'
                                    ? app.lotsAllotted > 0
                                      ? app.lotsAllotted
                                      : app.lotsApplied
                                    : 0,
                              });
                            }}
                            className="w-full min-h-[40px] px-2.5 py-1.5 text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200"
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
                            <option value="LISTED_SOLD">Listed · Sold</option>
                          </select>
                        </div>

                        {pnl.isAllotted && (
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Exit Price (₹)
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              placeholder={String(pnl.effectiveExitPriceRs)}
                              value={
                                app.exitPriceRs !== undefined
                                  ? String(app.exitPriceRs)
                                  : ''
                              }
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                onUpdateApplication(app.id, {
                                  exitPriceRs: isNaN(val) ? undefined : val,
                                });
                              }}
                              className="w-full min-h-[40px] px-2.5 py-1.5 text-right text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">IPO &amp; Key Dates</th>
                    <th className="py-3 px-3">Account Nickname</th>
                    <th className="py-3 px-3">UPI ID Used</th>
                    <th className="py-3 px-3">Cat · Lots</th>
                    <th className="py-3 px-3 text-right">
                      Applied / Blocked ₹
                    </th>
                    <th className="py-3 px-3">Current Status</th>
                    <th className="py-3 px-3 text-right">Exit Price (₹)</th>
                    <th className="py-3 px-3 text-right">Net Gain (₹ / %)</th>
                    <th className="py-3 px-3 text-right">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {filteredApps.map((app) => {
                    const ipo = ipoMap.get(app.ipoId);
                    const acc = accMap.get(app.accountId);
                    if (!ipo) return null;

                    const appliedRs = getApplicationAppliedAmountRs(app, ipo);
                    const blockedRs = getApplicationCurrentlyBlockedRs(
                      app,
                      ipo
                    );
                    const pnl = computeApplicationPnL(app, ipo);

                    return (
                      <tr
                        key={app.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {ipo.name}
                          </div>
                          <div className="font-mono tabular-nums text-[11px] text-slate-500">
                            Close: {formatIndianDate(ipo.closeDate)} · Allot:{' '}
                            {formatIndianDate(ipo.allotmentDate)} · List:{' '}
                            {formatIndianDate(ipo.listingDate)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {acc?.nickname || 'Deleted Account'}
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={app.upiIdUsed}
                            onChange={(e) =>
                              onUpdateApplication(app.id, {
                                upiIdUsed: e.target.value,
                              })
                            }
                            className="w-40 px-2 py-1 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-slate-800 dark:text-slate-200"
                          />
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {app.category} · {app.lotsApplied}L
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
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
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={app.status}
                            onChange={(e) => {
                              const nextStatus = e.target
                                .value as ApplicationStatus;
                              onUpdateApplication(app.id, {
                                status: nextStatus,
                                lotsAllotted:
                                  nextStatus === 'ALLOTTED' ||
                                  nextStatus === 'LISTED_HOLDING' ||
                                  nextStatus === 'LISTED_SOLD'
                                    ? app.lotsAllotted > 0
                                      ? app.lotsAllotted
                                      : app.lotsApplied
                                    : 0,
                              });
                            }}
                            className="px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200"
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
                            <option value="LISTED_SOLD">Listed · Sold</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {pnl.isAllotted ? (
                            <input
                              type="number"
                              step="0.5"
                              placeholder={String(pnl.effectiveExitPriceRs)}
                              value={
                                app.exitPriceRs !== undefined
                                  ? String(app.exitPriceRs)
                                  : ''
                              }
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                onUpdateApplication(app.id, {
                                  exitPriceRs: isNaN(val) ? undefined : val,
                                });
                              }}
                              className="w-20 px-2 py-1 text-right text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded text-slate-900 dark:text-slate-100"
                            />
                          ) : (
                            <span className="text-slate-400 font-mono">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {pnl.isAllotted ? (
                            <div>
                              <span
                                className={`font-semibold ${
                                  pnl.netGainRs >= 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {formatInr(pnl.netGainRs, true)}
                              </span>
                              <span className="block text-[11px] text-slate-500">
                                {pnl.roiPercent >= 0 ? '+' : ''}
                                {pnl.roiPercent.toFixed(1)}%{' '}
                                {pnl.isEstimatedFromGmp ? '(GMP est.)' : ''}
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteApplication(app.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded"
                            title="Delete application entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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
    </div>
  );
};
