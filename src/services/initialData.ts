import {
  Athlete,
  AuditLog,
  Match,
  RankingCriterionConfig,
  SetPointRules,
  Sport,
  Team,
  Tournament,
  TournamentConfig,
  VenueConfig,
  NotificationItem,
  UserAccount,
  UserProfile,
} from '../types';

export const DEFAULT_SET_POINT_RULES: SetPointRules = {
  mode: 'set_score',
  winClearPts: 3,  // Thắng 2-0 hoặc 3-0 (3-1): 3 điểm
  winClosePts: 2,  // Thắng 2-1 hoặc 3-2: 2 điểm
  lossClosePts: 1, // Thua 1-2 hoặc 2-3: 1 điểm
  lossClearPts: 0, // Thua 0-2 hoặc 0-3 (1-3): 0 điểm
  fixedWinPts: 3,
  fixedDrawPts: 1,
  fixedLossPts: 0,
};

export function getEffectiveSetPointRules(
  sport?: Sport | null,
  config?: TournamentConfig | null
): SetPointRules {
  if (sport?.setPointRules) {
    return { ...DEFAULT_SET_POINT_RULES, ...sport.setPointRules };
  }
  if (config?.setPointRules) {
    return { ...DEFAULT_SET_POINT_RULES, ...config.setPointRules };
  }
  if (sport) {
    return {
      mode: sport.pointScheme === 'custom' ? 'fixed' : 'set_score',
      winClearPts: sport.ptsWin ?? 3,
      winClosePts: sport.ptsWinClose ?? 2,
      lossClosePts: sport.ptsLossClose ?? 1,
      lossClearPts: sport.ptsLossClear ?? sport.ptsLoss ?? 0,
      fixedWinPts: sport.ptsWin ?? 3,
      fixedDrawPts: sport.ptsDraw ?? 1,
      fixedLossPts: sport.ptsLoss ?? 0,
    };
  }
  return DEFAULT_SET_POINT_RULES;
}

export function computeSetMatchTournamentPoints(
  hSets: number,
  aSets: number,
  rules: SetPointRules
): { homePts: number; awayPts: number } {
  if (rules.mode === 'fixed') {
    if (hSets > aSets) {
      return { homePts: rules.fixedWinPts, awayPts: rules.fixedLossPts };
    }
    if (aSets > hSets) {
      return { homePts: rules.fixedLossPts, awayPts: rules.fixedWinPts };
    }
    return { homePts: rules.fixedDrawPts, awayPts: rules.fixedDrawPts };
  }

  // mode === 'set_score' (Tính điểm theo tỉ số Set do BTC quy định)
  if (hSets > aSets) {
    const isClearWin = aSets === 0 || hSets - aSets >= 2;
    return {
      homePts: isClearWin ? rules.winClearPts : rules.winClosePts,
      awayPts: isClearWin ? rules.lossClearPts : rules.lossClosePts,
    };
  }
  if (aSets > hSets) {
    const isClearWin = hSets === 0 || aSets - hSets >= 2;
    return {
      homePts: isClearWin ? rules.lossClearPts : rules.lossClosePts,
      awayPts: isClearWin ? rules.winClearPts : rules.winClosePts,
    };
  }
  return { homePts: rules.fixedDrawPts, awayPts: rules.fixedDrawPts };
}

export const DEFAULT_RANKING_CRITERIA: RankingCriterionConfig[] = [
  {
    id: 'points',
    rule: 'points',
    direction: 'desc',
    label: 'Tổng điểm số đạt được (Points)',
    description: 'Ưu tiên đội có tổng điểm trận đấu cao hơn',
    enabled: true,
    order: 1,
  },
  {
    id: 'head_to_head',
    rule: 'head_to_head',
    direction: 'desc',
    label: 'Thành tích đối đầu trực tiếp (Head-to-Head)',
    description: 'Xét kết quả trận đối đầu trực tiếp giữa 2 đội bằng điểm',
    enabled: true,
    order: 2,
  },
  {
    id: 'set_difference',
    rule: 'set_difference',
    direction: 'desc',
    label: 'Hiệu số set thắng / thua (Set Difference)',
    description: 'Số set thắng trừ đi số set thua (cao hơn xếp trên)',
    enabled: true,
    order: 3,
  },
  {
    id: 'sets_won',
    rule: 'sets_won',
    direction: 'desc',
    label: 'Tổng số set thắng (Sets Won)',
    description: 'Đội có nhiều set thắng hơn xếp trên',
    enabled: true,
    order: 4,
  },
  {
    id: 'point_difference',
    rule: 'point_difference',
    direction: 'desc',
    label: 'Hiệu số điểm trong các set đấu (Point Difference)',
    description: 'Tổng điểm nhỏ ghi được trừ đi tổng điểm bị ghi',
    enabled: true,
    order: 5,
  },
  {
    id: 'points_scored',
    rule: 'points_scored',
    direction: 'desc',
    label: 'Tổng điểm ghi được trong set đấu (Total Points Scored)',
    description: 'Đội ghi được tổng điểm nhỏ nhiều hơn xếp trên',
    enabled: true,
    order: 6,
  },
  {
    id: 'sets_lost',
    rule: 'sets_lost',
    direction: 'asc',
    label: 'Số set thua (ít hơn xếp trên)',
    description: 'Đội để thua ít set hơn xếp trên',
    enabled: false,
    order: 7,
  },
];

