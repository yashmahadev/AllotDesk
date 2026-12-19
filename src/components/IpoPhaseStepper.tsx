import React from 'react';
import { IpoEvent, MilestoneType } from '../types/ipo';
import { formatShortDateWithWeekday } from '../utils/ipoCalculations';

interface IpoPhaseStepperProps {
  ipo: IpoEvent;
  referenceDateIso: string;
  highlightedMilestone?: MilestoneType;
}

export const IpoPhaseStepper: React.FC<IpoPhaseStepperProps> = ({
  ipo,
  referenceDateIso,
  highlightedMilestone,
}) => {
  const steps: Array<{
    key: MilestoneType;
    label: string;
    date: string;
  }> = [
    { key: 'OPEN', label: '1. Open', date: ipo.openDate },
    { key: 'CLOSE', label: '2. Close', date: ipo.closeDate },
    { key: 'ALLOTMENT', label: '3. Allotment', date: ipo.allotmentDate },
    { key: 'REFUND', label: '4. Refund/Unblock', date: ipo.refundDate },
    { key: 'LISTING', label: '5. Listing', date: ipo.listingDate },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
      {steps.map((step, index) => {
        const isToday = step.date === referenceDateIso;
        const isPast = step.date < referenceDateIso;
        const isHighlighted = highlightedMilestone === step.key;
        const isLast = index === steps.length - 1;

        let containerStyle =
          'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-slate-600 dark:text-slate-400';

        if (isToday || isHighlighted) {
          containerStyle =
            'border-blue-500/70 dark:border-blue-400/70 bg-blue-50/80 dark:bg-blue-950/40 text-blue-950 dark:text-blue-100';
        } else if (isPast) {
          containerStyle =
            'border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 text-slate-700 dark:text-slate-300';
        }

        return (
          <div
            key={step.key}
            className={`px-2.5 sm:px-3 py-2 rounded-lg border text-left transition-colors ${
              isLast ? 'col-span-2 sm:col-span-1' : ''
            } ${containerStyle}`}
          >
            <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs font-medium">
              <span className="truncate">{step.label}</span>
              {isToday && (
                <span className="text-[10px] sm:text-[11px] font-semibold text-blue-700 dark:text-blue-300 shrink-0">
                  Today
                </span>
              )}
              {!isToday && isPast && (
                <span className="text-[10px] sm:text-[11px] text-emerald-700 dark:text-emerald-400 shrink-0">
                  Done
                </span>
              )}
            </div>
            <div className="mt-0.5 font-mono tabular-nums text-[11px] sm:text-xs font-semibold">
              {formatShortDateWithWeekday(step.date)}
            </div>
          </div>
        );
      })}
    </div>
  );
};
