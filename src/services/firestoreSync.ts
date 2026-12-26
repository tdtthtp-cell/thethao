import { getApps, initializeApp } from 'firebase/app';
import {
  initializeFirestore,
  getFirestore,
  doc,
  collection,
  onSnapshot,
  setDoc,
  deleteDoc,
  writeBatch,
  getDocFromServer,
  Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  Athlete,
  AuditLog,
  Match,
  NotificationItem,
  Sport,
  Team,
  Tournament,
  TournamentConfig,
  UserAccount,
} from '../types';
import { getDocs } from 'firebase/firestore';
import { isSuperAdminUser } from './initialData';

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

// Initialize Firestore with ignoreUndefinedProperties: true to prevent "Unsupported field value: undefined" errors
let firestoreDb: ReturnType<typeof getFirestore>;
try {
  firestoreDb = initializeFirestore(
    app,
    { ignoreUndefinedProperties: true },
    firebaseConfig.firestoreDatabaseId || undefined
  );
} catch {
  firestoreDb = firebaseConfig.firestoreDatabaseId
    ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
    : getFirestore(app);
}

export const db = firestoreDb;

/**
 * Deeply removes undefined properties from an object/array so Firestore setDoc / writeBatch will never fail
 */
export function cleanForFirestore<T>(data: T): T {
  if (data === null || data === undefined) return data;
  if (Array.isArray(data)) {
    return data.map((item) => cleanForFirestore(item)) as unknown as T;
  }
  if (typeof data === 'object') {
    const res: Record<string, any> = {};
    for (const [key, val] of Object.entries(data as Record<string, any>)) {
      if (val !== undefined) {
        res[key] = cleanForFirestore(val);
      }
    }
    return res as T;
  }
  return data;
}

// Test connection on boot
export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error: any) {
    if (error?.message?.includes('the client is offline')) {
      console.warn('Firestore client is offline or connecting.');
    }
    return false;
  }
}

// Collections
const CONFIG_COL = 'config';
const TOURNAMENTS_COL = 'tournaments';
const SPORTS_COL = 'sports';
const TEAMS_COL = 'teams';
const ATHLETES_COL = 'athletes';
const MATCHES_COL = 'matches';
const NOTIFICATIONS_COL = 'notifications';
const USERS_COL = 'users';
const AUDIT_LOGS_COL = 'audit_logs';

/**
 * Permission gate: Only Super Admin (tdtt.htp@gmail.com) or users granted permission by Super Admin
 * are allowed to write/sync data to Firestore.
 */
let firestoreWriteAllowed = false;

export function setFirestoreWritePermission(allowed: boolean) {
  firestoreWriteAllowed = allowed;
}

export function isFirestoreWriteAllowed(): boolean {
  return firestoreWriteAllowed;
}

const DEFAULT_SUPER_ADMIN_USER: UserAccount = {
  id: 'U_SUPER_ADMIN',
  username: 'tdtt.htp@gmail.com',
  password: 'admin230876',
  displayName: 'Super Admin (tdtt.htp@gmail.com)',
  role: 'admin',
  title: 'Super Admin (Toàn quyền hệ thống & Đồng bộ Firestore)',
  email: 'tdtt.htp@gmail.com',
  isSuperAdmin: true,
  canSyncFirestore: true,
  securityQuestion: 'Trường THPT bạn công tác là gì?',
  securityAnswer: 'Huỳnh Tấn Phát',
  createdAt: '2026-10-01',
};

const DEFAULT_ADMIN_USER: UserAccount = {
  id: 'U_ADMIN',
  username: 'admin',
  password: 'admin230876',
  displayName: 'admin',
  role: 'admin',
  title: 'Ban Tổ Chức (Quản trị giải đấu)',
  email: 'admin@huynhtanphat.edu.vn',
  isSuperAdmin: false,
  canSyncFirestore: false,
  securityQuestion: 'Trường THPT bạn công tác là gì?',
  securityAnswer: 'Huỳnh Tấn Phát',
  createdAt: '2026-10-01',
};