const CURRENT_YEAR = new Date().getFullYear();

export const INITIAL_SPORTS: Sport[] = [
  {
    id: 'volleyball',
    name: 'Bóng chuyền',
    code: 'VOLLEYBALL',
    maxSets: 3,
    pointScheme: 'standard',
    ptsWin: 3,
    ptsDraw: 0,
    ptsLoss: 0,
    icon: 'volleyball',
    description: 'Đấu 3 set (thắng 2) hoặc 5 set (thắng 3). Thắng cách biệt +3đ, suýt soát +2đ/1đ.',
    categories: [
      { id: 'vb_male', name: 'Nam', gender: 'male', type: 'team' },
      { id: 'vb_female', name: 'Nữ', gender: 'female', type: 'team' },
    ],
  },
  {
    id: 'football',
    name: 'Bóng đá',
    code: 'FOOTBALL',
    maxSets: 1,
    pointScheme: 'standard',
    ptsWin: 3,
    ptsDraw: 1,
    ptsLoss: 0,
    icon: 'football',
    description: '1 hiệp chính, hòa có thể sút luân lưu. Thắng hiệp chính +3đ, hòa 1đ, thắng Pen 1đ.',
    categories: [
      { id: 'fb_male', name: 'Nam', gender: 'male', type: 'team' },
      { id: 'fb_female', name: 'Nữ', gender: 'female', type: 'team' },
    ],
  },
  {
    id: 'badminton',
    name: 'Cầu lông',
    code: 'BADMINTON',
    maxSets: 3,
    pointScheme: 'standard',
    ptsWin: 3,
    ptsDraw: 0,
    ptsLoss: 0,
    icon: 'badminton',
    description: 'Thi đấu 3 ván 21 điểm, thắng 2 ván.',
    categories: [
      { id: 'bm_ms', name: 'Đơn nam', gender: 'male', type: 'singles' },
      { id: 'bm_ws', name: 'Đơn nữ', gender: 'female', type: 'singles' },
      { id: 'bm_md', name: 'Đôi nam', gender: 'male', type: 'doubles' },
      { id: 'bm_wd', name: 'Đôi nữ', gender: 'female', type: 'doubles' },
      { id: 'bm_xd', name: 'Đôi nam nữ', gender: 'mixed', type: 'doubles' },
    ],
  },
  {
    id: 'tabletennis',
    name: 'Bóng bàn',
    code: 'TABLETENNIS',
    maxSets: 3,
    pointScheme: 'standard',
    ptsWin: 3,
    ptsDraw: 0,
    ptsLoss: 0,
    icon: 'tabletennis',
    description: 'Thi đấu 3 ván 11 điểm, thắng 2 ván.',
    categories: [
      { id: 'tt_ms', name: 'Đơn nam', gender: 'male', type: 'singles' },
      { id: 'tt_ws', name: 'Đơn nữ', gender: 'female', type: 'singles' },
      { id: 'tt_md', name: 'Đôi nam', gender: 'male', type: 'doubles' },
      { id: 'tt_wd', name: 'Đôi nữ', gender: 'female', type: 'doubles' },
      { id: 'tt_xd', name: 'Đôi nam nữ', gender: 'mixed', type: 'doubles' },
    ],
  },
  {
    id: 'shuttlecock',
    name: 'Đá cầu',
    code: 'SHUTTLECOCK',
    maxSets: 3,
    pointScheme: 'standard',
    ptsWin: 3,
    ptsDraw: 0,
    ptsLoss: 0,
    icon: 'activity',
    description: 'Thi đấu 3 ván 21 điểm, thắng 2 ván.',
    categories: [
      { id: 'sc_ms', name: 'Đơn nam', gender: 'male', type: 'singles' },
      { id: 'sc_ws', name: 'Đơn nữ', gender: 'female', type: 'singles' },
      { id: 'sc_md', name: 'Đôi nam', gender: 'male', type: 'doubles' },
      { id: 'sc_wd', name: 'Đôi nữ', gender: 'female', type: 'doubles' },
      { id: 'sc_xd', name: 'Đôi nam nữ', gender: 'mixed', type: 'doubles' },
    ],
  },
  {
    id: 'tugofwar',
    name: 'Kéo co',
    code: 'TUGOFWAR',
    maxSets: 3,
    pointScheme: 'standard',
    ptsWin: 3,
    ptsDraw: 0,
    ptsLoss: 0,
    icon: 'users',
    description: 'Thi đấu 3 hiệp kéo, đội thắng 2 hiệp giành chiến thắng chung cuộc.',
    categories: [
      { id: 'tug_m', name: 'Đội nam', gender: 'male', type: 'team' },
      { id: 'tug_w', name: 'Đội nữ', gender: 'female', type: 'team' },
      { id: 'tug_x', name: 'Đội nam nữ', gender: 'mixed', type: 'team' },
    ],
  },
  {
    id: 'xiangqi',
    name: 'Cờ tướng',
    code: 'XIANGQI',
    maxSets: 1,
    pointScheme: 'custom',
    ptsWin: 1,
    ptsDraw: 0.5,
    ptsLoss: 0,
    setPointRules: {
      mode: 'fixed',
      winClearPts: 1,
      winClosePts: 1,
      lossClosePts: 0,
      lossClearPts: 0,
      fixedWinPts: 1,
      fixedDrawPts: 0.5,
      fixedLossPts: 0,
    },
    icon: '🏮',
    description: 'Thi đấu hệ Thụy Sĩ hoặc vòng tròn theo ván. Thắng 1đ, hòa 0.5đ, thua 0đ.',
    categories: [
      { id: 'xq_ms', name: 'Đơn nam', gender: 'male', type: 'singles' },
      { id: 'xq_ws', name: 'Đơn nữ', gender: 'female', type: 'singles' },
      { id: 'xq_mt', name: 'Đồng đội nam', gender: 'male', type: 'team' },
      { id: 'xq_wt', name: 'Đồng đội nữ', gender: 'female', type: 'team' },
    ],
  },
  {
    id: 'chess',
    name: 'Cờ vua',
    code: 'CHESS',
    maxSets: 1,
    pointScheme: 'custom',
    ptsWin: 1,
    ptsDraw: 0.5,
    ptsLoss: 0,
    setPointRules: {
      mode: 'fixed',
      winClearPts: 1,
      winClosePts: 1,
      lossClosePts: 0,
      lossClearPts: 0,
      fixedWinPts: 1,
      fixedDrawPts: 0.5,
      fixedLossPts: 0,
    },
    icon: '♔',
    description: 'Thi đấu hệ Thụy Sĩ hoặc vòng tròn theo ván. Thắng 1đ, hòa 0.5đ, thua 0đ.',
    categories: [
      { id: 'ch_ms', name: 'Đơn nam', gender: 'male', type: 'singles' },
      { id: 'ch_ws', name: 'Đơn nữ', gender: 'female', type: 'singles' },
      { id: 'ch_mt', name: 'Đồng đội nam', gender: 'male', type: 'team' },
      { id: 'ch_wt', name: 'Đồng đội nữ', gender: 'female', type: 'team' },
    ],
  },
];

