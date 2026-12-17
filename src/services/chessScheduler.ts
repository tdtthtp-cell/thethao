import { Athlete, Match, Sport, Team } from '../types';
import { getMindSportSideLabels } from './initialData';
import { getVenueForGroup } from './venueService';

export interface ChessParticipantStats {
  team: Team;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  points: number;
  buchholz: number;
  opponents: Set<string>;
  homeCount: number; // Số ván cầm quân Đỏ / Trắng (Đi Tiên)
  awayCount: number; // Số ván cầm quân Đen (Đi Hậu)
  lastColor: 'home' | 'away' | null;
  consecutiveColorCount: number;
  hadBye: boolean;
}

export interface SwissRoundDetection {
  existingRounds: number[];
  nextRoundNumber: number;
  unfinishedInLatestRound: number;
  latestRoundNumber: number;
  totalExistingMatches: number;
}

export const BYE_OPPONENT_ID = '__BYE_OPPONENT__';

export function createByeOpponentTeam(groupName: string, sportId: string): Team {
  return {
    id: BYE_OPPONENT_ID,
    name: 'MIỄN ĐẤU (BYE)',
    group: groupName,
    sportId,
    color: '#94a3b8',
  };
}

export function isByeTeam(team?: Team | null): boolean {
  if (!team) return false;
  return team.id === BYE_OPPONENT_ID || team.name.trim().toUpperCase().startsWith('MIỄN ĐẤU');
}

/**
 * Convert Athlete profiles to virtual Team entries for individual chess/xiangqi tournaments
 */
export function athletesToChessParticipants(
  athletes: Athlete[],
  sportId: string,
  categoryId: string,
  categoryName?: string
): Team[] {
  return athletes
    .filter((a) => {
      if (a.sportId && a.sportId !== sportId) return false;
      if (categoryId && categoryId !== 'ALL') {
        if (a.categoryId && a.categoryId !== categoryId) {
          if (categoryName && a.categoryId.toLowerCase() !== categoryName.toLowerCase()) {
            return false;
          }
          if (!categoryName) return false;
        }
      }
      return true;
    })
    .map((a) => {
      const cleanUnit = a.teamName?.trim();
      const showUnit =
        cleanUnit &&
        cleanUnit.toLowerCase() !== 'cá nhân (tự do)' &&
        cleanUnit.toLowerCase() !== 'cá nhân' &&
        cleanUnit.toLowerCase() !== 'tự do';
      return {
        id: `ATH_${a.id}`,
        tournamentId: a.tournamentId,
        tournamentName: a.tournamentName,
        sportId: a.sportId || sportId,
        categoryId: a.categoryId || (categoryId !== 'ALL' ? categoryId : undefined),
        categoryName: categoryName || a.categoryName || undefined,
        name: showUnit ? `${a.name} (${cleanUnit})` : a.name,
        group: a.group || 'Chung',
        color: '#0284c7',
      };
    });
}

