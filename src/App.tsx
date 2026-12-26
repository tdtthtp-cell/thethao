import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Athlete,
  AuditAction,
  AuditEntityType,
  AuditLog,
  Match,
  NotificationItem,
  RankingCriterionConfig,
  Sport,
  StandingItem,
  Team,
  Tournament,
  TournamentConfig,
  UserAccount,
  UserProfile,
} from './types';
import {
  DEFAULT_CONFIG,
  DEFAULT_GUEST_USER,
  DEFAULT_TOURNAMENT_ID,
  DEFAULT_TOURNAMENTS,
  INITIAL_SPORTS,
  INITIAL_TEAMS,
  INITIAL_USER_ACCOUNTS,
  SUPER_ADMIN_EMAIL,
  canManageTournament,
  canUserEditSchedule,
  canUserScoreMatch,
  canUserSyncFirestore,
  computeSetMatchTournamentPoints,
  ensureTournamentsList,
  findMatchingUserAccount,
  getEffectiveAthleteScope,
  getEffectiveSetPointRules,
  getRoleLabel,
  isMindSport,
  isSuperAdminUser,
  loadTournamentState,
  matchesCategoryScope,
  matchesSportScope,
  matchesTournamentScope,
  mergeDefaultSports,
  saveTournamentState,
} from './services/initialData';
import { isByeTeam } from './services/chessScheduler';
import { getVenueForGroup, sortGroupsByVenue } from './services/venueService';
import { initAuth, logoutGoogle } from './services/firebaseAuth';
import {
  subscribeToFirestore,
  testFirestoreConnection,
  syncConfigToFirestore,
  syncTournamentToFirestore,
  deleteTournamentFromFirestore,
  syncSportToFirestore,
  syncTeamToFirestore,
  syncMultipleTeamsToFirestore,
  deleteTeamFromFirestore,
  deleteMultipleTeamsFromFirestore,
  syncAthleteToFirestore,
  syncMultipleAthletesToFirestore,
  deleteAthleteFromFirestore,
  deleteMultipleAthletesFromFirestore,
  syncMatchToFirestore,
  syncAssignedMatchScoreToFirestore,
  syncAllMatchesToFirestore,
  deleteMatchFromFirestore,
  deleteMultipleMatchesFromFirestore,
  syncUserToFirestore,
  deleteUserFromFirestore,
  syncAuditLogToFirestore,
  clearAllAuditLogsFromFirestore,
  setFirestoreWritePermission,
  syncFullTournamentToFirestore,
} from './services/firestoreSync';
import { subscribeToSync, broadcastTournamentUpdate } from './services/notifications';
import { playScoreChime } from './services/sound';
import { Header } from './components/Header';
import { MobileNav } from './components/MobileNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AuthModal } from './components/AuthModal';
import { NotificationDrawer } from './components/NotificationDrawer';
import { AthleteModal } from './components/AthleteModal';
import { AthleteExcelImportModal } from './components/AthleteExcelImportModal';
import { MatchExcelImportModal } from './components/MatchExcelImportModal';
import { SportModal } from './components/SportModal';
import { MatchEditModal } from './components/MatchEditModal';
import { MatchMinutesModal } from './components/MatchMinutesModal';
import { ReportsModal } from './components/ReportsModal';
import { AuditLogModal } from './components/AuditLogModal';
import { TournamentFileModal } from './components/TournamentFileModal';
import { TournamentManagerModal } from './components/TournamentManagerModal';

import { TabOverview } from './components/TabOverview';
import { TabTeams } from './components/TabTeams';
import { TabAthletes } from './components/TabAthletes';
import { TabMatches } from './components/TabMatches';
import { TabStandings } from './components/TabStandings';
import { TabReports } from './components/TabReports';
import { TabSettings } from './components/TabSettings';
import { ErrorBoundary } from './components/ErrorBoundary';