export function isIndividualCategory(
  sportId?: string,
  categoryId?: string,
  sports?: Sport[],
  categoryName?: string
): boolean {
  if (!categoryId || categoryId === 'ALL') return false;
  const sport = sports?.find((s) => s.id === sportId);
  const cat = sport?.categories?.find(
    (c) =>
      c.id === categoryId ||
      c.name.toLowerCase() === categoryId.toLowerCase() ||
      (categoryName && c.name.toLowerCase() === categoryName.toLowerCase())
  );
  if (cat?.type === 'singles') return true;
  if (cat?.type === 'team' || cat?.type === 'doubles') return false;
  const label = `${cat?.name || ''} ${categoryName || ''} ${categoryId}`.toLowerCase();
  return (
    label.includes('đơn nam') ||
    label.includes('đơn nữ') ||
    label.includes('cá nhân') ||
    label.includes('singles') ||
    label.endsWith('_ms') ||
    label.endsWith('_ws')
  );
}

export function isMindSport(sportId?: string, sport?: Sport | null): boolean {
  const combined = `${sportId || ''} ${sport?.id || ''} ${sport?.code || ''} ${sport?.name || ''}`.toLowerCase();
  return (
    combined.includes('xiangqi') ||
    combined.includes('chess') ||
    combined.includes('cờ tướng') ||
    combined.includes('co tuong') ||
    combined.includes('cờ vua') ||
    combined.includes('co vua')
  );
}

export function isXiangqiSport(sportId?: string, sport?: Sport | null): boolean {
  const combined = `${sportId || ''} ${sport?.id || ''} ${sport?.code || ''} ${sport?.name || ''}`.toLowerCase();
  return combined.includes('xiangqi') || combined.includes('cờ tướng') || combined.includes('co tuong');
}

export function getMindSportSideLabels(sportId?: string, sport?: Sport | null) {
  const isXiangqi = isXiangqiSport(sportId, sport);
  if (isXiangqi) {
    return {
      homeLabel: 'Quân Đỏ (Đi Tiên)',
      awayLabel: 'Quân Đen (Đi Hậu)',
      homeShort: 'Đỏ (Tiên)',
      awayShort: 'Đen (Hậu)',
      homeIcon: '🔴',
      awayIcon: '⚫',
      sportLabel: 'Cờ tướng',
    };
  }
  return {
    homeLabel: 'Quân Trắng (Đi Tiên)',
    awayLabel: 'Quân Đen (Đi Hậu)',
    homeShort: 'Trắng (Tiên)',
    awayShort: 'Đen (Hậu)',
    homeIcon: '⚪',
    awayIcon: '⚫',
    sportLabel: 'Cờ vua',
  };
}

