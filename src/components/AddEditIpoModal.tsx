import React, { useState } from 'react';
import { X } from 'lucide-react';
import { formatIsoDateOffset } from '../data/seedData';
import { IpoBoardType, IpoEvent } from '../types/ipo';
import { formatInr } from '../utils/ipoCalculations';

interface AddEditIpoModalProps {
  initialIpo?: IpoEvent | null;
  referenceDateIso: string;
  onClose: () => void;
  onSaveIpo: (ipoData: Omit<IpoEvent, 'id'>, existingId?: string) => void;
}

export const AddEditIpoModal: React.FC<AddEditIpoModalProps> = ({
  initialIpo,
  referenceDateIso,
  onClose,
  onSaveIpo,
}) => {
  const parseRefDate = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  };

  const baseRefDate = parseRefDate(referenceDateIso);

  const [name, setName] = useState(initialIpo?.name || '');
  const [symbol, setSymbol] = useState(initialIpo?.symbol || '');
  const [board, setBoard] = useState<IpoBoardType>(
    initialIpo?.board || 'Mainboard'
  );
  const [issuePrice, setIssuePrice] = useState<string>(
    initialIpo ? String(initialIpo.issuePrice) : ''
  );
  const [lotSize, setLotSize] = useState<string>(
    initialIpo ? String(initialIpo.lotSize) : ''
  );
  const [gmpRs, setGmpRs] = useState<string>(
    initialIpo ? String(initialIpo.gmpRs) : '0'
  );
  const [listingPriceRs, setListingPriceRs] = useState<string>(
    initialIpo?.listingPriceRs ? String(initialIpo.listingPriceRs) : ''
  );
  const [registrar, setRegistrar] = useState<string>(
    initialIpo?.registrar || 'Link Intime India'
  );
  const [openDate, setOpenDate] = useState<string>(
    initialIpo?.openDate || referenceDateIso
  );
  const [closeDate, setCloseDate] = useState<string>(
    initialIpo?.closeDate || formatIsoDateOffset(baseRefDate, 2)
  );
  const [allotmentDate, setAllotmentDate] = useState<string>(
    initialIpo?.allotmentDate || formatIsoDateOffset(baseRefDate, 3)
  );
  const [refundDate, setRefundDate] = useState<string>(
    initialIpo?.refundDate || formatIsoDateOffset(baseRefDate, 4)
  );
  const [listingDate, setListingDate] = useState<string>(
    initialIpo?.listingDate || formatIsoDateOffset(baseRefDate, 5)
  );
  const [notes, setNotes] = useState<string>(initialIpo?.notes || '');

  // Auto-calculate Close (+2d), Allotment (+3d), Refund (+4d), Listing (+5d) from Open Date
  const handleAutoFillStandardTPlus3 = (newOpenIso: string) => {
    setOpenDate(newOpenIso);
    if (!newOpenIso) return;
    const openObj = parseRefDate(newOpenIso);
    setCloseDate(formatIsoDateOffset(openObj, 2));
    setAllotmentDate(formatIsoDateOffset(openObj, 3));
    setRefundDate(formatIsoDateOffset(openObj, 4));
    setListingDate(formatIsoDateOffset(openObj, 5));
  };

  const computedLotAmount =
    (Number(issuePrice) || 0) * (Number(lotSize) || 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    onSaveIpo(
      {
        name: name.trim(),
        symbol:
          symbol.trim().toUpperCase() ||
          name.trim().slice(0, 8).toUpperCase().replace(/\s+/g, ''),
        board,
        issuePrice: Math.max(1, Number(issuePrice) || 100),
        lotSize: Math.max(1, Number(lotSize) || 1),
        gmpRs: Number(gmpRs) || 0,
        listingPriceRs:
          listingPriceRs.trim() !== '' && !isNaN(Number(listingPriceRs))
            ? Number(listingPriceRs)
            : undefined,
        registrar: registrar.trim() || 'Link Intime India',
        openDate,
        closeDate,
        allotmentDate,
        refundDate,
        listingDate,
        notes: notes.trim() || undefined,
      },
      initialIpo?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-edit-ipo-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl shadow-xl overflow-hidden my-8">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
          <div>
            <h2
              id="add-edit-ipo-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              {initialIpo
                ? `Edit IPO Details & Dates — ${initialIpo.name}`
                : 'Add Indian Market IPO'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Track all 5 Indian IPO dates: Open, Close, Allotment, Refund/Unblock, and Listing
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Basic IPO Info */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                IPO Company Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ather Energy Ltd"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                NSE/BSE Symbol
              </label>
              <input
                type="text"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                placeholder="e.g. ATHER"
                className="w-full px-3 py-2 text-xs font-mono uppercase bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Board, Price, Lot Size, GMP */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Board Segment
              </label>
              <select
                value={board}
                onChange={(e) => setBoard(e.target.value as IpoBoardType)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="Mainboard">Mainboard (NSE/BSE)</option>
                <option value="SME">SME IPO</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Cutoff Issue Price (₹) *
              </label>
              <input
                type="number"
                required
                min={1}
                step="0.5"
                value={issuePrice}
                onChange={(e) => setIssuePrice(e.target.value)}
                placeholder="e.g. 279"
                className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Lot Size (Shares) *
              </label>
              <input
                type="number"
                required
                min={1}
                value={lotSize}
                onChange={(e) => setLotSize(e.target.value)}
                placeholder="e.g. 53"
                className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Expected GMP (₹/sh)
              </label>
              <input
                type="number"
                step="0.5"
                value={gmpRs}
                onChange={(e) => setGmpRs(e.target.value)}
                placeholder="e.g. 85"
                className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums">
            <span>
              1 Retail Lot Amount:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {formatInr(computedLotAmount)}
              </strong>
            </span>
            <span>
              Est. Listing Gain / Lot:{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">
                {formatInr((Number(gmpRs) || 0) * (Number(lotSize) || 0), true)}
              </strong>
            </span>
          </div>

          {/* 5 Lifecycle Dates Section */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                5-Phase Date-Wise Schedule
              </span>
              <button
                type="button"
                onClick={() => handleAutoFillStandardTPlus3(openDate)}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Auto-fill T+3 dates from Open Date
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  1. Open Date *
                </label>
                <input
                  type="date"
                  required
                  value={openDate}
                  onChange={(e) => handleAutoFillStandardTPlus3(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  2. Close Date *
                </label>
                <input
                  type="date"
                  required
                  value={closeDate}
                  onChange={(e) => setCloseDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  3. Allotment Date *
                </label>
                <input
                  type="date"
                  required
                  value={allotmentDate}
                  onChange={(e) => setAllotmentDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  4. Refund Date *
                </label>
                <input
                  type="date"
                  required
                  value={refundDate}
                  onChange={(e) => setRefundDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  5. Listing Date *
                </label>
                <input
                  type="date"
                  required
                  value={listingDate}
                  onChange={(e) => setListingDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {/* Registrar & Actual Listing Price */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                IPO Registrar (For Allotment Check)
              </label>
              <select
                value={registrar}
                onChange={(e) => setRegistrar(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="Link Intime India">Link Intime India</option>
                <option value="KFin Technologies">KFin Technologies</option>
                <option value="Bigshare Services">Bigshare Services</option>
                <option value="Purva Sharegistry">Purva Sharegistry</option>
                <option value="Skyline Financial">Skyline Financial</option>
                <option value="MAS Services">MAS Services</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Actual Listing Price (₹, optional if listed)
              </label>
              <input
                type="number"
                step="0.5"
                value={listingPriceRs}
                onChange={(e) => setListingPriceRs(e.target.value)}
                placeholder="Leave blank if not listed yet"
                className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
            >
              {initialIpo ? 'Save IPO Changes' : 'Add IPO to Tracker'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