// 1. Subscribe to Real-Time Firestore Sync
export function subscribeToFirestore(callbacks: {
  onConfigChange?: (config: TournamentConfig) => void;
  onTournamentsChange?: (tournaments: Tournament[]) => void;
  onSportsChange?: (sports: Sport[]) => void;
  onTeamsChange?: (teams: Team[]) => void;
  onAthletesChange?: (athletes: Athlete[]) => void;
  onMatchesChange?: (matches: Match[]) => void;
  onNotificationsChange?: (notifications: NotificationItem[]) => void;
  onUsersChange?: (users: UserAccount[]) => void;
  onAuditLogsChange?: (auditLogs: AuditLog[]) => void;
  onSyncStatusChange?: (status: 'synced' | 'connecting' | 'error') => void;
}): () => void {
  const unsubs: Unsubscribe[] = [];

  try {
    if (callbacks.onSyncStatusChange) callbacks.onSyncStatusChange('connecting');

    // Config listener
    const unsubConfig = onSnapshot(
      doc(db, CONFIG_COL, 'tournament'),
      (snap) => {
        if (snap.exists() && callbacks.onConfigChange) {
          callbacks.onConfigChange(snap.data() as TournamentConfig);
        }
        if (callbacks.onSyncStatusChange) callbacks.onSyncStatusChange('synced');
      },
      (err) => {
        console.warn('Firestore config listener warning:', err);
        if (callbacks.onSyncStatusChange) callbacks.onSyncStatusChange('error');
      }
    );
    unsubs.push(unsubConfig);

    // Tournaments listener
    const unsubTournaments = onSnapshot(
      collection(db, TOURNAMENTS_COL),
      (snap) => {
        if (!snap.empty && callbacks.onTournamentsChange) {
          const items = snap.docs.map((d) => d.data() as Tournament);
          callbacks.onTournamentsChange(items);
        }
      },
      (err) => console.warn('Firestore tournaments listener warning:', err)
    );
    unsubs.push(unsubTournaments);

    // Sports listener
    const unsubSports = onSnapshot(
      collection(db, SPORTS_COL),
      (snap) => {
        if (!snap.empty && callbacks.onSportsChange) {
          const sports = snap.docs.map((d) => d.data() as Sport);
          callbacks.onSportsChange(sports);
        }
      },
      (err) => console.warn('Firestore sports listener warning:', err)
    );
    unsubs.push(unsubSports);

    // Teams listener
    const unsubTeams = onSnapshot(
      collection(db, TEAMS_COL),
      (snap) => {
        if (callbacks.onTeamsChange) {
          const teams = snap.docs.map((d) => d.data() as Team);
          callbacks.onTeamsChange(teams);
        }
      },
      (err) => console.warn('Firestore teams listener warning:', err)
    );
    unsubs.push(unsubTeams);

    // Athletes listener
    const unsubAthletes = onSnapshot(
      collection(db, ATHLETES_COL),
      (snap) => {
        if (callbacks.onAthletesChange) {
          const athletes = snap.docs.map((d) => d.data() as Athlete);
          callbacks.onAthletesChange(athletes);
        }
      },
      (err) => console.warn('Firestore athletes listener warning:', err)
    );
    unsubs.push(unsubAthletes);

    // Matches listener (Sub-second live scoring across all devices)
    const unsubMatches = onSnapshot(
      collection(db, MATCHES_COL),
      (snap) => {
        if (callbacks.onMatchesChange) {
          const matches = snap.docs.map((d) => d.data() as Match);
          callbacks.onMatchesChange(matches);
        }
      },
      (err) => console.warn('Firestore matches listener warning:', err)
    );
    unsubs.push(unsubMatches);

    // Notifications listener
    const unsubNotifs = onSnapshot(
      collection(db, NOTIFICATIONS_COL),
      (snap) => {
        if (callbacks.onNotificationsChange) {
          const notifs = snap.docs.map((d) => d.data() as NotificationItem);
          callbacks.onNotificationsChange(notifs);
        }
      },
      (err) => console.warn('Firestore notifications listener warning:', err)
    );
    unsubs.push(unsubNotifs);

    // Users listener (Synchronizes user accounts across devices)
    const unsubUsers = onSnapshot(
      collection(db, USERS_COL),
      async (snap) => {
        if (callbacks.onUsersChange) {
          if (snap.empty) {
            if (firestoreWriteAllowed) {
              try {
                await setDoc(doc(db, USERS_COL, DEFAULT_SUPER_ADMIN_USER.id), DEFAULT_SUPER_ADMIN_USER);
                await setDoc(doc(db, USERS_COL, DEFAULT_ADMIN_USER.id), DEFAULT_ADMIN_USER);
              } catch (e) {
                console.warn('Error seeding admin user to Firestore:', e);
              }
            }
            callbacks.onUsersChange([DEFAULT_SUPER_ADMIN_USER, DEFAULT_ADMIN_USER]);
          } else {
            const rawUsers = snap.docs.map((d) => d.data() as UserAccount);
            // Only filter out legacy mock IDs from early prototypes
            const LEGACY_MOCK_USER_IDS = new Set(['U_REF_1', 'U_SEC_1', 'U_CAPT_1']);
            const cleanUsers = rawUsers
              .filter((u) => !LEGACY_MOCK_USER_IDS.has(u.id))
              .map((u) => {
                if (isSuperAdminUser(u)) {
                  return {
                    ...u,
                    role: 'admin' as const,
                    isSuperAdmin: true,
                    canSyncFirestore: true,
                    title: 'Super Admin (Toàn quyền hệ thống & Đồng bộ Firestore)',
                  };
                }
                return u.username === 'admin' ? { ...u, displayName: 'admin' } : u;
              });

            const hasSuperAdmin = cleanUsers.some((u) => isSuperAdminUser(u));
            const hasAdmin = cleanUsers.some((u) => u.username === 'admin');
            let finalUsers = [...cleanUsers];
            if (!hasAdmin) finalUsers = [DEFAULT_ADMIN_USER, ...finalUsers];
            if (!hasSuperAdmin) finalUsers = [DEFAULT_SUPER_ADMIN_USER, ...finalUsers];
            callbacks.onUsersChange(finalUsers);
          }
        }
      },
      (err) => console.warn('Firestore users listener warning:', err)
    );
    unsubs.push(unsubUsers);

    // Audit Logs listener (Synchronizes audit trail of all actions across devices)
    const unsubAudit = onSnapshot(
      collection(db, AUDIT_LOGS_COL),
      (snap) => {
        if (callbacks.onAuditLogsChange) {
          const logs = snap.docs.map((d) => d.data() as AuditLog);
          callbacks.onAuditLogsChange(logs);
        }
      },
      (err) => console.warn('Firestore audit_logs listener warning:', err)
    );
    unsubs.push(unsubAudit);
  } catch (err) {
    console.error('Error attaching Firestore listeners:', err);
    if (callbacks.onSyncStatusChange) callbacks.onSyncStatusChange('error');
  }

  return () => {
    unsubs.forEach((u) => {
      try {
        u();
      } catch (e) {
        // ignore cleanup error
      }
    });
  };
}