export function mergeDefaultSports(existingSports?: Sport[] | null): Sport[] {
  if (!Array.isArray(existingSports) || existingSports.length === 0) {
    return INITIAL_SPORTS;
  }
  const existingIds = new Set(existingSports.map((s) => s.id));
  const missingDefaults = INITIAL_SPORTS.filter((def) => !existingIds.has(def.id));
  return missingDefaults.length > 0 ? [...existingSports, ...missingDefaults] : existingSports;
}

export function sortSportsByOrder(sports: Sport[], sportOrder?: string[]): Sport[] {
  if (!Array.isArray(sportOrder) || sportOrder.length === 0) return sports;
  const orderMap = new Map<string, number>();
  sportOrder.forEach((id, idx) => orderMap.set(id, idx));
  return [...sports].sort((a, b) => {
    const idxA = orderMap.has(a.id) ? orderMap.get(a.id)! : Number.MAX_SAFE_INTEGER;
    const idxB = orderMap.has(b.id) ? orderMap.get(b.id)! : Number.MAX_SAFE_INTEGER;
    if (idxA !== idxB) return idxA - idxB;
    return 0;
  });
}

export function matchesSportScope(
  itemSportId: string | undefined,
  activeSportId: string,
  includeUnassigned = false
): boolean {
  if (!activeSportId || activeSportId === 'ALL') return true;
  if (itemSportId && itemSportId.trim() !== '') {
    return itemSportId === activeSportId;
  }
  if (includeUnassigned) return true;
  return activeSportId === 'volleyball';
}

export function matchesCategoryScope(
  itemCategoryId: string | undefined,
  itemGender: string | undefined,
  activeCategoryId: string | undefined,
  activeSport?: Sport | null
): boolean {
  if (!activeCategoryId || activeCategoryId === 'ALL') return true;
  const catObj = activeSport?.categories?.find(
    (c) =>
      c.id === activeCategoryId ||
      c.name.toLowerCase() === activeCategoryId.toLowerCase()
  );

  if (itemCategoryId && itemCategoryId.trim() !== '') {
    if (itemCategoryId === activeCategoryId) return true;
    if (catObj) {
      if (itemCategoryId === catObj.id) return true;
      if (itemCategoryId.toLowerCase() === catObj.name.toLowerCase()) return true;
    }
    return false;
  }

  // Fallback when item has no explicit categoryId: filter by gender if category defines one
  if (catObj?.gender && itemGender && itemGender.trim() !== '') {
    return itemGender === catObj.gender;
  }

  return true;
}

export function getEffectiveAthleteScope(
  athlete: Athlete,
  teams: Team[]
): { tournamentId?: string; sportId?: string; categoryId?: string; gender?: string } {
  const isTeamlessIndividual = Boolean(athlete.isIndividual) || !athlete.teamId || athlete.teamId.trim() === '';
  const linkedTeam = isTeamlessIndividual
    ? undefined
    : teams.find(
        (t) =>
          t.id === athlete.teamId ||
          (athlete.teamName && t.name.toLowerCase() === athlete.teamName.toLowerCase())
      );

  let inferredGender: string | undefined = linkedTeam?.gender;
  if (!inferredGender) {
    const catLabel = `${athlete.categoryId || ''} ${athlete.categoryName || ''}`.toLowerCase();
    if (catLabel.includes('nam nữ') || catLabel.includes('hỗn hợp') || catLabel.includes('mixed') || catLabel.includes('_xd')) {
      inferredGender = 'mixed';
    } else if (catLabel.includes('nữ') || catLabel.includes('female') || catLabel.includes('_ws') || catLabel.includes('_wd') || catLabel.includes('_wt')) {
      inferredGender = 'female';
    } else if (catLabel.includes('nam') || catLabel.includes('male') || catLabel.includes('_ms') || catLabel.includes('_md') || catLabel.includes('_mt')) {
      inferredGender = 'male';
    }
  }

  return {
    tournamentId: athlete.tournamentId || linkedTeam?.tournamentId,
    sportId: athlete.sportId || linkedTeam?.sportId,
    categoryId: athlete.categoryId || linkedTeam?.categoryId,
    gender: inferredGender,
  };
}

export const DEFAULT_TOURNAMENT_ID = 'TOUR_DEFAULT';

export function matchesTournamentScope(
  itemTournamentId: string | undefined,
  activeTournamentId: string | undefined,
  defaultId = DEFAULT_TOURNAMENT_ID
): boolean {
  if (!activeTournamentId || activeTournamentId === 'ALL') return true;
  if (itemTournamentId && itemTournamentId.trim() !== '') {
    return itemTournamentId === activeTournamentId;
  }
  return activeTournamentId === defaultId;
}

export const SUPER_ADMIN_EMAIL = 'tdtt.htp@gmail.com';

export function isSuperAdminUser(
  user?: { email?: string; username?: string; isSuperAdmin?: boolean } | null
): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  const email = (user.email || '').trim().toLowerCase();
  const username = (user.username || '').trim().toLowerCase();
  return email === SUPER_ADMIN_EMAIL || username === SUPER_ADMIN_EMAIL;
}

