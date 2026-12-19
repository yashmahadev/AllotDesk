import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Edit3,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AccountProfile,
  IpoApplication,
  IpoEvent,
  UpiMasterItem,
} from '../types/ipo';
import {
  computeAccountPerformanceSummaries,
  computeCapitalStageBreakdown,
  computeUpiBlockedSummaries,
  formatInr,
} from '../utils/ipoCalculations';

interface AccountsAndUpiViewProps {
  accounts: AccountProfile[];
  upiMaster: UpiMasterItem[];
  customTotalCapitalRs: number;
  ipos: IpoEvent[];
  applications: IpoApplication[];
  onUpdateCustomTotalCapital: (amountRs: number) => void;
  onAddUpiMaster: (
    upiId: string,
    bankName: string,
    totalCapitalLimitRs: number
  ) => void;
  onUpdateUpiMaster: (
    id: string,
    upiId: string,
    bankName: string,
    totalCapitalLimitRs: number
  ) => void;
  onDeleteUpiMaster: (id: string) => void;
  onAddAccount: (nickname: string, broker: string, upiId: string) => void;
  onUpdateAccount: (
    id: string,
    nickname: string,
    broker: string,
    upiId: string
  ) => void;
  onDeleteAccount: (id: string) => void;
  onApproveMandatesByUpi: (upiId: string) => void;
  onExportCsv: () => void;
  onExportJson: () => void;
  onImportJson: (jsonText: string) => void;
  onClearAllApplications: () => void;
}

