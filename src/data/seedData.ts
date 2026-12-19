import { AccountProfile, IpoApplication, IpoEvent, UpiMasterItem } from '../types/ipo';

export function formatIsoDateOffset(baseDate: Date, offsetDays: number): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayIso(): string {
  return formatIsoDateOffset(new Date(), 0);
}

/**
 * Clean zero-dummy-data initial state.
 * All Indian IPOs are automatically fetched live from InvestorGain (/api/live-ipo-gmp),
 * and users manage their own Demat Accounts Master & UPI IDs Master.
 */
export function createInitialSeedData(): {
  accounts: AccountProfile[];
  upiMaster: UpiMasterItem[];
  ipos: IpoEvent[];
  applications: IpoApplication[];
} {
  return {
    accounts: [],
    upiMaster: [],
    ipos: [],
    applications: [],
  };
}
