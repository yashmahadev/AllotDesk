import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpDown, Download, RotateCcw, TrendingUp } from 'lucide-react';
import {
  AccountProfile,
  AnalyticsTimeRange,
  IpoApplication,
  IpoEvent,
  UpiMasterItem,
} from '../types/ipo';
import {
  computeAnalyticsSummary,
  exportAnalyticsLeaderboardToCsv,
  formatIndianDate,
  formatInr,
} from '../utils/ipoCalculations';

interface AnalyticsViewProps {
  ipos: IpoEvent[];
  accounts: AccountProfile[];
  upiMaster: UpiMasterItem[];
  applications: IpoApplication[];
  referenceDateIso: string;
  isDark: boolean;
  onGoToIpoBoard: () => void;
  onExportSuccess?: (message: string) => void;
}

type AccountSortKey =
  | 'allotted'
  | 'hitRate'
  | 'applied'
  | 'rejected'
  | 'netPnL'
  | 'roi';

type IpoSortKey = 'date' | 'pnl' | 'allotted' | 'applied';

function formatCompactInrAxis(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(0)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  ipos,
  accounts,
  upiMaster,
  applications,
  referenceDateIso,
  isDark,
  onGoToIpoBoard,
  onExportSuccess,
}) => {
  const [timeRange, setTimeRange] = useState<AnalyticsTimeRange>('ALL');
  const [boardFilter, setBoardFilter] = useState<'ALL' | 'Mainboard' | 'SME'>(
    'ALL'
  );
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [accountFilter, setAccountFilter] = useState<string>('ALL');
  const [includeGmpEstimates, setIncludeGmpEstimates] = useState<boolean>(true);
  const [accountSort, setAccountSort] = useState<AccountSortKey>('allotted');
  const [ipoSort, setIpoSort] = useState<IpoSortKey>('date');

  const summary = useMemo(
    () =>
      computeAnalyticsSummary({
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
      }),
    [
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
    ]
  );

  const sortedAccounts = useMemo(() => {
    const list = [...summary.accountStats];
    list.sort((a, b) => {
      switch (accountSort) {
        case 'allotted':
          return (
            b.allotted - a.allotted ||
            b.hitRatePercent - a.hitRatePercent ||
            b.netPnLRs - a.netPnLRs
          );
        case 'hitRate':
          return b.hitRatePercent - a.hitRatePercent || b.allotted - a.allotted;
        case 'applied':
          return b.totalApplied - a.totalApplied || b.allotted - a.allotted;
        case 'rejected':
          return b.rejected - a.rejected || b.totalApplied - a.totalApplied;
        case 'netPnL':
          return b.netPnLRs - a.netPnLRs || b.allotted - a.allotted;
        case 'roi':
          return b.roiPercent - a.roiPercent || b.netPnLRs - a.netPnLRs;
      }
    });
    return list;
  }, [summary.accountStats, accountSort]);

  const sortedIpos = useMemo(() => {
    const list = [...summary.ipoStats];
    list.sort((a, b) => {
      switch (ipoSort) {
        case 'date':
          return b.sortDate.localeCompare(a.sortDate);
        case 'pnl':
          return b.netPnLRs - a.netPnLRs;
        case 'allotted':
          return b.allotted - a.allotted || b.accountsApplied - a.accountsApplied;
        case 'applied':
          return b.accountsApplied - a.accountsApplied || b.allotted - a.allotted;
      }
    });
    return list;
  }, [summary.ipoStats, ipoSort]);

  const hasActiveFilters =
    timeRange !== 'ALL' ||
    boardFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    accountFilter !== 'ALL';

  const resetFilters = () => {
    setTimeRange('ALL');
    setBoardFilter('ALL');
    setCategoryFilter('ALL');
    setAccountFilter('ALL');
  };

  const handleExportLeaderboard = () => {
    const csv = exportAnalyticsLeaderboardToCsv(summary);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `allotdesk-analytics-${referenceDateIso}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onExportSuccess?.('Exported account analytics leaderboard to CSV');
  };

  // Chart theme tokens synced with light/dark mode
  const chartColors = {
    grid: isDark ? '#1e293b' : '#e2e8f0',
    axis: isDark ? '#94a3b8' : '#64748b',
    tooltipBg: isDark ? '#0f172a' : '#ffffff',
    tooltipBorder: isDark ? '#334155' : '#e2e8f0',
    tooltipText: isDark ? '#f1f5f9' : '#0f172a',
    allotted: '#10b981',
    rejected: '#f43f5e',
    awaiting: '#f59e0b',
    profit: '#10b981',
    loss: '#ef4444',
    line: '#2563eb',
    lineFill: isDark ? 'rgba(59,130,246,0.22)' : 'rgba(37,99,235,0.14)',
  };

  const tooltipStyle = {
    backgroundColor: chartColors.tooltipBg,
    border: `1px solid ${chartColors.tooltipBorder}`,
    borderRadius: '8px',
    color: chartColors.tooltipText,
    fontSize: '12px',
    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.12)',
  };

  const accountChartData = useMemo(
    () =>
      sortedAccounts
        .filter((a) => a.totalApplied > 0)
        .map((a) => ({
          name:
            a.nickname.length > 12 ? `${a.nickname.slice(0, 11)}…` : a.nickname,
          fullName: a.nickname,
          Allotted: a.allotted,
          'Not Allotted': a.rejected,
          Awaiting: a.awaiting,
          netPnLRs: Math.round(a.netPnLRs),
          roiPercent: a.roiPercent,
        })),
    [sortedAccounts]
  );

  // Empty state when user has never added an application
  if (applications.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 sm:p-12 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800/70 flex items-center justify-center text-blue-600 dark:text-blue-400">
          <TrendingUp className="w-6 h-6" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
            No IPO Application Data Yet
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Once you log your IPO applications, this tracker will automatically show total applied vs allotted counts, best &amp; worst accounts, hit-rate rankings, P&amp;L charts, and monthly trends.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToIpoBoard}
          className="inline-flex items-center justify-center min-h-[42px] px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
        >
          Apply from Live IPO Board
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Filter & Controls Toolbar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Time Range Segmented Control */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg overflow-x-auto no-scrollbar sm:w-fit">
            {(
              [
                { id: 'ALL', label: 'All Time' },
                { id: 'THIS_YEAR', label: 'This Year' },
                { id: 'LAST_90D', label: '90 Days' },
                { id: 'LAST_30D', label: '30 Days' },
              ] as Array<{ id: AnalyticsTimeRange; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimeRange(opt.id)}
                className={`min-h-[36px] sm:min-h-0 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  timeRange === opt.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Segment, Category & Account Filters */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            <select
              aria-label="Filter analytics by board"
              value={boardFilter}
              onChange={(e) =>
                setBoardFilter(e.target.value as 'ALL' | 'Mainboard' | 'SME')
              }
              className="w-full sm:w-auto min-h-[40px] sm:min-h-0 px-3 py-1.5 text-sm sm:text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="ALL">All Boards</option>
              <option value="Mainboard">Mainboard</option>
              <option value="SME">SME</option>
            </select>

            <select
              aria-label="Filter analytics by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full sm:w-auto min-h-[40px] sm:min-h-0 px-3 py-1.5 text-sm sm:text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="ALL">All Categories</option>
              <option value="Retail">Retail</option>
              <option value="sHNI">sHNI</option>
              <option value="bHNI">bHNI</option>
              <option value="Shareholder">Shareholder</option>
              <option value="Employee">Employee</option>
            </select>

            <select
              aria-label="Filter analytics by account"
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className="col-span-2 sm:col-span-1 w-full sm:w-auto min-h-[40px] sm:min-h-0 px-3 py-1.5 text-sm sm:text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200"
            >
              <option value="ALL">All Accounts ({accounts.length})</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.nickname}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer min-h-[36px] sm:min-h-0">
            <input
              type="checkbox"
              checked={includeGmpEstimates}
              onChange={(e) => setIncludeGmpEstimates(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Include live GMP estimates for unlisted allotted IPOs</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportLeaderboard}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Stats CSV</span>
            </button>
          </div>
        </div>
      </section>

      {summary.totalApplications === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            No applications match these filters
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Try switching the time range, board, category, or account filter back to All.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset All Filters</span>
          </button>
        </div>
      ) : (
        <>
          {/* 6-Card Overall Statistics Strip */}
          <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 font-mono tabular-nums">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                IPOs Applied
              </div>
              <div className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-1">
                {summary.uniqueIposApplied}
              </div>
              <div className="text-[11px] font-sans text-slate-500 mt-0.5">
                {summary.totalApplications} total apps · {summary.totalLotsApplied}L
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                Allotted Won
              </div>
              <div className="text-lg sm:text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                {summary.allottedCount}
              </div>
              <div className="text-[11px] font-sans text-slate-500 mt-0.5">
                {summary.soldCount} sold · {summary.holdingCount} hold ·{' '}
                {summary.totalLotsAllotted}L
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                Not Allotted
              </div>
              <div className="text-lg sm:text-xl font-bold text-rose-600 dark:text-rose-400 mt-1">
                {summary.rejectedCount}
              </div>
              <div className="text-[11px] font-sans text-slate-500 mt-0.5">
                {summary.awaitingCount} awaiting result
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                Hit Rate
              </div>
              <div className="text-lg sm:text-xl font-bold text-blue-600 dark:text-blue-400 mt-1">
                {summary.hitRatePercent.toFixed(1)}%
              </div>
              <div className="text-[11px] font-sans text-slate-500 mt-0.5">
                {summary.allottedCount} / {summary.decidedCount} decided
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                Net Profit / Loss
              </div>
              <div
                className={`text-lg sm:text-xl font-bold mt-1 truncate ${
                  summary.netPnLRs > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : summary.netPnLRs < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {formatInr(summary.netPnLRs, true)}
              </div>
              <div className="text-[11px] font-sans text-slate-500 mt-0.5 truncate">
                ROI {summary.overallRoiPercent >= 0 ? '+' : ''}
                {summary.overallRoiPercent.toFixed(1)}%
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
              <div className="text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                Profit vs Loss
              </div>
              <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-1 truncate">
                {formatInr(summary.grossProfitRs, true)} ({summary.winningAllotmentsCount}W)
              </div>
              <div className="text-xs font-semibold text-rose-600 dark:text-rose-400 mt-0.5 truncate">
                {summary.grossLossRs < 0
                  ? `${formatInr(summary.grossLossRs)} (${summary.losingAllotmentsCount}L)`
                  : '₹0 (0L)'}
              </div>
            </div>
          </section>

          {/* Realized vs Unrealized Capital Bar + Account Spotlight Highlights */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Most Allotments Account
              </div>
              {summary.bestAccountMostAllotted ? (
                <>
                  <div className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {summary.bestAccountMostAllotted.nickname}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {summary.bestAccountMostAllotted.allotted} won ·{' '}
                    {summary.bestAccountMostAllotted.totalApplied} applied ·{' '}
                    {summary.bestAccountMostAllotted.hitRatePercent.toFixed(0)}%
                  </div>
                </>
              ) : (
                <div className="text-sm text-slate-400">—</div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Least Allotments Account
              </div>
              {summary.worstAccountLeastAllotted ? (
                <>
                  <div className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {summary.worstAccountLeastAllotted.nickname}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-rose-600 dark:text-rose-400">
                    {summary.worstAccountLeastAllotted.allotted} won ·{' '}
                    {summary.worstAccountLeastAllotted.decided} decided ·{' '}
                    {summary.worstAccountLeastAllotted.rejected} rejected
                  </div>
                </>
              ) : (
                <div className="text-sm text-slate-400">—</div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Highest Profit Account
              </div>
              {summary.bestAccountHighestPnL ? (
                <>
                  <div className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {summary.bestAccountHighestPnL.nickname}
                  </div>
                  <div
                    className={`text-xs font-mono tabular-nums ${
                      summary.bestAccountHighestPnL.netPnLRs >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatInr(summary.bestAccountHighestPnL.netPnLRs, true)} ·
                    ROI {summary.bestAccountHighestPnL.roiPercent >= 0 ? '+' : ''}
                    {summary.bestAccountHighestPnL.roiPercent.toFixed(1)}%
                  </div>
                </>
              ) : (
                <div className="text-xs text-slate-400">No allotments yet</div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Booked vs Unrealized P&amp;L
              </div>
              <div className="text-sm font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                <span
                  className={
                    summary.realizedPnLRs >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }
                >
                  {formatInr(summary.realizedPnLRs, true)}
                </span>{' '}
                <span className="text-xs font-sans font-normal text-slate-500">
                  booked
                </span>
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                {formatInr(summary.unrealizedPnLRs, true)} holding/est. · Avg{' '}
                {formatInr(summary.avgGainPerAllottedRs, true)}/win
              </div>
            </div>
          </section>

          {/* Charts Row 1: Allotment by Account + Status Breakdown */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col">
              <div className="mb-4">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  Account-Wise Allotment Comparison
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Allotted vs Not Allotted vs Awaiting count across each Demat account
                </p>
              </div>
              {accountChartData.length === 0 ? (
                <div className="h-[260px] flex items-center justify-center text-xs text-slate-500">
                  No account activity in selected range.
                </div>
              ) : (
                <div className="h-[270px] sm:h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={accountChartData}
                      margin={{ top: 8, right: 8, left: -18, bottom: 4 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={chartColors.grid}
                        vertical={false}
                      />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: chartColors.axis, fontSize: 11 }}
                        axisLine={{ stroke: chartColors.grid }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: chartColors.axis, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(value, name) => [String(value), String(name)]}
                        labelFormatter={(_, payload) =>
                          payload?.[0]?.payload?.fullName || ''
                        }
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar
                        dataKey="Allotted"
                        stackId="apps"
                        fill={chartColors.allotted}
                        radius={[0, 0, 0, 0]}
                        maxBarSize={44}
                      />
                      <Bar
                        dataKey="Not Allotted"
                        stackId="apps"
                        fill={chartColors.rejected}
                        radius={[0, 0, 0, 0]}
                        maxBarSize={44}
                      />
                      <Bar
                        dataKey="Awaiting"
                        stackId="apps"
                        fill={chartColors.awaiting}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={44}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col">
              <div className="mb-3">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  Application Status Split
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {summary.totalApplications} total applications by stage
                </p>
              </div>
              <div className="h-[210px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={summary.statusSlices}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {summary.statusSlices.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value, name) => {
                        const num = Number(value) || 0;
                        const pct =
                          summary.totalApplications > 0
                            ? ((num / summary.totalApplications) * 100).toFixed(1)
                            : '0.0';
                        return [`${num} (${pct}%)`, String(name)];
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-1.5 text-xs">
                {summary.statusSlices.map((slice) => {
                  const pct =
                    summary.totalApplications > 0
                      ? ((slice.value / summary.totalApplications) * 100).toFixed(
                          0
                        )
                      : '0';
                  return (
                    <div
                      key={slice.key}
                      className="flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: slice.color }}
                          aria-hidden="true"
                        />
                        <span className="text-slate-600 dark:text-slate-300 truncate">
                          {slice.name}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                        {slice.value} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Charts Row 2: Profit & Loss by Account + Cumulative P&L Curve */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
              <div className="mb-4">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  Profit &amp; Loss by Account (₹)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {includeGmpEstimates
                    ? 'Includes booked exits, holdings, and live GMP estimates'
                    : 'Only actual listing/exit prices (GMP estimates excluded)'}
                </p>
              </div>
              {accountChartData.every((d) => d.netPnLRs === 0) ? (
                <div className="h-[250px] flex items-center justify-center text-xs text-slate-500 text-center px-4">
                  No realized or estimated P&amp;L yet. Mark an application as Allotted or Listed Sold to plot profit &amp; loss.
                </div>
              ) : (
                <div className="h-[260px] sm:h-[280px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={accountChartData}
                      margin={{ top: 8, right: 8, left: -4, bottom: 4 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={chartColors.grid}
                        vertical={false}
                      />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: chartColors.axis, fontSize: 11 }}
                        axisLine={{ stroke: chartColors.grid }}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={formatCompactInrAxis}
                        tick={{ fill: chartColors.axis, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <ReferenceLine y={0} stroke={chartColors.axis} />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(value) => [
                          formatInr(Number(value) || 0, true),
                          'Net P&L',
                        ]}
                        labelFormatter={(_, payload) => {
                          const row = payload?.[0]?.payload;
                          return row
                            ? `${row.fullName} (ROI ${row.roiPercent >= 0 ? '+' : ''}${Number(
                                row.roiPercent
                              ).toFixed(1)}%)`
                            : '';
                        }}
                      />
                      <Bar dataKey="netPnLRs" maxBarSize={44} radius={[4, 4, 0, 0]}>
                        {accountChartData.map((entry) => (
                          <Cell
                            key={entry.fullName}
                            fill={
                              entry.netPnLRs >= 0
                                ? chartColors.profit
                                : chartColors.loss
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
              <div className="mb-4">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  Cumulative Profit &amp; Loss Timeline
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Running total across allotted IPO listing dates
                </p>
              </div>
              {summary.pnlTimeline.length === 0 ? (
                <div className="h-[250px] flex items-center justify-center text-xs text-slate-500 text-center px-4">
                  Cumulative growth chart will appear after your first allotted IPO.
                </div>
              ) : (
                <div className="h-[260px] sm:h-[280px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={summary.pnlTimeline}
                      margin={{ top: 8, right: 12, left: -4, bottom: 4 }}
                    >
                      <defs>
                        <linearGradient
                          id="allotDeskPnLGrad"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="5%"
                            stopColor={chartColors.line}
                            stopOpacity={0.28}
                          />
                          <stop
                            offset="95%"
                            stopColor={chartColors.line}
                            stopOpacity={0.0}
                          />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={chartColors.grid}
                        vertical={false}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: chartColors.axis, fontSize: 11 }}
                        axisLine={{ stroke: chartColors.grid }}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={formatCompactInrAxis}
                        tick={{ fill: chartColors.axis, fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <ReferenceLine y={0} stroke={chartColors.axis} />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(value, name) => [
                          formatInr(Number(value) || 0, true),
                          name === 'cumulativePnLRs'
                            ? 'Cumulative P&L'
                            : 'This IPO P&L',
                        ]}
                        labelFormatter={(_, payload) => {
                          const pt = payload?.[0]?.payload;
                          return pt ? `${pt.ipoName} (${pt.label})` : '';
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="cumulativePnLRs"
                        stroke={chartColors.line}
                        strokeWidth={2}
                        fill="url(#allotDeskPnLGrad)"
                        dot={{ r: 3.5, fill: chartColors.line }}
                        activeDot={{ r: 5 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </section>

          {/* Charts Row 3: Monthly Activity & Board/Category Split */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
              <div className="mb-4">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  Monthly Applications &amp; Net P&amp;L
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Applications applied vs allotted each month
                </p>
              </div>
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={summary.monthlySeries}
                    margin={{ top: 8, right: 8, left: -18, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={chartColors.grid}
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: chartColors.axis, fontSize: 11 }}
                      axisLine={{ stroke: chartColors.grid }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: chartColors.axis, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value, name, item) => {
                        if (name === 'Allotted') {
                          const pnl = Number(item?.payload?.netPnLRs) || 0;
                          return [
                            `${value} (P&L ${formatInr(pnl, true)})`,
                            'Allotted',
                          ];
                        }
                        return [String(value), String(name)];
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      dataKey="applied"
                      name="Applied"
                      fill="#3b82f6"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={36}
                    />
                    <Bar
                      dataKey="allotted"
                      name="Allotted"
                      fill={chartColors.allotted}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={36}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-5">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  Board &amp; Category Breakdown
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Hit-rate and profit split
                </p>
              </div>

              <div className="space-y-3">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  By Segment
                </div>
                {summary.boardStats.map((seg) => (
                  <div key={seg.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {seg.label}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {seg.allotted}/{seg.applied} ·{' '}
                        <strong
                          className={
                            seg.netPnLRs >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }
                        >
                          {formatInr(seg.netPnLRs, true)}
                        </strong>
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-blue-600 dark:bg-blue-500 rounded-full"
                        style={{ width: `${Math.min(100, seg.hitRatePercent)}%` }}
                      />
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      Hit-rate: {seg.hitRatePercent.toFixed(1)}% · Rejected:{' '}
                      {seg.rejected}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  By Category
                </div>
                {summary.categoryStats.map((seg) => (
                  <div
                    key={seg.label}
                    className="flex items-center justify-between text-xs gap-2"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {seg.label}
                      </span>
                      <span className="text-slate-500 ml-1.5 font-mono tabular-nums">
                        {seg.allotted}/{seg.applied} ({seg.hitRatePercent.toFixed(0)}%)
                      </span>
                    </div>
                    <span
                      className={`font-mono tabular-nums font-semibold shrink-0 ${
                        seg.netPnLRs > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : seg.netPnLRs < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {formatInr(seg.netPnLRs, true)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Best & Worst IPO Spotlight */}
          {(summary.bestIpo || summary.worstIpo) && (
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              {summary.bestIpo && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      Top Performing IPO
                    </div>
                    <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate mt-0.5">
                      {summary.bestIpo.ipo.name}
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      {summary.bestIpo.allotted}/{summary.bestIpo.accountsApplied}{' '}
                      allotted · ROI {summary.bestIpo.roiPercent >= 0 ? '+' : ''}
                      {summary.bestIpo.roiPercent.toFixed(1)}%
                    </div>
                  </div>
                  <div
                    className={`font-mono tabular-nums text-base sm:text-lg font-bold shrink-0 ${
                      summary.bestIpo.netPnLRs >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatInr(summary.bestIpo.netPnLRs, true)}
                  </div>
                </div>
              )}

              {summary.worstIpo && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      {summary.worstIpo.allotted > 0
                        ? 'Lowest Profit / Loss IPO'
                        : 'Most Rejected IPO (0 Allotments)'}
                    </div>
                    <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate mt-0.5">
                      {summary.worstIpo.ipo.name}
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      {summary.worstIpo.allotted}/{summary.worstIpo.accountsApplied}{' '}
                      allotted · {summary.worstIpo.rejected} rejected
                    </div>
                  </div>
                  <div
                    className={`font-mono tabular-nums text-base sm:text-lg font-bold shrink-0 ${
                      summary.worstIpo.netPnLRs > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : summary.worstIpo.netPnLRs < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {summary.worstIpo.allotted > 0
                      ? formatInr(summary.worstIpo.netPnLRs, true)
                      : '₹0'}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Account Leaderboard (Mobile Cards + Desktop Table) */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  Account Allotment &amp; P&amp;L Leaderboard
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Ranked by allotment count, hit-rate, or profit. Tap an account to filter charts.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  aria-label="Sort account leaderboard"
                  value={accountSort}
                  onChange={(e) =>
                    setAccountSort(e.target.value as AccountSortKey)
                  }
                  className="min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200"
                >
                  <option value="allotted">Sort: Most Allotted</option>
                  <option value="hitRate">Sort: Highest Hit-Rate</option>
                  <option value="netPnL">Sort: Highest P&amp;L</option>
                  <option value="roi">Sort: Highest ROI %</option>
                  <option value="applied">Sort: Most Applied</option>
                  <option value="rejected">Sort: Most Rejected</option>
                </select>
              </div>
            </div>

            {/* Mobile Account Leaderboard Cards */}
            <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
              {sortedAccounts.map((acc, idx) => (
                <button
                  key={acc.accountId}
                  type="button"
                  onClick={() =>
                    setAccountFilter((prev) =>
                      prev === acc.accountId ? 'ALL' : acc.accountId
                    )
                  }
                  className={`w-full text-left p-4 space-y-2.5 text-xs transition-colors ${
                    accountFilter === acc.accountId
                      ? 'bg-blue-50/60 dark:bg-blue-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                        <span className="font-mono text-slate-400 mr-1.5">
                          #{idx + 1}
                        </span>
                        {acc.nickname}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {acc.broker} · {acc.uniqueIposApplied} IPOs
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div
                        className={`text-sm font-bold ${
                          acc.netPnLRs > 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : acc.netPnLRs < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {formatInr(acc.netPnLRs, true)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        ROI {acc.roiPercent >= 0 ? '+' : ''}
                        {acc.roiPercent.toFixed(1)}%
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 font-mono tabular-nums text-center">
                    <div>
                      <div className="text-[10px] font-sans text-slate-500">
                        Applied
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {acc.totalApplied}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-sans text-slate-500">
                        Won
                      </div>
                      <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {acc.allotted}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-sans text-slate-500">
                        Lost
                      </div>
                      <div className="font-semibold text-rose-600 dark:text-rose-400">
                        {acc.rejected}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-sans text-slate-500">
                        Hit %
                      </div>
                      <div className="font-semibold text-blue-600 dark:text-blue-400">
                        {acc.hitRatePercent.toFixed(0)}%
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {/* Desktop Account Leaderboard Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 w-12">Rank</th>
                    <th className="py-2.5 px-3">Account</th>
                    <th className="py-2.5 px-3 text-right">Applied</th>
                    <th className="py-2.5 px-3 text-right">Allotted</th>
                    <th className="py-2.5 px-3 text-right">Not Allotted</th>
                    <th className="py-2.5 px-3 text-right">Awaiting</th>
                    <th className="py-2.5 px-3 w-36">Hit-Rate</th>
                    <th className="py-2.5 px-3 text-right">Allotted Cap.</th>
                    <th className="py-2.5 px-3 text-right">Booked P&amp;L</th>
                    <th className="py-2.5 px-3 text-right">Net P&amp;L</th>
                    <th className="py-2.5 px-4 text-right">ROI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {sortedAccounts.map((acc, idx) => (
                    <tr
                      key={acc.accountId}
                      onClick={() =>
                        setAccountFilter((prev) =>
                          prev === acc.accountId ? 'ALL' : acc.accountId
                        )
                      }
                      className={`cursor-pointer transition-colors ${
                        accountFilter === acc.accountId
                          ? 'bg-blue-50/70 dark:bg-blue-950/35'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">
                        #{idx + 1}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {acc.nickname}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {acc.broker} · {acc.lotsApplied}L applied
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {acc.totalApplied}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {acc.allotted}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                        {acc.rejected}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
                        {acc.awaiting}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{
                                width: `${Math.min(100, acc.hitRatePercent)}%`,
                              }}
                            />
                          </div>
                          <span className="font-mono tabular-nums w-10 text-right text-slate-700 dark:text-slate-300">
                            {acc.hitRatePercent.toFixed(0)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatInr(acc.totalAllottedCapitalRs)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            acc.realizedPnLRs > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : acc.realizedPnLRs < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-400'
                          }
                        >
                          {formatInr(acc.realizedPnLRs, true)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                        <span
                          className={
                            acc.netPnLRs > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : acc.netPnLRs < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-400'
                          }
                        >
                          {formatInr(acc.netPnLRs, true)}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {acc.totalAllottedCapitalRs > 0
                          ? `${acc.roiPercent >= 0 ? '+' : ''}${acc.roiPercent.toFixed(1)}%`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Per-IPO Profit / Loss & Allotment Table */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  IPO-Wise Profit, Loss &amp; Allotment Breakdown
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  All {summary.uniqueIposApplied} unique IPOs you applied in
                </p>
              </div>
              <select
                aria-label="Sort IPO breakdown"
                value={ipoSort}
                onChange={(e) => setIpoSort(e.target.value as IpoSortKey)}
                className="min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-800 dark:text-slate-200"
              >
                <option value="date">Sort: Latest Listing</option>
                <option value="pnl">Sort: Highest Profit</option>
                <option value="allotted">Sort: Most Allotted</option>
                <option value="applied">Sort: Most Applied</option>
              </select>
            </div>

            {/* Mobile Per-IPO Cards */}
            <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
              {sortedIpos.map((row) => (
                <div key={row.ipo.id} className="p-4 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                        {row.ipo.name}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                        {row.ipo.board} · List{' '}
                        {formatIndianDate(row.ipo.listingDate)}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      {row.allotted > 0 ? (
                        <>
                          <div
                            className={`text-sm font-bold ${
                              row.netPnLRs >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {formatInr(row.netPnLRs, true)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {row.roiPercent >= 0 ? '+' : ''}
                            {row.roiPercent.toFixed(1)}%
                            {row.isEstimatedFromGmp ? ' (GMP)' : ''}
                          </div>
                        </>
                      ) : (
                        <div className="text-slate-400">—</div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    <span>Applied: {row.accountsApplied}</span>
                    <span>·</span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      Won: {row.allotted}
                    </span>
                    <span>·</span>
                    <span className="text-rose-600 dark:text-rose-400">
                      Lost: {row.rejected}
                    </span>
                    {row.awaiting > 0 && (
                      <>
                        <span>·</span>
                        <span className="text-amber-700 dark:text-amber-400">
                          Wait: {row.awaiting}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Per-IPO Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">IPO Name</th>
                    <th className="py-2.5 px-3">Board</th>
                    <th className="py-2.5 px-3">Listing Date</th>
                    <th className="py-2.5 px-3 text-right">Applied</th>
                    <th className="py-2.5 px-3 text-right">Allotted</th>
                    <th className="py-2.5 px-3 text-right">Rejected</th>
                    <th className="py-2.5 px-3 text-right">Awaiting</th>
                    <th className="py-2.5 px-3 text-right">Invested</th>
                    <th className="py-2.5 px-3 text-right">Net P&amp;L</th>
                    <th className="py-2.5 px-4 text-right">ROI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {sortedIpos.map((row) => (
                    <tr
                      key={row.ipo.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {row.ipo.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {row.ipo.symbol} · ₹{row.ipo.issuePrice}/sh
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                        {row.ipo.board}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatIndianDate(row.ipo.listingDate)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {row.accountsApplied}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {row.allotted}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400">
                        {row.rejected}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
                        {row.awaiting}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {row.investedRs > 0 ? formatInr(row.investedRs) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                        {row.allotted > 0 ? (
                          <span
                            className={
                              row.netPnLRs >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }
                          >
                            {formatInr(row.netPnLRs, true)}
                            {row.isEstimatedFromGmp && (
                              <span className="ml-1 text-[10px] font-sans font-normal text-slate-400">
                                est.
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {row.investedRs > 0
                          ? `${row.roiPercent >= 0 ? '+' : ''}${row.roiPercent.toFixed(1)}%`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* UPI Handle Allotment & P&L Summary */}
          {summary.upiStats.length > 0 && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  UPI Handle Track Record
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Applications, allotments, and net P&amp;L grouped by UPI ID used
                </p>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {summary.upiStats.map((u) => (
                  <div
                    key={u.upiId}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 break-all">
                        {u.upiId}
                      </span>
                      <span className="text-slate-500 ml-2">{u.bankName}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono tabular-nums shrink-0">
                      <span className="text-slate-600 dark:text-slate-400">
                        {u.applied} apps
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        {u.allotted} won ({u.hitRatePercent.toFixed(0)}%)
                      </span>
                      <span className="text-rose-600 dark:text-rose-400">
                        {u.rejected} lost
                      </span>
                      <span
                        className={`font-semibold ${
                          u.netPnLRs > 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : u.netPnLRs < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {formatInr(u.netPnLRs, true)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