export const AccountsAndUpiView: React.FC<AccountsAndUpiViewProps> = ({
  accounts,
  upiMaster,
  customTotalCapitalRs,
  ipos,
  applications,
  onUpdateCustomTotalCapital,
  onAddUpiMaster,
  onUpdateUpiMaster,
  onDeleteUpiMaster,
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
  onApproveMandatesByUpi,
  onExportCsv,
  onExportJson,
  onImportJson,
  onClearAllApplications,
}) => {
  // UPI Master Form State
  const [newUpiHandle, setNewUpiHandle] = useState('');
  const [newUpiBank, setNewUpiBank] = useState('');
  const [newUpiCapital, setNewUpiCapital] = useState('');
  const [editingUpiId, setEditingUpiId] = useState<string | null>(null);
  const [editUpiHandle, setEditUpiHandle] = useState('');
  const [editUpiBank, setEditUpiBank] = useState('');
  const [editUpiCapital, setEditUpiCapital] = useState('');

  // Demat Account Master Form State
  const [newAccNickname, setNewAccNickname] = useState('');
  const [newAccBroker, setNewAccBroker] = useState('Zerodha');
  const [newAccDefaultUpi, setNewAccDefaultUpi] = useState('');
  const [editingAccId, setEditingAccId] = useState<string | null>(null);
  const [editAccNickname, setEditAccNickname] = useState('');
  const [editAccBroker, setEditAccBroker] = useState('');
  const [editAccUpi, setEditAccUpi] = useState('');

  // Overall Capital Pool Override input
  const [capitalOverrideInput, setCapitalOverrideInput] = useState<string>(
    customTotalCapitalRs > 0 ? String(customTotalCapitalRs) : ''
  );

  const [copiedUpi, setCopiedUpi] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const capitalBreakdown = useMemo(
    () =>
      computeCapitalStageBreakdown(
        upiMaster,
        customTotalCapitalRs,
        ipos,
        applications
      ),
    [upiMaster, customTotalCapitalRs, ipos, applications]
  );

  const upiSummaries = useMemo(
    () => computeUpiBlockedSummaries(upiMaster, accounts, ipos, applications),
    [upiMaster, accounts, ipos, applications]
  );

  const accountSummaries = useMemo(
    () => computeAccountPerformanceSummaries(accounts, ipos, applications),
    [accounts, ipos, applications]
  );

  // Handlers for UPI IDs Master
  const handleAddUpiSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUpiHandle.trim()) return;
    onAddUpiMaster(
      newUpiHandle.trim(),
      newUpiBank.trim() || 'Primary Bank',
      Math.max(0, Number(newUpiCapital) || 0)
    );
    if (!newAccDefaultUpi) {
      setNewAccDefaultUpi(newUpiHandle.trim());
    }
    setNewUpiHandle('');
    setNewUpiBank('');
    setNewUpiCapital('');
  };

  const startEditUpi = (item: {
    id?: string;
    upiId: string;
    bankName: string;
    totalCapitalLimitRs: number;
  }) => {
    if (!item.id) return;
    setEditingUpiId(item.id);
    setEditUpiHandle(item.upiId);
    setEditUpiBank(item.bankName);
    setEditUpiCapital(String(item.totalCapitalLimitRs));
  };

  const saveEditUpi = (id: string) => {
    if (!editUpiHandle.trim()) return;
    onUpdateUpiMaster(
      id,
      editUpiHandle.trim(),
      editUpiBank.trim() || 'Primary Bank',
      Math.max(0, Number(editUpiCapital) || 0)
    );
    setEditingUpiId(null);
  };

  // Handlers for Demat Accounts Master
  const handleAddAccountSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenUpi =
      newAccDefaultUpi.trim() || (upiMaster[0]?.upiId ?? '');
    if (!newAccNickname.trim() || !chosenUpi) return;
    onAddAccount(newAccNickname.trim(), newAccBroker.trim() || 'Zerodha', chosenUpi);
    setNewAccNickname('');
  };

  const startEditAccount = (acc: AccountProfile) => {
    setEditingAccId(acc.id);
    setEditAccNickname(acc.nickname);
    setEditAccBroker(acc.broker || 'Zerodha');
    setEditAccUpi(acc.upiId);
  };

  const saveEditAccount = (id: string) => {
    if (!editAccNickname.trim() || !editAccUpi.trim()) return;
    onUpdateAccount(
      id,
      editAccNickname.trim(),
      editAccBroker.trim() || 'Zerodha',
      editAccUpi.trim()
    );
    setEditingAccId(null);
  };

  const handleCopyUpi = (upi: string) => {
    navigator.clipboard?.writeText(upi);
    setCopiedUpi(upi);
    setTimeout(() => setCopiedUpi(null), 1800);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const sumUpiLimits = upiMaster.reduce(
    (s, u) => s + (Number(u.totalCapitalLimitRs) || 0),
    0
  );

  const retailLotsAffordable = Math.max(
    0,
    Math.floor(capitalBreakdown.remainingAvailableBalanceRs / 15000)
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Section 1: Stage-Wise Money & Capital Balance Tracker */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              Capital &amp; Stage-Wise Money Tracker
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tracks total capital pool, money at each IPO stage (Pending Mandate, Blocked, Allotted, Awaiting Unblock), and exact Remaining Balance
            </p>
          </div>

          {/* Optional Custom Total Capital Pool Setting */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 text-xs">
            <span className="text-slate-600 dark:text-slate-400 font-medium">
              Total IPO Capital Budget (₹):
            </span>
            <input
              type="number"
              min={0}
              step="5000"
              placeholder={
                sumUpiLimits > 0
                  ? `Auto (${sumUpiLimits})`
                  : 'e.g. 300000'
              }
              value={capitalOverrideInput}
              onChange={(e) => {
                setCapitalOverrideInput(e.target.value);
                const val = parseFloat(e.target.value);
                onUpdateCustomTotalCapital(isNaN(val) || val < 0 ? 0 : val);
              }}
              className="w-full sm:w-44 min-h-[40px] sm:min-h-0 px-3 py-1.5 text-sm sm:text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            />
            {customTotalCapitalRs > 0 && sumUpiLimits > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCapitalOverrideInput('');
                  onUpdateCustomTotalCapital(0);
                }}
                className="text-left sm:text-center text-xs text-blue-600 dark:text-blue-400 hover:underline py-1"
              >
                Use UPI Master Sum ({formatInr(sumUpiLimits)})
              </button>
            )}
          </div>
        </div>

        {/* 6-Stage Money Breakdown Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 font-mono tabular-nums">
          <div className="p-3 sm:p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
            <div className="text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
              1. Total Pool
            </div>
            <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-1 truncate">
              {formatInr(capitalBreakdown.totalCapitalPoolRs)}
            </div>
            <div className="text-[11px] font-sans text-slate-500 mt-0.5">
              {upiMaster.length} UPI{' '}
              {upiMaster.length === 1 ? 'account' : 'accounts'}
            </div>
          </div>

          <div className="p-3 sm:p-3.5 rounded-lg border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20">
            <div className="text-[11px] font-sans font-medium text-amber-800 dark:text-amber-300">
              2. Mandate Pending
            </div>
            <div className="text-sm sm:text-base font-bold text-amber-700 dark:text-amber-400 mt-1 truncate">
              {formatInr(capitalBreakdown.stageMandatePendingRs)}
            </div>
            <div className="text-[11px] font-sans text-slate-500 mt-0.5">
              {capitalBreakdown.stageMandatePendingCount} awaiting accept
            </div>
          </div>

          <div className="p-3 sm:p-3.5 rounded-lg border border-blue-200/80 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20">
            <div className="text-[11px] font-sans font-medium text-blue-800 dark:text-blue-300">
              3. Active Blocked
            </div>
            <div className="text-sm sm:text-base font-bold text-blue-700 dark:text-blue-400 mt-1 truncate">
              {formatInr(capitalBreakdown.stageActiveBlockedRs)}
            </div>
            <div className="text-[11px] font-sans text-slate-500 mt-0.5">
              {capitalBreakdown.stageActiveBlockedCount} awaiting allotment
            </div>
          </div>

          <div className="p-3 sm:p-3.5 rounded-lg border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20">
            <div className="text-[11px] font-sans font-medium text-indigo-800 dark:text-indigo-300">
              4. Allotted
            </div>
            <div className="text-sm sm:text-base font-bold text-indigo-700 dark:text-indigo-400 mt-1 truncate">
              {formatInr(capitalBreakdown.stageAllottedDeployedRs)}
            </div>
            <div className="text-[11px] font-sans text-slate-500 mt-0.5">
              {capitalBreakdown.stageAllottedDeployedCount} active allotments
            </div>
          </div>

          <div className="p-3 sm:p-3.5 rounded-lg border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20">
            <div className="text-[11px] font-sans font-medium text-rose-800 dark:text-rose-300">
              5. Unblock Pending
            </div>
            <div className="text-sm sm:text-base font-bold text-rose-700 dark:text-rose-400 mt-1 truncate">
              {formatInr(capitalBreakdown.stageUnblockPendingRs)}
            </div>
            <div className="text-[11px] font-sans text-slate-500 mt-0.5">
              {capitalBreakdown.stageUnblockPendingCount} awaiting release
            </div>
          </div>

          <div className="p-3 sm:p-3.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40">
            <div className="text-[11px] font-sans font-semibold text-emerald-900 dark:text-emerald-200">
              6. Remaining
            </div>
            <div
              className={`text-sm sm:text-base font-bold mt-1 truncate ${
                capitalBreakdown.remainingAvailableBalanceRs >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatInr(capitalBreakdown.remainingAvailableBalanceRs)}
            </div>
            <div className="text-[11px] font-sans text-emerald-800/80 dark:text-emerald-300/80 mt-0.5">
              ~{retailLotsAffordable} retail lots free
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Master 1 — UPI IDs & Bank Balance Master */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 sm:gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              Master 1 · UPI IDs &amp; Bank Balance Master
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Register all your UPI IDs and their bank balance / capital limit once. Select them from a dropdown whenever applying to an IPO.
            </p>
          </div>

          <form
            onSubmit={handleAddUpiSubmit}
            className="grid grid-cols-1 sm:grid-cols-2 xl:flex xl:flex-wrap xl:items-center gap-2 w-full xl:w-auto"
          >
            <input
              type="text"
              required
              value={newUpiHandle}
              onChange={(e) => setNewUpiHandle(e.target.value)}
              placeholder="UPI ID (e.g. yash@okhdfcbank) *"
              className="w-full xl:w-52 min-h-[40px] sm:min-h-0 px-3 py-1.5 text-sm sm:text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={newUpiBank}
              onChange={(e) => setNewUpiBank(e.target.value)}
              placeholder="Bank / Owner (e.g. HDFC Self)"
              className="w-full xl:w-44 min-h-[40px] sm:min-h-0 px-3 py-1.5 text-sm sm:text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <input
              type="number"
              min={0}
              step="1000"
              value={newUpiCapital}
              onChange={(e) => setNewUpiCapital(e.target.value)}
              placeholder="Bank Capital ₹ (e.g. 150000)"
              className="w-full xl:w-48 min-h-[40px] sm:min-h-0 px-3 py-1.5 text-sm sm:text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add UPI to Master</span>
            </button>
          </form>
        </div>

        {upiSummaries.length === 0 ? (
          <div className="p-6 sm:p-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              No UPI IDs added in your UPI Master yet.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Add your UPI IDs and bank capital above (for example,{' '}
              <code className="font-mono">yourname@okhdfcbank</code> with
              ₹1,50,000 balance) to track blocked money and remaining balance per
              UPI handle.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile UPI Cards */}
            <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              {upiSummaries.map((u) => {
                const isEditing = Boolean(u.id && editingUpiId === u.id);

                return (
                  <div key={u.upiId} className="p-3.5 space-y-3 text-xs">
                    {isEditing && u.id ? (
                      <div className="space-y-2.5">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            UPI ID Handle
                          </label>
                          <input
                            type="text"
                            value={editUpiHandle}
                            onChange={(e) => setEditUpiHandle(e.target.value)}
                            className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono bg-white dark:bg-slate-900 border border-blue-500 rounded-lg"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Bank / Holder
                            </label>
                            <input
                              type="text"
                              value={editUpiBank}
                              onChange={(e) => setEditUpiBank(e.target.value)}
                              className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-white dark:bg-slate-900 border border-blue-500 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Bank Limit (₹)
                            </label>
                            <input
                              type="number"
                              value={editUpiCapital}
                              onChange={(e) =>
                                setEditUpiCapital(e.target.value)
                              }
                              className="w-full min-h-[40px] px-3 py-1.5 text-right text-sm font-mono bg-white dark:bg-slate-900 border border-blue-500 rounded-lg"
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => saveEditUpi(u.id!)}
                            className="flex-1 min-h-[40px] px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg"
                          >
                            Save UPI
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingUpiId(null)}
                            className="min-h-[40px] px-4 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                                {u.upiId}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyUpi(u.upiId)}
                                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md shrink-0"
                                title="Copy UPI ID"
                                aria-label={`Copy ${u.upiId}`}
                              >
                                {copiedUpi === u.upiId ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            <div className="text-slate-500 dark:text-slate-400">
                              <span className="font-medium text-slate-700 dark:text-slate-300">
                                {u.bankName}
                              </span>
                              {u.linkedAccountNicknames.length > 0 && (
                                <span className="ml-1.5">
                                  · {u.linkedAccountNicknames.join(', ')}
                                </span>
                              )}
                            </div>
                          </div>

                          {u.id && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => startEditUpi(u)}
                                className="p-2 min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 rounded-lg"
                                title="Edit UPI limit or bank label"
                                aria-label={`Edit ${u.upiId}`}
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteUpiMaster(u.id!)}
                                className="p-2 min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 rounded-lg"
                                title="Delete UPI from Master"
                                aria-label={`Delete ${u.upiId}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 font-mono tabular-nums">
                          <div>
                            <div className="text-[11px] font-sans text-slate-500">
                              Bank Limit
                            </div>
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {formatInr(u.totalCapitalLimitRs)}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[11px] font-sans text-slate-500">
                              Remaining
                            </div>
                            <div
                              className={`font-bold ${
                                u.remainingBalanceRs >= 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {formatInr(u.remainingBalanceRs)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[11px] font-sans text-slate-500">
                              Mandate Pending
                            </div>
                            <div
                              className={
                                u.pendingMandateAmountRs > 0
                                  ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                  : 'text-slate-400'
                              }
                            >
                              {formatInr(u.pendingMandateAmountRs)}
                              {u.pendingMandateCount > 0
                                ? ` (${u.pendingMandateCount})`
                                : ''}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[11px] font-sans text-slate-500">
                              Active Blocked
                            </div>
                            <div
                              className={
                                u.activeBlockedAmountRs > 0
                                  ? 'text-blue-700 dark:text-blue-400 font-semibold'
                                  : 'text-slate-400'
                              }
                            >
                              {formatInr(u.activeBlockedAmountRs)}
                            </div>
                          </div>
                        </div>

                        {u.pendingMandateCount > 0 && (
                          <button
                            type="button"
                            onClick={() => onApproveMandatesByUpi(u.upiId)}
                            className="w-full min-h-[40px] px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-100/80 dark:bg-emerald-950/80 hover:bg-emerald-200 rounded-lg"
                          >
                            Approve Pending Mandates ({u.pendingMandateCount})
                          </button>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop UPI Table */}
            <div className="hidden md:block overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">UPI ID Handle</th>
                    <th className="py-2.5 px-3">Bank / Holder</th>
                    <th className="py-2.5 px-3 text-right">
                      Total Bank Limit (₹)
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      Mandate Pending (₹)
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      Active Blocked (₹)
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      Allotted / Unblock Pending
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      Remaining Balance (₹)
                    </th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {upiSummaries.map((u) => {
                    const isEditing = Boolean(u.id && editingUpiId === u.id);

                    return (
                      <tr
                        key={u.upiId}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editUpiHandle}
                              onChange={(e) => setEditUpiHandle(e.target.value)}
                              className="px-2 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-blue-500 rounded"
                            />
                          ) : (
                            <div className="inline-flex items-center gap-2">
                              <span>{u.upiId}</span>
                              <button
                                type="button"
                                onClick={() => handleCopyUpi(u.upiId)}
                                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                                title="Copy UPI ID"
                              >
                                {copiedUpi === u.upiId ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editUpiBank}
                              onChange={(e) => setEditUpiBank(e.target.value)}
                              className="px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-blue-500 rounded"
                            />
                          ) : (
                            <div>
                              <span className="font-medium text-slate-800 dark:text-slate-200">
                                {u.bankName}
                              </span>
                              {u.linkedAccountNicknames.length > 0 && (
                                <div className="text-[11px] text-slate-500">
                                  Linked: {u.linkedAccountNicknames.join(', ')}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {isEditing ? (
                            <input
                              type="number"
                              value={editUpiCapital}
                              onChange={(e) =>
                                setEditUpiCapital(e.target.value)
                              }
                              className="w-28 px-2 py-1 text-right text-xs font-mono bg-white dark:bg-slate-900 border border-blue-500 rounded"
                            />
                          ) : (
                            formatInr(u.totalCapitalLimitRs)
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {u.pendingMandateAmountRs > 0 ? (
                            <span className="text-amber-700 dark:text-amber-400 font-semibold">
                              {formatInr(u.pendingMandateAmountRs)} (
                              {u.pendingMandateCount})
                            </span>
                          ) : (
                            <span className="text-slate-400">₹0</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {u.activeBlockedAmountRs > 0 ? (
                            <span className="text-blue-700 dark:text-blue-400 font-semibold">
                              {formatInr(u.activeBlockedAmountRs)}
                            </span>
                          ) : (
                            <span className="text-slate-400">₹0</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {u.allottedDeployedAmountRs +
                            u.unblockPendingAmountRs >
                          0 ? (
                            <span className="text-indigo-700 dark:text-indigo-400 font-medium">
                              {formatInr(
                                u.allottedDeployedAmountRs +
                                  u.unblockPendingAmountRs
                              )}
                            </span>
                          ) : (
                            <span className="text-slate-400">₹0</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <span
                            className={`font-bold ${
                              u.remainingBalanceRs >= 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {formatInr(u.remainingBalanceRs)}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {u.pendingMandateCount > 0 && (
                              <button
                                type="button"
                                onClick={() => onApproveMandatesByUpi(u.upiId)}
                                className="px-2 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-100/80 dark:bg-emerald-950/80 hover:bg-emerald-200 rounded"
                              >
                                Approve ({u.pendingMandateCount})
                              </button>
                            )}
                            {isEditing && u.id ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => saveEditUpi(u.id!)}
                                  className="px-2.5 py-1 text-xs font-medium text-white bg-blue-600 rounded"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingUpiId(null)}
                                  className="px-2 py-1 text-xs text-slate-500"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              u.id && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => startEditUpi(u)}
                                    className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 rounded"
                                    title="Edit UPI limit or bank label"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteUpiMaster(u.id!)}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                                    title="Delete UPI from Master"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )
                            )}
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
      </section>

      {/* Section 3: Master 2 — Demat Accounts Master */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 sm:gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              Master 2 · Demat Accounts Master
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Save all family/friend Demat accounts and link each to a default UPI ID from Master 1
            </p>
          </div>

          <form
            onSubmit={handleAddAccountSubmit}
            className="grid grid-cols-1 sm:grid-cols-2 xl:flex xl:flex-wrap xl:items-center gap-2 w-full xl:w-auto"
          >
            <input
              type="text"
              required
              value={newAccNickname}
              onChange={(e) => setNewAccNickname(e.target.value)}
              placeholder="Account Holder Name (e.g. Yash) *"
              className="w-full xl:w-48 min-h-[40px] sm:min-h-0 px-3 py-1.5 text-sm sm:text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <select
              value={newAccBroker}
              onChange={(e) => setNewAccBroker(e.target.value)}
              className="w-full xl:w-auto min-h-[40px] sm:min-h-0 px-3 py-1.5 text-sm sm:text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="Zerodha">Zerodha</option>
              <option value="Groww">Groww</option>
              <option value="AngelOne">AngelOne</option>
              <option value="Upstox">Upstox</option>
              <option value="Dhan">Dhan</option>
              <option value="Motilal Oswal">Motilal Oswal</option>
              <option value="ICICI Direct">ICICI Direct</option>
              <option value="Kotak Neo">Kotak Neo</option>
              <option value="Other Broker">Other Broker</option>
            </select>

            {upiMaster.length > 0 ? (
              <select
                value={newAccDefaultUpi || upiMaster[0]?.upiId || ''}
                onChange={(e) => setNewAccDefaultUpi(e.target.value)}
                className="w-full xl:w-auto min-h-[40px] sm:min-h-0 px-3 py-1.5 text-sm sm:text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              >
                {upiMaster.map((u) => (
                  <option key={u.id} value={u.upiId}>
                    {u.upiId} ({u.bankName})
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                required
                value={newAccDefaultUpi}
                onChange={(e) => setNewAccDefaultUpi(e.target.value)}
                placeholder="Default UPI ID (e.g. yash@okicici) *"
                className="w-full xl:w-52 min-h-[40px] sm:min-h-0 px-3 py-1.5 text-sm sm:text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            )}

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Account to Master</span>
            </button>
          </form>
        </div>

        {accountSummaries.length === 0 ? (
          <div className="p-6 sm:p-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              No Demat Accounts added in your Accounts Master yet.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Add your Demat accounts above so you can select them with 1 click whenever you apply in any live IPO.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Account Cards */}
            <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              {accountSummaries.map((summary) => {
                const { account } = summary;
                const isEditing = editingAccId === account.id;

                return (
                  <div key={account.id} className="p-3.5 space-y-3 text-xs">
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Holder Name
                            </label>
                            <input
                              type="text"
                              value={editAccNickname}
                              onChange={(e) =>
                                setEditAccNickname(e.target.value)
                              }
                              className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-white dark:bg-slate-900 border border-blue-500 rounded-lg"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Broker
                            </label>
                            <input
                              type="text"
                              value={editAccBroker}
                              onChange={(e) => setEditAccBroker(e.target.value)}
                              className="w-full min-h-[40px] px-3 py-1.5 text-sm bg-white dark:bg-slate-900 border border-blue-500 rounded-lg"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            Default Linked UPI ID
                          </label>
                          {upiMaster.length > 0 ? (
                            <select
                              value={editAccUpi}
                              onChange={(e) => setEditAccUpi(e.target.value)}
                              className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono bg-white dark:bg-slate-900 border border-blue-500 rounded-lg"
                            >
                              {upiMaster.map((u) => (
                                <option key={u.id} value={u.upiId}>
                                  {u.upiId}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={editAccUpi}
                              onChange={(e) => setEditAccUpi(e.target.value)}
                              className="w-full min-h-[40px] px-3 py-1.5 text-sm font-mono bg-white dark:bg-slate-900 border border-blue-500 rounded-lg"
                            />
                          )}
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => saveEditAccount(account.id)}
                            className="flex-1 min-h-[40px] px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg"
                          >
                            Save Account
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingAccId(null)}
                            className="min-h-[40px] px-4 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                              {account.nickname}
                              <span className="ml-1.5 text-xs font-normal text-slate-500">
                                · {account.broker || '—'}
                              </span>
                            </div>
                            <div className="font-mono text-slate-600 dark:text-slate-400 truncate mt-0.5">
                              {account.upiId}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditAccount(account)}
                              className="p-2 min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 rounded-lg"
                              title="Edit Demat account"
                              aria-label={`Edit ${account.nickname}`}
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteAccount(account.id)}
                              className="p-2 min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 rounded-lg"
                              title="Delete Demat account"
                              aria-label={`Delete ${account.nickname}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 font-mono tabular-nums">
                          <div>
                            <div className="text-[11px] font-sans text-slate-500">
                              Applied / Won
                            </div>
                            <div className="text-slate-900 dark:text-slate-100">
                              {summary.totalAppliedCount} ·{' '}
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                {summary.allottedCount} won
                              </span>{' '}
                              <span className="text-slate-500">
                                ({summary.hitRatePercent.toFixed(0)}%)
                              </span>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[11px] font-sans text-slate-500">
                              Blocked / Net P&amp;L
                            </div>
                            <div className="text-blue-700 dark:text-blue-400 font-medium">
                              {formatInr(summary.currentlyBlockedRs)}
                            </div>
                            <div
                              className={`font-semibold ${
                                summary.realizedAndUnrealizedGainRs > 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : summary.realizedAndUnrealizedGainRs < 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-slate-400'
                              }`}
                            >
                              {formatInr(
                                summary.realizedAndUnrealizedGainRs,
                                true
                              )}
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Account Table */}
            <div className="hidden md:block overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">Demat Account Holder</th>
                    <th className="py-2.5 px-3">Broker</th>
                    <th className="py-2.5 px-3">Default Linked UPI ID</th>
                    <th className="py-2.5 px-3 text-right">IPOs Applied</th>
                    <th className="py-2.5 px-3 text-right">
                      Allotted / Hit-Rate
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      Currently Blocked / Deployed ₹
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      Net Listing Gain P&amp;L
                    </th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {accountSummaries.map((summary) => {
                    const { account } = summary;
                    const isEditing = editingAccId === account.id;

                    return (
                      <tr
                        key={account.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editAccNickname}
                              onChange={(e) =>
                                setEditAccNickname(e.target.value)
                              }
                              className="px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-blue-500 rounded"
                            />
                          ) : (
                            account.nickname
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editAccBroker}
                              onChange={(e) => setEditAccBroker(e.target.value)}
                              className="w-28 px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-blue-500 rounded"
                            />
                          ) : (
                            account.broker || '—'
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {isEditing ? (
                            upiMaster.length > 0 ? (
                              <select
                                value={editAccUpi}
                                onChange={(e) => setEditAccUpi(e.target.value)}
                                className="px-2 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-blue-500 rounded"
                              >
                                {upiMaster.map((u) => (
                                  <option key={u.id} value={u.upiId}>
                                    {u.upiId}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type="text"
                                value={editAccUpi}
                                onChange={(e) => setEditAccUpi(e.target.value)}
                                className="px-2 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-blue-500 rounded"
                              />
                            )
                          ) : (
                            account.upiId
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {summary.totalAppliedCount}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            {summary.allottedCount} won
                          </span>
                          <span className="text-slate-400 mx-1">·</span>
                          <span className="text-slate-500">
                            {summary.hitRatePercent.toFixed(0)}%
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {summary.currentlyBlockedRs > 0 ? (
                            <span className="font-medium text-blue-700 dark:text-blue-400">
                              {formatInr(summary.currentlyBlockedRs)}
                            </span>
                          ) : (
                            <span className="text-slate-400">₹0</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              summary.realizedAndUnrealizedGainRs > 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : summary.realizedAndUnrealizedGainRs < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-400'
                            }`}
                          >
                            {formatInr(
                              summary.realizedAndUnrealizedGainRs,
                              true
                            )}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => saveEditAccount(account.id)}
                                className="px-2.5 py-1 text-xs font-medium text-white bg-blue-600 rounded"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingAccId(null)}
                                className="px-2 py-1 text-xs text-slate-600 dark:text-slate-400"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEditAccount(account)}
                                className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 rounded"
                                title="Edit Demat account"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteAccount(account.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                                title="Delete Demat account"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Section 4: CSV Export & JSON Backup Panel */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Data Backup &amp; Spreadsheet Export
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Export your IPO applications, accounts master, and UPI master to CSV or JSON snapshot anytime.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Backup JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Restore JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />

          {applications.length > 0 && (
            <button
              type="button"
              onClick={onClearAllApplications}
              className="inline-flex items-center justify-center min-h-[40px] sm:min-h-0 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 rounded-lg transition-colors whitespace-nowrap"
            >
              Clear All Apps
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