export function canManageTournament(
  user?: UserProfile | null,
  tournament?: Tournament | null,
  usersList?: UserAccount[]
): boolean {
  if (!user || user.role !== 'admin') return false;
  if (isSuperAdminUser(user)) return true;
  if (!tournament) return true;

  const uName = (user.username || '').trim().toLowerCase();
  const uEmail = (user.email || '').trim().toLowerCase();

  // Check user's assignedTournaments from usersList or profile
  const matchedAccount = usersList?.find(
    (u) =>
      (u.username && uName && u.username.toLowerCase() === uName) ||
      (u.email && uEmail && u.email.toLowerCase() === uEmail)
  );
  const userAssigned = matchedAccount?.assignedTournaments ?? user.assignedTournaments;

  const tourAdmins = (tournament.adminUsernames || []).map((a) => a.trim().toLowerCase()).filter(Boolean);
  if (tourAdmins.length > 0) {
    return tourAdmins.includes(uName) || (uEmail !== '' && tourAdmins.includes(uEmail));
  }
  if (userAssigned && userAssigned.length > 0) {
    return userAssigned.includes(tournament.id);
  }
  return true;
}

export function findMatchingUserAccount(
  user?: UserProfile | null,
  usersList?: UserAccount[]
): UserAccount | undefined {
  if (!user || !usersList || usersList.length === 0) return undefined;
  const uUid = (user.uid || '').trim();
  const uEmail = (user.email || '').trim().toLowerCase();
  const uName = (user.username || '').trim().toLowerCase();
  return usersList.find((u) => {
    if (uUid && (u.uid === uUid || u.id === uUid)) return true;
    if (uEmail && u.email && u.email.trim().toLowerCase() === uEmail) return true;
    if (uEmail && u.username && u.username.trim().toLowerCase() === uEmail) return true;
    if (uName && u.username && u.username.trim().toLowerCase() === uName) return true;
    return false;
  });
}

export function getRoleLabel(role: UserProfile['role'], isSuperAdmin?: boolean): string {
  if (isSuperAdmin) return 'Super Admin';
  switch (role) {
    case 'admin':
      return 'Admin (BTC)';
    case 'referee':
      return 'Trọng tài';
    case 'secretary':
      return 'Thư ký';
    case 'athlete':
      return 'Đội trưởng / VĐV';
    case 'member':
      return 'Thành viên';
    default:
      return 'Khách xem';
  }
}

export function canUserSyncFirestore(
  user?: UserProfile | null,
  usersList?: UserAccount[]
): boolean {
  if (!user || user.role === 'viewer') return false;
  if (isSuperAdminUser(user)) return true;
  const matched = findMatchingUserAccount(user, usersList);
  if (matched) {
    return Boolean(matched.canSyncFirestore || isSuperAdminUser(matched));
  }
  return Boolean(user.canSyncFirestore);
}

export function canUserEditSchedule(
  user?: UserProfile | null,
  usersList?: UserAccount[]
): boolean {
  if (!user || user.role === 'viewer') return false;
  if (isSuperAdminUser(user)) return true;
  const matched = findMatchingUserAccount(user, usersList);
  const effRole = matched?.role || user.role;
  if (effRole === 'admin') return true;
  if (matched) return Boolean(matched.canEditSchedule);
  return Boolean(user.canEditSchedule);
}

export function canUserEditAnyScore(
  user?: UserProfile | null,
  usersList?: UserAccount[]
): boolean {
  if (!user || user.role === 'viewer') return false;
  if (isSuperAdminUser(user)) return true;
  const matched = findMatchingUserAccount(user, usersList);
  const effRole = matched?.role || user.role;
  if (effRole === 'admin') return true;
  if (matched) return Boolean(matched.canEditScores);
  return Boolean(user.canEditScores);
}

export function isUserAssignedToMatch(
  user?: UserProfile | null,
  match?: {
    refereeName?: string;
    refereeEmail?: string;
    refereeUserId?: string;
    secretaryName?: string;
    secretaryEmail?: string;
    secretaryUserId?: string;
  } | null,
  usersList?: UserAccount[]
): boolean {
  if (!user || !match) return false;
  const matched = findMatchingUserAccount(user, usersList);
  const userIds = new Set(
    [user.uid, matched?.uid, matched?.id]
      .filter((v): v is string => Boolean(v && v.trim()))
      .map((v) => v.trim())
  );
  const userEmails = new Set(
    [user.email, matched?.email, matched?.username, user.username]
      .filter((v): v is string => Boolean(v && v.trim() && v.includes('@')))
      .map((v) => v.trim().toLowerCase())
  );
  const userNames = new Set(
    [user.displayName, matched?.displayName, user.username, matched?.username]
      .filter((v): v is string => Boolean(v && v.trim()))
      .map((v) => v.trim().toLowerCase())
  );

  // Explicit ID / Email assignment check
  if (match.refereeUserId && userIds.has(match.refereeUserId.trim())) return true;
  if (match.secretaryUserId && userIds.has(match.secretaryUserId.trim())) return true;
  if (match.refereeEmail && userEmails.has(match.refereeEmail.trim().toLowerCase())) return true;
  if (match.secretaryEmail && userEmails.has(match.secretaryEmail.trim().toLowerCase())) return true;

  // Name fallback check ONLY if no explicit email/userId was set for that slot
  const refName = (match.refereeName || '').trim().toLowerCase();
  if (!match.refereeUserId && !match.refereeEmail && refName && userNames.has(refName)) {
    return true;
  }
  const secName = (match.secretaryName || '').trim().toLowerCase();
  if (!match.secretaryUserId && !match.secretaryEmail && secName && userNames.has(secName)) {
    return true;
  }

  return false;
}