// 2. Remote Mutation Handlers (Gated by firestoreWriteAllowed)
export async function syncConfigToFirestore(config: TournamentConfig) {
  if (!firestoreWriteAllowed) return;
  try {
    const cleaned = cleanForFirestore(config);
    await setDoc(doc(db, CONFIG_COL, 'tournament'), cleaned, { merge: true });
  } catch (err) {
    console.error('Error syncing config to Firestore:', err);
    throw err;
  }
}

export async function syncTournamentToFirestore(tournament: Tournament) {
  if (!firestoreWriteAllowed) return;
  try {
    const cleaned = cleanForFirestore(tournament);
    await setDoc(doc(db, TOURNAMENTS_COL, tournament.id), cleaned, { merge: true });
  } catch (err) {
    console.error('Error syncing tournament to Firestore:', err);
    throw err;
  }
}

export async function deleteTournamentFromFirestore(tournamentId: string) {
  if (!firestoreWriteAllowed) return;
  try {
    await deleteDoc(doc(db, TOURNAMENTS_COL, tournamentId));
  } catch (err) {
    console.error('Error deleting tournament from Firestore:', err);
    throw err;
  }
}

export async function syncSportToFirestore(sport: Sport) {
  if (!firestoreWriteAllowed) return;
  try {
    const cleaned = cleanForFirestore(sport);
    await setDoc(doc(db, SPORTS_COL, sport.id), cleaned, { merge: true });
  } catch (err) {
    console.error('Error syncing sport to Firestore:', err);
    throw err;
  }
}