function addMinutesToTime(baseDate: string, startTime: string, offsetMinutes: number): { date: string; time: string } {
  const parts = (startTime || '08:00').split(':');
  const baseHour = parseInt(parts[0], 10) || 8;
  const baseMin = parseInt(parts[1], 10) || 0;
  const totalMins = baseHour * 60 + baseMin + offsetMinutes;

  const extraDays = Math.floor(totalMins / (24 * 60));
  const remMins = ((totalMins % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(remMins / 60);
  const m = remMins % 60;

  let finalDate = baseDate || new Date().toISOString().slice(0, 10);
  if (extraDays > 0 && finalDate) {
    const dt = new Date(finalDate + 'T00:00:00');
    if (!isNaN(dt.getTime())) {
      dt.setDate(dt.getDate() + extraDays);
      finalDate = dt.toISOString().slice(0, 10);
    }
  }

  return {
    date: finalDate,
    time: `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`,
  };
}

function resolveParticipantKey(team?: Team | null): string {
  if (!team) return '';
  return team.id || team.name.trim().toLowerCase();
}

function matchBelongsToScope(
  m: Match,
  sportId: string,
  categoryId: string,
  groupFilter: string
): boolean {
  if (m.sportId && m.sportId !== sportId) return false;
  if (categoryId && categoryId !== 'ALL') {
    if (m.categoryId && m.categoryId !== categoryId) return false;
  }
  if (groupFilter && groupFilter !== 'ALL') {
    const normFilter = groupFilter.trim().toLowerCase();
    const mGroup = (m.groupName || '').trim().toLowerCase();
    const mStage = (m.stage || '').trim().toLowerCase();
    if (mGroup) {
      if (mGroup !== normFilter) return false;
    } else if (!mStage.startsWith(normFilter)) {
      return false;
    }
  }
  return true;
}

export function extractRoundNumber(m: Match): number {
  if (typeof m.roundNumber === 'number' && m.roundNumber > 0) return m.roundNumber;
  const match = (m.stage || '').match(/Ván\s*(\d+)/i);
  if (match && match[1]) return parseInt(match[1], 10) || 1;
  return 0;
}

/**
 * Inspect existing matches to suggest the next Swiss round number
 */
export function detectNextSwissRoundInfo(
  existingMatches: Match[],
  sportId: string,
  categoryId: string,
  groupFilter: string
): SwissRoundDetection {
  const scoped = existingMatches.filter((m) =>
    matchBelongsToScope(m, sportId, categoryId, groupFilter)
  );
  const roundSet = new Set<number>();
  scoped.forEach((m) => {
    const r = extractRoundNumber(m);
    if (r > 0) roundSet.add(r);
  });

  const existingRounds = Array.from(roundSet).sort((a, b) => a - b);
  const latestRoundNumber = existingRounds.length > 0 ? existingRounds[existingRounds.length - 1] : 0;
  const nextRoundNumber = latestRoundNumber + 1;
  const unfinishedInLatestRound =
    latestRoundNumber > 0
      ? scoped.filter(
          (m) => extractRoundNumber(m) === latestRoundNumber && m.status !== 'FINISHED' && !m.isBye
        ).length
      : 0;

  return {
    existingRounds,
    nextRoundNumber,
    unfinishedInLatestRound,
    latestRoundNumber,
    totalExistingMatches: scoped.length,
  };
}

/**
 * Compute points, Buchholz, color balance, and previous opponents from existing matches
 */
export function computeChessStats(
  participants: Team[],
  existingMatches: Match[],
  sportId: string,
  categoryId: string,
  groupFilter: string,
  ptsWin: number = 1,
  ptsDraw: number = 0.5,
  ptsLoss: number = 0,
  upToRoundExclusive?: number
): ChessParticipantStats[] {
  const statsMap = new Map<string, ChessParticipantStats>();
  const nameToKey = new Map<string, string>();

  participants.forEach((t) => {
    const key = resolveParticipantKey(t);
    if (!key || statsMap.has(key)) return;
    statsMap.set(key, {
      team: t,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      points: 0,
      buchholz: 0,
      opponents: new Set<string>(),
      homeCount: 0,
      awayCount: 0,
      lastColor: null,
      consecutiveColorCount: 0,
      hadBye: false,
    });
    nameToKey.set(t.name.trim().toLowerCase(), key);
  });

  const resolveKey = (team?: Team | null): string | null => {
    if (!team || isByeTeam(team)) return null;
    const direct = resolveParticipantKey(team);
    if (statsMap.has(direct)) return direct;
    const byName = nameToKey.get((team.name || '').trim().toLowerCase());
    return byName || null;
  };

  const scopedMatches = existingMatches
    .filter((m) => {
      if (!matchBelongsToScope(m, sportId, categoryId, groupFilter)) return false;
      if (upToRoundExclusive !== undefined) {
        const r = extractRoundNumber(m);
        if (r > 0 && r >= upToRoundExclusive) return false;
      }
      return true;
    })
    .sort((a, b) => extractRoundNumber(a) - extractRoundNumber(b));

  const recordColor = (st: ChessParticipantStats, color: 'home' | 'away') => {
    if (color === 'home') st.homeCount += 1;
    else st.awayCount += 1;

    if (st.lastColor === color) {
      st.consecutiveColorCount += 1;
    } else {
      st.lastColor = color;
      st.consecutiveColorCount = 1;
    }
  };

  scopedMatches.forEach((m) => {
    const hKey = resolveKey(m.home);
    const aKey = resolveKey(m.away);
    const hStat = hKey ? statsMap.get(hKey) : undefined;
    const aStat = aKey ? statsMap.get(aKey) : undefined;

    // Handle Bye
    if (m.isBye || isByeTeam(m.away)) {
      if (hStat) {
        hStat.played += 1;
        hStat.won += 1;
        hStat.points += ptsWin;
        hStat.hadBye = true;
      }
      return;
    }

    if (hStat && aStat && hKey && aKey) {
      hStat.opponents.add(aKey);
      aStat.opponents.add(hKey);
      recordColor(hStat, 'home');
      recordColor(aStat, 'away');
    }

    const s1 = m.scores?.set1 || { home: 0, away: 0 };
    const hasResult = m.status === 'FINISHED' || s1.home > 0 || s1.away > 0;
    if (!hasResult) return;

    if (hStat && aStat) {
      hStat.played += 1;
      aStat.played += 1;

      if (s1.home > s1.away) {
        hStat.won += 1;
        hStat.points += ptsWin;
        aStat.lost += 1;
        aStat.points += ptsLoss;
      } else if (s1.away > s1.home) {
        aStat.won += 1;
        aStat.points += ptsWin;
        hStat.lost += 1;
        hStat.points += ptsLoss;
      } else {
        hStat.drawn += 1;
        aStat.drawn += 1;
        hStat.points += ptsDraw;
        aStat.points += ptsDraw;
      }
    }
  });

  // Compute Buchholz (sum of all real opponents' current points)
  statsMap.forEach((st) => {
    let bh = 0;
    st.opponents.forEach((oppKey) => {
      const opp = statsMap.get(oppKey);
      if (opp) bh += opp.points;
    });
    st.buchholz = Math.round(bh * 100) / 100;
  });

  return Array.from(statsMap.values());
}

/**
 * Choose which participant should take Red/White (home) vs Black (away)
 * to keep colors balanced across Swiss rounds.
 */
function pickColorOrder(
  a: ChessParticipantStats,
  b: ChessParticipantStats,
  boardIndex: number
): { home: ChessParticipantStats; away: ChessParticipantStats } {
  const diffA = a.homeCount - a.awayCount;
  const diffB = b.homeCount - b.awayCount;

  // Strongly avoid 3 same colors in a row
  if (a.consecutiveColorCount >= 2 && a.lastColor === 'home' && b.lastColor !== 'home') {
    return { home: b, away: a };
  }
  if (a.consecutiveColorCount >= 2 && a.lastColor === 'away' && b.lastColor !== 'away') {
    return { home: a, away: b };
  }
  if (b.consecutiveColorCount >= 2 && b.lastColor === 'home' && a.lastColor !== 'home') {
    return { home: a, away: b };
  }
  if (b.consecutiveColorCount >= 2 && b.lastColor === 'away' && a.lastColor !== 'away') {
    return { home: b, away: a };
  }

  // Balance cumulative color counts
  if (diffA !== diffB) {
    return diffA < diffB ? { home: a, away: b } : { home: b, away: a };
  }

  // Alternate from previous round
  if (a.lastColor && b.lastColor && a.lastColor !== b.lastColor) {
    return a.lastColor === 'away' ? { home: a, away: b } : { home: b, away: a };
  }

  // Alternate by board index
  return boardIndex % 2 === 0 ? { home: a, away: b } : { home: b, away: a };
}

/**
 * Backtracking Swiss matcher guaranteeing no repeat opponent when possible,
 * minimizing point differential across boards.
 */
function pairSwissList(
  ordered: ChessParticipantStats[],
  allowRematch: boolean
): Array<[ChessParticipantStats, ChessParticipantStats]> | null {
  if (ordered.length === 0) return [];
  if (ordered.length % 2 !== 0) return null;

  const first = ordered[0];
  const rest = ordered.slice(1);
  const firstKey = resolveParticipantKey(first.team);

  // Rank candidates for `first`: prefer non-rematches, then closest points, then complementary color
  const candidates = rest
    .map((cand, idx) => {
      const candKey = resolveParticipantKey(cand.team);
      const isRematch = first.opponents.has(candKey) || cand.opponents.has(firstKey);
      const ptsDiff = Math.abs(first.points - cand.points);
      const sameLastColorPenalty =
        first.lastColor && cand.lastColor && first.lastColor === cand.lastColor ? 0.5 : 0;
      const rematchPenalty = isRematch ? 1000 : 0;
      return {
        cand,
        idx,
        isRematch,
        cost: rematchPenalty + ptsDiff * 10 + sameLastColorPenalty + idx * 0.01,
      };
    })
    .filter((c) => allowRematch || !c.isRematch)
    .sort((a, b) => a.cost - b.cost);

  for (const item of candidates) {
    const remaining = rest.filter((_, idx) => idx !== item.idx);
    const subPairs = pairSwissList(remaining, allowRematch);
    if (subPairs !== null) {
      return [[first, item.cand], ...subPairs];
    }
  }

  return null;
}

function buildPitchLabel(
  boardNum: number,
  venueMode: 'auto' | 'main' | 'branch' | 'custom',
  groupName: string,
  customVenueLabel?: string
): string {
  if (venueMode === 'custom' && customVenueLabel?.trim()) {
    return `${customVenueLabel.trim()} - Bàn ${boardNum}`;
  }
  if (venueMode === 'main') return `Bàn ${boardNum} (Điểm chính)`;
  if (venueMode === 'branch') return `Bàn ${boardNum} (Phân hiệu)`;
  const detected = getVenueForGroup(groupName);
  const venueSuffix = detected === 'branch' ? 'Phân hiệu' : 'Điểm chính';
  return `Bàn ${boardNum} (${venueSuffix})`;
}

export interface GenerateSwissRoundOptions {
  participants: Team[];
  existingMatches: Match[];
  roundNumber: number;
  sportId: string;
  sport?: Sport | null;
  categoryId?: string;
  categoryName?: string;
  groupLabel: string; // e.g. 'Khối 10' or 'Chung'
  date: string;
  startTime: string;
  durationMinutes: number;
  venueMode: 'auto' | 'main' | 'branch' | 'custom';
  customVenueLabel?: string;
  seedingMethod: 'split' | 'random' | 'standings';
  refereeName: string;
  secretaryName: string;
  existingMatchCount: number;
  ptsWin?: number;
  ptsDraw?: number;
  ptsLoss?: number;
}

export function generateSwissRoundMatches(options: GenerateSwissRoundOptions): {
  matches: Match[];
  byeTeam?: Team;
  warnings: string[];
} {
  const {
    participants,
    existingMatches,
    roundNumber,
    sportId,
    sport,
    categoryId,
    categoryName,
    groupLabel,
    date,
    startTime,
    durationMinutes,
    venueMode,
    customVenueLabel,
    seedingMethod,
    refereeName,
    secretaryName,
    existingMatchCount,
    ptsWin = 1,
    ptsDraw = 0.5,
    ptsLoss = 0,
  } = options;

  const warnings: string[] = [];
  if (participants.length < 2) {
    return { matches: [], warnings: ['Cần tối thiểu 2 kỳ thủ/đội để xếp cặp Hệ Thụy Sĩ.'] };
  }

  const canonicalGroup =
    groupLabel && groupLabel !== 'ALL' ? groupLabel.trim() : 'Bảng Tổng Sắp (Hệ Thụy Sĩ)';
  const stageLabel =
    groupLabel && groupLabel !== 'ALL' ? `${groupLabel.trim()} - Ván ${roundNumber}` : `Ván ${roundNumber}`;

  const sideLabels = getMindSportSideLabels(sportId, sport);

  const statsList = computeChessStats(
    participants,
    existingMatches,
    sportId,
    categoryId || 'ALL',
    groupLabel,
    ptsWin,
    ptsDraw,
    ptsLoss,
    roundNumber
  );

  // Order participants
  let workingList = [...statsList];
  if (roundNumber === 1) {
    if (seedingMethod === 'random') {
      for (let i = workingList.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [workingList[i], workingList[j]] = [workingList[j], workingList[i]];
      }
    }
  } else {
    workingList.sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.buchholz !== a.buchholz) return b.buchholz - a.buchholz;
      if (b.won !== a.won) return b.won - a.won;
      return a.team.name.localeCompare(b.team.name, 'vi');
    });
  }

  // Handle odd count -> assign Bye to lowest-ranked eligible player
  let byeStat: ChessParticipantStats | undefined;
  if (workingList.length % 2 === 1) {
    let byeIdx = -1;
    for (let i = workingList.length - 1; i >= 0; i--) {
      if (!workingList[i].hadBye) {
        byeIdx = i;
        break;
      }
    }
    if (byeIdx === -1) {
      byeIdx = workingList.length - 1;
      warnings.push('Tất cả kỳ thủ đã từng được miễn đấu, hệ thống chọn kỳ thủ xếp cuối cho Bye lượt này.');
    }
    byeStat = workingList.splice(byeIdx, 1)[0];
  }

  // Build pairs
  let rawPairs: Array<[ChessParticipantStats, ChessParticipantStats]> = [];
  if (roundNumber === 1 && seedingMethod === 'split') {
    const half = workingList.length / 2;
    for (let i = 0; i < half; i++) {
      rawPairs.push([workingList[i], workingList[i + half]]);
    }
  } else if (roundNumber === 1) {
    for (let i = 0; i < workingList.length; i += 2) {
      rawPairs.push([workingList[i], workingList[i + 1]]);
    }
  } else {
    const noRematchPairs = pairSwissList(workingList, false);
    if (noRematchPairs) {
      rawPairs = noRematchPairs;
    } else {
      const fallbackPairs = pairSwissList(workingList, true);
      rawPairs = fallbackPairs || [];
      warnings.push(
        'Số kỳ thủ ít hơn số ván nên có cặp phải tái đấu theo quy tắc Thụy Sĩ mở rộng.'
      );
    }
  }

  // Order boards by highest combined points
  const orderedPairs = [...rawPairs].sort((pA, pB) => {
    const sumA = pA[0].points + pA[1].points;
    const sumB = pB[0].points + pB[1].points;
    return sumB - sumA;
  });

  const roundTiming = addMinutesToTime(date, startTime, 0);
  const generated: Match[] = [];
  let seq = existingMatchCount + 1;
  const stamp = Date.now();

  orderedPairs.forEach((pair, idx) => {
    const boardNumber = idx + 1;
    const { home, away } = pickColorOrder(pair[0], pair[1], idx);

    generated.push({
      id: `M_SWISS_${stamp}_${roundNumber}_${boardNumber}`,
      sportId,
      categoryId: categoryId && categoryId !== 'ALL' ? categoryId : undefined,
      categoryName: categoryName && categoryId !== 'ALL' ? categoryName : undefined,
      code: `V${roundNumber}-B${boardNumber}`,
      stage: stageLabel,
      groupName: canonicalGroup,
      roundNumber,
      boardNumber,
      schedulingFormat: 'swiss',
      pitch: buildPitchLabel(boardNumber, venueMode, canonicalGroup, customVenueLabel),
      date: roundTiming.date,
      time: roundTiming.time,
      home: home.team,
      away: away.team,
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
      refereeName,
      secretaryName,
      notes: `Hệ Thụy Sĩ - Ván ${roundNumber} (${durationMinutes} phút/ván) · ${sideLabels.homeShort} vs ${sideLabels.awayShort}`,
    });
    seq++;
  });

  if (byeStat) {
    const byeBoard = orderedPairs.length + 1;
    generated.push({
      id: `M_SWISS_${stamp}_${roundNumber}_BYE`,
      sportId,
      categoryId: categoryId && categoryId !== 'ALL' ? categoryId : undefined,
      categoryName: categoryName && categoryId !== 'ALL' ? categoryName : undefined,
      code: `V${roundNumber}-BYE`,
      stage: stageLabel,
      groupName: canonicalGroup,
      roundNumber,
      boardNumber: byeBoard,
      schedulingFormat: 'swiss',
      isBye: true,
      pitch: 'Miễn đấu (Bye)',
      date: roundTiming.date,
      time: roundTiming.time,
      home: byeStat.team,
      away: createByeOpponentTeam(canonicalGroup, sportId),
      status: 'FINISHED',
      timer: { running: false, elapsedSeconds: 0, currentSet: 1 },
      scores: {
        set1: { home: ptsWin, away: 0 },
        set2: { home: 0, away: 0 },
        set3: { home: 0, away: 0 },
        set4: { home: 0, away: 0 },
        set5: { home: 0, away: 0 },
        pen: { home: 0, away: 0, played: false },
      },
      events: [],
      refereeName,
      secretaryName,
      notes: `Miễn đấu (Bye) Ván ${roundNumber}: ${byeStat.team.name} được +${ptsWin} điểm`,
    });
    void seq;
  }

  return {
    matches: generated,
    byeTeam: byeStat?.team,
    warnings,
  };
}

