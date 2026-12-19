import React, { useMemo, useState } from 'react';
import { CheckSquare, Plus, Square, X } from 'lucide-react';
import {
  AccountProfile,
  ApplicationStatus,
  InvestorCategory,
  IpoApplication,
  IpoEvent,
  UpiBlockedSummary,
  UpiMasterItem,
} from '../types/ipo';
import { formatInr, getLotAmountRs } from '../utils/ipoCalculations';

interface BatchApplyModalProps {
  ipo: IpoEvent;
  accounts: AccountProfile[];
  upiMaster: UpiMasterItem[];
  upiSummaries: UpiBlockedSummary[];
  existingApplications: IpoApplication[];
  referenceDateIso: string;
  onClose: () => void;
  onSaveBatchApplications: (
    ipoId: string,
    updatedRows: Array<{
      accountId: string;
      applied: boolean;
      upiIdUsed: string;
      category: InvestorCategory;
      lotsApplied: number;
      lotsAllotted: number;
      status: ApplicationStatus;
      exitPriceRs?: number;
      remarks?: string;
    }>
  ) => void;
  onQuickAddAccountAndUpi: (
    nickname: string,
    broker: string,
    upiId: string,
    bankCapitalLimitRs: number
  ) => AccountProfile;
}

interface DraftRow {
  accountId: string;
  nickname: string;
  broker: string;
  defaultUpiId: string;
  applied: boolean;
  upiIdUsed: string;
  category: InvestorCategory;
  lotsApplied: number;
  lotsAllotted: number;
  status: ApplicationStatus;
  exitPriceRs: string;
  remarks: string;
}