export async function syncTeamToFirestore(team: Team) {
  if (!firestoreWriteAllowed) return;
  try {
    const cleaned = cleanForFirestore(team);
    await setDoc(doc(db, TEAMS_COL, team.id), cleaned, { merge: true });
  } catch (err) {
    console.error('Error syncing team to Firestore:', err);
    throw err;
  }
}

export async function syncMultipleTeamsToFirestore(teams: Team[]) {
  if (!firestoreWriteAllowed) return;
  if (!teams || teams.length === 0) return;
  try {
    const batch = writeBatch(db);
    teams.forEach((t) => {
      const cleaned = cleanForFirestore(t);
      batch.set(doc(db, TEAMS_COL, t.id), cleaned, { merge: true });
    });
    await batch.commit();
  } catch (err) {
    console.error('Error syncing multiple teams to Firestore:', err);
    throw err;
  }
}

export async function deleteTeamFromFirestore(teamId: string, deleteAthletesToo = true, allAthletes: Athlete[] = []) {
  if (!firestoreWriteAllowed) return;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, TEAMS_COL, teamId));

    if (deleteAthletesToo) {
      allAthletes
        .filter((a) => a.teamId === teamId)
        .forEach((a) => {
          batch.delete(doc(db, ATHLETES_COL, a.id));
        });
    }

    await batch.commit();
  } catch (err) {
    console.error('Error deleting team from Firestore:', err);
    throw err;
  }
}

export async function deleteMultipleTeamsFromFirestore(teamIds: string[], deleteAthletesToo = true, allAthletes: Athlete[] = []) {
  if (!firestoreWriteAllowed) return;
  try {
    const batch = writeBatch(db);
    teamIds.forEach((tId) => {
      batch.delete(doc(db, TEAMS_COL, tId));
    });

    if (deleteAthletesToo) {
      const teamSet = new Set(teamIds);
      allAthletes
        .filter((a) => teamSet.has(a.teamId))
        .forEach((a) => {
          batch.delete(doc(db, ATHLETES_COL, a.id));
        });
    }

    await batch.commit();
  } catch (err) {
    console.error('Error bulk deleting teams from Firestore:', err);
    throw err;
  }
}

export async function syncAthleteToFirestore(athlete: Athlete) {
  if (!firestoreWriteAllowed) return;
  try {
    const cleaned = cleanForFirestore(athlete);
    await setDoc(doc(db, ATHLETES_COL, athlete.id), cleaned, { merge: true });
  } catch (err) {
    console.error('Error syncing athlete to Firestore:', err);
    throw err;
  }
}

export async function syncMultipleAthletesToFirestore(athletes: Athlete[]) {
  if (!firestoreWriteAllowed) return;
  if (!athletes || athletes.length === 0) return;
  try {
    const batch = writeBatch(db);
    athletes.forEach((ath) => {
      const cleaned = cleanForFirestore(ath);
      batch.set(doc(db, ATHLETES_COL, ath.id), cleaned, { merge: true });
    });
    await batch.commit();
  } catch (err) {
    console.error('Error batch syncing athletes to Firestore:', err);
    throw err;
  }
}

export async function deleteAthleteFromFirestore(athleteId: string) {
  if (!firestoreWriteAllowed) return;
  try {
    await deleteDoc(doc(db, ATHLETES_COL, athleteId));
  } catch (err) {
    console.error('Error deleting athlete from Firestore:', err);
    throw err;
  }
}

export async function deleteMultipleAthletesFromFirestore(athleteIds: string[]) {
  if (!firestoreWriteAllowed) return;
  try {
    const batch = writeBatch(db);
    athleteIds.forEach((id) => {
      batch.delete(doc(db, ATHLETES_COL, id));
    });
    await batch.commit();
  } catch (err) {
    console.error('Error bulk deleting athletes from Firestore:', err);
    throw err;
  }
}

export async function syncMatchToFirestore(match: Match) {
  if (!firestoreWriteAllowed) return;
  try {
    const cleaned = cleanForFirestore(match);
    await setDoc(doc(db, MATCHES_COL, match.id), cleaned, { merge: true });
  } catch (err) {
    console.error('Error syncing match to Firestore:', err);
    throw err;
  }
}

export async function syncAllMatchesToFirestore(matches: Match[]) {
  if (!firestoreWriteAllowed) return;
  if (!matches || matches.length === 0) return;
  try {
    const batch = writeBatch(db);
    matches.forEach((m) => {
      const cleaned = cleanForFirestore(m);
      batch.set(doc(db, MATCHES_COL, m.id), cleaned, { merge: true });
    });
    await batch.commit();
  } catch (err) {
    console.error('Error syncing matches batch to Firestore:', err);
    throw err;
  }
}