export interface GenerateChessRoundRobinOptions {
  participants: Team[];
  legs: 1 | 2;
  sportId: string;
  sport?: Sport | null;
  categoryId?: string;
  categoryName?: string;
  groupLabel: string;
  date: string;
  startTime: string;
  roundDurationMinutes: number;
  venueMode: 'auto' | 'main' | 'branch' | 'custom';
  customVenueLabel?: string;
  refereeName: string;
  secretaryName: string;
  shuffleFirst?: boolean;
}

/**
 * Standard Berger Circle Round-Robin pairing with alternating Red/White vs Black colors
 * and simultaneous start time for all boards in each round.
 */
export function generateChessRoundRobinMatches(options: GenerateChessRoundRobinOptions): {
  matches: Match[];
  totalRounds: number;
  restNotes: string[];
} {
  const {
    participants,
    legs,
    sportId,
    sport,
    categoryId,
    categoryName,
    groupLabel,
    date,
    startTime,
    roundDurationMinutes,
    venueMode,
    customVenueLabel,
    refereeName,
    secretaryName,
    shuffleFirst = false,
  } = options;

  if (participants.length < 2) {
    return { matches: [], totalRounds: 0, restNotes: [] };
  }

  const list: Array<Team | null> = [...participants];
  if (shuffleFirst) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
  }
  if (list.length % 2 === 1) {
    list.push(null); // Bye / Rest slot
  }

  const n = list.length;
  const singleLegRounds = n - 1;
  const canonicalGroup =
    groupLabel && groupLabel !== 'ALL' ? groupLabel.trim() : 'Vòng Tròn (Cờ)';
  const sideLabels = getMindSportSideLabels(sportId, sport);

  const generated: Match[] = [];
  const restNotes: string[] = [];
  const stamp = Date.now();

  const rotating = list.slice(1);
  const fixed = list[0];

  const baseRounds: Array<Array<{ home: Team; away: Team }>> = [];
  for (let r = 0; r < singleLegRounds; r++) {
    const currentCircle = [fixed, ...rotating];
    const roundPairs: Array<{ home: Team; away: Team }> = [];

    for (let i = 0; i < n / 2; i++) {
      const p1 = currentCircle[i];
      const p2 = currentCircle[n - 1 - i];

      if (!p1 || !p2) {
        const resting = p1 || p2;
        if (resting) {
          restNotes.push(`Ván ${r + 1}: ${resting.name} nghỉ`);
        }
        continue;
      }

      // Alternate colors cleanly: pivot alternates every round, others alternate by round+board parity
      const swapColors = i === 0 ? r % 2 === 1 : (r + i) % 2 === 1;
      roundPairs.push(swapColors ? { home: p2, away: p1 } : { home: p1, away: p2 });
    }

    baseRounds.push(roundPairs);

    // Rotate clockwise
    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  const allRounds =
    legs === 2
      ? [
          ...baseRounds,
          ...baseRounds.map((pairs) => pairs.map((p) => ({ home: p.away, away: p.home }))),
        ]
      : baseRounds;

  allRounds.forEach((pairs, rIdx) => {
    const roundNumber = rIdx + 1;
    const roundTiming = addMinutesToTime(date, startTime, rIdx * (roundDurationMinutes || 45));
    const stageLabel =
      groupLabel && groupLabel !== 'ALL'
        ? `${groupLabel.trim()} - Ván ${roundNumber}`
        : `Ván ${roundNumber}`;

    pairs.forEach((pair, bIdx) => {
      const boardNumber = bIdx + 1;
      generated.push({
        id: `M_CHESS_RR_${stamp}_${roundNumber}_${boardNumber}`,
        sportId,
        categoryId: categoryId && categoryId !== 'ALL' ? categoryId : undefined,
        categoryName: categoryName && categoryId !== 'ALL' ? categoryName : undefined,
        code: `V${roundNumber}-B${boardNumber}`,
        stage: stageLabel,
        groupName: canonicalGroup,
        roundNumber,
        boardNumber,
        schedulingFormat: 'round_robin',
        pitch: buildPitchLabel(boardNumber, venueMode, canonicalGroup, customVenueLabel),
        date: roundTiming.date,
        time: roundTiming.time,
        home: pair.home,
        away: pair.away,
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
        refereeName,
        secretaryName,
        notes: `Vòng tròn ${legs === 2 ? '2 lượt ' : ''}Ván ${roundNumber} · ${sideLabels.homeShort} vs ${sideLabels.awayShort}`,
      });
    });
  });

  return {
    matches: generated,
    totalRounds: allRounds.length,
    restNotes,
  };
}