export function canUserScoreMatch(
  user?: UserProfile | null,
  match?: {
    refereeName?: string;
    refereeEmail?: string;
    refereeUserId?: string;
    secretaryName?: string;
    secretaryEmail?: string;
    secretaryUserId?: string;
  } | null,
  usersList?: UserAccount[]
): boolean {
  if (!user || !match || user.role === 'viewer') return false;
  if (canUserEditAnyScore(user, usersList)) return true;
  const matched = findMatchingUserAccount(user, usersList);
  const effRole = matched?.role || user.role;
  if (effRole === 'referee' || effRole === 'secretary') {
    return isUserAssignedToMatch(user, match, usersList);
  }
  return false;
}

export function canUserPrintSchedule(user?: UserProfile | null): boolean {
  if (!user) return true;
  return (
    user.role === 'member' ||
    user.role === 'admin' ||
    user.role === 'referee' ||
    user.role === 'secretary' ||
    user.role === 'athlete' ||
    user.role === 'viewer'
  );
}

export const DEFAULT_GUEST_USER: UserProfile = {
  role: 'viewer',
  username: '',
  displayName: 'Khách xem',
  title: 'Chưa đăng nhập',
  isSuperAdmin: false,
  canSyncFirestore: false,
  canEditSchedule: false,
  canEditScores: false,
};

export const DEFAULT_VENUES: VenueConfig[] = [
  {
    id: 'main',
    name: 'Điểm chính',
    code: 'ĐC',
    description: 'Cơ sở chính (Các bảng đấu có ký tự đầu K10, K11, K12 thi đấu)',
    isDefault: true,
  },
  {
    id: 'branch',
    name: 'Phân hiệu',
    code: 'PH',
    description: 'Cơ sở phân hiệu (Khối 10, Khối 11, Khối 12 thi đấu)',
    isDefault: false,
  },
];

export const DEFAULT_CONFIG: TournamentConfig = {
  year: CURRENT_YEAR,
  schoolName: 'THPT HUỲNH TẤN PHÁT',
  deptName: 'TỔ VẬT LÝ - GDTC',
  tournamentName: `GIẢI THỂ THAO HỌC SINH NĂM ${CURRENT_YEAR}`,
  organizer: 'admin',
  referee: 'Thầy Bồ Công Lâm (Trọng tài chính)',
  secretary: 'Cô Trần Thị Thu Hồng (Thư ký bàn)',
  activeTournamentId: DEFAULT_TOURNAMENT_ID,
  activeSportId: 'volleyball',
  activeCategoryId: 'ALL',
  customGroups: ['Khối 10', 'Khối 11', 'Khối 12'],
  venues: DEFAULT_VENUES,
  rankingCriteria: DEFAULT_RANKING_CRITERIA,
  setPointRules: DEFAULT_SET_POINT_RULES,
  themeColor: 'blue',
  e2eeEnabled: true,
  e2eePassphraseHash: `default_hash_sport${CURRENT_YEAR}`,
};

export const DEFAULT_TOURNAMENTS: Tournament[] = [
  {
    id: DEFAULT_TOURNAMENT_ID,
    name: DEFAULT_CONFIG.tournamentName,
    year: CURRENT_YEAR,
    schoolName: DEFAULT_CONFIG.schoolName,
    deptName: DEFAULT_CONFIG.deptName,
    organizer: DEFAULT_CONFIG.organizer,
    referee: DEFAULT_CONFIG.referee,
    secretary: DEFAULT_CONFIG.secretary,
    customGroups: DEFAULT_CONFIG.customGroups,
    activeSportId: DEFAULT_CONFIG.activeSportId,
    adminUsernames: ['tdtt.htp@gmail.com', 'admin'],
    status: 'ongoing',
    createdBy: 'tdtt.htp@gmail.com',
    createdAt: `${CURRENT_YEAR}-10-01`,
  },
];

export const INITIAL_USER_ACCOUNTS: UserAccount[] = [
  {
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
    createdAt: `${CURRENT_YEAR}-10-01`,
  },
  {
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
    createdAt: `${CURRENT_YEAR}-10-01`,
  },
  {
    id: 'U_REF_BADMINTON',
    username: 'tt_caulong',
    password: '123456',
    displayName: 'Thầy Nguyễn Văn Nam',
    role: 'referee',
    title: 'Trọng tài Cầu Lông (Đơn & Đôi nam)',
    isSuperAdmin: false,
    canSyncFirestore: false,
    assignedSports: ['badminton'],
    assignedCategories: ['Đơn nam', 'Đôi nam'],
    createdAt: `${CURRENT_YEAR}-10-05`,
  },
  {
    id: 'U_SEC_VOLLEYBALL',
    username: 'tk_bongchuyen',
    password: '123456',
    displayName: 'Cô Trần Thị Thu Hồng',
    role: 'secretary',
    title: 'Thư ký Bóng Chuyền',
    isSuperAdmin: false,
    canSyncFirestore: false,
    assignedSports: ['volleyball'],
    assignedCategories: ['Nam', 'Nữ'],
    createdAt: `${CURRENT_YEAR}-10-05`,
  },
];

