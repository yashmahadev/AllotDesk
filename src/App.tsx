import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Calendar,
  CalendarDays,
  ClipboardList,
  Cloud,
  CloudOff,
  Download,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { AccountsAndUpiView } from './components/AccountsAndUpiView';
import { AddEditIpoModal } from './components/AddEditIpoModal';
import { AnalyticsView } from './components/AnalyticsView';
import { ApplicationsMatrixView } from './components/ApplicationsMatrixView';
import { BatchApplyModal } from './components/BatchApplyModal';
import { IpoBoardView } from './components/IpoBoardView';
import { TimelineView } from './components/TimelineView';
import { createInitialSeedData, getTodayIso } from './data/seedData';
import {
  auth,
  deleteAccountProfileFromCloud,
  deleteCustomIpoEventFromCloud,
  deleteIpoApplicationFromCloud,
  deleteUpiMasterItemFromCloud,
  ensureUserWorkspaceDoc,
  migrateLocalWorkspaceIfCloudEmpty,
  onAuthStateChanged,
  saveAccountProfileToCloud,
  saveCustomIpoEventToCloud,
  saveCustomTotalCapitalToCloud,
  saveIpoApplicationToCloud,
  saveUpiMasterItemToCloud,
  signInWithGoogle,
  signOutFirebaseUser,
  subscribeToUserCloudWorkspace,
  User,
} from './firebase';
import {
  AccountProfile,
  ApplicationStatus,
  InvestorCategory,
  IpoApplication,
  IpoEvent,
  UpiMasterItem,
} from './types/ipo';
import {
  computeApplicationPnL,
  computeCapitalStageBreakdown,
  computeUpiBlockedSummaries,
  exportApplicationsToCsv,
  formatInr,
} from './utils/ipoCalculations';
import { fetchLiveIpoGmpWithFallback } from './utils/liveInvestorGain';

type ActiveTab = 'timeline' | 'ipos' | 'applications' | 'analytics' | 'accounts';