export const BatchApplyModal: React.FC<BatchApplyModalProps> = ({
  ipo,
  accounts,
  upiMaster,
  upiSummaries,
  existingApplications,
  onClose,
  onSaveBatchApplications,
  onQuickAddAccountAndUpi,
}) => {
  const existingMap = useMemo(
    () => new Map(existingApplications.map((a) => [a.accountId, a])),
    [existingApplications]
  );

  const [rows, setRows] = useState<DraftRow[]>(() =>
    accounts.map((acc) => {
      const existing = existingMap.get(acc.id);
      return {
        accountId: acc.id,
        nickname: acc.nickname,
        broker: acc.broker || 'Zerodha',
        defaultUpiId: acc.upiId,
        applied: Boolean(existing),
        upiIdUsed: existing?.upiIdUsed || acc.upiId,
        category: existing?.category || 'Retail',
        lotsApplied: existing?.lotsApplied || 1,
        lotsAllotted: existing?.lotsAllotted || 0,
        status: existing?.status || 'MANDATE_APPROVED',
        exitPriceRs:
          existing?.exitPriceRs !== undefined ? String(existing.exitPriceRs) : '',
        remarks: existing?.remarks || '',
      };
    })
  );

  // Quick Add New Account + UPI to Master inline inside the modal
  const [newAccNickname, setNewAccNickname] = useState('');
  const [newAccBroker, setNewAccBroker] = useState('Zerodha');
  const [newAccUpi, setNewAccUpi] = useState('');
  const [newUpiCapitalLimit, setNewUpiCapitalLimit] = useState('');

  const upiSummaryMap = useMemo(
    () =>
      new Map(
        upiSummaries.map((u) => [u.upiId.trim().toLowerCase(), u])
      ),
    [upiSummaries]
  );

  // Combined list of all UPI IDs from UPI Master + Accounts Master
  const selectableUpiOptions = useMemo(() => {
    const map = new Map<
      string,
      { upiId: string; bankName: string; remainingRs: number; hasLimit: boolean }
    >();

    for (const u of upiMaster) {
      const key = u.upiId.trim().toLowerCase();
      const summary = upiSummaryMap.get(key);
      map.set(key, {
        upiId: u.upiId.trim(),
        bankName: u.bankName || 'Bank',
        remainingRs: summary ? summary.remainingBalanceRs : u.totalCapitalLimitRs,
        hasLimit: u.totalCapitalLimitRs > 0,
      });
    }

    for (const acc of accounts) {
      const key = acc.upiId.trim().toLowerCase();
      if (key && !map.has(key)) {
        const summary = upiSummaryMap.get(key);
        map.set(key, {
          upiId: acc.upiId.trim(),
          bankName: 'Account UPI',
          remainingRs: summary ? summary.remainingBalanceRs : 0,
          hasLimit: false,
        });
      }
    }

    for (const r of rows) {
      const key = r.upiIdUsed.trim().toLowerCase();
      if (key && !map.has(key)) {
        map.set(key, {
          upiId: r.upiIdUsed.trim(),
          bankName: 'Custom UPI',
          remainingRs: 0,
          hasLimit: false,
        });
      }
    }

    return Array.from(map.values());
  }, [upiMaster, accounts, rows, upiSummaryMap]);

  const lotAmountRs = getLotAmountRs(ipo);

  const updateRow = (accountId: string, patch: Partial<DraftRow>) => {
    setRows((prev) =>
      prev.map((r) => (r.accountId === accountId ? { ...r, ...patch } : r))
    );
  };

  const toggleSelectAll = () => {
    const allSelected = rows.length > 0 && rows.every((r) => r.applied);
    setRows((prev) => prev.map((r) => ({ ...r, applied: !allSelected })));
  };

  const handleSetAllSelectedStatus = (status: ApplicationStatus) => {
    setRows((prev) =>
      prev.map((r) =>
        r.applied
          ? {
              ...r,
              status,
              lotsAllotted:
                status === 'ALLOTTED' ||
                status === 'LISTED_HOLDING' ||
                status === 'LISTED_SOLD'
                  ? r.lotsAllotted > 0
                    ? r.lotsAllotted
                    : r.lotsApplied
                  : 0,
            }
          : r
      )
    );
  };

  const handleQuickAddAccountSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenUpi =
      newAccUpi.trim() || selectableUpiOptions[0]?.upiId || '';
    if (!newAccNickname.trim() || !chosenUpi) return;

    const created = onQuickAddAccountAndUpi(
      newAccNickname.trim(),
      newAccBroker.trim() || 'Zerodha',
      chosenUpi,
      Math.max(0, Number(newUpiCapitalLimit) || 0)
    );

    setRows((prev) => [
      ...prev,
      {
        accountId: created.id,
        nickname: created.nickname,
        broker: created.broker || 'Zerodha',
        defaultUpiId: created.upiId,
        applied: true,
        upiIdUsed: created.upiId,
        category: 'Retail',
        lotsApplied: 1,
        lotsAllotted: 0,
        status: 'MANDATE_APPROVED',
        exitPriceRs: '',
        remarks: '',
      },
    ]);
    setNewAccNickname('');
    setNewAccUpi('');
    setNewUpiCapitalLimit('');
  };

  const selectedCount = rows.filter((r) => r.applied).length;
  const totalSelectedCapitalRs = rows
    .filter((r) => r.applied)
    .reduce((sum, r) => sum + r.lotsApplied * lotAmountRs, 0);

  const handleSave = () => {
    onSaveBatchApplications(
      ipo.id,
      rows.map((r) => ({
        accountId: r.accountId,
        applied: r.applied,
        upiIdUsed: r.upiIdUsed.trim() || r.defaultUpiId,
        category: r.category,
        lotsApplied: Math.max(1, Number(r.lotsApplied) || 1),
        lotsAllotted: Math.max(0, Number(r.lotsAllotted) || 0),
        status: r.status,
        exitPriceRs:
          r.exitPriceRs.trim() !== '' && !isNaN(Number(r.exitPriceRs))
            ? Number(r.exitPriceRs)
            : undefined,
        remarks: r.remarks.trim() || undefined,
      }))
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="batch-apply-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-5xl shadow-xl overflow-hidden my-8">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
          <div>
            <div className="text-xs text-blue-600 dark:text-blue-400 font-semibold">
              Apply Using Saved Demat Accounts Master &amp; UPI IDs Master
            </div>
            <h2
              id="batch-apply-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5"
            >
              {ipo.name} ({ipo.symbol})
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums mt-1">
              <span>{ipo.board}</span>
              <span aria-hidden="true">·</span>
              <span>Issue Price: ₹{ipo.issuePrice}/sh</span>
              <span aria-hidden="true">·</span>
              <span>
                1 Lot: {ipo.lotSize} sh ({formatInr(lotAmountRs)})
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700 dark:text-emerald-400">
                Live GMP: +₹{ipo.gmpRs}/sh
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Open: {ipo.openDate} to {ipo.closeDate}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Batch Action Bar */}
        {rows.length > 0 && (
          <div className="px-6 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={toggleSelectAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
              >
                {rows.every((r) => r.applied) ? (
                  <>
                    <CheckSquare className="w-3.5 h-3.5 text-blue-600" />
                    <span>Unselect All Accounts</span>
                  </>
                ) : (
                  <>
                    <Square className="w-3.5 h-3.5" />
                    <span>Select All {rows.length} Accounts</span>
                  </>
                )}
              </button>

              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {selectedCount} selected · Total Money Needed:{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {formatInr(totalSelectedCapitalRs)}
                </strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-500 mr-1">
                Set selected stage:
              </span>
              <button
                type="button"
                onClick={() => handleSetAllSelectedStatus('MANDATE_PENDING')}
                className="px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 rounded transition-colors"
              >
                Mandate Pending
              </button>
              <button
                type="button"
                onClick={() => handleSetAllSelectedStatus('MANDATE_APPROVED')}
                className="px-2.5 py-1 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 rounded transition-colors"
              >
                Mandate Approved (Blocked)
              </button>
              <button
                type="button"
                onClick={() => handleSetAllSelectedStatus('REFUNDED')}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded transition-colors"
              >
                Not Allotted (Refunded)
              </button>
            </div>
          </div>
        )}

        {/* Accounts Checklist Table or Empty Master Prompt */}
        {rows.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              No Demat Accounts in your Master list yet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
              Add your first Demat Account and UPI ID below—it will be saved permanently in your Accounts &amp; UPI Master so you can select it in 1 click for all future IPOs.
            </p>
          </div>
        ) : (
          <div className="max-h-[55vh] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 z-10">
                <tr>
                  <th className="py-2.5 px-4 w-10">Apply</th>
                  <th className="py-2.5 px-3">Demat Account (Master)</th>
                  <th className="py-2.5 px-3">
                    Select UPI ID from UPI Master
                  </th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3 w-20">Lots</th>
                  <th className="py-2.5 px-3 text-right">Amount (₹)</th>
                  <th className="py-2.5 px-3">Stage / Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {rows.map((row) => {
                  const rowAmountRs = row.lotsApplied * lotAmountRs;
                  return (
                    <tr
                      key={row.accountId}
                      className={`transition-colors ${
                        row.applied
                          ? 'bg-blue-50/30 dark:bg-blue-950/20'
                          : 'opacity-65 hover:opacity-100'
                      }`}
                    >
                      <td className="py-2.5 px-4">
                        <input
                          type="checkbox"
                          checked={row.applied}
                          onChange={(e) =>
                            updateRow(row.accountId, {
                              applied: e.target.checked,
                            })
                          }
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>
                      <td
                        className="py-2.5 px-3 cursor-pointer"
                        onClick={() =>
                          updateRow(row.accountId, { applied: !row.applied })
                        }
                      >
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {row.nickname}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.broker}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        {selectableUpiOptions.length > 0 ? (
                          <select
                            value={row.upiIdUsed}
                            onChange={(e) =>
                              updateRow(row.accountId, {
                                upiIdUsed: e.target.value,
                                applied: true,
                              })
                            }
                            className="w-full max-w-[260px] px-2.5 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-blue-500"
                          >
                            {selectableUpiOptions.map((opt) => (
                              <option key={opt.upiId} value={opt.upiId}>
                                {opt.upiId}
                                {opt.hasLimit
                                  ? ` (Rem: ${formatInr(opt.remainingRs)})`
                                  : ` (${opt.bankName})`}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={row.upiIdUsed}
                            onChange={(e) =>
                              updateRow(row.accountId, {
                                upiIdUsed: e.target.value,
                                applied: true,
                              })
                            }
                            placeholder="user@upi"
                            className="w-full max-w-[210px] px-2.5 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                          />
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          value={row.category}
                          onChange={(e) => {
                            const cat = e.target.value as InvestorCategory;
                            const suggestedLots =
                              cat === 'sHNI'
                                ? Math.max(14, row.lotsApplied)
                                : cat === 'bHNI'
                                ? Math.max(68, row.lotsApplied)
                                : row.lotsApplied;
                            updateRow(row.accountId, {
                              category: cat,
                              lotsApplied: suggestedLots,
                              applied: true,
                            });
                          }}
                          className="px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200"
                        >
                          <option value="Retail">Retail (&lt;₹2L)</option>
                          <option value="sHNI">sHNI (₹2L–₹10L)</option>
                          <option value="bHNI">bHNI (&gt;₹10L)</option>
                          <option value="Shareholder">Shareholder</option>
                          <option value="Employee">Employee</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          min={1}
                          max={500}
                          value={row.lotsApplied}
                          onChange={(e) =>
                            updateRow(row.accountId, {
                              lotsApplied: Math.max(
                                1,
                                parseInt(e.target.value, 10) || 1
                              ),
                              applied: true,
                            })
                          }
                          className="w-16 px-2 py-1 text-xs font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {row.applied ? formatInr(rowAmountRs) : '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          value={row.status}
                          onChange={(e) => {
                            const nextStatus =
                              e.target.value as ApplicationStatus;
                            updateRow(row.accountId, {
                              status: nextStatus,
                              applied: true,
                              lotsAllotted:
                                nextStatus === 'ALLOTTED' ||
                                nextStatus === 'LISTED_HOLDING' ||
                                nextStatus === 'LISTED_SOLD'
                                  ? row.lotsAllotted > 0
                                    ? row.lotsAllotted
                                    : row.lotsApplied
                                  : 0,
                            });
                          }}
                          className="px-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200"
                        >
                          <option value="MANDATE_PENDING">
                            Mandate Pending (Wait 5 PM)
                          </option>
                          <option value="MANDATE_APPROVED">
                            Mandate Approved (Blocked)
                          </option>
                          <option value="ALLOTTED">Allotted</option>
                          <option value="NOT_ALLOTTED_REFUND_PENDING">
                            Not Allotted · Unblock Pending
                          </option>
                          <option value="REFUNDED">
                            Not Allotted · Refunded
                          </option>
                          <option value="LISTED_HOLDING">
                            Listed · Holding
                          </option>
                          <option value="LISTED_SOLD">
                            Listed · Sold (Booked)
                          </option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Inline Quick-Add New Account + UPI to Master */}
        <form
          onSubmit={handleQuickAddAccountSubmit}
          className="px-6 py-3 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Add New Account &amp; UPI to Master:
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              required
              value={newAccNickname}
              onChange={(e) => setNewAccNickname(e.target.value)}
              placeholder="Account Name (e.g. Yash) *"
              className="w-40 px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <select
              value={newAccBroker}
              onChange={(e) => setNewAccBroker(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="Zerodha">Zerodha</option>
              <option value="Groww">Groww</option>
              <option value="AngelOne">AngelOne</option>
              <option value="Upstox">Upstox</option>
              <option value="Dhan">Dhan</option>
              <option value="Other">Other</option>
            </select>
            <input
              type="text"
              required={selectableUpiOptions.length === 0}
              value={newAccUpi}
              onChange={(e) => setNewAccUpi(e.target.value)}
              placeholder="UPI ID (e.g. yash@okhdfcbank) *"
              className="w-48 px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <input
              type="number"
              min={0}
              step="1000"
              value={newUpiCapitalLimit}
              onChange={(e) => setNewUpiCapitalLimit(e.target.value)}
              placeholder="Bank Balance ₹ (opt)"
              className="w-36 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/80 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save to Master &amp; Select</span>
            </button>
          </div>
        </form>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Select existing Demat accounts and pick any UPI ID from your UPI Master dropdown.
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
            >
              Save Applications ({selectedCount} Accounts)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