export interface SuggestedTeamTemplate {
  name: string;
  group: string;
  gender: 'male' | 'female' | 'mixed';
  coachName?: string;
  color?: string;
}

/**
 * Gợi ý danh sách lớp / đội mẫu phổ biến (KHÔNG tự động nạp làm đội mặc định khi tạo giải mới)
 */
export const SUGGESTED_SCHOOL_TEAMS: SuggestedTeamTemplate[] = [
  // Khối 10 - Điểm chính / Phân hiệu
  { name: '10A1', group: 'Khối 10', gender: 'male', color: '#0284c7' },
  { name: '10A2', group: 'Khối 10', gender: 'male', color: '#0284c7' },
  { name: '10A3', group: 'Khối 10', gender: 'male', color: '#0284c7' },
  { name: '10A4', group: 'Khối 10', gender: 'male', color: '#0284c7' },
  { name: '10A5', group: 'Khối 10', gender: 'male', color: '#0284c7' },
  { name: '10A6', group: 'Khối 10', gender: 'male', color: '#0284c7' },
  { name: '10A7', group: 'Khối 10', gender: 'male', color: '#0284c7' },
  { name: '10A8', group: 'Khối 10', gender: 'male', color: '#0284c7' },
  // Khối 11
  { name: '11B1', group: 'Khối 11', gender: 'male', color: '#16a34a' },
  { name: '11B2', group: 'Khối 11', gender: 'male', color: '#16a34a' },
  { name: '11B3', group: 'Khối 11', gender: 'male', color: '#16a34a' },
  { name: '11B4', group: 'Khối 11', gender: 'male', color: '#16a34a' },
  { name: '11B5', group: 'Khối 11', gender: 'male', color: '#16a34a' },
  { name: '11B6', group: 'Khối 11', gender: 'male', color: '#16a34a' },
  { name: '11B7', group: 'Khối 11', gender: 'male', color: '#16a34a' },
  { name: '11B8', group: 'Khối 11', gender: 'male', color: '#16a34a' },
  // Khối 12
  { name: '12C1', group: 'Khối 12', gender: 'male', color: '#ea580c' },
  { name: '12C2', group: 'Khối 12', gender: 'male', color: '#ea580c' },
  { name: '12C3', group: 'Khối 12', gender: 'male', color: '#ea580c' },
  { name: '12C4', group: 'Khối 12', gender: 'male', color: '#ea580c' },
  { name: '12C5', group: 'Khối 12', gender: 'male', color: '#ea580c' },
  { name: '12C6', group: 'Khối 12', gender: 'male', color: '#ea580c' },
  { name: '12C7', group: 'Khối 12', gender: 'male', color: '#ea580c' },
  { name: '12C8', group: 'Khối 12', gender: 'male', color: '#ea580c' },
  // Liên quân lớp thường gặp (Gợi ý từ giải cũ)
  { name: '10A1,4', group: 'K10_ĐC Nam', gender: 'male', color: '#0284c7' },
  { name: '10A2,3', group: 'K10_ĐC Nam', gender: 'male', color: '#0284c7' },
  { name: '10A5,6', group: 'K10_ĐC Nam', gender: 'male', color: '#0284c7' },
  { name: '10A7,8', group: 'K10_ĐC Nam', gender: 'male', color: '#0284c7' },
  { name: '11B1,2', group: 'K11_ĐC Nam', gender: 'male', color: '#16a34a' },
  { name: '11B3,4', group: 'K11_ĐC Nam', gender: 'male', color: '#16a34a' },
  { name: '12C1,3,7', group: 'K12_ĐC Nam', gender: 'male', color: '#ea580c' },
  { name: '12C2,5', group: 'K12_ĐC Nam', gender: 'male', color: '#ea580c' },
];

export const INITIAL_TEAMS: Team[] = [];

export const INITIAL_ATHLETES: Athlete[] = [];

export const INITIAL_MATCHES: Match[] = [];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'N_INIT_1',
    timestamp: '08:00',
    title: 'Hệ Thống Sẵn Sàng Tiếp Nhận Dữ Liệu',
    message: 'Hệ thống đã sẵn sàng. Ban tổ chức vui lòng nhập danh sách đội và vận động viên để bắt đầu xếp lịch thi đấu.',
    type: 'system',
    read: false,
  },
];

const LOCAL_STORAGE_KEY = 'SPORTS_TOURNAMENT_APP_V4_REAL_DATA';