// v2 keys ensure all old v1 dummy data is cleared automatically
const STORAGE_KEYS = {
  ACCOUNTS: 'ipo_ledger_india_accounts_v2',
  UPI_MASTER: 'ipo_ledger_india_upi_master_v2',
  CUSTOM_CAPITAL: 'ipo_ledger_india_custom_capital_v2',
  IPOS: 'ipo_ledger_india_ipos_v2',
  APPLICATIONS: 'ipo_ledger_india_apps_v2',
  THEME: 'ipo_ledger_india_theme_v1',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('timeline');
  const [referenceDateIso, setReferenceDateIso] = useState<string>(() =>
    getTodayIso()
  );

  // Dark / Light mode state
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.THEME);
      return saved ? saved === 'dark' : false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  // Clean zero-dummy-data initial state
  const initialSeed = useMemo(() => createInitialSeedData(), []);

  const [accounts, setAccounts] = useState<AccountProfile[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ACCOUNTS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // fallback
    }
    return initialSeed.accounts;
  });

  const [upiMaster, setUpiMaster] = useState<UpiMasterItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.UPI_MASTER);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // fallback
    }
    return initialSeed.upiMaster;
  });

  const [customTotalCapitalRs, setCustomTotalCapitalRs] = useState<number>(
    () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.CUSTOM_CAPITAL);
        return raw ? Math.max(0, Number(raw) || 0) : 0;
      } catch {
        return 0;
      }
    }
  );

  const [ipos, setIpos] = useState<IpoEvent[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.IPOS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // fallback
    }
    return initialSeed.ipos;
  });

  const [applications, setApplications] = useState<IpoApplication[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.APPLICATIONS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // fallback
    }
    return initialSeed.applications;
  });

  // Firebase Auth & Real-time Cloud Sync state
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const [isCloudConnecting, setIsCloudConnecting] = useState<boolean>(false);

  // Refs to current state for first-login migration
  const upiMasterRef = useRef(upiMaster);
  upiMasterRef.current = upiMaster;
  const accountsRef = useRef(accounts);
  accountsRef.current = accounts;
  const iposRef = useRef(ipos);
  iposRef.current = ipos;
  const applicationsRef = useRef(applications);
  applicationsRef.current = applications;
  const customCapitalRef = useRef(customTotalCapitalRs);
  customCapitalRef.current = customTotalCapitalRs;

  // Persist to localStorage on change as local cache / offline fallback
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ACCOUNTS, JSON.stringify(accounts));
    } catch {
      // ignore
    }
  }, [accounts]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.UPI_MASTER, JSON.stringify(upiMaster));
    } catch {
      // ignore
    }
  }, [upiMaster]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.CUSTOM_CAPITAL,
        String(customTotalCapitalRs)
      );
    } catch {
      // ignore
    }
  }, [customTotalCapitalRs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.IPOS, JSON.stringify(ipos));
    } catch {
      // ignore
    }
  }, [ipos]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.APPLICATIONS,
        JSON.stringify(applications)
      );
    } catch {
      // ignore
    }
  }, [applications]);

  // Modal & Live GMP sync states
  const [batchApplyIpoId, setBatchApplyIpoId] = useState<string | null>(null);
  const [isAddEditIpoOpen, setIsAddEditIpoOpen] = useState<boolean>(false);
  const [editingIpo, setEditingIpo] = useState<IpoEvent | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isSyncingLiveGmp, setIsSyncingLiveGmp] = useState<boolean>(false);
  const [lastLiveSyncInfo, setLastLiveSyncInfo] = useState<{
    timeLabel: string;
    count: number;
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const unsubCloudRef = useRef<(() => void) | null>(null);

  const runCloudSync = useCallback(
    (task: Promise<void>) => {
      void task.catch(() => {
        showToast('Cloud sync failed for a change. Kept locally.');
      });
    },
    [showToast]
  );

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Connect real-time Firestore listeners once authenticated
  useEffect(() => {
    if (!isAuthReady || !currentUser) return;

    let isCancelled = false;

    (async () => {
      setIsCloudConnecting(true);
      try {
        const uid = currentUser.uid;
        await ensureUserWorkspaceDoc(uid, customCapitalRef.current);
        await migrateLocalWorkspaceIfCloudEmpty(uid, {
          upiMaster: upiMasterRef.current,
          accounts: accountsRef.current,
          customIpos: iposRef.current,
          applications: applicationsRef.current,
        });

        if (isCancelled) return;

        unsubCloudRef.current = subscribeToUserCloudWorkspace(uid, {
          onCapitalChange: (cloudCap) => {
            setCustomTotalCapitalRs(cloudCap);
          },
          onUpiMasterChange: (items) => {
            setUpiMaster(items);
          },
          onAccountsChange: (items) => {
            setAccounts(items);
          },
          onCustomIposChange: (cloudIpos) => {
            setIpos((prevIpos) => {
              const cloudMap = new Map(cloudIpos.map((c) => [c.id, c]));
              const updatedExisting = prevIpos.map((existing) => {
                const cloudMatch = cloudMap.get(existing.id);
                if (!cloudMatch) return existing;
                cloudMap.delete(existing.id);
                return {
                  ...existing,
                  ...cloudMatch,
                  // Preserve live InvestorGain fields if existing was live-synced
                  gmpRs: existing.isLiveSynced
                    ? existing.gmpRs
                    : cloudMatch.gmpRs,
                  gmpPercent: existing.gmpPercent,
                  subscription: existing.subscription,
                  ipoSizeCr: existing.ipoSizeCr,
                  peRatio: existing.peRatio,
                  gmpUpdatedOn: existing.gmpUpdatedOn,
                  reportUrl: existing.reportUrl,
                  isLiveSynced: existing.isLiveSynced,
                };
              });
              const remainingCloudIpos = Array.from(cloudMap.values());
              return [...remainingCloudIpos, ...updatedExisting];
            });
          },
          onApplicationsChange: (items) => {
            setApplications(items);
          },
        });
      } catch {
        if (!isCancelled) {
          showToast(
            'Cloud Sync could not connect. Using local data until reconnected.'
          );
        }
      } finally {
        if (!isCancelled) {
          setIsCloudConnecting(false);
        }
      }
    })();

    return () => {
      isCancelled = true;
      if (unsubCloudRef.current) {
        unsubCloudRef.current();
        unsubCloudRef.current = null;
      }
    };
  }, [isAuthReady, currentUser, showToast]);

  const handleGoogleSignIn = async () => {
    try {
      const user = await signInWithGoogle();
      showToast(
        `Cloud Sync active for ${user.email || user.displayName || 'account'}`
      );
    } catch {
      showToast('Google Sign-In was cancelled or blocked by popup settings');
    }
  };

  const handleGoogleSignOut = async () => {
    try {
      if (unsubCloudRef.current) {
        unsubCloudRef.current();
        unsubCloudRef.current = null;
      }
      await signOutFirebaseUser();
      showToast('Signed out of Cloud Sync (local storage active)');
    } catch {
      showToast('Could not sign out');
    }
  };

  const syncLiveInvestorGainData = useCallback(
    async (isManualClick = false) => {
      setIsSyncingLiveGmp(true);
      try {
        const data = await fetchLiveIpoGmpWithFallback(isManualClick);
        const liveList: IpoEvent[] = Array.isArray(data?.ipos) ? data.ipos : [];

        if (liveList.length > 0) {
          setIpos((prevIpos) => {
            const normalizeName = (s: string) =>
              s
                .toLowerCase()
                .replace(/\b(ltd|limited|india|ipo|sme|nse|bse)\b/g, '')
                .replace(/[^a-z0-9]/g, '');

            const updatedPrev = prevIpos.map((existing) => {
              const normExisting = normalizeName(existing.name);
              const match = liveList.find(
                (live) =>
                  live.id === existing.id ||
                  (existing.investorGainId &&
                    live.investorGainId === existing.investorGainId) ||
                  normalizeName(live.name) === normExisting
              );

              if (!match) return existing;

              return {
                ...existing,
                investorGainId: match.investorGainId,
                issuePrice: match.issuePrice || existing.issuePrice,
                lotSize: match.lotSize || existing.lotSize,
                gmpRs: match.gmpRs,
                gmpPercent: match.gmpPercent,
                subscription: match.subscription,
                ipoSizeCr: match.ipoSizeCr,
                peRatio: match.peRatio,
                openDate: match.openDate || existing.openDate,
                closeDate: match.closeDate || existing.closeDate,
                allotmentDate: match.allotmentDate || existing.allotmentDate,
                refundDate: match.refundDate || existing.refundDate,
                listingDate: match.listingDate || existing.listingDate,
                gmpUpdatedOn: match.gmpUpdatedOn,
                reportUrl: match.reportUrl,
                isLiveSynced: true,
              };
            });

            const existingIds = new Set(updatedPrev.map((i) => i.id));
            const existingNormNames = new Set(
              updatedPrev.map((i) => normalizeName(i.name))
            );

            const newlyDiscovered = liveList
              .filter(
                (live) =>
                  !existingIds.has(live.id) &&
                  !existingNormNames.has(normalizeName(live.name))
              )
              .map((live) => ({
                ...live,
                isLiveSynced: true,
              }));

            return [...newlyDiscovered, ...updatedPrev];
          });

          const fetchedDate = data.fetchedAt
            ? new Date(data.fetchedAt)
            : new Date();
          const timeLabel = fetchedDate.toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          });
          setLastLiveSyncInfo({
            timeLabel,
            count: liveList.length,
          });

          if (isManualClick) {
            showToast(
              `Synced ${liveList.length} live IPOs & GMPs from InvestorGain`
            );
          }
        }
      } catch {
        if (isManualClick) {
          showToast('Could not reach live GMP server; using local IPO data');
        }
      } finally {
        setIsSyncingLiveGmp(false);
      }
    },
    [showToast]
  );

  // Automatically fetch latest live GMP and IPO details from InvestorGain on app open
  useEffect(() => {
    syncLiveInvestorGainData(false);
  }, [syncLiveInvestorGainData]);

  // Stage-wise capital & portfolio KPI calculations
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

  const pnlStats = useMemo(() => {
    const ipoMap = new Map(ipos.map((i) => [i.id, i]));
    let totalAllottedCount = 0;
    let totalDecidedCount = 0;
    let totalNetGainRs = 0;

    for (const app of applications) {
      const ipo = ipoMap.get(app.ipoId);
      if (!ipo) continue;
      if (
        app.status === 'ALLOTTED' ||
        app.status === 'LISTED_HOLDING' ||
        app.status === 'LISTED_SOLD'
      ) {
        totalAllottedCount += 1;
        totalDecidedCount += 1;
        totalNetGainRs += computeApplicationPnL(app, ipo).netGainRs;
      } else if (
        app.status === 'NOT_ALLOTTED_REFUND_PENDING' ||
        app.status === 'REFUNDED'
      ) {
        totalDecidedCount += 1;
      }
    }

    const hitRate =
      totalDecidedCount > 0
        ? Math.round((totalAllottedCount / totalDecidedCount) * 100)
        : 0;

    return { totalAllottedCount, hitRate, totalNetGainRs };
  }, [ipos, applications]);

  // Handlers (Optimistic UI + Cloud Firestore Sync when signed in)
  const handleUpdateCustomTotalCapital = (nextCapitalRs: number) => {
    const clamped = Math.max(0, Number(nextCapitalRs) || 0);
    setCustomTotalCapitalRs(clamped);
    if (currentUser) {
      runCloudSync(saveCustomTotalCapitalToCloud(currentUser.uid, clamped));
    }
  };

  const handleUpdateApplicationStatus = (
    appId: string,
    status: ApplicationStatus,
    extra?: { lotsAllotted?: number; exitPriceRs?: number }
  ) => {
    setApplications((prev) =>
      prev.map((app) => {
        if (app.id !== appId) return app;
        const nextLotsAllotted =
          extra?.lotsAllotted !== undefined
            ? extra.lotsAllotted
            : status === 'ALLOTTED' ||
              status === 'LISTED_HOLDING' ||
              status === 'LISTED_SOLD'
            ? app.lotsAllotted > 0
              ? app.lotsAllotted
              : app.lotsApplied
            : 0;

        const updated: IpoApplication = {
          ...app,
          status,
          lotsAllotted: nextLotsAllotted,
          ...(extra?.exitPriceRs !== undefined
            ? { exitPriceRs: extra.exitPriceRs }
            : {}),
        };
        if (currentUser) {
          runCloudSync(saveIpoApplicationToCloud(currentUser.uid, updated));
        }
        return updated;
      })
    );
  };

  const handleUpdateApplication = (
    appId: string,
    patch: Partial<IpoApplication>
  ) => {
    setApplications((prev) =>
      prev.map((a) => {
        if (a.id !== appId) return a;
        const updated = { ...a, ...patch };
        if (currentUser) {
          runCloudSync(saveIpoApplicationToCloud(currentUser.uid, updated));
        }
        return updated;
      })
    );
  };

  const handleDeleteApplication = (appId: string) => {
    setApplications((prev) => prev.filter((a) => a.id !== appId));
    if (currentUser) {
      runCloudSync(deleteIpoApplicationFromCloud(currentUser.uid, appId));
    }
    showToast('Application entry removed');
  };

  const handleBulkApproveMandatesForIpo = (ipoId: string) => {
    setApplications((prev) =>
      prev.map((a) => {
        if (a.ipoId === ipoId && a.status === 'MANDATE_PENDING') {
          const updated: IpoApplication = { ...a, status: 'MANDATE_APPROVED' };
          if (currentUser) {
            runCloudSync(saveIpoApplicationToCloud(currentUser.uid, updated));
          }
          return updated;
        }
        return a;
      })
    );
    showToast('All pending UPI mandates for this IPO marked as Approved');
  };

  const handleApproveMandatesByUpi = (upiId: string) => {
    const normalized = upiId.trim().toLowerCase();
    setApplications((prev) =>
      prev.map((a) => {
        if (
          a.upiIdUsed.trim().toLowerCase() === normalized &&
          a.status === 'MANDATE_PENDING'
        ) {
          const updated: IpoApplication = { ...a, status: 'MANDATE_APPROVED' };
          if (currentUser) {
            runCloudSync(saveIpoApplicationToCloud(currentUser.uid, updated));
          }
          return updated;
        }
        return a;
      })
    );
    showToast(`All pending mandates on ${upiId} marked as Approved`);
  };

  const handleSaveBatchApplications = (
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
  ) => {
    setApplications((prev) => {
      const otherIpoApps = prev.filter((a) => a.ipoId !== ipoId);
      const existingThisIpo = prev.filter((a) => a.ipoId === ipoId);
      const existingThisIpoMap = new Map(
        existingThisIpo.map((a) => [a.accountId, a])
      );

      const nextForThisIpo: IpoApplication[] = [];
      const keptAccountIds = new Set<string>();

      for (const row of updatedRows) {
        if (!row.applied) continue;
        keptAccountIds.add(row.accountId);
        const prevEntry = existingThisIpoMap.get(row.accountId);
        const appRecord: IpoApplication = {
          id:
            prevEntry?.id ||
            `app-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          ipoId,
          accountId: row.accountId,
          upiIdUsed: row.upiIdUsed,
          category: row.category,
          lotsApplied: row.lotsApplied,
          lotsAllotted: row.lotsAllotted,
          status: row.status,
          appliedDate: prevEntry?.appliedDate || referenceDateIso,
          exitPriceRs: row.exitPriceRs ?? prevEntry?.exitPriceRs,
          remarks: row.remarks ?? prevEntry?.remarks,
        };
        nextForThisIpo.push(appRecord);
        if (currentUser) {
          runCloudSync(saveIpoApplicationToCloud(currentUser.uid, appRecord));
        }
      }

      if (currentUser) {
        for (const oldEntry of existingThisIpo) {
          if (!keptAccountIds.has(oldEntry.accountId)) {
            runCloudSync(
              deleteIpoApplicationFromCloud(currentUser.uid, oldEntry.id)
            );
          }
        }
      }

      return [...otherIpoApps, ...nextForThisIpo];
    });
    showToast('Multi-account applications saved');
  };

  // UPI IDs Master CRUD
  const ensureUpiInMaster = useCallback(
    (upiId: string, bankName = 'Linked Bank', capitalLimitRs = 0) => {
      const normalized = upiId.trim().toLowerCase();
      if (!normalized) return;
      setUpiMaster((prev) => {
        const existingItem = prev.find(
          (u) => u.upiId.trim().toLowerCase() === normalized
        );
        if (existingItem) {
          if (capitalLimitRs > 0 && existingItem.totalCapitalLimitRs === 0) {
            const updated: UpiMasterItem = {
              ...existingItem,
              totalCapitalLimitRs: capitalLimitRs,
            };
            if (currentUser) {
              runCloudSync(saveUpiMasterItemToCloud(currentUser.uid, updated));
            }
            return prev.map((u) => (u.id === existingItem.id ? updated : u));
          }
          return prev;
        }
        const created: UpiMasterItem = {
          id: `upi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          upiId: upiId.trim(),
          bankName,
          totalCapitalLimitRs: capitalLimitRs,
          createdAt: referenceDateIso,
        };
        if (currentUser) {
          runCloudSync(saveUpiMasterItemToCloud(currentUser.uid, created));
        }
        return [...prev, created];
      });
    },
    [referenceDateIso, currentUser, runCloudSync]
  );

  const handleAddUpiMaster = (
    upiId: string,
    bankName: string,
    totalCapitalLimitRs: number
  ) => {
    const normalized = upiId.trim().toLowerCase();
    const existingItem = upiMaster.find(
      (u) => u.upiId.trim().toLowerCase() === normalized
    );
    if (existingItem) {
      const updated: UpiMasterItem = {
        ...existingItem,
        bankName,
        totalCapitalLimitRs,
      };
      setUpiMaster((prev) =>
        prev.map((u) => (u.id === existingItem.id ? updated : u))
      );
      if (currentUser) {
        runCloudSync(saveUpiMasterItemToCloud(currentUser.uid, updated));
      }
      showToast(`Updated UPI ID ${upiId} in Master`);
      return;
    }

    const created: UpiMasterItem = {
      id: `upi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      upiId: upiId.trim(),
      bankName,
      totalCapitalLimitRs,
      createdAt: referenceDateIso,
    };
    setUpiMaster((prev) => [...prev, created]);
    if (currentUser) {
      runCloudSync(saveUpiMasterItemToCloud(currentUser.uid, created));
    }
    showToast(`Added UPI ID ${upiId} to Master`);
  };

  const handleUpdateUpiMaster = (
    id: string,
    upiId: string,
    bankName: string,
    totalCapitalLimitRs: number
  ) => {
    setUpiMaster((prev) =>
      prev.map((u) => {
        if (u.id !== id) return u;
        const updated: UpiMasterItem = {
          ...u,
          upiId,
          bankName,
          totalCapitalLimitRs,
        };
        if (currentUser) {
          runCloudSync(saveUpiMasterItemToCloud(currentUser.uid, updated));
        }
        return updated;
      })
    );
    showToast('UPI Master record updated');
  };

  const handleDeleteUpiMaster = (id: string) => {
    setUpiMaster((prev) => prev.filter((u) => u.id !== id));
    if (currentUser) {
      runCloudSync(deleteUpiMasterItemFromCloud(currentUser.uid, id));
    }
    showToast('UPI removed from Master');
  };

  // Demat Accounts Master CRUD
  const handleAddAccount = (
    nickname: string,
    broker: string,
    upiId: string,
    bankCapitalLimitRs = 0
  ): AccountProfile => {
    ensureUpiInMaster(upiId, `${nickname} Bank`, bankCapitalLimitRs);
    const created: AccountProfile = {
      id: `acc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nickname,
      broker,
      upiId,
      createdAt: referenceDateIso,
    };
    setAccounts((prev) => [...prev, created]);
    if (currentUser) {
      runCloudSync(saveAccountProfileToCloud(currentUser.uid, created));
    }
    showToast(`Added Demat account "${nickname}" to Master`);
    return created;
  };

  const handleUpdateAccount = (
    id: string,
    nickname: string,
    broker: string,
    upiId: string
  ) => {
    ensureUpiInMaster(upiId, `${nickname} Bank`, 0);
    setAccounts((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        const updated: AccountProfile = { ...a, nickname, broker, upiId };
        if (currentUser) {
          runCloudSync(saveAccountProfileToCloud(currentUser.uid, updated));
        }
        return updated;
      })
    );
    showToast('Demat Account updated in Master');
  };

  const handleDeleteAccount = (id: string) => {
    setAccounts((prev) => prev.filter((a) => a.id !== id));
    if (currentUser) {
      runCloudSync(deleteAccountProfileFromCloud(currentUser.uid, id));
    }
    setApplications((prev) => {
      const removed = prev.filter((app) => app.accountId === id);
      if (currentUser) {
        for (const r of removed) {
          runCloudSync(deleteIpoApplicationFromCloud(currentUser.uid, r.id));
        }
      }
      return prev.filter((app) => app.accountId !== id);
    });
    showToast('Demat Account and linked applications removed');
  };

  const handleSaveIpo = (
    ipoData: Omit<IpoEvent, 'id'>,
    existingId?: string
  ) => {
    if (existingId) {
      const updatedIpo: IpoEvent = { ...ipoData, id: existingId };
      setIpos((prev) =>
        prev.map((i) => (i.id === existingId ? updatedIpo : i))
      );
      if (currentUser) {
        runCloudSync(saveCustomIpoEventToCloud(currentUser.uid, updatedIpo));
      }
      showToast(`Updated ${ipoData.name}`);
    } else {
      const created: IpoEvent = {
        ...ipoData,
        id: `ipo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      setIpos((prev) => [created, ...prev]);
      if (currentUser) {
        runCloudSync(saveCustomIpoEventToCloud(currentUser.uid, created));
      }
      showToast(`Added ${ipoData.name} to tracker`);
    }
  };

  const handleDeleteIpo = (ipoId: string) => {
    setIpos((prev) => prev.filter((i) => i.id !== ipoId));
    if (currentUser) {
      runCloudSync(deleteCustomIpoEventFromCloud(currentUser.uid, ipoId));
    }
    setApplications((prev) => {
      const removed = prev.filter((a) => a.ipoId === ipoId);
      if (currentUser) {
        for (const r of removed) {
          runCloudSync(deleteIpoApplicationFromCloud(currentUser.uid, r.id));
        }
      }
      return prev.filter((a) => a.ipoId !== ipoId);
    });
    showToast('IPO removed from tracker');
  };

  const handleSyncListingPriceForIpo = (
    ipoId: string,
    listingPriceRs: number
  ) => {
    setIpos((prev) =>
      prev.map((i) => {
        if (i.id !== ipoId) return i;
        const updated = { ...i, listingPriceRs };
        if (currentUser) {
          runCloudSync(saveCustomIpoEventToCloud(currentUser.uid, updated));
        }
        return updated;
      })
    );
    setApplications((prev) =>
      prev.map((a) => {
        if (
          a.ipoId === ipoId &&
          (a.status === 'ALLOTTED' ||
            a.status === 'LISTED_HOLDING' ||
            a.status === 'LISTED_SOLD')
        ) {
          const updated: IpoApplication = {
            ...a,
            exitPriceRs: listingPriceRs,
          };
          if (currentUser) {
            runCloudSync(saveIpoApplicationToCloud(currentUser.uid, updated));
          }
          return updated;
        }
        return a;
      })
    );
    showToast(
      `Updated listing/exit price to ₹${listingPriceRs} across allotted accounts`
    );
  };

  // CSV and JSON Export / Import
  const handleExportCsv = () => {
    const csvContent = exportApplicationsToCsv(ipos, accounts, applications);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `allotdesk-${referenceDateIso}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Exported applications ledger to CSV');
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      accounts,
      upiMaster,
      customTotalCapitalRs,
      ipos,
      applications,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `allotdesk-backup-${referenceDateIso}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Downloaded JSON backup snapshot');
  };

  const handleImportJson = (jsonText: string) => {
    try {
      const parsed = JSON.parse(jsonText);
      if (
        Array.isArray(parsed.accounts) &&
        Array.isArray(parsed.ipos) &&
        Array.isArray(parsed.applications)
      ) {
        setAccounts(parsed.accounts);
        if (Array.isArray(parsed.upiMaster)) {
          setUpiMaster(parsed.upiMaster);
        }
        if (typeof parsed.customTotalCapitalRs === 'number') {
          setCustomTotalCapitalRs(parsed.customTotalCapitalRs);
        }
        setIpos(parsed.ipos);
        setApplications(parsed.applications);

        if (currentUser) {
          const uid = currentUser.uid;
          if (typeof parsed.customTotalCapitalRs === 'number') {
            runCloudSync(
              saveCustomTotalCapitalToCloud(uid, parsed.customTotalCapitalRs)
            );
          }
          if (Array.isArray(parsed.upiMaster)) {
            for (const u of parsed.upiMaster) {
              runCloudSync(saveUpiMasterItemToCloud(uid, u));
            }
          }
          for (const a of parsed.accounts) {
            runCloudSync(saveAccountProfileToCloud(uid, a));
          }
          for (const appItem of parsed.applications) {
            runCloudSync(saveIpoApplicationToCloud(uid, appItem));
          }
        }

        showToast('Restored workspace from JSON backup');
      } else {
        showToast('Invalid JSON backup file structure');
      }
    } catch {
      showToast('Failed to parse JSON backup file');
    }
  };

  const handleClearAllApplications = () => {
    if (currentUser) {
      for (const a of applications) {
        runCloudSync(deleteIpoApplicationFromCloud(currentUser.uid, a.id));
      }
    }
    setApplications([]);
    showToast('Cleared all application entries');
  };

  const activeBatchApplyIpo = useMemo(
    () => ipos.find((i) => i.id === batchApplyIpoId) || null,
    [ipos, batchApplyIpoId]
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Navigation Bar Contract */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-4 md:gap-8 px-4 sm:px-6 h-14 md:h-auto md:py-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('timeline');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
        >
          AllotDesk
        </a>

        {/* Zone 2: 5 concise single-line text navigation links (Desktop/Tablet) */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
          <button
            type="button"
            onClick={() => setActiveTab('timeline')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
              activeTab === 'timeline'
                ? 'border-blue-600 text-slate-900 dark:text-white font-semibold'
                : 'border-transparent hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Date Timeline
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ipos')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
              activeTab === 'ipos'
                ? 'border-blue-600 text-slate-900 dark:text-white font-semibold'
                : 'border-transparent hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Live IPO Board ({ipos.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('applications')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
              activeTab === 'applications'
                ? 'border-blue-600 text-slate-900 dark:text-white font-semibold'
                : 'border-transparent hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Applications ({applications.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
              activeTab === 'analytics'
                ? 'border-blue-600 text-slate-900 dark:text-white font-semibold'
                : 'border-transparent hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Analytics
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('accounts')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
              activeTab === 'accounts'
                ? 'border-blue-600 text-slate-900 dark:text-white font-semibold'
                : 'border-transparent hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Accounts &amp; UPI ({accounts.length}/{upiMaster.length})
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => {
              setEditingIpo(null);
              setIsAddEditIpoOpen(true);
            }}
            className="min-h-[38px] md:min-h-0 px-3.5 sm:px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 active:scale-[0.98] rounded-lg transition-all whitespace-nowrap shrink-0"
          >
            + Add IPO
          </button>
        </div>
      </header>

      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-5 left-4 right-4 md:left-auto md:right-5 z-50 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium shadow-lg border border-slate-700 dark:border-slate-300 text-center md:text-left">
          {toastMessage}
        </div>
      )}

      {/* Main Content Container (1440px Baseline Presence + Mobile Safe Padding) */}
      <main className="flex-1 w-full max-w-[1380px] mx-auto px-3.5 sm:px-6 py-4 sm:py-6 pb-8 space-y-5 sm:space-y-6">
        {/* Workspace Context Toolbar & Stage-Wise Money / Capital Balance KPI Strip */}
        <section className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h1 className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight text-balance">
                Live IPO, Multi-Account &amp; Capital Stage Tracker
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                Live Indian IPO schedule · {accounts.length} Demat Accounts &amp;{' '}
                {upiMaster.length} UPI IDs in Master
                {lastLiveSyncInfo && (
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                    {' '}
                    · InvestorGain Synced ({lastLiveSyncInfo.count} IPOs @{' '}
                    {lastLiveSyncInfo.timeLabel})
                  </span>
                )}
              </p>
            </div>

            {/* Workspace Utilities (Firebase Cloud Sync, Live GMP Sync, Reference Date Picker, CSV Export, Theme Switch) */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Firebase Multi-Device Cloud Sync Control */}
              {currentUser ? (
                <div className="inline-flex items-center gap-2 min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium text-blue-800 dark:text-blue-200 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800/80 rounded-lg max-w-full">
                  <Cloud className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span className="truncate max-w-[160px] sm:max-w-[180px]">
                    {isCloudConnecting
                      ? 'Syncing Cloud...'
                      : `Synced: ${
                          currentUser.email ||
                          currentUser.displayName ||
                          'Google'
                        }`}
                  </span>
                  <button
                    type="button"
                    onClick={handleGoogleSignOut}
                    title="Sign out of Firebase Cloud Sync"
                    aria-label="Sign out of Firebase Cloud Sync"
                    className="inline-flex items-center justify-center p-1 pl-1.5 ml-0.5 border-l border-blue-200 dark:border-blue-800 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className="inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/70 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <CloudOff className="w-3.5 h-3.5" />
                  <span>Cloud Sync</span>
                </button>
              )}

              <button
                type="button"
                disabled={isSyncingLiveGmp}
                onClick={() => syncLiveInvestorGainData(true)}
                className="inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/80 hover:bg-emerald-100 dark:hover:bg-emerald-900/70 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    isSyncingLiveGmp ? 'animate-spin' : ''
                  }`}
                />
                <span>
                  {isSyncingLiveGmp ? 'Fetching GMP...' : 'Sync GMP'}
                </span>
              </button>

              <div className="inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-0 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs">
                <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="hidden sm:inline text-slate-500 dark:text-slate-400">
                  Date:
                </span>
                <input
                  type="date"
                  aria-label="Tracking Date"
                  value={referenceDateIso}
                  onChange={(e) =>
                    setReferenceDateIso(e.target.value || getTodayIso())
                  }
                  className="font-mono text-xs bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                />
                {referenceDateIso !== getTodayIso() && (
                  <button
                    type="button"
                    onClick={() => setReferenceDateIso(getTodayIso())}
                    className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline ml-1"
                  >
                    Today
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Export CSV</span>
                <span className="sm:hidden">CSV</span>
              </button>

              <button
                type="button"
                onClick={() => setIsDark((prev) => !prev)}
                className="inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-0 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                aria-label="Toggle Light or Dark Theme"
              >
                {isDark ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    <span className="hidden sm:inline">Light</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-slate-600" />
                    <span className="hidden sm:inline">Dark</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 4-Column Stage-Wise Money & Capital Liquidity KPI Strip (2x2 on Mobile) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            {/* KPI 1: Total Capital Pool & Remaining Available Balance */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                <span>Available Balance</span>
                <button
                  type="button"
                  onClick={() => setActiveTab('accounts')}
                  className="text-blue-600 dark:text-blue-400 hover:underline text-[11px] whitespace-nowrap"
                >
                  Set →
                </button>
              </div>
              <div
                className={`mt-1.5 font-mono tabular-nums text-lg sm:text-2xl font-bold truncate ${
                  capitalBreakdown.remainingAvailableBalanceRs >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatInr(capitalBreakdown.remainingAvailableBalanceRs)}
              </div>
              <div className="mt-1 text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums leading-snug">
                Pool: {formatInr(capitalBreakdown.totalCapitalPoolRs)} · Tied:{' '}
                {formatInr(capitalBreakdown.totalCommittedOrBlockedRs)}
              </div>
            </div>

            {/* KPI 2: Money Blocked in ASBA / UPI & Mandate Pending */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
              <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                Blocked &amp; Mandates
              </div>
              <div className="mt-1.5 font-mono tabular-nums text-lg sm:text-2xl font-bold text-slate-900 dark:text-white truncate">
                {formatInr(
                  capitalBreakdown.stageActiveBlockedRs +
                    capitalBreakdown.stageUnblockPendingRs
                )}
              </div>
              <div className="mt-1 text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums leading-snug">
                Pending:{' '}
                <strong className="text-amber-700 dark:text-amber-400">
                  {formatInr(capitalBreakdown.stageMandatePendingRs)}
                </strong>{' '}
                ({capitalBreakdown.stageMandatePendingCount})
              </div>
            </div>

            {/* KPI 3: Money Deployed in Allotted IPO Shares */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
              <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                Allotted Invested
              </div>
              <div className="mt-1.5 font-mono tabular-nums text-lg sm:text-2xl font-bold text-indigo-600 dark:text-indigo-400 truncate">
                {formatInr(capitalBreakdown.stageAllottedDeployedRs)}
              </div>
              <div className="mt-1 text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums leading-snug">
                {pnlStats.totalAllottedCount} won ({pnlStats.hitRate}% hit-rate)
              </div>
            </div>

            {/* KPI 4: Net Listing Gain P&L & Refunded Cash */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
              <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                Listing Gain P&amp;L
              </div>
              <div
                className={`mt-1.5 font-mono tabular-nums text-lg sm:text-2xl font-bold truncate ${
                  pnlStats.totalNetGainRs >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatInr(pnlStats.totalNetGainRs, true)}
              </div>
              <div className="mt-1 text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums leading-snug">
                Refunded: {formatInr(capitalBreakdown.stageRefundedFreeRs)}
              </div>
            </div>
          </div>
        </section>

        {/* Active View Area */}
        {activeTab === 'timeline' && (
          <TimelineView
            ipos={ipos}
            accounts={accounts}
            applications={applications}
            referenceDateIso={referenceDateIso}
            onOpenBatchApply={(ipo) => setBatchApplyIpoId(ipo.id)}
            onUpdateApplicationStatus={handleUpdateApplicationStatus}
            onBulkApproveMandatesForIpo={handleBulkApproveMandatesForIpo}
            onOpenAddIpo={() => {
              setEditingIpo(null);
              setIsAddEditIpoOpen(true);
            }}
          />
        )}

        {activeTab === 'ipos' && (
          <IpoBoardView
            ipos={ipos}
            accounts={accounts}
            applications={applications}
            referenceDateIso={referenceDateIso}
            onOpenBatchApply={(ipo) => setBatchApplyIpoId(ipo.id)}
            onOpenAddIpo={() => {
              setEditingIpo(null);
              setIsAddEditIpoOpen(true);
            }}
            onOpenEditIpo={(ipo) => {
              setEditingIpo(ipo);
              setIsAddEditIpoOpen(true);
            }}
            onDeleteIpo={handleDeleteIpo}
            onUpdateApplicationStatus={handleUpdateApplicationStatus}
            onSyncListingPriceForIpo={handleSyncListingPriceForIpo}
          />
        )}

        {activeTab === 'applications' && (
          <ApplicationsMatrixView
            ipos={ipos}
            accounts={accounts}
            applications={applications}
            onUpdateApplication={handleUpdateApplication}
            onDeleteApplication={handleDeleteApplication}
            onExportCsv={handleExportCsv}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsView
            ipos={ipos}
            accounts={accounts}
            upiMaster={upiMaster}
            applications={applications}
            referenceDateIso={referenceDateIso}
            isDark={isDark}
            onGoToIpoBoard={() => setActiveTab('ipos')}
            onExportSuccess={showToast}
          />
        )}

        {activeTab === 'accounts' && (
          <AccountsAndUpiView
            accounts={accounts}
            upiMaster={upiMaster}
            customTotalCapitalRs={customTotalCapitalRs}
            ipos={ipos}
            applications={applications}
            onUpdateCustomTotalCapital={handleUpdateCustomTotalCapital}
            onAddUpiMaster={handleAddUpiMaster}
            onUpdateUpiMaster={handleUpdateUpiMaster}
            onDeleteUpiMaster={handleDeleteUpiMaster}
            onAddAccount={handleAddAccount}
            onUpdateAccount={handleUpdateAccount}
            onDeleteAccount={handleDeleteAccount}
            onApproveMandatesByUpi={handleApproveMandatesByUpi}
            onExportCsv={handleExportCsv}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            onClearAllApplications={handleClearAllApplications}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-4 px-4 sm:px-6 mt-8 mb-[64px] md:mb-0">
        <div className="max-w-[1380px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-3 text-xs text-slate-500 dark:text-slate-400 text-center sm:text-left">
          <div>
            AllotDesk · Live InvestorGain GMP, Multi-Account Master &amp; Firebase Cloud Sync
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleExportCsv}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Download CSV Ledger
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={handleExportJson}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Backup JSON Snapshot
            </button>
          </div>
        </div>
      </footer>

      {/* Fixed Thumb-Friendly Bottom Tab Bar (Mobile only) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center pt-1 pb-safe"
      >
        {[
          {
            id: 'timeline' as ActiveTab,
            label: 'Timeline',
            icon: CalendarDays,
          },
          {
            id: 'ipos' as ActiveTab,
            label: 'IPOs',
            icon: TrendingUp,
          },
          {
            id: 'applications' as ActiveTab,
            label: 'Applied',
            icon: ClipboardList,
          },
          {
            id: 'analytics' as ActiveTab,
            label: 'Stats',
            icon: BarChart3,
          },
          {
            id: 'accounts' as ActiveTab,
            label: 'Accounts',
            icon: Wallet,
          },
        ].map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors active:scale-95 ${
                isActive
                  ? 'text-blue-600 dark:text-blue-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={isActive ? 2.25 : 1.75} />
              <span className="truncate max-w-full px-1">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      {activeBatchApplyIpo && (
        <BatchApplyModal
          ipo={activeBatchApplyIpo}
          accounts={accounts}
          upiMaster={upiMaster}
          upiSummaries={upiSummaries}
          existingApplications={applications.filter(
            (a) => a.ipoId === activeBatchApplyIpo.id
          )}
          referenceDateIso={referenceDateIso}
          onClose={() => setBatchApplyIpoId(null)}
          onSaveBatchApplications={handleSaveBatchApplications}
          onQuickAddAccountAndUpi={handleAddAccount}
        />
      )}

      {isAddEditIpoOpen && (
        <AddEditIpoModal
          initialIpo={editingIpo}
          referenceDateIso={referenceDateIso}
          onClose={() => {
            setIsAddEditIpoOpen(false);
            setEditingIpo(null);
          }}
          onSaveIpo={handleSaveIpo}
        />
      )}
    </div>
  );
}