export async function deleteMatchFromFirestore(matchId: string) {
  if (!firestoreWriteAllowed) return;
  try {
    await deleteDoc(doc(db, MATCHES_COL, matchId));
  } catch (err) {
    console.error('Error deleting match from Firestore:', err);
    throw err;
  }
}

export async function deleteMultipleMatchesFromFirestore(matchIds: string[]) {
  if (!firestoreWriteAllowed) return;
  if (!matchIds || matchIds.length === 0) return;
  try {
    // Firestore batch limits 500 writes, process in chunks of 400
    const chunkSize = 400;
    for (let i = 0; i < matchIds.length; i += chunkSize) {
      const chunk = matchIds.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      chunk.forEach((id) => {
        batch.delete(doc(db, MATCHES_COL, id));
      });
      await batch.commit();
    }
  } catch (err) {
    console.error('Error bulk deleting matches from Firestore:', err);
    throw err;
  }
}

export async function syncNotificationToFirestore(notif: NotificationItem) {
  if (!firestoreWriteAllowed) return;
  try {
    const cleaned = cleanForFirestore(notif);
    await setDoc(doc(db, NOTIFICATIONS_COL, notif.id), cleaned, { merge: true });
  } catch (err) {
    console.error('Error syncing notification to Firestore:', err);
    throw err;
  }
}

export async function syncUserToFirestore(user: UserAccount) {
  if (!firestoreWriteAllowed) return;
  try {
    const cleaned = cleanForFirestore(user);
    await setDoc(doc(db, USERS_COL, user.id), cleaned, { merge: true });
  } catch (err) {
    console.error('Error syncing user account to Firestore:', err);
    throw err;
  }
}

/**
 * Allows a newly authenticated Email/Google user to create their own auto-approved `member` record
 * in Firestore (or update only their own non-privilege profile fields like emailVerified/displayName).
 * Does NOT grant admin, schedule edit, score edit, or Firestore sync privileges.
 */