// IDs of any former mock data to purge permanently
const LEGACY_MOCK_TEAM_IDS = new Set(['T_10A1', 'T_10A2', 'T_10A3', 'T_11A1', 'T_11A2', 'T_12A1']);
const LEGACY_MOCK_ATHLETE_IDS = new Set(['A_101', 'A_102', 'A_103', 'A_104', 'A_105']);
const LEGACY_MOCK_MATCH_IDS = new Set(['M_101', 'M_102', 'M_103', 'M_104']);
const LEGACY_MOCK_USER_IDS = new Set(['U_REF_1', 'U_SEC_1', 'U_CAPT_1']);

export function ensureTournamentsList(
  rawTournaments: Tournament[] | undefined | null,
  config: TournamentConfig
): Tournament[] {
  if (Array.isArray(rawTournaments) && rawTournaments.length > 0) {
    return rawTournaments;
  }
  const id =
    config.activeTournamentId && config.activeTournamentId !== 'ALL'
      ? config.activeTournamentId
      : DEFAULT_TOURNAMENT_ID;
  return [
    {
      id,
      name: config.tournamentName || DEFAULT_CONFIG.tournamentName,
      year: config.year || CURRENT_YEAR,
      schoolName: config.schoolName,
      deptName: config.deptName,
      organizer: config.organizer,
      referee: config.referee,
      secretary: config.secretary,
      customGroups: config.customGroups,
      activeSportId: config.activeSportId,
      adminUsernames: ['tdtt.htp@gmail.com', 'admin'],
      status: 'ongoing',
    },
  ];
}

export function loadTournamentState() {
  if (typeof window === 'undefined') {
    return {
      config: DEFAULT_CONFIG,
      tournaments: DEFAULT_TOURNAMENTS,
      sports: INITIAL_SPORTS,
      teams: INITIAL_TEAMS,
      athletes: INITIAL_ATHLETES,
      matches: INITIAL_MATCHES,
      users: INITIAL_USER_ACCOUNTS,
      notifications: INITIAL_NOTIFICATIONS,
    };
  }

  try {
    // Also remove old version keys if they existed with mock data
    try {
      localStorage.removeItem('SPORTS_TOURNAMENT_APP_V1');
      localStorage.removeItem('SPORTS_TOURNAMENT_APP_V2');
      localStorage.removeItem('SPORTS_TOURNAMENT_APP_V3');
    } catch {
      // ignore
    }

    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const rawTeams: Team[] = Array.isArray(parsed.teams) ? parsed.teams : [];
      const cleanTeams = rawTeams.filter((t) => !LEGACY_MOCK_TEAM_IDS.has(t.id));

      const rawAthletes: Athlete[] = Array.isArray(parsed.athletes) ? parsed.athletes : [];
      const cleanAthletes = rawAthletes.filter((a) => !LEGACY_MOCK_ATHLETE_IDS.has(a.id));

      const rawMatches: Match[] = Array.isArray(parsed.matches) ? parsed.matches : [];
      const cleanMatches = rawMatches.filter((m) => !LEGACY_MOCK_MATCH_IDS.has(m.id));

      const rawUsers: UserAccount[] = Array.isArray(parsed.users) ? parsed.users : [];
      const cleanUsers = rawUsers
        .filter((u) => !LEGACY_MOCK_USER_IDS.has(u.id))
        .map((u: UserAccount) => {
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
      const finalUsers =
        cleanUsers.length > 0
          ? hasSuperAdmin
            ? cleanUsers
            : [INITIAL_USER_ACCOUNTS[0], ...cleanUsers]
          : INITIAL_USER_ACCOUNTS;

      const mergedConfig: TournamentConfig = {
        ...DEFAULT_CONFIG,
        ...(parsed.config || {}),
        rankingCriteria: Array.isArray(parsed.config?.rankingCriteria)
          ? parsed.config.rankingCriteria
          : DEFAULT_RANKING_CRITERIA,
      };

      const tournaments = ensureTournamentsList(parsed.tournaments, mergedConfig);
      if (!mergedConfig.activeTournamentId) {
        mergedConfig.activeTournamentId = tournaments[0]?.id || DEFAULT_TOURNAMENT_ID;
      }

      return {
        config: mergedConfig,
        tournaments,
        sports: mergeDefaultSports(parsed.sports),
        teams: cleanTeams,
        athletes: cleanAthletes,
        matches: cleanMatches,
        users: finalUsers,
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : INITIAL_NOTIFICATIONS,
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      };
    }
  } catch (e) {
    console.error('Error loading stored data:', e);
  }

  return {
    config: DEFAULT_CONFIG,
    tournaments: DEFAULT_TOURNAMENTS,
    sports: INITIAL_SPORTS,
    teams: INITIAL_TEAMS,
    athletes: INITIAL_ATHLETES,
    matches: INITIAL_MATCHES,
    users: INITIAL_USER_ACCOUNTS,
    notifications: INITIAL_NOTIFICATIONS,
    auditLogs: [],
  };
}

export function saveTournamentState(state: {
  config: TournamentConfig;
  tournaments?: Tournament[];
  sports: Sport[];
  teams: Team[];
  athletes: Athlete[];
  matches: Match[];
  users: UserAccount[];
  notifications: NotificationItem[];
  auditLogs?: AuditLog[];
}) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error('Error saving tournament state:', e);
  }
}