export default function App() {
  const [initialLoaded, setInitialLoaded] = useState(false);

  // App core state
  const [config, setConfig] = useState<TournamentConfig>(DEFAULT_CONFIG);
  const [tournaments, setTournaments] = useState<Tournament[]>(DEFAULT_TOURNAMENTS);
  const [sports, setSports] = useState<Sport[]>(INITIAL_SPORTS);
  const [teams, setTeams] = useState<Team[]>(INITIAL_TEAMS);
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [users, setUsers] = useState<UserAccount[]>(INITIAL_USER_ACCOUNTS);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => {
    return loadTournamentState().auditLogs || [];
  });

  // Navigation & session state
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [athleteTeamFilter, setAthleteTeamFilter] = useState<string>('ALL');
  const [isDark, setIsDark] = useState<boolean>(false);
  // User session state: Preserves logged in status across reloads (defaults to DEFAULT_GUEST_USER if not logged in)
  const [currentUser, setCurrentUser] = useState<UserProfile>(() => {
    try {
      if (typeof window !== 'undefined') {
        const saved = localStorage.getItem('sport_tournament_active_user');
        if (saved) {
          const parsed = JSON.parse(saved) as UserProfile;
          if (parsed && parsed.role && parsed.role !== 'viewer') {
            const isSuper = isSuperAdminUser(parsed);
            const enriched: UserProfile = {
              ...parsed,
              role: isSuper ? 'admin' : parsed.role,
              isSuperAdmin: isSuper,
              canSyncFirestore: isSuper || Boolean(parsed.canSyncFirestore),
              title: isSuper
                ? 'Super Admin (Toàn quyền hệ thống & Đồng bộ Firestore)'
                : parsed.title,
            };
            return enriched;
          }
        }
      }
    } catch {
      // ignore parse error
    }
    return DEFAULT_GUEST_USER;
  });

  // Determine if current user has Firestore sync permission (Super Admin or delegated by Super Admin)
  const canSyncFirestore = useMemo(
    () => canUserSyncFirestore(currentUser, users),
    [currentUser, users]
  );

  // Immediately synchronize module-level Firestore write gate
  setFirestoreWritePermission(canSyncFirestore);

  useEffect(() => {
    setFirestoreWritePermission(canSyncFirestore);
  }, [canSyncFirestore]);

  // Keep active user's role & delegated permissions live-synced whenever users collection updates
  useEffect(() => {
    if (!currentUser || currentUser.role === 'viewer') return;
    if (isSuperAdminUser(currentUser)) return;
    const matched = findMatchingUserAccount(currentUser, users);
    if (!matched) return;
    const nextCanSync = Boolean(matched.canSyncFirestore);
    const nextCanEditSched = matched.role === 'admin' || Boolean(matched.canEditSchedule);
    const nextCanEditScores = matched.role === 'admin' || Boolean(matched.canEditScores);
    const changed =
      currentUser.role !== matched.role ||
      Boolean(currentUser.canSyncFirestore) !== nextCanSync ||
      Boolean(currentUser.canEditSchedule) !== nextCanEditSched ||
      Boolean(currentUser.canEditScores) !== nextCanEditScores ||
      (matched.emailVerified !== undefined && currentUser.emailVerified !== matched.emailVerified);
    if (changed) {
      const updatedProfile: UserProfile = {
        ...currentUser,
        uid: matched.uid || currentUser.uid || matched.id,
        role: matched.role,
        title: matched.title || getRoleLabel(matched.role),
        emailVerified: matched.emailVerified ?? currentUser.emailVerified,
        canSyncFirestore: nextCanSync,
        canEditSchedule: nextCanEditSched,
        canEditScores: nextCanEditScores,
        assignedSports: matched.assignedSports,
        assignedCategories: matched.assignedCategories,
        assignedTournaments: matched.assignedTournaments,
      };
      setCurrentUser(updatedProfile);
      try {
        localStorage.setItem('sport_tournament_active_user', JSON.stringify(updatedProfile));
      } catch {
        // ignore
      }
    }
  }, [users, currentUser]);

  // Sync Firebase Auth session email verification status on reload
  useEffect(() => {
    const unsub = initAuth((fbUser) => {
      if (!fbUser?.email) return;
      setCurrentUser((prev) => {
        if (prev.role === 'viewer') return prev;
        if (prev.authProvider !== 'email' && prev.authProvider !== 'google') return prev;
        if ((prev.email || '').toLowerCase() !== (fbUser.email || '').toLowerCase()) return prev;
        if (prev.uid === fbUser.uid && prev.emailVerified === fbUser.emailVerified) return prev;
        const next: UserProfile = {
          ...prev,
          uid: fbUser.uid,
          emailVerified: fbUser.emailVerified,
        };
        try {
          localStorage.setItem('sport_tournament_active_user', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    });
    return () => unsub();
  }, []);

  const handleLogin = (profile: UserProfile) => {
    const isSuper = isSuperAdminUser(profile);
    const allowedSync = isSuper || canUserSyncFirestore(profile, users);
    const enrichedProfile: UserProfile = {
      ...profile,
      role: isSuper ? 'admin' : profile.role,
      isSuperAdmin: isSuper,
      canSyncFirestore: allowedSync,
      canEditSchedule: isSuper || profile.role === 'admin' || Boolean(profile.canEditSchedule),
      canEditScores: isSuper || profile.role === 'admin' || Boolean(profile.canEditScores),
      title: isSuper
        ? 'Super Admin (Toàn quyền hệ thống & Đồng bộ Firestore)'
        : profile.title || getRoleLabel(profile.role),
    };
    setFirestoreWritePermission(allowedSync);
    setCurrentUser(enrichedProfile);
    try {
      localStorage.setItem('sport_tournament_active_user', JSON.stringify(enrichedProfile));
    } catch {
      // ignore
    }
  };

  const handleLogout = () => {
    try {
      localStorage.removeItem('sport_tournament_active_user');
      sessionStorage.removeItem('sport_tournament_active_user');
      logoutGoogle();
    } catch {
      // ignore
    }
    setCurrentUser(DEFAULT_GUEST_USER);
  };
  const [syncStatus, setSyncStatus] = useState<'synced' | 'connecting' | 'error'>('connecting');

  // Modals state
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isAuditLogOpen, setIsAuditLogOpen] = useState(false);
  const [isNotifDrawerOpen, setIsNotifDrawerOpen] = useState(false);
  const [isAthleteModalOpen, setIsAthleteModalOpen] = useState(false);
  const [editingAthlete, setEditingAthlete] = useState<Athlete | null>(null);
  const [isSportModalOpen, setIsSportModalOpen] = useState(false);
  const [editingSport, setEditingSport] = useState<Sport | null>(null);
  const [isMatchEditModalOpen, setIsMatchEditModalOpen] = useState(false);
  const [editingMatch, setEditingMatch] = useState<Match | null>(null);
  const [isMinutesModalOpen, setIsMinutesModalOpen] = useState(false);
  const [selectedMinutesMatch, setSelectedMinutesMatch] = useState<Match | null>(null);
  const [isReportsModalOpen, setIsReportsModalOpen] = useState(false);
  const [isAthleteExcelImportOpen, setIsAthleteExcelImportOpen] = useState(false);
  const [athleteExcelImportTeam, setAthleteExcelImportTeam] = useState<string | undefined>(undefined);
  const [isMatchExcelImportOpen, setIsMatchExcelImportOpen] = useState(false);
  const [tournamentFileModal, setTournamentFileModal] = useState<{
    open: boolean;
    mode: 'save' | 'open';
  }>({ open: false, mode: 'save' });
  const [isTournamentManagerOpen, setIsTournamentManagerOpen] = useState(false);

  // Resolve target tournament for creating/importing new records
  const resolveTargetTournament = useCallback(
    (fallbackTourId?: string) => {
      const targetId =
        fallbackTourId ||
        (config.activeTournamentId && config.activeTournamentId !== 'ALL'
          ? config.activeTournamentId
          : tournaments[0]?.id || DEFAULT_TOURNAMENT_ID);
      const found = tournaments.find((t) => t.id === targetId);
      return {
        tournamentId: targetId,
        tournamentName: found?.name || config.tournamentName,
      };
    },
    [config.activeTournamentId, config.tournamentName, tournaments]
  );

  const handleOpenAthleteExcelImport = (teamIdOrName?: string) => {
    if (!currentUser || currentUser.role === 'viewer' || currentUser.role === 'member') {
      setIsAuthOpen(true);
      return;
    }
    setAthleteExcelImportTeam(teamIdOrName);
    setIsAthleteExcelImportOpen(true);
  };

  // Helper: Format author signature and timestamp
  const getAuthorStamp = useCallback(() => {
    const authorName = currentUser.displayName
      ? `${currentUser.displayName}${currentUser.title ? ` (${currentUser.title})` : ''}`
      : currentUser.username
      ? `${currentUser.username} (${currentUser.role})`
      : 'Ban Quản Trị';
    const now = new Date();
    const nowFormatted =
      now.toLocaleDateString('vi-VN') +
      ' ' +
      now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    return {
      authorName,
      nowFormatted,
      userRole: currentUser.role,
      userId: currentUser.username || currentUser.email || 'user',
    };
  }, [currentUser]);

  // Helper: Log audit trail to local state and Firestore
  const logAuditAction = useCallback(
    (
      action: AuditAction,
      entityType: AuditEntityType,
      entityName: string | undefined,
      description: string
    ) => {
      const { authorName, nowFormatted, userRole, userId } = getAuthorStamp();
      const activeTour =
        config.activeTournamentId && config.activeTournamentId !== 'ALL'
          ? tournaments.find((t) => t.id === config.activeTournamentId)
          : undefined;
      const newLog: AuditLog = {
        id: 'LOG_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        timestamp: nowFormatted,
        userId,
        userName: authorName,
        userRole,
        action,
        entityType,
        entityName,
        description,
        tournamentId: activeTour?.id || (config.activeTournamentId !== 'ALL' ? config.activeTournamentId : undefined),
        tournamentName: activeTour?.name || (config.activeTournamentId !== 'ALL' ? config.tournamentName : undefined),
      };
      setAuditLogs((prev) => [newLog, ...prev]);
      syncAuditLogToFirestore(newLog);
      broadcastTournamentUpdate('AUDIT_LOG_ADDED', newLog);
      return { authorName, nowFormatted, newLog };
    },
    [getAuthorStamp, config.activeTournamentId, config.tournamentName, tournaments]
  );

  // Helper: Enforce authentication on all management operations
  const checkAuthOrPrompt = useCallback(() => {
    if (!currentUser || currentUser.role === 'viewer') {
      setIsAuthOpen(true);
      return false;
    }
    return true;
  }, [currentUser]);

  // Handler: Clear all audit history (Admin only)
  const handleClearAllAuditLogs = async () => {
    if (!checkAuthOrPrompt()) return;
    if (currentUser.role !== 'admin') {
      alert('Chỉ Ban Quản Trị (Admin) mới có quyền xoá nhật ký thao tác!');
      return;
    }
    const logIds = auditLogs.map((l) => l.id);
    setAuditLogs([]);
    try {
      await clearAllAuditLogsFromFirestore(logIds);
    } catch (err) {
      console.error('Error clearing audit logs:', err);
    }
  };

  // 1. Initial State Load
  useEffect(() => {
    const loaded = loadTournamentState();
    setConfig(loaded.config);
    if (loaded.tournaments) setTournaments(loaded.tournaments);
    setSports(loaded.sports);
    setTeams(loaded.teams);
    setAthletes(loaded.athletes);
    setMatches(loaded.matches);
    setUsers(loaded.users);
    setNotifications(loaded.notifications);
    if (loaded.auditLogs) setAuditLogs(loaded.auditLogs);
    setInitialLoaded(true);

    // Dark mode check
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      setIsDark(true);
    }
  }, []);

  // 2. Realtime Firestore synchronization across all devices
  useEffect(() => {
    testFirestoreConnection();

    const unsubscribeFirestore = subscribeToFirestore({
      onConfigChange: (remoteConfig) => {
        if (remoteConfig) setConfig((prev) => ({ ...prev, ...remoteConfig }));
      },
      onTournamentsChange: (remoteTournaments) => {
        if (remoteTournaments && remoteTournaments.length > 0) {
          setTournaments(remoteTournaments);
        }
      },
      onSportsChange: (remoteSports) => {
        if (remoteSports && remoteSports.length > 0) setSports(mergeDefaultSports(remoteSports));
      },
      onTeamsChange: (remoteTeams) => {
        if (remoteTeams) setTeams(remoteTeams);
      },
      onAthletesChange: (remoteAthletes) => {
        if (remoteAthletes) setAthletes(remoteAthletes);
      },
      onMatchesChange: (remoteMatches) => {
        if (remoteMatches) setMatches(remoteMatches);
      },
      onNotificationsChange: (remoteNotifs) => {
        if (remoteNotifs) setNotifications(remoteNotifs);
      },
      onUsersChange: (remoteUsers) => {
        if (remoteUsers && remoteUsers.length > 0) {
          const normalized = remoteUsers.map((u) =>
            isSuperAdminUser(u)
              ? { ...u, role: 'admin' as const, isSuperAdmin: true, canSyncFirestore: true }
              : u
          );
          if (!normalized.some((u) => isSuperAdminUser(u))) {
            const superDefault = INITIAL_USER_ACCOUNTS.find((u) => isSuperAdminUser(u));
            if (superDefault) normalized.unshift(superDefault);
          }
          setUsers(normalized);
        }
      },
      onAuditLogsChange: (remoteLogs) => {
        if (remoteLogs) setAuditLogs(remoteLogs);
      },
      onSyncStatusChange: (status) => {
        setSyncStatus(status);
      },
    });

    return () => {
      unsubscribeFirestore();
    };
  }, []);

  // 2. Persist state to LocalStorage
  useEffect(() => {
    if (!initialLoaded) return;
    saveTournamentState({
      config,
      tournaments,
      sports,
      teams,
      athletes,
      matches,
      users,
      notifications,
      auditLogs,
    });
  }, [config, tournaments, sports, teams, athletes, matches, users, notifications, auditLogs, initialLoaded]);

  // 3. Multi-Tab Realtime Broadcast Synchronization
  useEffect(() => {
    const unsubscribe = subscribeToSync((msg) => {
      if (msg.type === 'TOURNAMENT_STATE_UPDATE') {
        const payload = msg.payload as {
          config?: TournamentConfig;
          tournaments?: Tournament[];
          sports?: Sport[];
          teams?: Team[];
          athletes?: Athlete[];
          matches?: Match[];
        };
        if (payload.config) setConfig(payload.config);
        if (payload.tournaments) setTournaments(payload.tournaments);
        if (payload.sports) setSports(payload.sports);
        if (payload.teams) setTeams(payload.teams);
        if (payload.athletes) setAthletes(payload.athletes);
        if (payload.matches) setMatches(payload.matches);
      } else if (msg.type === 'NOTIFICATION_ADDED') {
        const item = msg.payload as NotificationItem;
        setNotifications((prev) => [item, ...prev]);
      } else if (msg.type === 'AUDIT_LOG_ADDED') {
        const item = msg.payload as AuditLog;
        setAuditLogs((prev) => [item, ...prev]);
      }
    });

    return () => unsubscribe();
  }, []);

  // 4. Handle Theme Color & Dark Mode Class on root document
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  // 5. Automatic Standings Computation with Multi-Criteria Tie-Breakers
  const standingsByGroup = useMemo(() => {
    const isAllSports = config.activeSportId === 'ALL';
    const currentSport = isAllSports
      ? undefined
      : sports.find((s) => s.id === config.activeSportId) || sports[0];
    const ptsWin = currentSport?.ptsWin ?? 3;
    const ptsDraw = currentSport?.ptsDraw ?? 1;
    const ptsLoss = currentSport?.ptsLoss ?? 0;
    const isFootball = !isAllSports && config.activeSportId === 'football';
    const maxSets = currentSport?.maxSets || 3;
    const setPointRules = getEffectiveSetPointRules(currentSport, config);

    const result: Record<string, StandingItem[]> = {};

    // Collect all groups from config.customGroups, teams, and matches so no group is ever missed
    const canonicalGroupMap = new Map<string, string>();
    const registerGroup = (rawGrp?: string) => {
      if (!rawGrp || !rawGrp.trim()) return;
      const trimmed = rawGrp.trim();
      const key = trimmed.toLowerCase();
      if (!canonicalGroupMap.has(key)) {
        canonicalGroupMap.set(key, trimmed);
      }
    };

    (config.customGroups || []).forEach(registerGroup);
    teams.forEach((t) => {
      if (!matchesTournamentScope(t.tournamentId, config.activeTournamentId)) return;
      if (!matchesSportScope(t.sportId, config.activeSportId)) return;
      if (!matchesCategoryScope(t.categoryId, t.gender, config.activeCategoryId, currentSport)) return;
      registerGroup(t.group);
    });
    const isMind = isMindSport(config.activeSportId, currentSport);
    const effectivePtsWin = isMind ? currentSport?.ptsWin ?? 1 : ptsWin;
    const effectivePtsDraw = isMind ? currentSport?.ptsDraw ?? 0.5 : ptsDraw;
    const effectivePtsLoss = isMind ? currentSport?.ptsLoss ?? 0 : ptsLoss;

    matches.forEach((m) => {
      if (!matchesTournamentScope(m.tournamentId, config.activeTournamentId)) return;
      if (!matchesSportScope(m.sportId, config.activeSportId)) return;
      if (!matchesCategoryScope(m.categoryId, undefined, config.activeCategoryId, currentSport)) return;
      if (m.groupName) {
        registerGroup(m.groupName);
      } else if (isMindSport(m.sportId || config.activeSportId, currentSport)) {
        registerGroup('Bảng Tổng Sắp (Hệ Thụy Sĩ)');
      } else {
        registerGroup(m.stage);
      }
    });

    const allGroups = sortGroupsByVenue(Array.from(canonicalGroupMap.values()));

    // Helper: check if a match has any scores recorded
    const hasMatchScore = (m: Match): boolean => {
      if (!m.scores) return false;
      for (let s = 1; s <= maxSets; s++) {
        const sc = m.scores[`set${s}` as keyof typeof m.scores] as { home: number; away: number } | undefined;
        if (sc && (sc.home > 0 || sc.away > 0)) return true;
      }
      if (m.scores.pen?.played && (m.scores.pen.home > 0 || m.scores.pen.away > 0)) {
        return true;
      }
      return false;
    };

    // Group teams and compute standings per group
    allGroups.forEach((grp) => {
      const normGrp = grp.trim().toLowerCase();

      const isUnifiedChessGroup =
        normGrp === 'bảng tổng sắp (hệ thụy sĩ)' ||
        normGrp === 'vòng tròn (cờ)' ||
        normGrp === 'bảng tổng sắp (cờ)';

      const groupTeams = teams.filter((t) => {
        if (!isUnifiedChessGroup && (t.group || '').trim().toLowerCase() !== normGrp) return false;
        if (!matchesTournamentScope(t.tournamentId, config.activeTournamentId)) return false;
        if (!matchesSportScope(t.sportId, config.activeSportId)) return false;
        if (!matchesCategoryScope(t.categoryId, t.gender, config.activeCategoryId, currentSport)) {
          return false;
        }
        return true;
      });

      const teamStats: Record<string, StandingItem> = {};
      const nameToStatKey: Record<string, string> = {};

      groupTeams.forEach((t) => {
        const normName = t.name.trim().toLowerCase();
        // Avoid duplicate entries if two team records in the same group have the exact same name
        if (nameToStatKey[normName]) {
          return;
        }
        teamStats[t.id] = {
          team: t,
          played: 0,
          won: 0,
          drawn: 0,
          lost: 0,
          points: 0,
          setsWon: 0,
          setsLost: 0,
          ptsFor: 0,
          ptsAgainst: 0,
          form: [],
        };
        nameToStatKey[normName] = t.id;
      });

      const resolveTeamStats = (teamRef: Team): StandingItem | undefined => {
        if (!teamRef) return undefined;
        if (teamStats[teamRef.id]) return teamStats[teamRef.id];
        const normName = (teamRef.name || '').trim().toLowerCase();
        if (normName && nameToStatKey[normName] && teamStats[nameToStatKey[normName]]) {
          return teamStats[nameToStatKey[normName]];
        }
        // Dynamically register team if present in a match of this group but missing from groupTeams
        if (normName) {
          const fallbackId = teamRef.id || `T_AUTO_${normGrp}_${normName}`;
          const newItem: StandingItem = {
            team: { ...teamRef, id: fallbackId, group: grp },
            played: 0,
            won: 0,
            drawn: 0,
            lost: 0,
            points: 0,
            setsWon: 0,
            setsLost: 0,
            ptsFor: 0,
            ptsAgainst: 0,
            form: [],
          };
          teamStats[fallbackId] = newItem;
          nameToStatKey[normName] = fallbackId;
          return newItem;
        }
        return undefined;
      };

      // Filter matches in this group that have scores recorded or are LIVE / FINISHED
      const groupMatches = matches.filter((m) => {
        const matchGroupBucket = m.groupName
          ? m.groupName.trim().toLowerCase()
          : isMindSport(m.sportId || config.activeSportId, currentSport)
          ? 'bảng tổng sắp (hệ thụy sĩ)'
          : (m.stage || '').trim().toLowerCase();
        if (matchGroupBucket !== normGrp) return false;
        if (!matchesTournamentScope(m.tournamentId, config.activeTournamentId)) return false;
        if (!matchesSportScope(m.sportId, config.activeSportId)) return false;
        if (!matchesCategoryScope(m.categoryId, undefined, config.activeCategoryId, currentSport)) {
          return false;
        }
        const scored = hasMatchScore(m);
        if (!scored && m.status !== 'FINISHED') return false;
        return true;
      });

      const opponentHistory: Record<string, Set<string>> = {};

      groupMatches.forEach((m) => {
        const isChessMatch = isMind || isMindSport(m.sportId, currentSport) || Boolean(m.isBye);
        if (isChessMatch && (m.isBye || isByeTeam(m.away))) {
          const hStats = resolveTeamStats(m.home);
          if (!hStats) return;
          hStats.played += 1;
          hStats.won += 1;
          hStats.points += effectivePtsWin;
          hStats.ptsFor += effectivePtsWin;
          hStats.form.push('W');
          return;
        }

        const hStats = resolveTeamStats(m.home);
        const aStats = resolveTeamStats(m.away);
        if (!hStats || !aStats) return;

        if (!opponentHistory[hStats.team.id]) opponentHistory[hStats.team.id] = new Set();
        if (!opponentHistory[aStats.team.id]) opponentHistory[aStats.team.id] = new Set();
        opponentHistory[hStats.team.id].add(aStats.team.id);
        opponentHistory[aStats.team.id].add(hStats.team.id);

        if (isChessMatch) {
          const hScore = m.scores.set1.home;
          const aScore = m.scores.set1.away;
          hStats.played += 1;
          aStats.played += 1;
          hStats.ptsFor += hScore;
          hStats.ptsAgainst += aScore;
          aStats.ptsFor += aScore;
          aStats.ptsAgainst += hScore;

          if (hScore > aScore) {
            hStats.won += 1;
            hStats.points += effectivePtsWin;
            hStats.form.push('W');
            aStats.lost += 1;
            aStats.points += effectivePtsLoss;
            aStats.form.push('L');
          } else if (aScore > hScore) {
            aStats.won += 1;
            aStats.points += effectivePtsWin;
            aStats.form.push('W');
            hStats.lost += 1;
            hStats.points += effectivePtsLoss;
            hStats.form.push('L');
          } else {
            hStats.drawn += 1;
            aStats.drawn += 1;
            hStats.points += effectivePtsDraw;
            aStats.points += effectivePtsDraw;
            hStats.form.push('D');
            aStats.form.push('D');
          }
          return;
        }

        if (isFootball) {
          const hGoals = m.scores.set1.home;
          const aGoals = m.scores.set1.away;
          const hasPen = m.scores.pen?.played && m.scores.pen.home !== m.scores.pen.away;

          hStats.played += 1;
          aStats.played += 1;
          hStats.ptsFor += hGoals;
          hStats.ptsAgainst += aGoals;
          aStats.ptsFor += aGoals;
          aStats.ptsAgainst += hGoals;

          if (hGoals > aGoals) {
            hStats.won += 1;
            hStats.points += ptsWin;
            hStats.form.push('W');
            aStats.lost += 1;
            aStats.points += ptsLoss;
            aStats.form.push('L');
          } else if (aGoals > hGoals) {
            aStats.won += 1;
            aStats.points += ptsWin;
            aStats.form.push('W');
            hStats.lost += 1;
            hStats.points += ptsLoss;
            hStats.form.push('L');
          } else if (hasPen) {
            // Penalty shootout tie-breaker (2 pts for pen win, 1 pt for pen loss)
            if (m.scores.pen.home > m.scores.pen.away) {
              hStats.won += 1;
              hStats.points += 2;
              hStats.form.push('W');
              aStats.lost += 1;
              aStats.points += 1;
              aStats.form.push('L');
            } else {
              aStats.won += 1;
              aStats.points += 2;
              aStats.form.push('W');
              hStats.lost += 1;
              hStats.points += 1;
              hStats.form.push('L');
            }
          } else {
            // Draw
            hStats.drawn += 1;
            aStats.drawn += 1;
            hStats.points += ptsDraw;
            aStats.points += ptsDraw;
            hStats.form.push('D');
            aStats.form.push('D');
          }
        } else {
          // Set-based sport (Volleyball, Badminton, Table Tennis)
          let hSets = 0;
          let aSets = 0;
          let hPointsTotal = 0;
          let aPointsTotal = 0;

          for (let s = 1; s <= maxSets; s++) {
            const sc = m.scores[`set${s}` as keyof typeof m.scores] as { home: number; away: number };
            if (sc && (sc.home > 0 || sc.away > 0)) {
              hPointsTotal += sc.home;
              aPointsTotal += sc.away;
              if (sc.home > sc.away) hSets++;
              else if (sc.away > sc.home) aSets++;
            }
          }

          // Only count match as played if at least one set or point was played, or status is FINISHED
          if (hSets === 0 && aSets === 0 && hPointsTotal === 0 && aPointsTotal === 0 && m.status !== 'FINISHED') {
            return;
          }

          hStats.played += 1;
          aStats.played += 1;

          hStats.setsWon += hSets;
          hStats.setsLost += aSets;
          hStats.ptsFor += hPointsTotal;
          hStats.ptsAgainst += aPointsTotal;

          aStats.setsWon += aSets;
          aStats.setsLost += hSets;
          aStats.ptsFor += aPointsTotal;
          aStats.ptsAgainst += hPointsTotal;

          const matchPts = computeSetMatchTournamentPoints(hSets, aSets, setPointRules);

          if (hSets > aSets) {
            hStats.won += 1;
            hStats.form.push('W');
            aStats.lost += 1;
            aStats.form.push('L');
            hStats.points += matchPts.homePts;
            aStats.points += matchPts.awayPts;
          } else if (aSets > hSets) {
            aStats.won += 1;
            aStats.form.push('W');
            hStats.lost += 1;
            hStats.form.push('L');
            hStats.points += matchPts.homePts;
            aStats.points += matchPts.awayPts;
          } else if (hSets === aSets && (hSets > 0 || aSets > 0)) {
            hStats.drawn += 1;
            aStats.drawn += 1;
            hStats.points += matchPts.homePts;
            aStats.points += matchPts.awayPts;
            hStats.form.push('D');
            aStats.form.push('D');
          }
        }
      });

      // Compute Buchholz tie-breaker sum for every team in this group
      Object.values(teamStats).forEach((st) => {
        const opps = opponentHistory[st.team.id];
        if (!opps || opps.size === 0) {
          st.buchholz = 0;
          return;
        }
        let bh = 0;
        opps.forEach((oppId) => {
          if (teamStats[oppId]) bh += teamStats[oppId].points;
        });
        st.buchholz = Math.round(bh * 100) / 100;
      });

      // Helper to evaluate head-to-head between two teams in this group
      const compareHeadToHead = (itemA: StandingItem, itemB: StandingItem): number => {
        const nameA = itemA.team.name.trim().toLowerCase();
        const nameB = itemB.team.name.trim().toLowerCase();
        let winsA = 0;
        let winsB = 0;
        let setsDiffA = 0;
        let ptsDiffA = 0;

        groupMatches.forEach((m) => {
          const hName = (m.home?.name || '').trim().toLowerCase();
          const aName = (m.away?.name || '').trim().toLowerCase();
          const isAB =
            (m.home?.id === itemA.team.id || hName === nameA) &&
            (m.away?.id === itemB.team.id || aName === nameB);
          const isBA =
            (m.home?.id === itemB.team.id || hName === nameB) &&
            (m.away?.id === itemA.team.id || aName === nameA);

          if (!isAB && !isBA) return;

          if (isFootball || isMind || isMindSport(m.sportId, currentSport)) {
            const gHome = m.scores.set1.home;
            const gAway = m.scores.set1.away;
            const gA = isAB ? gHome : gAway;
            const gB = isAB ? gAway : gHome;
            ptsDiffA += gA - gB;
            if (gA > gB) winsA++;
            else if (gB > gA) winsB++;
            else if (m.scores.pen?.played && m.scores.pen.home !== m.scores.pen.away) {
              const penA = isAB ? m.scores.pen.home : m.scores.pen.away;
              const penB = isAB ? m.scores.pen.away : m.scores.pen.home;
              if (penA > penB) winsA++;
              else if (penB > penA) winsB++;
            }
          } else {
            let sHome = 0;
            let sAway = 0;
            let pHome = 0;
            let pAway = 0;
            for (let s = 1; s <= maxSets; s++) {
              const sc = m.scores[`set${s}` as keyof typeof m.scores] as { home: number; away: number };
              if (sc && (sc.home > 0 || sc.away > 0)) {
                pHome += sc.home;
                pAway += sc.away;
                if (sc.home > sc.away) sHome++;
                else if (sc.away > sc.home) sAway++;
              }
            }
            const sA = isAB ? sHome : sAway;
            const sB = isAB ? sAway : sHome;
            const pA = isAB ? pHome : pAway;
            const pB = isAB ? pAway : pHome;
            setsDiffA += sA - sB;
            ptsDiffA += pA - pB;
            if (sA > sB) winsA++;
            else if (sB > sA) winsB++;
          }
        });

        if (winsB !== winsA) return winsB - winsA;
        if (setsDiffA !== 0) return -setsDiffA;
        if (ptsDiffA !== 0) return -ptsDiffA;
        return 0;
      };

      // Sort items based on enabled ranking criteria (supporting custom rules & asc/desc direction)
      const sorted = Object.values(teamStats).sort((a, b) => {
        const criteria = config.rankingCriteria.filter((c) => c.enabled);

        for (const crit of criteria) {
          const rule = crit.rule || crit.id;
          const defaultDir =
            rule === 'sets_lost' || rule === 'points_conceded' || rule === 'matches_lost'
              ? 'asc'
              : 'desc';
          const dir = crit.direction || defaultDir;
          const mult = dir === 'asc' ? -1 : 1;

          if (rule === 'head_to_head') {
            const h2h = compareHeadToHead(a, b);
            if (h2h !== 0) return h2h * mult;
            continue;
          }

          let valA = 0;
          let valB = 0;

          if (rule === 'points') {
            valA = a.points;
            valB = b.points;
          } else if (rule === 'matches_won') {
            valA = a.won;
            valB = b.won;
          } else if (rule === 'matches_lost') {
            valA = a.lost;
            valB = b.lost;
          } else if (rule === 'set_difference') {
            valA = a.setsWon - a.setsLost;
            valB = b.setsWon - b.setsLost;
          } else if (rule === 'set_ratio') {
            valA = a.setsLost === 0 ? a.setsWon * 1000 : a.setsWon / a.setsLost;
            valB = b.setsLost === 0 ? b.setsWon * 1000 : b.setsWon / b.setsLost;
          } else if (rule === 'sets_won') {
            valA = a.setsWon;
            valB = b.setsWon;
          } else if (rule === 'sets_lost') {
            valA = a.setsLost;
            valB = b.setsLost;
          } else if (rule === 'point_difference') {
            valA = a.ptsFor - a.ptsAgainst;
            valB = b.ptsFor - b.ptsAgainst;
          } else if (rule === 'point_ratio') {
            valA = a.ptsAgainst === 0 ? a.ptsFor * 1000 : a.ptsFor / a.ptsAgainst;
            valB = b.ptsAgainst === 0 ? b.ptsFor * 1000 : b.ptsFor / b.ptsAgainst;
          } else if (rule === 'points_scored') {
            valA = a.ptsFor;
            valB = b.ptsFor;
          } else if (rule === 'points_conceded') {
            valA = a.ptsAgainst;
            valB = b.ptsAgainst;
          } else if (rule === 'buchholz') {
            valA = a.buchholz ?? 0;
            valB = b.buchholz ?? 0;
          }

          if (valB !== valA) {
            return (valB - valA) * mult;
          }
        }
        if (isMind && (b.buchholz ?? 0) !== (a.buchholz ?? 0)) {
          return (b.buchholz ?? 0) - (a.buchholz ?? 0);
        }
        return a.team.name.localeCompare(b.team.name);
      });

      result[grp] = sorted;
    });

    return result;
  }, [config, sports, teams, matches]);

  // Handlers for Match Schedule Generator
  const handleGenerateSchedule = useCallback(
    (customTeamsList?: Team[], startDate?: string, startHour: number = 8, intervalMinutes: number = 45) => {
      if (!checkAuthOrPrompt()) return;
      if (!canUserEditSchedule(currentUser, users)) {
        alert('Chỉ Super Admin, Admin hoặc tài khoản được phân quyền sửa lịch mới có thể xếp lịch thi đấu!');
        return;
      }

      const activeTeams = customTeamsList || teams;
      const effectiveTeams = [...activeTeams];

      // Strictly require at least 2 teams entered by BTC
      if (effectiveTeams.length < 2) {
        alert('Chưa có đủ danh sách đội thi đấu (yêu cầu tối thiểu 2 đội). Ban tổ chức vui lòng nhập danh sách các lớp/đội (10A1, 10A2...) tại mục "Danh Sách Đội" trước khi xếp lịch!');
        setActiveTab('teams');
        return;
      }

      // Collect all groups from both config.customGroups AND all effectiveTeams
      const groupSet = new Set<string>();
      (config.customGroups || []).forEach((g) => {
        if (g && g.trim()) groupSet.add(g.trim());
      });
      effectiveTeams.forEach((t) => {
        if (t.group && t.group.trim()) groupSet.add(t.group.trim());
      });
      const allDiscoveredGroups = Array.from(groupSet);
      const sortedGroups = sortGroupsByVenue(allDiscoveredGroups);

      // If new groups discovered, also persist to config
      const newlyDiscovered = allDiscoveredGroups.filter((g) => !(config.customGroups || []).includes(g));
      if (newlyDiscovered.length > 0) {
        const updatedConfig = { ...config, customGroups: allDiscoveredGroups };
        setConfig(updatedConfig);
        syncConfigToFirestore(updatedConfig);
      }

      const { authorName, nowFormatted } = getAuthorStamp();
      const { tournamentId: targetTourId, tournamentName: targetTourName } = resolveTargetTournament();
      const effectiveSportId =
        config.activeSportId && config.activeSportId !== 'ALL'
          ? config.activeSportId
          : sports[0]?.id || 'volleyball';
      const newGeneratedMatches: Match[] = [];
      let matchCount = 1;
      const baseDate = startDate || new Date().toISOString().slice(0, 10);
      let minuteOffset = startHour * 60;

      sortedGroups.forEach((grp) => {
        const grpTeams = effectiveTeams.filter((t) => t.group === grp);
        if (grpTeams.length < 2) return;
        const venue = getVenueForGroup(grp);
        const venueLabel = venue === 'branch' ? 'Phân hiệu' : 'Điểm chính';

        // Round robin pairing
        for (let i = 0; i < grpTeams.length; i++) {
          for (let j = i + 1; j < grpTeams.length; j++) {
            const h = Math.floor(minuteOffset / 60);
            const m = minuteOffset % 60;
            const timeStr = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;

            newGeneratedMatches.push({
              id: 'M_' + Date.now() + '_' + matchCount,
              tournamentId: grpTeams[i].tournamentId || targetTourId,
              tournamentName: grpTeams[i].tournamentName || targetTourName,
              sportId: grpTeams[i].sportId || effectiveSportId,
              categoryId:
                grpTeams[i].categoryId ||
                (config.activeCategoryId && config.activeCategoryId !== 'ALL'
                  ? config.activeCategoryId
                  : undefined),
              categoryName: grpTeams[i].categoryName,
              code: `Trận ${matchCount.toString().padStart(2, '0')}`,
              stage: grp,
              pitch: matchCount % 2 === 1 ? `Sân 1 (${venueLabel})` : `Sân 2 (${venueLabel})`,
              date: baseDate,
              time: timeStr,
              home: grpTeams[i],
              away: grpTeams[j],
              status: 'UPCOMING',
              timer: { running: false, elapsedSeconds: 0, currentSet: 1 },
              scores: {
                set1: { home: 0, away: 0 },
                set2: { home: 0, away: 0 },
                set3: { home: 0, away: 0 },
                set4: { home: 0, away: 0 },
                set5: { home: 0, away: 0 },
                pen: { home: 0, away: 0, played: false },
              },
              events: [],
              refereeName: config.referee,
              secretaryName: config.secretary,
              notes: `Vòng bảng ${grp} (${venueLabel})`,
              createdBy: authorName,
              createdAt: nowFormatted,
              lastUpdatedBy: authorName,
              lastUpdatedAt: nowFormatted,
            });

            matchCount++;
            minuteOffset += intervalMinutes;
          }
        }
      });

      if (newGeneratedMatches.length === 0) {
        alert(
          `Không tìm thấy bảng/khối nào có từ 2 đội trở lên để xếp lịch vòng tròn (Tổng số đội: ${effectiveTeams.length}). Vui lòng kiểm tra lại cột Bảng/Khối của các đội!`
        );
        return;
      }

      const preservedOtherMatches = matches.filter(
        (m) =>
          !matchesTournamentScope(m.tournamentId, config.activeTournamentId) ||
          !matchesSportScope(m.sportId, config.activeSportId)
      );
      const mergedGeneratedMatches = [...preservedOtherMatches, ...newGeneratedMatches];
      setMatches(mergedGeneratedMatches);
      syncAllMatchesToFirestore(mergedGeneratedMatches);
      effectiveTeams.forEach((t) => syncTeamToFirestore(t));
      broadcastTournamentUpdate('TOURNAMENT_STATE_UPDATE', {
        matches: mergedGeneratedMatches,
        teams: effectiveTeams,
      });

      logAuditAction(
        'create',
        'schedule',
        `${newGeneratedMatches.length} trận đấu`,
        `Tự động xếp lịch thi đấu vòng tròn ${newGeneratedMatches.length} trận cho ${sortedGroups.length} bảng/khối`
      );
    },
    [teams, matches, sports, config, currentUser, users, checkAuthOrPrompt, getAuthorStamp, resolveTargetTournament, logAuditAction]
  );

  const handleApplyMatchesBatch = (
    newGeneratedMatches: Match[],
    appendMode: boolean,
    noticeMsg: string
  ) => {
    if (!checkAuthOrPrompt()) return;
    if (!canUserEditSchedule(currentUser, users)) {
      alert('Chỉ Super Admin, Admin hoặc tài khoản được phân quyền sửa lịch mới có thể cập nhật lịch thi đấu!');
      return;
    }

    const { authorName, nowFormatted } = getAuthorStamp();
    const { tournamentId: targetTourId, tournamentName: targetTourName } = resolveTargetTournament();
    const stampedMatches = newGeneratedMatches.map((m) => ({
      ...m,
      tournamentId: m.tournamentId || m.home?.tournamentId || targetTourId,
      tournamentName: m.tournamentName || m.home?.tournamentName || targetTourName,
      createdBy: m.createdBy || authorName,
      createdAt: m.createdAt || nowFormatted,
      lastUpdatedBy: authorName,
      lastUpdatedAt: nowFormatted,
    }));

    let finalMatches: Match[];
    if (appendMode) {
      finalMatches = [...matches, ...stampedMatches];
    } else {
      const otherScopeMatches = matches.filter(
        (m) =>
          !matchesTournamentScope(m.tournamentId, config.activeTournamentId) ||
          !matchesSportScope(m.sportId, config.activeSportId)
      );
      finalMatches = [...otherScopeMatches, ...stampedMatches];
    }

    // Auto discover new groups and sync to config (skip round-numbered stages like "Ván 1")
    const matchGroups = stampedMatches
      .map((m) => m.groupName || (m.roundNumber ? '' : m.stage))
      .filter(Boolean);
    const newGroups = matchGroups.filter((g) => !(config.customGroups || []).includes(g));
    if (newGroups.length > 0) {
      const updatedConfig = {
        ...config,
        customGroups: Array.from(new Set([...config.customGroups, ...newGroups])),
      };
      setConfig(updatedConfig);
      syncConfigToFirestore(updatedConfig);
    }

    setMatches(finalMatches);
    syncAllMatchesToFirestore(finalMatches);
    broadcastTournamentUpdate('TOURNAMENT_STATE_UPDATE', { matches: finalMatches });
    playScoreChime();

    logAuditAction(
      'create',
      'schedule',
      `${stampedMatches.length} trận đấu`,
      noticeMsg || `Áp dụng danh sách ${stampedMatches.length} trận đấu vào lịch thi đấu (${appendMode ? 'nối thêm' : 'tạo mới'})`
    );
  };

  const handleReorderMatches = (reorderedMatches: Match[], noticeMsg?: string) => {
    if (!checkAuthOrPrompt()) return;
    if (!canUserEditSchedule(currentUser, users)) {
      alert('Chỉ Super Admin, Admin hoặc tài khoản được phân quyền sửa lịch mới có thể đổi thứ tự trận đấu!');
      return;
    }

    const { authorName, nowFormatted } = getAuthorStamp();
    const stampedMatches = reorderedMatches.map((m) => ({
      ...m,
      lastUpdatedBy: authorName,
      lastUpdatedAt: nowFormatted,
    }));

    setMatches(stampedMatches);
    syncAllMatchesToFirestore(stampedMatches);
    broadcastTournamentUpdate('TOURNAMENT_STATE_UPDATE', { matches: stampedMatches });
    playScoreChime();

    logAuditAction(
      'reorder',
      'schedule',
      `${reorderedMatches.length} trận đấu`,
      noticeMsg || `Đã thay đổi thứ tự các trận đấu trong lịch thi đấu`
    );
  };

  // Handlers for Match updates
  const handleUpdateMatch = (updated: Match) => {
    const prevMatch = matches.find((m) => m.id === updated.id);
    const isScoreChanged =
      prevMatch && JSON.stringify(prevMatch.scores) !== JSON.stringify(updated.scores);
    const isStatusChanged = prevMatch && prevMatch.status !== updated.status;
    const isTimerTickOnly =
      prevMatch &&
      !isScoreChanged &&
      !isStatusChanged &&
      prevMatch.timer.running === updated.timer.running &&
      prevMatch.timer.currentSet === updated.timer.currentSet &&
      prevMatch.timer.elapsedSeconds !== updated.timer.elapsedSeconds;

    if (!isTimerTickOnly && !checkAuthOrPrompt()) return;

    const canEditSched = canUserEditSchedule(currentUser, users);
    const targetForAuth = prevMatch || updated;
    const canScoreThis = canUserScoreMatch(currentUser, targetForAuth, users);

    if (!isTimerTickOnly) {
      const isScheduleMetadataChanged =
        prevMatch &&
        (prevMatch.code !== updated.code ||
          prevMatch.stage !== updated.stage ||
          prevMatch.pitch !== updated.pitch ||
          prevMatch.date !== updated.date ||
          prevMatch.time !== updated.time ||
          prevMatch.home.id !== updated.home.id ||
          prevMatch.away.id !== updated.away.id ||
          prevMatch.refereeName !== updated.refereeName ||
          prevMatch.secretaryName !== updated.secretaryName ||
          prevMatch.refereeEmail !== updated.refereeEmail ||
          prevMatch.secretaryEmail !== updated.secretaryEmail ||
          prevMatch.refereeUserId !== updated.refereeUserId ||
          prevMatch.secretaryUserId !== updated.secretaryUserId);

      if (isScheduleMetadataChanged && !canEditSched) {
        alert('Bạn không có quyền chỉnh sửa thông tin lịch thi đấu. Chỉ Super Admin/Admin hoặc người được phân quyền mới được sửa lịch!');
        return;
      }
      if (!canEditSched && !canScoreThis) {
        alert('Bạn chưa được phân công hoặc phân quyền nhập/sửa kết quả trận đấu này!');
        return;
      }
    }

    const { authorName, nowFormatted } = getAuthorStamp();
    const stampedMatch: Match = isTimerTickOnly
      ? updated
      : {
          ...updated,
          lastUpdatedBy: authorName,
          lastUpdatedAt: nowFormatted,
        };

    setMatches((prev) => {
      const next = prev.map((m) => (m.id === stampedMatch.id ? stampedMatch : m));
      broadcastTournamentUpdate('TOURNAMENT_STATE_UPDATE', { matches: next });
      return next;
    });
    if (canSyncFirestore) {
      syncMatchToFirestore(stampedMatch);
    } else if (canScoreThis) {
      syncAssignedMatchScoreToFirestore(stampedMatch);
    }

    if (!isTimerTickOnly) {
      logAuditAction(
        isScoreChanged ? 'score' : 'update',
        'match',
        `${stampedMatch.code} (${stampedMatch.home.name} vs ${stampedMatch.away.name})`,
        isScoreChanged
          ? `Cập nhật điểm số/tỉ số trận ${stampedMatch.code}`
          : `Chỉnh sửa thông tin lịch đấu/sân/thời gian trận ${stampedMatch.code}`
      );
    }
  };

  const handleAddMatch = (newM: Match) => {
    if (!checkAuthOrPrompt()) return;
    if (!canUserEditSchedule(currentUser, users)) {
      alert('Chỉ Super Admin, Admin hoặc tài khoản được phân quyền sửa lịch mới có thể thêm trận đấu!');
      return;
    }

    const { authorName, nowFormatted } = getAuthorStamp();
    const { tournamentId: targetTourId, tournamentName: targetTourName } = resolveTargetTournament();
    const stampedMatch: Match = {
      ...newM,
      tournamentId: newM.tournamentId || newM.home?.tournamentId || targetTourId,
      tournamentName: newM.tournamentName || newM.home?.tournamentName || targetTourName,
      createdBy: newM.createdBy || authorName,
      createdAt: newM.createdAt || nowFormatted,
      lastUpdatedBy: authorName,
      lastUpdatedAt: nowFormatted,
    };

    setMatches((prev) => [...prev, stampedMatch]);
    syncMatchToFirestore(stampedMatch);
    broadcastTournamentUpdate('TOURNAMENT_STATE_UPDATE', { matches: [...matches, stampedMatch] });

    logAuditAction(
      'create',
      'match',
      `${stampedMatch.code} (${stampedMatch.home.name} vs ${stampedMatch.away.name})`,
      `Thêm thủ công trận đấu ${stampedMatch.code}`
    );
  };

  const handleDeleteMatch = async (matchId: string) => {
    if (!checkAuthOrPrompt()) return;
    if (!canUserEditSchedule(currentUser, users)) {
      alert('Chỉ Super Admin, Admin hoặc tài khoản được phân quyền sửa lịch mới có thể xóa trận đấu!');
      return;
    }

    const targetMatch = matches.find((m) => m.id === matchId);
    setMatches((prev) => {
      const next = prev.filter((m) => m.id !== matchId);
      broadcastTournamentUpdate('TOURNAMENT_STATE_UPDATE', { matches: next });
      return next;
    });
    try {
      await deleteMatchFromFirestore(matchId);
    } catch (err) {
      console.error('Error deleting match from Firestore:', err);
    }

    logAuditAction(
      'delete',
      'match',
      targetMatch ? `${targetMatch.code} (${targetMatch.home.name} vs ${targetMatch.away.name})` : matchId,
      `Xoá trận đấu khỏi lịch thi đấu`
    );
  };

  const handleDeleteMultipleMatches = async (matchIds: string[]) => {
    if (!checkAuthOrPrompt()) return;
    if (!canUserEditSchedule(currentUser, users)) {
      alert('Chỉ Super Admin, Admin hoặc tài khoản được phân quyền sửa lịch mới có thể xóa hàng loạt trận đấu!');
      return;
    }
    if (!matchIds || matchIds.length === 0) return;

    const idSet = new Set(matchIds);
    setMatches((prev) => {
      const next = prev.filter((m) => !idSet.has(m.id));
      broadcastTournamentUpdate('TOURNAMENT_STATE_UPDATE', { matches: next });
      return next;
    });
    try {
      await deleteMultipleMatchesFromFirestore(matchIds);
    } catch (err) {
      console.error('Error bulk deleting matches from Firestore:', err);
    }

    logAuditAction(
      'bulk_delete',
      'match',
      `${matchIds.length} trận đấu`,
      `Xoá hàng loạt ${matchIds.length} trận đấu khỏi lịch thi đấu`
    );
  };

  const handleImportMatchesFromExcel = (
    newMatches: Match[],
    newTeamsToCreate: Team[],
    replaceExisting: boolean,
    noticeMsg: string
  ) => {
    if (!checkAuthOrPrompt()) return;

    const { authorName, nowFormatted } = getAuthorStamp();
    const { tournamentId: targetTourId, tournamentName: targetTourName } = resolveTargetTournament();

    // 1. If any new teams were auto-discovered in the Excel schedule, register them with author stamp
    if (newTeamsToCreate && newTeamsToCreate.length > 0) {
      const stampedNewTeams = newTeamsToCreate.map((t) => ({
        ...t,
        tournamentId: t.tournamentId || targetTourId,
        tournamentName: t.tournamentName || targetTourName,
        createdBy: t.createdBy || authorName,
        createdAt: t.createdAt || nowFormatted,
        lastUpdatedBy: authorName,
        lastUpdatedAt: nowFormatted,
      }));

      setTeams((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const existingNameAndGroup = new Set(
          prev.map(
            (t) =>
              `${t.tournamentId || DEFAULT_TOURNAMENT_ID}___${t.name.trim().toLowerCase()}___${(t.group || '').trim().toLowerCase()}`
          )
        );
        const teamsToAdd = stampedNewTeams.filter((t) => {
          const key = `${t.tournamentId || DEFAULT_TOURNAMENT_ID}___${t.name.trim().toLowerCase()}___${(t.group || '').trim().toLowerCase()}`;
          if (existingIds.has(t.id) || existingNameAndGroup.has(key)) return false;
          existingIds.add(t.id);
          existingNameAndGroup.add(key);
          return true;
        });
        const merged = [...prev, ...teamsToAdd];
        if (teamsToAdd.length > 0) {
          syncMultipleTeamsToFirestore(teamsToAdd);
        }
        return merged;
      });
    }

    // 2. Set matches with author stamp (replace or append)
    const stampedMatches = newMatches.map((m) => ({
      ...m,
      tournamentId: m.tournamentId || m.home?.tournamentId || targetTourId,
      tournamentName: m.tournamentName || m.home?.tournamentName || targetTourName,
      createdBy: m.createdBy || authorName,
      createdAt: m.createdAt || nowFormatted,
      lastUpdatedBy: authorName,
      lastUpdatedAt: nowFormatted,
    }));

    // Auto-discover any new groups/stages from imported matches and persist to config.customGroups
    const importedGroups = Array.from(
      new Set(stampedMatches.map((m) => (m.stage || '').trim()).filter(Boolean))
    );
    const existingGroupLower = new Set((config.customGroups || []).map((g) => g.trim().toLowerCase()));
    const newlyDiscoveredGroups = importedGroups.filter((g) => !existingGroupLower.has(g.toLowerCase()));
    if (newlyDiscoveredGroups.length > 0) {
      const updatedConfig = {
        ...config,
        customGroups: sortGroupsByVenue([...(config.customGroups || []), ...newlyDiscoveredGroups]),
      };
      setConfig(updatedConfig);
      syncConfigToFirestore(updatedConfig);
    }

    setMatches((prev) => {
      let finalMatches: Match[];
      if (replaceExisting) {
        // Keep matches from other tournaments or other sports, replace matches of active scope
        const preservedMatches = prev.filter(
          (m) =>
            !matchesTournamentScope(m.tournamentId, config.activeTournamentId) ||
            !matchesSportScope(m.sportId, config.activeSportId)
        );
        finalMatches = [...preservedMatches, ...stampedMatches];
      } else {
        const existingIds = new Set(prev.map((m) => m.id));
        const uniqueNew = stampedMatches.filter((m) => !existingIds.has(m.id));
        finalMatches = [...prev, ...uniqueNew];
      }
      syncAllMatchesToFirestore(finalMatches);
      broadcastTournamentUpdate('TOURNAMENT_STATE_UPDATE', { matches: finalMatches });
      return finalMatches;
    });

    logAuditAction(
      'import',
      'schedule',
      `${stampedMatches.length} trận đấu`,
      noticeMsg || `Nhập ${stampedMatches.length} trận đấu từ file Excel (${replaceExisting ? 'thay thế' : 'nối tiếp'})`
    );

    // Add smart notification
    const newNotif: NotificationItem = {
      id: 'N_' + Date.now(),
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      title: 'Nhập Lịch Thi Đấu Từ Excel',
      message: noticeMsg,
      type: 'system',
      read: false,
    };
    setNotifications((prev) => [newNotif, ...prev]);
  };

  // Handlers for Athletes & Teams
  const handleSaveAthlete = async (ath: Athlete) => {
    if (!checkAuthOrPrompt()) return;

    const { authorName, nowFormatted } = getAuthorStamp();
    const isExisting = athletes.some((a) => a.id === ath.id);
    const isIndividualAth = Boolean(ath.isIndividual || !ath.teamId || ath.teamId.trim() === '');
    const linkedTeam = !isIndividualAth
      ? teams.find(
          (t) =>
            t.id === ath.teamId ||
            (ath.teamName && t.name.toLowerCase() === ath.teamName.toLowerCase())
        )
      : undefined;
    const { tournamentId: targetTourId, tournamentName: targetTourName } = resolveTargetTournament(
      ath.tournamentId || linkedTeam?.tournamentId
    );
    const stampedAthlete: Athlete = {
      ...ath,
      isIndividual: isIndividualAth,
      teamId: isIndividualAth ? '' : ath.teamId,
      teamName: isIndividualAth ? ath.teamName || 'Cá nhân (Tự do)' : ath.teamName,
      tournamentId: targetTourId,
      tournamentName: ath.tournamentName || linkedTeam?.tournamentName || targetTourName,
      createdBy: ath.createdBy || authorName,
      createdAt: ath.createdAt || nowFormatted,
      lastUpdatedBy: authorName,
      lastUpdatedAt: nowFormatted,
    };

    setAthletes((prev) => {
      const idx = prev.findIndex((a) => a.id === stampedAthlete.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = stampedAthlete;
        return next;
      }
      return [stampedAthlete, ...prev];
    });

    try {
      await syncAthleteToFirestore(stampedAthlete);
      const notif: NotificationItem = {
        id: 'N_' + Date.now(),
        type: 'system',
        title: 'Đã lưu vận động viên vào CSDL',
        message: `VĐV ${stampedAthlete.name} (#${stampedAthlete.jerseyNumber} - ${
          isIndividualAth ? 'Cá nhân' : stampedAthlete.teamName
        }) đã được đồng bộ vào cơ sở dữ liệu đám mây.`,
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        read: false,
      };
      setNotifications((prev) => [notif, ...prev]);
    } catch (err) {
      console.error('Lỗi khi lưu VĐV vào Firestore:', err);
    }

    broadcastTournamentUpdate('ATHLETES_UPDATED', { athleteId: stampedAthlete.id });

    logAuditAction(
      isExisting ? 'update' : 'create',
      'athlete',
      `${stampedAthlete.name} (#${stampedAthlete.jerseyNumber} - ${
        isIndividualAth ? `Cá nhân: ${stampedAthlete.teamName}` : stampedAthlete.teamName
      })`,
      isExisting
        ? `Cập nhật thông tin VĐV ${stampedAthlete.name} (${
            isIndividualAth ? 'Thi đấu cá nhân' : `Đội ${stampedAthlete.teamName}`
          })`
        : isIndividualAth
        ? `Đăng ký mới VĐV thi đấu cá nhân: ${stampedAthlete.name}`
        : `Đăng ký mới VĐV ${stampedAthlete.name} vào đội ${stampedAthlete.teamName}`
    );
  };

  const handleDeleteAthlete = (athleteId: string) => {
    if (!checkAuthOrPrompt()) return;

    const targetAth = athletes.find((a) => a.id === athleteId);
    if (!confirm('Bạn có chắc chắn muốn xóa hồ sơ vận động viên này?')) return;
    setAthletes((prev) => prev.filter((a) => a.id !== athleteId));
    deleteAthleteFromFirestore(athleteId);
    broadcastTournamentUpdate('ATHLETES_UPDATED', { deletedId: athleteId });

    logAuditAction(
      'delete',
      'athlete',
      targetAth ? `${targetAth.name} (#${targetAth.jerseyNumber} - ${targetAth.teamName})` : athleteId,
      `Xoá hồ sơ vận động viên khỏi hệ thống`
    );
  };

  const handleDeleteMultipleAthletes = (athleteIds: string[]) => {
    if (!checkAuthOrPrompt()) return;
    if (athleteIds.length === 0) return;

    setAthletes((prev) => prev.filter((a) => !athleteIds.includes(a.id)));
    deleteMultipleAthletesFromFirestore(athleteIds);
    broadcastTournamentUpdate('ATHLETES_UPDATED', { deletedCount: athleteIds.length });

    logAuditAction(
      'bulk_delete',
      'athlete',
      `${athleteIds.length} VĐV`,
      `Xoá hàng loạt ${athleteIds.length} vận động viên khỏi hệ thống`
    );
  };

  const handleApproveAthlete = (athleteId: string, status: Athlete['status']) => {
    if (!checkAuthOrPrompt()) return;

    const { authorName, nowFormatted } = getAuthorStamp();
    const targetAth = athletes.find((a) => a.id === athleteId);

    setAthletes((prev) =>
      prev.map((a) => {
        if (a.id === athleteId) {
          const updated: Athlete = {
            ...a,
            status,
            lastUpdatedBy: authorName,
            lastUpdatedAt: nowFormatted,
          };
          syncAthleteToFirestore(updated);
          return updated;
        }
        return a;
      })
    );
    broadcastTournamentUpdate('ATHLETES_UPDATED', { athleteId, status });

    logAuditAction(
      'approve',
      'athlete',
      targetAth ? `${targetAth.name} (${targetAth.teamName})` : athleteId,
      `Duyệt hồ sơ VĐV sang trạng thái "${status === 'approved' ? 'Đã duyệt' : status === 'needs_revision' ? 'Yêu cầu sửa' : 'Chờ duyệt'}"`
    );
  };

  const handleApproveMultipleAthletes = (athleteIds: string[], status: Athlete['status']) => {
    if (!checkAuthOrPrompt()) return;
    if (athleteIds.length === 0) return;

    const { authorName, nowFormatted } = getAuthorStamp();
    const idSet = new Set(athleteIds);

    setAthletes((prev) =>
      prev.map((a) => {
        if (idSet.has(a.id)) {
          const updated: Athlete = {
            ...a,
            status,
            lastUpdatedBy: authorName,
            lastUpdatedAt: nowFormatted,
          };
          syncAthleteToFirestore(updated);
          return updated;
        }
        return a;
      })
    );
    broadcastTournamentUpdate('ATHLETES_UPDATED', { updatedCount: athleteIds.length, status });

    logAuditAction(
      'approve',
      'athlete',
      `${athleteIds.length} VĐV`,
      `Duyệt hàng loạt ${athleteIds.length} VĐV sang trạng thái "${status === 'approved' ? 'Đã duyệt' : status === 'needs_revision' ? 'Yêu cầu sửa' : 'Chờ duyệt'}"`
    );
  };

  const handleClearAllAthletes = async () => {
    if (!checkAuthOrPrompt()) return;
    const targetAthletes = athletes.filter((a) =>
      matchesTournamentScope(getEffectiveAthleteScope(a, teams).tournamentId, config.activeTournamentId)
    );
    if (targetAthletes.length === 0) return;

    const oldIds = targetAthletes.map((a) => a.id);
    const oldIdSet = new Set(oldIds);
    setAthletes((prev) => prev.filter((a) => !oldIdSet.has(a.id)));
    try {
      await deleteMultipleAthletesFromFirestore(oldIds);
    } catch (err) {
      console.error('Error wiping athletes:', err);
    }
    broadcastTournamentUpdate('ATHLETES_UPDATED', { clearedCount: oldIds.length });

    logAuditAction(
      'clear',
      'athlete',
      `${oldIds.length} VĐV`,
      `Đã làm sạch ${oldIds.length} vận động viên trong phạm vi giải đấu hiện tại`
    );

    const notif: NotificationItem = {
      id: 'N_' + Date.now(),
      type: 'system',
      title: 'Đã làm sạch dữ liệu vận động viên',
      message: `Đã xóa sạch ${oldIds.length} vận động viên khỏi phạm vi hiện tại và CSDL đám mây.`,
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      read: false,
    };
    setNotifications((prev) => [notif, ...prev]);
  };

  const handleClearAllTeams = async () => {
    if (!checkAuthOrPrompt()) return;
    const targetTeams = teams.filter((t) =>
      matchesTournamentScope(t.tournamentId, config.activeTournamentId)
    );
    if (targetTeams.length === 0) return;

    const teamIds = targetTeams.map((t) => t.id);
    const teamIdSet = new Set(teamIds);
    const targetAthletes = athletes.filter(
      (a) =>
        teamIdSet.has(a.teamId) ||
        matchesTournamentScope(getEffectiveAthleteScope(a, teams).tournamentId, config.activeTournamentId)
    );
    const athleteIds = targetAthletes.map((a) => a.id);
    const athleteIdSet = new Set(athleteIds);

    setTeams((prev) => prev.filter((t) => !teamIdSet.has(t.id)));
    setAthletes((prev) => prev.filter((a) => !athleteIdSet.has(a.id)));
    try {
      await deleteMultipleTeamsFromFirestore(teamIds, true, targetAthletes);
      if (athleteIds.length > 0) {
        await deleteMultipleAthletesFromFirestore(athleteIds);
      }
    } catch (err) {
      console.error('Error wiping teams & athletes:', err);
    }
    broadcastTournamentUpdate('TEAMS_UPDATED', { clearedCount: teamIds.length });

    logAuditAction(
      'clear',
      'team',
      `${teamIds.length} đội`,
      `Đã làm sạch ${teamIds.length} đội bóng và các VĐV liên quan trong giải đấu hiện tại`
    );

    const notif: NotificationItem = {
      id: 'N_' + Date.now(),
      type: 'system',
      title: 'Đã làm sạch dữ liệu đội bóng',
      message: `Đã xóa sạch ${teamIds.length} đội bóng và các VĐV liên quan khỏi phạm vi hiện tại và CSDL đám mây.`,
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      read: false,
    };
    setNotifications((prev) => [notif, ...prev]);
  };

  const handleClearAllMatches = async () => {
    if (!checkAuthOrPrompt()) return;

    const targetMatches = matches.filter(
      (m) =>
        matchesTournamentScope(m.tournamentId, config.activeTournamentId) &&
        matchesSportScope(m.sportId, config.activeSportId)
    );
    if (targetMatches.length === 0) return;
    const targetIds = targetMatches.map((m) => m.id);
    const targetIdSet = new Set(targetIds);
    const remainingMatches = matches.filter((m) => !targetIdSet.has(m.id));
    setMatches(remainingMatches);
    try {
      await deleteMultipleMatchesFromFirestore(targetIds);
    } catch (err) {
      console.error('Error wiping matches:', err);
    }
    broadcastTournamentUpdate('TOURNAMENT_STATE_UPDATE', { matches: remainingMatches });

    logAuditAction(
      'clear',
      'schedule',
      `${targetIds.length} trận đấu`,
      `Đã làm sạch ${targetIds.length} trận đấu trong phạm vi hiện tại`
    );

    const notif: NotificationItem = {
      id: 'N_' + Date.now(),
      type: 'system',
      title: 'Đã làm sạch lịch thi đấu',
      message: `Đã xóa sạch ${targetIds.length} trận đấu của phạm vi hiện tại khỏi lịch thi đấu.`,
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      read: false,
    };
    setNotifications((prev) => [notif, ...prev]);
  };

  const handleImportMultipleAthletes = async (
    incomingAthletes: Athlete[],
    cleanMode: 'none' | 'all' | 'target_teams' = 'none'
  ) => {
    if (!checkAuthOrPrompt()) return;
    if (incomingAthletes.length === 0) return;

    const { authorName, nowFormatted } = getAuthorStamp();
    const { tournamentId: defaultTourId, tournamentName: defaultTourName } = resolveTargetTournament();

    // 1. Identify any new teams or groups present in the incoming athletes (scoped to target tournament)
    const scopedExistingTeams = teams.filter((t) =>
      matchesTournamentScope(t.tournamentId, config.activeTournamentId)
    );
    const existingTeamNames = new Set(scopedExistingTeams.map((t) => t.name.toLowerCase()));
    const existingTeamIds = new Set(scopedExistingTeams.map((t) => t.id));
    const newTeamsToCreate: Team[] = [];
    const discoveredGroups = new Set<string>();

    incomingAthletes.forEach((ath) => {
      // Do NOT auto-create Team entries for standalone individual athletes
      if (ath.isIndividual || !ath.teamId || ath.teamId.trim() === '') return;

      const tName = ath.teamName?.trim();
      if (tName && !existingTeamNames.has(tName.toLowerCase()) && !existingTeamIds.has(ath.teamId)) {
        existingTeamNames.add(tName.toLowerCase());
        existingTeamIds.add(ath.teamId);

        let group = ath.group || 'Khối 10';
        if (!group) {
          const gMatch = tName.match(/^(10|11|12)/);
          group = gMatch ? `Khối ${gMatch[1]}` : 'Khối 10';
        }
        discoveredGroups.add(group);

        const activeSpObj = sports.find(
          (s) => s.id === (ath.sportId || config.activeSportId)
        );
        const resolvedCatId =
          ath.categoryId ||
          (config.activeCategoryId && config.activeCategoryId !== 'ALL'
            ? config.activeCategoryId
            : undefined);
        const resolvedCatObj = activeSpObj?.categories?.find(
          (c) => c.id === resolvedCatId || c.name === resolvedCatId
        );

        newTeamsToCreate.push({
          id: ath.teamId || `T_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          name: tName,
          group,
          gender: group.toLowerCase().includes('nữ') ? 'female' : 'male',
          tournamentId: ath.tournamentId || defaultTourId,
          tournamentName: ath.tournamentName || defaultTourName,
          sportId:
            ath.sportId ||
            (config.activeSportId && config.activeSportId !== 'ALL'
              ? config.activeSportId
              : 'volleyball'),
          categoryId: resolvedCatId,
          categoryName: ath.categoryName || resolvedCatObj?.name,
          color: group.toLowerCase().includes('nữ') ? '#e11d48' : '#0284c7',
          coachName: 'Giáo viên phụ trách',
          contactPhone: '',
          createdBy: authorName,
          createdAt: nowFormatted,
          lastUpdatedBy: authorName,
          lastUpdatedAt: nowFormatted,
        });
      }
    });

    if (newTeamsToCreate.length > 0) {
      setTeams((prev) => [...prev, ...newTeamsToCreate]);
      syncMultipleTeamsToFirestore(newTeamsToCreate);
      broadcastTournamentUpdate('TEAMS_UPDATED', { importedCount: newTeamsToCreate.length });

      // Update groups in config if new groups found
      const newGroups = Array.from(discoveredGroups).filter((g) => !config.customGroups.includes(g));
      if (newGroups.length > 0) {
        const updatedConfig = { ...config, customGroups: [...config.customGroups, ...newGroups] };
        setConfig(updatedConfig);
        syncConfigToFirestore(updatedConfig);
      }
    }

    // Stamp incoming athletes with author signature & tournament/sport/category scope
    const stampedIncomingAthletes = incomingAthletes.map((a) => {
      const isInd = Boolean(a.isIndividual || !a.teamId || a.teamId.trim() === '');
      const matchedTeam = !isInd
        ? scopedExistingTeams.find(
            (t) => t.id === a.teamId || t.name.toLowerCase() === (a.teamName || '').toLowerCase()
          ) ||
          newTeamsToCreate.find(
            (t) => t.id === a.teamId || t.name.toLowerCase() === (a.teamName || '').toLowerCase()
          )
        : undefined;
      return {
        ...a,
        isIndividual: isInd,
        teamId: isInd ? '' : a.teamId,
        teamName: isInd ? a.teamName || 'Cá nhân (Tự do)' : a.teamName,
        tournamentId: a.tournamentId || matchedTeam?.tournamentId || defaultTourId,
        tournamentName: a.tournamentName || matchedTeam?.tournamentName || defaultTourName,
        sportId:
          a.sportId ||
          matchedTeam?.sportId ||
          (config.activeSportId && config.activeSportId !== 'ALL' ? config.activeSportId : undefined),
        categoryId:
          a.categoryId ||
          matchedTeam?.categoryId ||
          (config.activeCategoryId && config.activeCategoryId !== 'ALL' ? config.activeCategoryId : undefined),
        categoryName: a.categoryName || matchedTeam?.categoryName,
        createdBy: a.createdBy || authorName,
        createdAt: a.createdAt || nowFormatted,
        lastUpdatedBy: authorName,
        lastUpdatedAt: nowFormatted,
      };
    });

    // 2. Handle clean modes before saving incoming athletes
    let finalAthletes: Athlete[];
    if (cleanMode === 'all') {
      const scopedAthletes = athletes.filter((a) =>
        matchesTournamentScope(getEffectiveAthleteScope(a, teams).tournamentId, config.activeTournamentId)
      );
      const oldIds = scopedAthletes.map((a) => a.id);
      const oldIdSet = new Set(oldIds);
      if (oldIds.length > 0) {
        deleteMultipleAthletesFromFirestore(oldIds).catch((err) =>
          console.error('Lỗi khi xóa VĐV cũ:', err)
        );
      }
      const otherTourAthletes = athletes.filter((a) => !oldIdSet.has(a.id));
      finalAthletes = [...otherTourAthletes, ...stampedIncomingAthletes];
    } else if (cleanMode === 'target_teams') {
      const nonEmptyTeamIds = new Set(
        stampedIncomingAthletes
          .filter((a) => !a.isIndividual && a.teamId && a.teamId.trim() !== '')
          .map((a) => a.teamId)
      );
      const nonEmptyTeamNames = new Set(
        stampedIncomingAthletes
          .filter((a) => !a.isIndividual && a.teamId && a.teamId.trim() !== '')
          .map((a) => (a.teamName || '').trim().toLowerCase())
          .filter(Boolean)
      );
      const importedIndividualScopes = new Set(
        stampedIncomingAthletes
          .filter((a) => a.isIndividual || !a.teamId || a.teamId.trim() === '')
          .map((a) => `${a.tournamentId || ''}__${a.sportId || ''}__${a.categoryId || ''}`)
      );

      const athletesToDelete = athletes.filter((a) => {
        const sc = getEffectiveAthleteScope(a, teams);
        if (!matchesTournamentScope(sc.tournamentId, config.activeTournamentId)) return false;
        const isInd = Boolean(a.isIndividual || !a.teamId || a.teamId.trim() === '');
        if (isInd) {
          return importedIndividualScopes.has(
            `${sc.tournamentId || ''}__${sc.sportId || ''}__${sc.categoryId || ''}`
          );
        }
        return (
          nonEmptyTeamIds.has(a.teamId) ||
          nonEmptyTeamNames.has((a.teamName || '').trim().toLowerCase())
        );
      });
      const toDeleteIds = athletesToDelete.map((a) => a.id);
      if (toDeleteIds.length > 0) {
        deleteMultipleAthletesFromFirestore(toDeleteIds).catch((err) =>
          console.error('Lỗi khi xóa VĐV của các đội nhập mới:', err)
        );
      }

      const toDeleteSet = new Set(toDeleteIds);
      const remaining = athletes.filter((a) => !toDeleteSet.has(a.id));
      finalAthletes = [...remaining, ...stampedIncomingAthletes];
    } else {
      // Append / Merge
      const existingMap = new Map(athletes.map((a) => [a.id, a]));
      stampedIncomingAthletes.forEach((a) => existingMap.set(a.id, a));
      finalAthletes = Array.from(existingMap.values());
    }

    setAthletes(finalAthletes);
    syncMultipleAthletesToFirestore(stampedIncomingAthletes);
    broadcastTournamentUpdate('ATHLETES_UPDATED', { importedCount: stampedIncomingAthletes.length });

    logAuditAction(
      'import',
      'athlete',
      `${stampedIncomingAthletes.length} VĐV`,
      `Nhập danh sách ${stampedIncomingAthletes.length} VĐV từ file Excel (chế độ: ${
        cleanMode === 'all' ? 'làm sạch tất cả' : cleanMode === 'target_teams' ? 'làm sạch đội liên quan' : 'nối tiếp'
      })`
    );

    const cleanModeLabel =
      cleanMode === 'all'
        ? ' (đã làm sạch toàn bộ VĐV cũ)'
        : cleanMode === 'target_teams'
        ? ' (đã làm sạch VĐV cũ của các đội liên quan)'
        : '';

    const notif: NotificationItem = {
      id: 'N_' + Date.now(),
      type: 'system',
      title: 'Nhập danh sách VĐV từ Excel thành công',
      message: `Đã nhập thành công ${stampedIncomingAthletes.length} vận động viên vào các đội${cleanModeLabel}${
        newTeamsToCreate.length > 0 ? ` (tự động tạo ${newTeamsToCreate.length} đội mới)` : ''
      }.`,
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      read: false,
    };
    setNotifications((prev) => [notif, ...prev]);
  };

  const handleSaveTeam = async (team: Team) => {
    if (!checkAuthOrPrompt()) return;

    const { authorName, nowFormatted } = getAuthorStamp();
    const isExisting = teams.some((t) => t.id === team.id);
    const { tournamentId: targetTourId, tournamentName: targetTourName } = resolveTargetTournament(
      team.tournamentId
    );
    const stampedTeam: Team = {
      ...team,
      tournamentId: targetTourId,
      tournamentName: team.tournamentName || targetTourName,
      createdBy: team.createdBy || authorName,
      createdAt: team.createdAt || nowFormatted,
      lastUpdatedBy: authorName,
      lastUpdatedAt: nowFormatted,
    };

    setTeams((prev) => {
      const idx = prev.findIndex((t) => t.id === stampedTeam.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = stampedTeam;
        return next;
      }
      return [...prev, stampedTeam];
    });

    // Check if new group
    if (stampedTeam.group && !config.customGroups.includes(stampedTeam.group)) {
      const updatedConfig = { ...config, customGroups: [...config.customGroups, stampedTeam.group] };
      setConfig(updatedConfig);
      syncConfigToFirestore(updatedConfig);
    }

    try {
      await syncTeamToFirestore(stampedTeam);
      const notif: NotificationItem = {
        id: 'N_' + Date.now(),
        type: 'system',
        title: 'Đã lưu đội vào CSDL',
        message: `Đội "${stampedTeam.name}" (${stampedTeam.group}) đã được đồng bộ vào cơ sở dữ liệu đám mây.`,
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        read: false,
      };
      setNotifications((prev) => [notif, ...prev]);
    } catch (err) {
      console.error('Lỗi khi lưu đội vào Firestore:', err);
    }

    broadcastTournamentUpdate('TEAMS_UPDATED', { teamId: stampedTeam.id });

    logAuditAction(
      isExisting ? 'update' : 'create',
      'team',
      stampedTeam.name,
      isExisting ? `Cập nhật thông tin đội ${stampedTeam.name} (${stampedTeam.group})` : `Thêm mới đội ${stampedTeam.name} vào ${stampedTeam.group}`
    );
  };

  const handleImportMultipleTeams = async (
    incomingTeams: Team[],
    newGroupsToAdd?: string[],
    cleanBeforeImport = false
  ) => {
    if (!checkAuthOrPrompt()) return;
    if (incomingTeams.length === 0) return;

    const { authorName, nowFormatted } = getAuthorStamp();
    const { tournamentId: defaultTourId, tournamentName: defaultTourName } = resolveTargetTournament();

    // 1. Update config if new groups discovered in Excel
    if (newGroupsToAdd && newGroupsToAdd.length > 0) {
      const updatedGroups = Array.from(new Set([...config.customGroups, ...newGroupsToAdd]));
      const newConfig = { ...config, customGroups: updatedGroups };
      setConfig(newConfig);
      syncConfigToFirestore(newConfig);
    }

    const stampedTeams = incomingTeams.map((t) => ({
      ...t,
      tournamentId: t.tournamentId || defaultTourId,
      tournamentName: t.tournamentName || defaultTourName,
      createdBy: t.createdBy || authorName,
      createdAt: t.createdAt || nowFormatted,
      lastUpdatedBy: authorName,
      lastUpdatedAt: nowFormatted,
    }));

    if (cleanBeforeImport) {
      // Wipe old teams and old athletes in current tournament scope from Firestore
      const scopedTeams = teams.filter((t) =>
        matchesTournamentScope(t.tournamentId, config.activeTournamentId)
      );
      const oldTeamIds = scopedTeams.map((t) => t.id);
      const oldTeamIdSet = new Set(oldTeamIds);
      const scopedAthletes = athletes.filter(
        (a) =>
          oldTeamIdSet.has(a.teamId) ||
          matchesTournamentScope(getEffectiveAthleteScope(a, teams).tournamentId, config.activeTournamentId)
      );
      const oldAthleteIds = scopedAthletes.map((a) => a.id);
      const oldAthleteIdSet = new Set(oldAthleteIds);
      if (oldTeamIds.length > 0) {
        deleteMultipleTeamsFromFirestore(oldTeamIds, true, scopedAthletes).catch((err) =>
          console.error('Lỗi khi xóa đội cũ:', err)
        );
      }
      if (oldAthleteIds.length > 0) {
        deleteMultipleAthletesFromFirestore(oldAthleteIds).catch((err) =>
          console.error('Lỗi khi xóa VĐV cũ:', err)
        );
      }
      setAthletes((prev) => prev.filter((a) => !oldAthleteIdSet.has(a.id)));
      setTeams((prev) => [...prev.filter((t) => !oldTeamIdSet.has(t.id)), ...stampedTeams]);
    } else {
      // Merge teams into state (considering tournamentId)
      setTeams((prev) => {
        const next = [...prev];
        stampedTeams.forEach((newT) => {
          const existingIdx = next.findIndex(
            (t) =>
              t.id === newT.id ||
              ((t.tournamentId || DEFAULT_TOURNAMENT_ID) ===
                (newT.tournamentId || DEFAULT_TOURNAMENT_ID) &&
                t.name.toLowerCase() === newT.name.toLowerCase() &&
                t.group === newT.group &&
                (t.gender || 'male') === (newT.gender || 'male'))
          );
          if (existingIdx >= 0) {
            next[existingIdx] = { ...next[existingIdx], ...newT };
          } else {
            next.push(newT);
          }
        });
        return next;
      });
    }

    // 3. Batch sync to Firestore
    syncMultipleTeamsToFirestore(stampedTeams);

    // 4. Realtime broadcast notification
    broadcastTournamentUpdate('TEAMS_UPDATED', { importedCount: stampedTeams.length });

    logAuditAction(
      'import',
      'team',
      `${stampedTeams.length} đội`,
      cleanBeforeImport
        ? `Làm sạch dữ liệu và nhập mới ${stampedTeams.length} đội từ file Excel`
        : `Nhập bổ sung ${stampedTeams.length} đội từ file Excel`
    );

    // 5. In-app notification
    const maleCount = stampedTeams.filter((t) => t.gender === 'male').length;
    const femaleCount = stampedTeams.filter((t) => t.gender === 'female').length;
    const notif: NotificationItem = {
      id: 'N_' + Date.now(),
      type: 'system',
      title: 'Nhập danh sách đội từ Excel thành công',
      message: `Đã nhập thành công ${stampedTeams.length} đội (${maleCount} đội Nam, ${femaleCount} đội Nữ) theo bảng/khối${
        cleanBeforeImport ? ' (đã làm sạch toàn bộ danh sách đội và VĐV cũ)' : ''
      }.`,
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      read: false,
    };
    setNotifications((prev) => [notif, ...prev]);
  };

  const handleDeleteTeam = (teamId: string) => {
    if (!checkAuthOrPrompt()) return;

    const targetTeam = teams.find((t) => t.id === teamId);
    if (!confirm('Bạn có chắc muốn xóa đội này cùng các VĐV liên quan?')) return;
    setTeams((prev) => prev.filter((t) => t.id !== teamId));
    setAthletes((prev) => prev.filter((a) => a.teamId !== teamId));
    deleteTeamFromFirestore(teamId, true, athletes);
    broadcastTournamentUpdate('TEAMS_UPDATED', { deletedTeamId: teamId });

    logAuditAction(
      'delete',
      'team',
      targetTeam?.name || teamId,
      `Xoá đội ${targetTeam?.name || teamId} và các vận động viên liên quan`
    );
  };

  const handleDeleteMultipleTeams = (teamIds: string[], deleteAthletesToo = true) => {
    if (!checkAuthOrPrompt()) return;
    if (teamIds.length === 0) return;

    setTeams((prev) => prev.filter((t) => !teamIds.includes(t.id)));
    if (deleteAthletesToo) {
      setAthletes((prev) => prev.filter((a) => !teamIds.includes(a.teamId)));
    }
    deleteMultipleTeamsFromFirestore(teamIds, deleteAthletesToo, athletes);
    broadcastTournamentUpdate('TEAMS_UPDATED', { deletedCount: teamIds.length });

    logAuditAction(
      'bulk_delete',
      'team',
      `${teamIds.length} đội`,
      `Xoá hàng loạt ${teamIds.length} đội bóng`
    );
  };

  // Handlers for Sports
  const handleSaveSport = (sport: Sport) => {
    setSports((prev) => {
      const idx = prev.findIndex((s) => s.id === sport.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = sport;
        return next;
      }
      return [...prev, sport];
    });
    syncSportToFirestore(sport);
  };

  const handleDeleteSport = (sportId: string) => {
    if (sports.length <= 1) {
      alert('Phải giữ lại ít nhất 1 môn thi đấu!');
      return;
    }
    if (!confirm('Bạn có chắc muốn xóa môn thi đấu này?')) return;
    setSports((prev) => prev.filter((s) => s.id !== sportId));
    if (config.activeSportId === sportId) {
      const remaining = sports.filter((s) => s.id !== sportId);
      const nextConf = { ...config, activeSportId: remaining[0].id };
      setConfig(nextConf);
      syncConfigToFirestore(nextConf);
    }
  };

  const handleUpdateConfig = (newCfg: TournamentConfig | ((prev: TournamentConfig) => TournamentConfig)) => {
    setConfig((prev) => {
      const next = typeof newCfg === 'function' ? newCfg(prev) : newCfg;
      syncConfigToFirestore(next);
      return next;
    });
  };

  // Handlers for Users
  const handleSaveUser = (userAcc: UserAccount) => {
    const normalizedAcc: UserAccount = isSuperAdminUser(userAcc)
      ? { ...userAcc, role: 'admin', isSuperAdmin: true, canSyncFirestore: true }
      : userAcc;

    setUsers((prev) => {
      const idx = prev.findIndex((u) => u.id === normalizedAcc.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = normalizedAcc;
        return next;
      }
      return [...prev, normalizedAcc];
    });
    syncUserToFirestore(normalizedAcc);

    // If updated user matches currently logged in user, sync their session permissions immediately
    if (
      currentUser &&
      (currentUser.username?.toLowerCase() === normalizedAcc.username.toLowerCase() ||
        (currentUser.email &&
          normalizedAcc.email &&
          currentUser.email.toLowerCase() === normalizedAcc.email.toLowerCase()))
    ) {
      const updatedProfile: UserProfile = {
        ...currentUser,
        uid: normalizedAcc.uid || currentUser.uid || normalizedAcc.id,
        role: normalizedAcc.role,
        title: normalizedAcc.title || getRoleLabel(normalizedAcc.role, normalizedAcc.isSuperAdmin),
        emailVerified: normalizedAcc.emailVerified ?? currentUser.emailVerified,
        isSuperAdmin: Boolean(normalizedAcc.isSuperAdmin),
        canSyncFirestore: Boolean(normalizedAcc.isSuperAdmin || normalizedAcc.canSyncFirestore),
        canEditSchedule: Boolean(
          normalizedAcc.isSuperAdmin || normalizedAcc.role === 'admin' || normalizedAcc.canEditSchedule
        ),
        canEditScores: Boolean(
          normalizedAcc.isSuperAdmin || normalizedAcc.role === 'admin' || normalizedAcc.canEditScores
        ),
        assignedSports: normalizedAcc.assignedSports,
        assignedCategories: normalizedAcc.assignedCategories,
        assignedTournaments: normalizedAcc.assignedTournaments,
      };
      setCurrentUser(updatedProfile);
      try {
        localStorage.setItem('sport_tournament_active_user', JSON.stringify(updatedProfile));
      } catch {
        // ignore
      }
    }
  };

  const handleDeleteUser = (userId: string) => {
    const target = users.find((u) => u.id === userId);
    if (target && isSuperAdminUser(target)) {
      alert(`Không thể xóa tài khoản Super Admin (${SUPER_ADMIN_EMAIL})!`);
      return;
    }
    setUsers((prev) => prev.filter((u) => u.id !== userId));
    deleteUserFromFirestore(userId);
  };

  // Handlers for Multi-Tournament Management
  const handleSelectTournament = useCallback(
    (tournamentId: string) => {
      const target = tournaments.find((t) => t.id === tournamentId);
      setConfig((prev) => {
        const next: TournamentConfig = target
          ? {
              ...prev,
              activeTournamentId: target.id,
              tournamentName: target.name || prev.tournamentName,
              year: target.year || prev.year,
              schoolName: target.schoolName || prev.schoolName,
              deptName: target.deptName || prev.deptName,
              organizer: target.organizer || prev.organizer,
              referee: target.referee || prev.referee,
              secretary: target.secretary || prev.secretary,
              customGroups:
                target.customGroups && target.customGroups.length > 0
                  ? target.customGroups
                  : prev.customGroups,
            }
          : {
              ...prev,
              activeTournamentId: tournamentId,
            };
        syncConfigToFirestore(next);
        broadcastTournamentUpdate('TOURNAMENT_STATE_UPDATE', { config: next });
        return next;
      });
    },
    [tournaments]
  );

  const handleSaveTournament = async (tour: Tournament) => {
    if (!checkAuthOrPrompt()) return;
    if (currentUser.role !== 'admin') {
      alert('Chỉ Quản trị viên (Admin / Super Admin) mới có quyền quản lý giải đấu!');
      return;
    }
    const existing = tournaments.find((t) => t.id === tour.id);
    if (existing && !canManageTournament(currentUser, existing, users)) {
      alert('Bạn chưa được Super Admin phân quyền quản lý giải đấu này!');
      return;
    }

    const { authorName, nowFormatted } = getAuthorStamp();
    const stampedTour: Tournament = {
      ...tour,
      createdBy: tour.createdBy || authorName,
      createdAt: tour.createdAt || nowFormatted,
      updatedAt: nowFormatted,
    };

    const nextList = existing
      ? tournaments.map((t) => (t.id === stampedTour.id ? stampedTour : t))
      : [...tournaments, stampedTour];
    setTournaments(nextList);
    syncTournamentToFirestore(stampedTour);

    if (stampedTour.id === config.activeTournamentId) {
      handleUpdateConfig((prev) => ({
        ...prev,
        tournamentName: stampedTour.name || prev.tournamentName,
        year: stampedTour.year || prev.year,
        schoolName: stampedTour.schoolName || prev.schoolName,
        deptName: stampedTour.deptName || prev.deptName,
        organizer: stampedTour.organizer || prev.organizer,
        referee: stampedTour.referee || prev.referee,
        secretary: stampedTour.secretary || prev.secretary,
        customGroups:
          stampedTour.customGroups && stampedTour.customGroups.length > 0
            ? stampedTour.customGroups
            : prev.customGroups,
      }));
    }

    broadcastTournamentUpdate('TOURNAMENT_STATE_UPDATE', { tournaments: nextList });
    logAuditAction(
      existing ? 'update' : 'create',
      'config',
      stampedTour.name,
      existing
        ? `Cập nhật giải đấu "${stampedTour.name}" (${stampedTour.year})`
        : `Tạo giải đấu mới "${stampedTour.name}" (${stampedTour.year})`
    );
  };

  const handleDeleteTournament = async (tournamentId: string) => {
    if (!checkAuthOrPrompt()) return;
    if (currentUser.role !== 'admin') {
      alert('Chỉ Quản trị viên (Admin / Super Admin) mới có quyền xóa giải đấu!');
      return;
    }
    if (tournaments.length <= 1) {
      alert('Phải giữ lại ít nhất 1 giải đấu trong hệ thống!');
      return;
    }
    const target = tournaments.find((t) => t.id === tournamentId);
    if (target && !canManageTournament(currentUser, target, users)) {
      alert('Bạn chưa được Super Admin phân quyền xóa giải đấu này!');
      return;
    }

    const nextList = tournaments.filter((t) => t.id !== tournamentId);
    setTournaments(nextList);
    try {
      await deleteTournamentFromFirestore(tournamentId);
    } catch (err) {
      console.error('Error deleting tournament from Firestore:', err);
    }

    if (config.activeTournamentId === tournamentId && nextList[0]) {
      const fallback = nextList[0];
      handleUpdateConfig((prev) => ({
        ...prev,
        activeTournamentId: fallback.id,
        tournamentName: fallback.name || prev.tournamentName,
        year: fallback.year || prev.year,
        schoolName: fallback.schoolName || prev.schoolName,
        deptName: fallback.deptName || prev.deptName,
        organizer: fallback.organizer || prev.organizer,
        referee: fallback.referee || prev.referee,
        secretary: fallback.secretary || prev.secretary,
      }));
    }

    broadcastTournamentUpdate('TOURNAMENT_STATE_UPDATE', { tournaments: nextList });
    logAuditAction(
      'delete',
      'config',
      target?.name || tournamentId,
      `Xóa giải đấu "${target?.name || tournamentId}" khỏi hệ thống`
    );
  };

  // Load a separate tournament from a *.json file
  const handleLoadTournamentFromFile = async (
    restored: {
      config?: TournamentConfig;
      tournaments?: Tournament[];
      sports?: Sport[];
      teams?: Team[];
      athletes?: Athlete[];
      matches?: Match[];
      auditLogs?: AuditLog[];
    },
    syncToFirestoreNow: boolean,
    fileName?: string
  ) => {
    const nextConfig = restored.config ? { ...config, ...restored.config } : config;
    const nextTournaments = ensureTournamentsList(
      restored.tournaments && restored.tournaments.length > 0 ? restored.tournaments : tournaments,
      nextConfig
    );
    const nextSports =
      restored.sports && restored.sports.length > 0 ? restored.sports : sports;
    const nextTeams = restored.teams || [];
    const nextAthletes = restored.athletes || [];
    const nextMatches = restored.matches || [];

    setConfig(nextConfig);
    setTournaments(nextTournaments);
    setSports(nextSports);
    setTeams(nextTeams);
    setAthletes(nextAthletes);
    setMatches(nextMatches);

    broadcastTournamentUpdate('TOURNAMENT_STATE_UPDATE', {
      config: nextConfig,
      tournaments: nextTournaments,
      sports: nextSports,
      teams: nextTeams,
      athletes: nextAthletes,
      matches: nextMatches,
    });

    if (syncToFirestoreNow && canSyncFirestore) {
      await syncFullTournamentToFirestore({
        config: nextConfig,
        tournaments: nextTournaments,
        sports: nextSports,
        teams: nextTeams,
        athletes: nextAthletes,
        matches: nextMatches,
      });
    }

    logAuditAction(
      'import',
      'config',
      nextConfig.tournamentName || fileName || 'Giải đấu (.json)',
      `Mở tệp giải đấu riêng biệt "${fileName || 'tournament.json'}" (${nextTeams.length} đội, ${nextAthletes.length} VĐV, ${nextMatches.length} trận đấu)${
        syncToFirestoreNow && canSyncFirestore ? ' và đồng bộ lên Cloud Firestore' : ''
      }`
    );
  };

  // Manual full sync of current tournament to Firestore (Super Admin or authorized users only)
  const handleSyncCurrentTournamentToFirestore = async (): Promise<void> => {
    if (!canSyncFirestore) return;
    await syncFullTournamentToFirestore({
      config,
      tournaments,
      sports,
      teams,
      athletes,
      matches,
    });
    logAuditAction(
      'update',
      'config',
      config.tournamentName,
      `Đồng bộ toàn bộ dữ liệu giải đấu "${config.tournamentName}" lên Cloud Firestore`
    );
  };

  // Reset Demo Data
  const handleResetDemoData = () => {
    if (!confirm('Bạn có chắc chắn muốn làm trống dữ liệu thi đấu (xóa sạch VĐV, Đội và Lịch đấu)?')) return;
    setTeams([]);
    setAthletes([]);
    setMatches([]);
    broadcastTournamentUpdate('TOURNAMENT_STATE_UPDATE', { teams: [], athletes: [], matches: [] });
    alert('Đã xóa dữ liệu thành công!');
  };

  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  const handleTabChange = useCallback((tabId: string) => {
    if (tabId === 'reports') {
      setIsReportsModalOpen(true);
      return;
    }
    setActiveTab(tabId);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Offline Toast Banner */}
      <OfflineIndicator />

      {/* Primary Sticky Header */}
      <Header
        config={config}
        user={currentUser}
        sports={sports}
        tournaments={tournaments}
        onSelectTournament={handleSelectTournament}
        onOpenTournamentManager={() => {
          if (!currentUser || currentUser.role !== 'admin') {
            setIsAuthOpen(true);
            return;
          }
          setIsTournamentManagerOpen(true);
        }}
        onSelectSport={(sportId) => {
          handleUpdateConfig((prev) => ({
            ...prev,
            activeSportId: sportId,
            activeCategoryId: 'ALL',
          }));
        }}
        onSelectCategory={(catId) => {
          handleUpdateConfig((prev) => ({
            ...prev,
            activeCategoryId: catId,
          }));
        }}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onOpenReports={() => setIsReportsModalOpen(true)}
        onOpenAuth={() => setIsAuthOpen(true)}
        onOpenAuditLogs={() => {
          if (!currentUser || currentUser.role === 'viewer') {
            setIsAuthOpen(true);
            return;
          }
          setIsAuditLogOpen(true);
        }}
        auditLogsCount={auditLogs.length}
        onOpenNotifications={() => setIsNotifDrawerOpen(true)}
        unreadNotificationsCount={unreadNotifCount}
        isDark={isDark}
        onToggleDark={() => setIsDark(!isDark)}
        onThemeColorChange={(col) => {
          handleUpdateConfig((prev) => ({ ...prev, themeColor: col }));
        }}
        syncStatus={syncStatus}
        canSyncFirestore={canSyncFirestore}
        onOpenTournamentFile={(mode) => setTournamentFileModal({ open: true, mode })}
        onLogout={handleLogout}
      />

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-12">
        {activeTab === 'overview' && (
          <TabOverview
            config={config}
            tournaments={tournaments}
            sports={sports}
            teams={teams}
            athletes={athletes}
            matches={matches}
            onNavigateTab={setActiveTab}
            onOpenMatchMinutes={(m) => {
              setSelectedMinutesMatch(m);
              setIsMinutesModalOpen(true);
            }}
          />
        )}

        {activeTab === 'teams' && (
          <TabTeams
            teams={teams}
            athletes={athletes}
            sports={sports}
            tournaments={tournaments}
            config={config}
            user={currentUser}
            onSelectTournament={handleSelectTournament}
            onSelectSport={(sportId) => {
              handleUpdateConfig((prev) => ({
                ...prev,
                activeSportId: sportId,
                activeCategoryId: 'ALL',
              }));
            }}
            onSelectCategory={(catId) => {
              handleUpdateConfig((prev) => ({
                ...prev,
                activeCategoryId: catId,
              }));
            }}
            onOpenLogin={() => setIsAuthOpen(true)}
            onSaveTeam={handleSaveTeam}
            onImportMultipleTeams={handleImportMultipleTeams}
            onClearAllTeams={handleClearAllTeams}
            onDeleteTeam={handleDeleteTeam}
            onDeleteMultipleTeams={handleDeleteMultipleTeams}
            onNavigateToAthletes={(teamNameOrId) => {
              if (teamNameOrId) {
                const found = teams.find(
                  (t) => t.name.toLowerCase() === teamNameOrId.toLowerCase() || t.id === teamNameOrId
                );
                setAthleteTeamFilter(found ? found.id : teamNameOrId);
              } else {
                setAthleteTeamFilter('ALL');
              }
              setActiveTab('athletes');
            }}
            onOpenAthleteExcelImport={handleOpenAthleteExcelImport}
            onAddAthleteForTeam={(team) => {
              const { tournamentId: teamTourId, tournamentName: teamTourName } = resolveTargetTournament(
                team.tournamentId
              );
              setEditingAthlete({
                id: '',
                name: '',
                teamId: team.id,
                teamName: team.name,
                group: team.group,
                tournamentId: teamTourId,
                tournamentName: team.tournamentName || teamTourName,
                sportId:
                  team.sportId ||
                  (config.activeSportId !== 'ALL' ? config.activeSportId : sports[0]?.id || 'volleyball'),
                categoryId:
                  team.categoryId ||
                  (config.activeCategoryId && config.activeCategoryId !== 'ALL'
                    ? config.activeCategoryId
                    : undefined),
                categoryName: team.categoryName,
                jerseyNumber: 10,
                position: 'Tiền đạo / Chủ công',
                dateOfBirth: '2010-01-01',
                nationalIdEncrypted: '',
                phoneEncrypted: '',
                status: currentUser.role === 'admin' ? 'approved' : 'pending',
                registeredAt: new Date().toISOString().slice(0, 10),
                goalsOrPoints: 0,
                yellowCards: 0,
                redCards: 0,
                mvpCount: 0,
              });
              setIsAthleteModalOpen(true);
            }}
          />
        )}

        {activeTab === 'athletes' && (
          <TabAthletes
            athletes={athletes}
            teams={teams}
            sports={sports}
            tournaments={tournaments}
            config={config}
            user={currentUser}
            initialTeamFilter={athleteTeamFilter}
            onSelectTournament={handleSelectTournament}
            onSelectSport={(sportId) => {
              handleUpdateConfig((prev) => ({
                ...prev,
                activeSportId: sportId,
                activeCategoryId: 'ALL',
              }));
            }}
            onSelectCategory={(catId) => {
              handleUpdateConfig((prev) => ({
                ...prev,
                activeCategoryId: catId,
              }));
            }}
            onNavigateToTeams={() => setActiveTab('teams')}
            onOpenLogin={() => setIsAuthOpen(true)}
            onOpenAthleteExcelImport={handleOpenAthleteExcelImport}
            onOpenAddAthlete={() => {
              setEditingAthlete(null);
              setIsAthleteModalOpen(true);
            }}
            onOpenEditAthlete={(ath) => {
              setEditingAthlete(ath);
              setIsAthleteModalOpen(true);
            }}
            onDeleteAthlete={handleDeleteAthlete}
            onDeleteMultipleAthletes={handleDeleteMultipleAthletes}
            onApproveAthlete={handleApproveAthlete}
            onApproveMultipleAthletes={handleApproveMultipleAthletes}
            onImportMultipleAthletes={handleImportMultipleAthletes}
            onAddAthleteForTeam={(team) => {
              const isIndTeam = !team.id || team.id.startsWith('__INDIVIDUAL__');
              const { tournamentId: teamTourId, tournamentName: teamTourName } = resolveTargetTournament(
                team.tournamentId
              );
              setEditingAthlete({
                id: '',
                name: '',
                isIndividual: isIndTeam,
                teamId: isIndTeam ? '' : team.id,
                teamName: isIndTeam ? '' : team.name,
                group: isIndTeam ? config.customGroups?.[0] || 'Khối 10' : team.group,
                tournamentId: teamTourId,
                tournamentName: team.tournamentName || teamTourName,
                sportId:
                  team.sportId ||
                  (config.activeSportId !== 'ALL' ? config.activeSportId : sports[0]?.id || 'volleyball'),
                categoryId:
                  team.categoryId ||
                  (config.activeCategoryId && config.activeCategoryId !== 'ALL'
                    ? config.activeCategoryId
                    : undefined),
                categoryName: team.categoryName,
                jerseyNumber: 10,
                position: 'Tiền đạo / Chủ công',
                dateOfBirth: '2010-01-01',
                nationalIdEncrypted: '',
                phoneEncrypted: '',
                status: currentUser.role === 'admin' ? 'approved' : 'pending',
                registeredAt: new Date().toISOString().slice(0, 10),
                goalsOrPoints: 0,
                yellowCards: 0,
                redCards: 0,
                mvpCount: 0,
              });
              setIsAthleteModalOpen(true);
            }}
          />
        )}

        {activeTab === 'matches' && (
          <ErrorBoundary fallbackTitle="Đã xảy ra lỗi khi tải Lịch thi đấu" onReset={() => setActiveTab('matches')}>
            <TabMatches
              matches={matches}
              teams={teams}
              athletes={athletes}
              sports={sports}
              tournaments={tournaments}
              users={users}
              config={config}
              user={currentUser}
              standingsByGroup={standingsByGroup}
              onNavigateTab={setActiveTab}
              onOpenLogin={() => setIsAuthOpen(true)}
              onUpdateMatch={handleUpdateMatch}
              onAddMatch={handleAddMatch}
              onDeleteMatch={handleDeleteMatch}
              onDeleteMultipleMatches={handleDeleteMultipleMatches}
              onOpenMatchExcelImport={() => setIsMatchExcelImportOpen(true)}
              onGenerateSchedule={handleGenerateSchedule}
              onApplyMatchesBatch={handleApplyMatchesBatch}
              onReorderMatches={handleReorderMatches}
              onOpenMinutes={(m) => {
                setSelectedMinutesMatch(m);
                setIsMinutesModalOpen(true);
              }}
              onOpenEditMatch={(m) => {
                setEditingMatch(m);
                setIsMatchEditModalOpen(true);
              }}
            />
          </ErrorBoundary>
        )}

        {activeTab === 'standings' && (
          <TabStandings
            standingsByGroup={standingsByGroup}
            config={config}
            user={currentUser}
            onOpenLogin={() => setIsAuthOpen(true)}
            onUpdateRankingCriteria={(crit, auditNote) => {
              if (currentUser.role !== 'admin') {
                setIsAuthOpen(true);
                return;
              }
              handleUpdateConfig((prev) => ({ ...prev, rankingCriteria: crit }));
              logAuditAction(
                'update',
                'config',
                'Tiêu chí xếp hạng & ưu tiên',
                auditNote || `Cập nhật danh sách tiêu chí xếp hạng (${crit.filter((c) => c.enabled).length} tiêu chí bật)`
              );
            }}
            onUpdateSetPointRules={(rules, auditNote) => {
              if (currentUser.role !== 'admin') {
                setIsAuthOpen(true);
                return;
              }
              handleUpdateConfig((prev) => ({ ...prev, setPointRules: rules }));
              setSports((prev) =>
                prev.map((sp) => {
                  if (sp.id !== config.activeSportId) return sp;
                  const updatedSport: Sport = {
                    ...sp,
                    pointScheme: rules.mode === 'fixed' ? 'custom' : 'standard',
                    ptsWin: rules.mode === 'fixed' ? rules.fixedWinPts : rules.winClearPts,
                    ptsWinClose: rules.winClosePts,
                    ptsLossClose: rules.lossClosePts,
                    ptsLossClear: rules.lossClearPts,
                    ptsDraw: rules.fixedDrawPts,
                    ptsLoss: rules.mode === 'fixed' ? rules.fixedLossPts : rules.lossClearPts,
                    setPointRules: rules,
                  };
                  syncSportToFirestore(updatedSport);
                  return updatedSport;
                })
              );
              logAuditAction(
                'update',
                'config',
                'Quy định tính điểm trận đấu',
                auditNote ||
                  (rules.mode === 'set_score'
                    ? `Cập nhật điểm theo tỉ số Set: Thắng 2-0/3-0 (${rules.winClearPts}đ), Thắng 2-1/3-2 (${rules.winClosePts}đ), Thua 1-2/2-3 (${rules.lossClosePts}đ), Thua 0-2/0-3 (${rules.lossClearPts}đ)`
                    : `Cập nhật điểm cố định: Thắng (${rules.fixedWinPts}đ), Hòa (${rules.fixedDrawPts}đ), Thua (${rules.fixedLossPts}đ)`)
              );
            }}
          />
        )}

        {activeTab === 'reports' && (
          <TabReports
            config={config}
            tournaments={tournaments}
            sports={sports}
            teams={teams}
            athletes={athletes}
            matches={matches}
            standingsByGroup={standingsByGroup}
            onOpenReportsModal={() => setIsReportsModalOpen(true)}
            onRestoreState={(restored) => {
              const res = restored as {
                config?: TournamentConfig;
                tournaments?: Tournament[];
                teams?: Team[];
                athletes?: Athlete[];
                matches?: Match[];
              };
              if (res.config) {
                setConfig(res.config);
                syncConfigToFirestore(res.config);
              }
              if (res.tournaments && res.tournaments.length > 0) {
                setTournaments(res.tournaments);
                res.tournaments.forEach((tr) => syncTournamentToFirestore(tr));
              }
              if (res.teams) {
                setTeams(res.teams);
                res.teams.forEach((t) => syncTeamToFirestore(t));
              }
              if (res.athletes) {
                setAthletes(res.athletes);
                res.athletes.forEach((a) => syncAthleteToFirestore(a));
              }
              if (res.matches) {
                setMatches(res.matches);
                syncAllMatchesToFirestore(res.matches);
              }
            }}
          />
        )}

        {activeTab === 'settings' && (
          <TabSettings
            config={config}
            tournaments={tournaments}
            sports={sports}
            users={users}
            currentUser={currentUser}
            onUpdateConfig={handleUpdateConfig}
            onSelectTournament={handleSelectTournament}
            onOpenTournamentManager={() => setIsTournamentManagerOpen(true)}
            onOpenAddSport={() => {
              setEditingSport(null);
              setIsSportModalOpen(true);
            }}
            onOpenEditSport={(sp) => {
              setEditingSport(sp);
              setIsSportModalOpen(true);
            }}
            onDeleteSport={handleDeleteSport}
            onSaveUser={handleSaveUser}
            onDeleteUser={handleDeleteUser}
            onResetDemoData={handleResetDemoData}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <MobileNav
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onOpenReports={() => setIsReportsModalOpen(true)}
      />

      {/* MODALS */}
      {/* 1. Auth & Role Switcher Modal */}
      {isAuthOpen && (
        <AuthModal
          currentUser={currentUser}
          users={users}
          onLogin={handleLogin}
          onLogout={handleLogout}
          onClose={() => setIsAuthOpen(false)}
          onSaveUser={handleSaveUser}
          onDeleteUser={handleDeleteUser}
        />
      )}

      {/* 2. Notification Center Drawer */}
      <NotificationDrawer
        notifications={notifications}
        isOpen={isNotifDrawerOpen}
        onClose={() => setIsNotifDrawerOpen(false)}
        onMarkAllAsRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
        onClearAll={() => setNotifications([])}
        onAddNotification={(item) => setNotifications((prev) => [item, ...prev])}
      />

      {/* 3. Athlete Registration & Edit Modal */}
      <AthleteModal
        athlete={editingAthlete}
        teams={teams}
        sports={sports}
        tournaments={tournaments}
        config={config}
        user={currentUser}
        isOpen={isAthleteModalOpen}
        onClose={() => setIsAthleteModalOpen(false)}
        onSave={handleSaveAthlete}
        onOpenAthleteExcelImport={handleOpenAthleteExcelImport}
      />

      {/* 4. Sport Discipline Modal */}
      <SportModal
        sport={editingSport}
        isOpen={isSportModalOpen}
        onClose={() => setIsSportModalOpen(false)}
        onSave={handleSaveSport}
      />

      {/* 5. Match Schedule Edit Modal */}
      <MatchEditModal
        match={editingMatch}
        teams={teams}
        tournaments={tournaments}
        users={users}
        canEditSchedule={canUserEditSchedule(currentUser, users)}
        config={config}
        isOpen={isMatchEditModalOpen}
        onClose={() => setIsMatchEditModalOpen(false)}
        onSave={handleUpdateMatch}
        onDelete={handleDeleteMatch}
      />

      {/* 6. Administrative Match Minutes Modal */}
      <MatchMinutesModal
        match={selectedMinutesMatch}
        config={config}
        isOpen={isMinutesModalOpen}
        onClose={() => setIsMinutesModalOpen(false)}
      />

      {/* 7. Consolidated Reports & Export Modal (Báo Cáo, In Ấn & Xuất File Toàn Diện) */}
      <ReportsModal
        isOpen={isReportsModalOpen}
        onClose={() => setIsReportsModalOpen(false)}
        config={config}
        tournaments={tournaments}
        sports={sports}
        teams={teams}
        athletes={athletes}
        matches={matches}
        standingsByGroup={standingsByGroup}
        onRestoreState={(restored) => {
          const res = restored as {
            config?: TournamentConfig;
            tournaments?: Tournament[];
            teams?: Team[];
            athletes?: Athlete[];
            matches?: Match[];
          };
          if (res.config) {
            setConfig(res.config);
            syncConfigToFirestore(res.config);
          }
          if (res.tournaments && res.tournaments.length > 0) {
            setTournaments(res.tournaments);
            res.tournaments.forEach((tr) => syncTournamentToFirestore(tr));
          }
          if (res.teams) {
            setTeams(res.teams);
            res.teams.forEach((t) => syncTeamToFirestore(t));
          }
          if (res.athletes) {
            setAthletes(res.athletes);
            res.athletes.forEach((a) => syncAthleteToFirestore(a));
          }
          if (res.matches) {
            setMatches(res.matches);
            syncAllMatchesToFirestore(res.matches);
          }
        }}
      />

      {/* 8. Athlete Excel Import Modal (Root-level to ensure accessibility from any tab or modal) */}
      <AthleteExcelImportModal
        isOpen={isAthleteExcelImportOpen}
        onClose={() => setIsAthleteExcelImportOpen(false)}
        teams={teams}
        sports={sports}
        tournaments={tournaments}
        config={config}
        initialTeamFilter={athleteExcelImportTeam}
        existingAthletesCount={
          athletes.filter((a) =>
            matchesTournamentScope(getEffectiveAthleteScope(a, teams).tournamentId, config.activeTournamentId)
          ).length
        }
        user={currentUser}
        onOpenLogin={() => setIsAuthOpen(true)}
        onConfirmImport={handleImportMultipleAthletes}
        onClearAllAthletes={handleClearAllAthletes}
      />

      {/* 9. Match Schedule Excel Import Modal */}
      <MatchExcelImportModal
        isOpen={isMatchExcelImportOpen}
        onClose={() => setIsMatchExcelImportOpen(false)}
        config={config}
        tournaments={tournaments}
        sports={sports}
        existingTeams={teams}
        existingMatchesCount={
          matches.filter(
            (m) =>
              matchesTournamentScope(m.tournamentId, config.activeTournamentId) &&
              matchesSportScope(m.sportId, config.activeSportId)
          ).length
        }
        onImportMatches={handleImportMatchesFromExcel}
        onClearAllMatches={handleClearAllMatches}
      />

      {/* 10. Audit History & Activity Logs Modal (Nhật ký truy vết thao tác) */}
      <AuditLogModal
        isOpen={isAuditLogOpen}
        onClose={() => setIsAuditLogOpen(false)}
        logs={auditLogs}
        user={currentUser}
        onClearLogs={handleClearAllAuditLogs}
        onOpenLogin={() => {
          setIsAuditLogOpen(false);
          setIsAuthOpen(true);
        }}
      />

      {/* 11. Save / Open Individual Tournament File (*.json) & Firestore Sync Modal */}
      <TournamentFileModal
        isOpen={tournamentFileModal.open}
        initialMode={tournamentFileModal.mode}
        onClose={() => setTournamentFileModal((prev) => ({ ...prev, open: false }))}
        config={config}
        tournaments={tournaments}
        sports={sports}
        teams={teams}
        athletes={athletes}
        matches={matches}
        auditLogs={auditLogs}
        currentUser={currentUser}
        users={users}
        onLoadTournamentData={handleLoadTournamentFromFile}
        onSyncCurrentToFirestore={handleSyncCurrentTournamentToFirestore}
        onOpenAuth={() => {
          setTournamentFileModal((prev) => ({ ...prev, open: false }));
          setIsAuthOpen(true);
        }}
      />

      {/* 12. Multi-Tournament CRUD & Role Assignment Modal */}
      <TournamentManagerModal
        isOpen={isTournamentManagerOpen}
        onClose={() => setIsTournamentManagerOpen(false)}
        config={config}
        tournaments={tournaments}
        teams={teams}
        athletes={athletes}
        matches={matches}
        users={users}
        currentUser={currentUser}
        onSelectTournament={handleSelectTournament}
        onSaveTournament={handleSaveTournament}
        onDeleteTournament={handleDeleteTournament}
        onGoToTeamsSetup={() => setActiveTab('teams')}
      />
    </div>
  );
};