export async function saveSelfMemberProfile(profile: {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  authProvider: 'email' | 'google';
}): Promise<void> {
  if (!profile.uid || !profile.email) return;
  const isSuper = isSuperAdminUser({ email: profile.email, username: profile.email });
  try {
    const userDocRef = doc(db, USERS_COL, profile.uid);
    const snap = await getDocFromServer(userDocRef).catch(() => null);
    if (snap && snap.exists()) {
      await setDoc(
        userDocRef,
        cleanForFirestore({
          uid: profile.uid,
          email: profile.email.trim().toLowerCase(),
          displayName: profile.displayName || profile.email.split('@')[0],
          emailVerified: profile.emailVerified,
          authProvider: profile.authProvider,
        }),
        { merge: true }
      );
      return;
    }
    const newMember: UserAccount = {
      id: profile.uid,
      uid: profile.uid,
      username: profile.email.trim().toLowerCase(),
      password: '',
      displayName: profile.displayName || profile.email.split('@')[0],
      role: isSuper ? 'admin' : 'member',
      title: isSuper
        ? 'Super Admin (Toàn quyền hệ thống & Đồng bộ Firestore)'
        : 'Thành viên (Tự động duyệt)',
      email: profile.email.trim().toLowerCase(),
      emailVerified: profile.emailVerified,
      authProvider: profile.authProvider,
      isSuperAdmin: isSuper,
      canSyncFirestore: isSuper,
      canEditSchedule: isSuper,
      canEditScores: isSuper,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    await setDoc(userDocRef, cleanForFirestore(newMember));
  } catch (err) {
    console.warn('Could not sync self member profile to Firestore:', err);
  }
}

/**
 * Allows an assigned referee/secretary to push score/status/timer/event updates
 * for their assigned match even if they do not have full Firestore sync permission.
 */
export async function syncAssignedMatchScoreToFirestore(match: Match): Promise<void> {
  try {
    const matchRef = doc(db, MATCHES_COL, match.id);
    await setDoc(
      matchRef,
      cleanForFirestore({
        status: match.status,
        timer: match.timer,
        scores: match.scores,
        currentServer: match.currentServer,
        events: match.events,
        notes: match.notes,
        lastUpdatedBy: match.lastUpdatedBy,
        lastUpdatedAt: match.lastUpdatedAt,
      }),
      { merge: true }
    );
  } catch (err) {
    console.warn('Could not sync assigned match score to Firestore:', err);
  }
}

export async function deleteUserFromFirestore(userId: string) {
  if (!firestoreWriteAllowed) return;
  try {
    await deleteDoc(doc(db, USERS_COL, userId));
  } catch (err) {
    console.error('Error deleting user account from Firestore:', err);
    throw err;
  }
}

export async function syncAuditLogToFirestore(log: AuditLog) {
  if (!firestoreWriteAllowed) return;
  try {
    const cleaned = cleanForFirestore(log);
    await setDoc(doc(db, AUDIT_LOGS_COL, log.id), cleaned, { merge: true });
  } catch (err) {
    console.error('Error syncing audit log to Firestore:', err);
  }
}

export async function syncMultipleAuditLogsToFirestore(logs: AuditLog[]) {
  if (!firestoreWriteAllowed) return;
  if (!logs || logs.length === 0) return;
  try {
    const batch = writeBatch(db);
    logs.forEach((l) => {
      batch.set(doc(db, AUDIT_LOGS_COL, l.id), cleanForFirestore(l), { merge: true });
    });
    await batch.commit();
  } catch (err) {
    console.error('Error batch syncing audit logs to Firestore:', err);
  }
}

export async function clearAllAuditLogsFromFirestore(logIds: string[]) {
  if (!firestoreWriteAllowed) return;
  if (!logIds || logIds.length === 0) return;
  try {
    const chunkSize = 400;
    for (let i = 0; i < logIds.length; i += chunkSize) {
      const chunk = logIds.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      chunk.forEach((id) => batch.delete(doc(db, AUDIT_LOGS_COL, id)));
      await batch.commit();
    }
  } catch (err) {
    console.error('Error clearing audit logs from Firestore:', err);
  }
}

/**
 * Full tournament sync to Firestore (only when firestoreWriteAllowed === true).
 * Replaces old teams, athletes, matches, and sports in Firestore with the provided tournament state
 * so separate tournaments loaded from *.json files do not mix with previous tournament data.
 */
export async function syncFullTournamentToFirestore(state: {
  config?: TournamentConfig;
  tournaments?: Tournament[];
  sports?: Sport[];
  teams?: Team[];
  athletes?: Athlete[];
  matches?: Match[];
  replaceCollections?: boolean;
}) {
  if (!firestoreWriteAllowed) {
    throw new Error('PERMISSION_DENIED: Chỉ Super Admin hoặc người dùng được Super Admin phân quyền mới có thể đồng bộ lên Firestore.');
  }

  const replace = state.replaceCollections !== false;

  // 1. Sync config
  if (state.config) {
    await setDoc(doc(db, CONFIG_COL, 'tournament'), cleanForFirestore(state.config));
  }

  // Helper to replace or upsert a collection
  const syncCollection = async <T extends { id: string }>(colName: string, items?: T[]) => {
    if (!items) return;
    const newIds = new Set(items.map((item) => item.id));

    if (replace) {
      const existingSnap = await getDocs(collection(db, colName));
      const docsToDelete = existingSnap.docs.filter((d) => !newIds.has(d.id));
      const chunkSize = 400;
      for (let i = 0; i < docsToDelete.length; i += chunkSize) {
        const chunk = docsToDelete.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        chunk.forEach((d) => batch.delete(doc(db, colName, d.id)));
        await batch.commit();
      }
    }

    const chunkSize = 400;
    for (let i = 0; i < items.length; i += chunkSize) {
      const chunk = items.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      chunk.forEach((item) => {
        batch.set(doc(db, colName, item.id), cleanForFirestore(item));
      });
      await batch.commit();
    }
  };

  if (state.tournaments) await syncCollection(TOURNAMENTS_COL, state.tournaments);
  if (state.sports) await syncCollection(SPORTS_COL, state.sports);
  if (state.teams) await syncCollection(TEAMS_COL, state.teams);
  if (state.athletes) await syncCollection(ATHLETES_COL, state.athletes);
  if (state.matches) await syncCollection(MATCHES_COL, state.matches);
}

