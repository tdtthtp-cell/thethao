import React, { useState, useMemo } from 'react';
import {
  Calendar,
  Wand2,
  Trophy,
  GitBranch,
  Clock,
  MapPin,
  CheckCircle2,
  AlertCircle,
  X,
  Shuffle,
  Users,
  ArrowRight,
  Plus,
  Trash2,
  Layers,
  Sparkles,
  Filter,
  Check,
  Crown,
  Shuffle as ShuffleIcon,
} from 'lucide-react';
import { Athlete, Match, StandingItem, Team, Tournament, TournamentConfig, Sport } from '../types';
import { getVenueForGroup, getVenueInfo, sortGroupsByVenue } from '../services/venueService';
import {
  DEFAULT_TOURNAMENT_ID,
  getEffectiveAthleteScope,
  getMindSportSideLabels,
  isIndividualCategory,
  isMindSport,
  matchesCategoryScope,
  matchesSportScope,
  matchesTournamentScope,
} from '../services/initialData';
import {
  athletesToChessParticipants,
  computeChessStats,
  detectNextSwissRoundInfo,
  generateChessRoundRobinMatches,
  generateSwissRoundMatches,
  isByeTeam,
} from '../services/chessScheduler';
import { ErrorBoundary } from './ErrorBoundary';

interface ScheduleGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  teams: Team[];
  athletes?: Athlete[];
  matches: Match[];
  tournaments?: Tournament[];
  config: TournamentConfig;
  sports?: Sport[];
  standingsByGroup?: Record<string, StandingItem[]>;
  onApplyMatches: (newMatches: Match[], appendMode: boolean, noticeMsg: string) => void;
}

const ScheduleGeneratorModalInner: React.FC<ScheduleGeneratorModalProps> = ({
  isOpen,
  onClose,
  teams = [],
  athletes = [],
  matches = [],
  tournaments = [],
  config,
  sports = [],
  standingsByGroup = {},
  onApplyMatches,
}) => {
  const safeSportsInit = Array.isArray(sports) ? sports : [];
  const initialSportObj = safeSportsInit.find((s) => s.id === config?.activeSportId);
  const [activeTab, setActiveTab] = useState<'group_stage' | 'knockout_stage' | 'chess_xiangqi'>(
    isMindSport(config?.activeSportId, initialSportObj) ? 'chess_xiangqi' : 'group_stage'
  );

  // Tournament, Sport & Category Filters inside modal
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>(
    config?.activeTournamentId || 'ALL'
  );
  const [selectedSportId, setSelectedSportId] = useState<string>(config?.activeSportId || 'ALL');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(config?.activeCategoryId || 'ALL');

  // --- TAB 3: CHESS / XIANGQI CONFIG ---
  const [chessFormat, setChessFormat] = useState<'swiss' | 'round_robin'>('swiss');
  const [chessParticipantSource, setChessParticipantSource] = useState<'teams' | 'athletes'>('teams');
  const [chessGroupFilter, setChessGroupFilter] = useState<string>('ALL');
  const [chessSwissTotalRounds, setChessSwissTotalRounds] = useState<number>(5);
  const [chessSwissRoundNumber, setChessSwissRoundNumber] = useState<number>(1);
  const [chessSwissSeeding, setChessSwissSeeding] = useState<'split' | 'random'>('split');
  const [chessRrLegs, setChessRrLegs] = useState<1 | 2>(1);
  const [chessRrShuffle, setChessRrShuffle] = useState<boolean>(false);
  const [chessStartDate, setChessStartDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [chessStartTime, setChessStartTime] = useState<string>('08:00');
  const [chessRoundDuration, setChessRoundDuration] = useState<number>(45);
  const [chessVenueMode, setChessVenueMode] = useState<'auto' | 'main' | 'branch' | 'custom'>('auto');
  const [chessCustomVenue, setChessCustomVenue] = useState<string>('Phòng Cờ');
  const [chessAppendMode, setChessAppendMode] = useState<boolean>(true);
  const [chessExcludedIds, setChessExcludedIds] = useState<string[]>([]);
  const [chessErrorMsg, setChessErrorMsg] = useState<string | null>(null);

  // --- TAB 1: GROUP STAGE CONFIG ---
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [roundRobinLegs, setRoundRobinLegs] = useState<1 | 2>(1); // 1 lượt hoặc 2 lượt
  const [groupAppendMode, setGroupAppendMode] = useState<boolean>(true); // Giữ nguyên các trận khác
  const [groupStartDate, setGroupStartDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [groupStartTime, setGroupStartTime] = useState<string>('08:00');
  const [groupInterval, setGroupInterval] = useState<number>(45);
  const [groupPitchOption, setGroupPitchOption] = useState<'venue_auto' | 'alternating' | 'single' | 'custom'>('venue_auto');
  const [customPitchName, setCustomPitchName] = useState<string>('Sân 1');

  // --- TAB 2: KNOCKOUT / ADVANCED ROUND CONFIG ---
  const [roundPreset, setRoundPreset] = useState<
    'quarter' | 'semi' | 'final_and_third' | 'playoff' | 'custom'
  >('semi');
  const [customRoundTitle, setCustomRoundTitle] = useState<string>('Bán Kết');
  const [advRule, setAdvRule] = useState<'top1' | 'top2' | 'prev_winners' | 'manual'>('top2');
  const [pairingMethod, setPairingMethod] = useState<'cross' | 'random' | 'manual'>('cross');
  const [selectedManualTeamIds, setSelectedManualTeamIds] = useState<string[]>([]);

  // Knockout Schedule Settings
  const [koStartDate, setKoStartDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [koStartTime, setKoStartTime] = useState<string>('08:00');
  const [koInterval, setKoInterval] = useState<number>(60);
  const [koPitchOption, setKoPitchOption] = useState<'main' | 'branch' | 'custom'>('main');
  const [koPitch, setKoPitch] = useState<string>('Sân 1 (Điểm chính)');

  // Active sport object
  const safeSports = Array.isArray(sports) ? sports : [];
  const currentSport = safeSports.find((s) => s.id === selectedSportId);
  const categoriesList = currentSport?.categories || [];

  // Filter teams & matches for selected tournament, sport & category with full null-safety
  const safeTeams = Array.isArray(teams) ? teams.filter(Boolean) : [];
  const safeMatches = Array.isArray(matches) ? matches.filter(Boolean) : [];
  const safeStandings = standingsByGroup || {};

  const scopedMatches = useMemo(() => {
    return safeMatches.filter((m) =>
      matchesTournamentScope(m.tournamentId, selectedTournamentId)
    );
  }, [safeMatches, selectedTournamentId]);

  const resolvedTournamentId = useMemo(() => {
    return selectedTournamentId !== 'ALL'
      ? selectedTournamentId
      : tournaments?.[0]?.id || DEFAULT_TOURNAMENT_ID;
  }, [selectedTournamentId, tournaments]);

  const resolvedTournamentName = useMemo(() => {
    return (
      tournaments?.find((t) => t.id === resolvedTournamentId)?.name ||
      config?.tournamentName
    );
  }, [tournaments, resolvedTournamentId, config?.tournamentName]);

  const activeSportTeams = useMemo(() => {
    return safeTeams.filter((t) => {
      if (!t) return false;

      // 0. Tournament filter
      if (!matchesTournamentScope(t.tournamentId, selectedTournamentId)) return false;

      // 1. Sport filter
      if (selectedSportId && selectedSportId !== 'ALL') {
        if (t.sportId && t.sportId !== selectedSportId) return false;
      }

      // 2. Category filter
      if (selectedCategoryId && selectedCategoryId !== 'ALL') {
        if (t.categoryId) {
          if (t.categoryId !== selectedCategoryId) {
            const catObj = categoriesList.find((c) => c.id === selectedCategoryId);
            const catName = (catObj?.name || selectedCategoryId || '').toLowerCase();
            const groupStr = (t.group || '').toLowerCase();
            const genderStr = (t.gender || '').toLowerCase();
            const isMale =
              (catName.includes('nam') || catName.includes('male')) &&
              (genderStr === 'male' || groupStr.includes('nam'));
            const isFemale =
              (catName.includes('nữ') || catName.includes('nu') || catName.includes('female')) &&
              (genderStr === 'female' || groupStr.includes('nữ') || groupStr.includes('nu'));
            if (!isMale && !isFemale) return false;
          }
        }
      }
      return true;
    });
  }, [safeTeams, selectedTournamentId, selectedSportId, selectedCategoryId, categoriesList]);

  // Individual athletes scoped to selected tournament / sport / category (for teamless singles scheduling)
  const [stageParticipantSource, setStageParticipantSource] = useState<'auto' | 'teams' | 'athletes'>('auto');

  const scopedAthleteParticipants = useMemo<Team[]>(() => {
    const safeAthletes = Array.isArray(athletes) ? athletes.filter(Boolean) : [];
    return safeAthletes
      .filter((a) => {
        const sc = getEffectiveAthleteScope(a, safeTeams);
        if (!matchesTournamentScope(sc.tournamentId, selectedTournamentId)) return false;
        if (!matchesSportScope(sc.sportId, selectedSportId)) return false;
        if (!matchesCategoryScope(sc.categoryId, sc.gender, selectedCategoryId, currentSport)) {
          return false;
        }
        return true;
      })
      .map((a) => {
        const sc = getEffectiveAthleteScope(a, safeTeams);
        const cleanUnit = a.teamName?.trim();
        const showUnit =
          cleanUnit &&
          cleanUnit.toLowerCase() !== 'cá nhân (tự do)' &&
          cleanUnit.toLowerCase() !== 'cá nhân' &&
          cleanUnit.toLowerCase() !== 'tự do';
        return {
          id: `ATH_${a.id}`,
          tournamentId: sc.tournamentId || resolvedTournamentId,
          tournamentName: a.tournamentName || resolvedTournamentName,
          sportId: sc.sportId || (selectedSportId !== 'ALL' ? selectedSportId : undefined),
          categoryId:
            sc.categoryId || (selectedCategoryId !== 'ALL' ? selectedCategoryId : undefined),
          categoryName:
            a.categoryName ||
            categoriesList.find((c) => c.id === (sc.categoryId || selectedCategoryId))?.name,
          gender: sc.gender,
          name: showUnit ? `${a.name} (${cleanUnit})` : a.name,
          group: a.group || 'Chung',
          color: '#0ea5e9',
        };
      });
  }, [
    athletes,
    safeTeams,
    selectedTournamentId,
    selectedSportId,
    selectedCategoryId,
    currentSport,
    categoriesList,
    resolvedTournamentId,
    resolvedTournamentName,
  ]);

  const isIndividualEvent = useMemo(
    () => isIndividualCategory(selectedSportId, selectedCategoryId, safeSports),
    [selectedSportId, selectedCategoryId, safeSports]
  );

  const resolvedStageSource: 'teams' | 'athletes' = useMemo(() => {
    if (stageParticipantSource === 'teams') return 'teams';
    if (stageParticipantSource === 'athletes') return 'athletes';
    if (
      scopedAthleteParticipants.length > 0 &&
      (isIndividualEvent || activeSportTeams.length === 0)
    ) {
      return 'athletes';
    }
    return 'teams';
  }, [
    stageParticipantSource,
    scopedAthleteParticipants.length,
    isIndividualEvent,
    activeSportTeams.length,
  ]);

  const effectiveStageTeams = useMemo(
    () => (resolvedStageSource === 'athletes' ? scopedAthleteParticipants : activeSportTeams),
    [resolvedStageSource, scopedAthleteParticipants, activeSportTeams]
  );

  // --- CHESS / XIANGQI COMPUTATIONS ---
  const effectiveChessSportId = useMemo(() => {
    if (isMindSport(selectedSportId, currentSport)) return selectedSportId;
    return 'xiangqi';
  }, [selectedSportId, currentSport]);

  const effectiveChessSport = useMemo(
    () => safeSports.find((s) => s.id === effectiveChessSportId) || currentSport,
    [safeSports, effectiveChessSportId, currentSport]
  );

  const effectiveChessCategoryName = useMemo(() => {
    if (!selectedCategoryId || selectedCategoryId === 'ALL') return undefined;
    return categoriesList.find((c) => c.id === selectedCategoryId)?.name || selectedCategoryId;
  }, [selectedCategoryId, categoriesList]);

  const chessTeamPool = useMemo(() => {
    return safeTeams.filter((t) => {
      if (!t) return false;
      if (!matchesTournamentScope(t.tournamentId, selectedTournamentId)) return false;
      if (t.sportId && t.sportId !== effectiveChessSportId) return false;
      if (selectedCategoryId && selectedCategoryId !== 'ALL') {
        if (t.categoryId && t.categoryId !== selectedCategoryId) {
          if (
            effectiveChessCategoryName &&
            t.categoryId.toLowerCase() !== effectiveChessCategoryName.toLowerCase()
          ) {
            return false;
          }
          if (!effectiveChessCategoryName) return false;
        }
      }
      if (chessGroupFilter !== 'ALL' && (t.group || '') !== chessGroupFilter) return false;
      return true;
    });
  }, [safeTeams, selectedTournamentId, effectiveChessSportId, selectedCategoryId, effectiveChessCategoryName, chessGroupFilter]);

  const chessAthletePool = useMemo(() => {
    const safeAthletes = (Array.isArray(athletes) ? athletes.filter(Boolean) : []).filter((a) =>
      matchesTournamentScope(getEffectiveAthleteScope(a, safeTeams).tournamentId, selectedTournamentId)
    );
    const converted = athletesToChessParticipants(
      safeAthletes,
      effectiveChessSportId,
      selectedCategoryId,
      effectiveChessCategoryName
    );
    return converted.filter(
      (t) => chessGroupFilter === 'ALL' || (t.group || '') === chessGroupFilter
    );
  }, [athletes, safeTeams, selectedTournamentId, effectiveChessSportId, selectedCategoryId, effectiveChessCategoryName, chessGroupFilter]);

  // Auto-prefer individual athlete profiles in Mind Sports when no teams exist for the scope
  React.useEffect(() => {
    if (
      chessTeamPool.length === 0 &&
      chessAthletePool.length > 0 &&
      chessParticipantSource === 'teams'
    ) {
      setChessParticipantSource('athletes');
    }
  }, [chessTeamPool.length, chessAthletePool.length, chessParticipantSource]);

  const chessRawPool = chessParticipantSource === 'athletes' ? chessAthletePool : chessTeamPool;

  const chessActiveParticipants = useMemo(
    () => chessRawPool.filter((p) => !chessExcludedIds.includes(p.id)),
    [chessRawPool, chessExcludedIds]
  );

  const swissRoundInfo = useMemo(
    () =>
      detectNextSwissRoundInfo(
        scopedMatches,
        effectiveChessSportId,
        selectedCategoryId,
        chessGroupFilter
      ),
    [scopedMatches, effectiveChessSportId, selectedCategoryId, chessGroupFilter]
  );

  // Sync suggested Swiss round number when existing rounds change
  React.useEffect(() => {
    setChessSwissRoundNumber(swissRoundInfo.nextRoundNumber);
  }, [swissRoundInfo.nextRoundNumber]);

  const chessSideLabels = useMemo(
    () => getMindSportSideLabels(effectiveChessSportId, effectiveChessSport),
    [effectiveChessSportId, effectiveChessSport]
  );

  const chessCurrentStats = useMemo(
    () =>
      computeChessStats(
        chessActiveParticipants,
        scopedMatches,
        effectiveChessSportId,
        selectedCategoryId,
        chessGroupFilter,
        effectiveChessSport?.ptsWin ?? 1,
        effectiveChessSport?.ptsDraw ?? 0.5,
        effectiveChessSport?.ptsLoss ?? 0,
        chessSwissRoundNumber
      ),
    [
      chessActiveParticipants,
      scopedMatches,
      effectiveChessSportId,
      selectedCategoryId,
      chessGroupFilter,
      effectiveChessSport,
      chessSwissRoundNumber,
    ]
  );

  const previewChessSchedule = useMemo(() => {
    if (chessActiveParticipants.length < 2) {
      return {
        matches: [] as Match[],
        byeTeam: undefined as Team | undefined,
        warnings: [] as string[],
        restNotes: [] as string[],
      };
    }
    if (chessFormat === 'swiss') {
      const res = generateSwissRoundMatches({
        participants: chessActiveParticipants,
        existingMatches: scopedMatches,
        roundNumber: Math.max(1, chessSwissRoundNumber),
        sportId: effectiveChessSportId,
        sport: effectiveChessSport,
        categoryId: selectedCategoryId,
        categoryName: effectiveChessCategoryName,
        groupLabel: chessGroupFilter,
        date: chessStartDate,
        startTime: chessStartTime,
        durationMinutes: chessRoundDuration,
        venueMode: chessVenueMode,
        customVenueLabel: chessCustomVenue,
        seedingMethod: chessSwissRoundNumber === 1 ? chessSwissSeeding : 'standings',
        refereeName: config?.referee || '',
        secretaryName: config?.secretary || '',
        existingMatchCount: scopedMatches.length,
        ptsWin: effectiveChessSport?.ptsWin ?? 1,
        ptsDraw: effectiveChessSport?.ptsDraw ?? 0.5,
        ptsLoss: effectiveChessSport?.ptsLoss ?? 0,
      });
      return { ...res, restNotes: [] as string[] };
    }
    const rr = generateChessRoundRobinMatches({
      participants: chessActiveParticipants,
      legs: chessRrLegs,
      sportId: effectiveChessSportId,
      sport: effectiveChessSport,
      categoryId: selectedCategoryId,
      categoryName: effectiveChessCategoryName,
      groupLabel: chessGroupFilter,
      date: chessStartDate,
      startTime: chessStartTime,
      roundDurationMinutes: chessRoundDuration,
      venueMode: chessVenueMode,
      customVenueLabel: chessCustomVenue,
      refereeName: config?.referee || '',
      secretaryName: config?.secretary || '',
      shuffleFirst: chessRrShuffle,
    });
    return {
      matches: rr.matches,
      byeTeam: undefined as Team | undefined,
      warnings: [] as string[],
      restNotes: rr.restNotes,
    };
  }, [
    chessActiveParticipants,
    chessFormat,
    scopedMatches,
    chessSwissRoundNumber,
    effectiveChessSportId,
    effectiveChessSport,
    selectedCategoryId,
    effectiveChessCategoryName,
    chessGroupFilter,
    chessStartDate,
    chessStartTime,
    chessRoundDuration,
    chessVenueMode,
    chessCustomVenue,
    chessSwissSeeding,
    chessRrLegs,
    chessRrShuffle,
    config?.referee,
    config?.secretary,
  ]);

  // Derived available groups: dynamically combining config.customGroups AND effectiveStageTeams groups
  const availableGroups = useMemo(() => {
    const set = new Set<string>();
    (config?.customGroups || []).forEach((g) => {
      if (g && typeof g === 'string' && g.trim()) set.add(g.trim());
    });
    effectiveStageTeams.forEach((t) => {
      if (t?.group && typeof t.group === 'string' && t.group.trim()) set.add(t.group.trim());
    });

    const list = Array.from(set);
    return sortGroupsByVenue(list);
  }, [config?.customGroups, effectiveStageTeams]);

  // Target groups for group stage
  const targetGroups = selectedGroup === 'ALL' ? availableGroups : [selectedGroup];

  // Helper to calculate total participants in selected group
  const teamsInSelection = effectiveStageTeams.filter(
    (t) => selectedGroup === 'ALL' || t?.group === selectedGroup
  );

  // --- GENERATE PREVIEWS FOR GROUP STAGE ---
  const previewGroupMatches: {
    home: Team;
    away: Team;
    group: string;
    stage: string;
    time: string;
    date: string;
    pitch: string;
    venueLabel: string;
  }[] = [];

  const timeParts = (groupStartTime || '08:00').split(':');
  const startHour = parseInt(timeParts[0], 10) || 8;
  const startMinute = parseInt(timeParts[1], 10) || 0;
  let currentMinuteOffset = startHour * 60 + startMinute;
  let matchIndex = (groupAppendMode ? safeMatches.length : 0) + 1;

  targetGroups.forEach((grp) => {
    const grpTeams = effectiveStageTeams.filter((t) => t?.group === grp);
    if (grpTeams.length < 2) return;

    const venue = getVenueForGroup(grp);
    const venueLabel = venue === 'branch' ? 'Phân hiệu' : 'Điểm chính';

    // Leg 1
    for (let i = 0; i < grpTeams.length; i++) {
      for (let j = i + 1; j < grpTeams.length; j++) {
        if (!grpTeams[i] || !grpTeams[j]) continue;

        const h = Math.floor(currentMinuteOffset / 60);
        const m = currentMinuteOffset % 60;
        const timeStr = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;

        let pitch = '';
        if (groupPitchOption === 'venue_auto') {
          const sNum = matchIndex % 2 === 1 ? 'Sân 1' : 'Sân 2';
          pitch = `${sNum} (${venueLabel})`;
        } else if (groupPitchOption === 'alternating') {
          pitch = matchIndex % 2 === 1 ? 'Sân 1' : 'Sân 2';
        } else if (groupPitchOption === 'single') {
          pitch = 'Sân 1';
        } else {
          pitch = customPitchName || 'Sân 1';
        }

        previewGroupMatches.push({
          home: grpTeams[i],
          away: grpTeams[j],
          group: grp,
          stage: grp,
          date: groupStartDate || new Date().toISOString().slice(0, 10),
          time: timeStr,
          pitch,
          venueLabel,
        });

        matchIndex++;
        currentMinuteOffset += groupInterval || 45;
      }
    }

    // Leg 2 (if double round robin)
    if (roundRobinLegs === 2) {
      for (let i = 0; i < grpTeams.length; i++) {
        for (let j = i + 1; j < grpTeams.length; j++) {
          if (!grpTeams[i] || !grpTeams[j]) continue;

          const h = Math.floor(currentMinuteOffset / 60);
          const m = currentMinuteOffset % 60;
          const timeStr = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;

          let pitch = '';
          if (groupPitchOption === 'venue_auto') {
            const sNum = matchIndex % 2 === 1 ? 'Sân 1' : 'Sân 2';
            pitch = `${sNum} (${venueLabel})`;
          } else if (groupPitchOption === 'alternating') {
            pitch = matchIndex % 2 === 1 ? 'Sân 1' : 'Sân 2';
          } else if (groupPitchOption === 'single') {
            pitch = 'Sân 1';
          } else {
            pitch = customPitchName || 'Sân 1';
          }

          previewGroupMatches.push({
            home: grpTeams[j], // Inverted home/away
            away: grpTeams[i],
            group: grp,
            stage: grp,
            date: groupStartDate || new Date().toISOString().slice(0, 10),
            time: timeStr,
            pitch,
            venueLabel,
          });

          matchIndex++;
          currentMinuteOffset += groupInterval || 45;
        }
      }
    }
  });

  // --- QUALIFIED TEAMS FOR KNOCKOUT STAGE ---
  const top1Teams: { team: Team; group: string; rankText: string }[] = [];
  const top2Teams: { team: Team; group: string; rankText: string }[] = [];

  availableGroups.forEach((grp) => {
    const standings = safeStandings[grp] || [];
    if (standings.length > 0 && standings[0]?.team) {
      top1Teams.push({
        team: standings[0].team,
        group: grp,
        rankText: `Nhất ${grp}`,
      });
      top2Teams.push({
        team: standings[0].team,
        group: grp,
        rankText: `Nhất ${grp}`,
      });
    }
    if (standings.length > 1 && standings[1]?.team) {
      top2Teams.push({
        team: standings[1].team,
        group: grp,
        rankText: `Nhì ${grp}`,
      });
    }
  });

  // Previous winners from finished matches (safe check)
  const prevFinishedMatches = scopedMatches.filter((m) => {
    if (!m) return false;
    if (selectedSportId !== 'ALL' && m.sportId && m.sportId !== selectedSportId) return false;
    if (m.status === 'FINISHED') return true;
    if (m.scores?.set1 && (m.scores.set1.home > 0 || m.scores.set1.away > 0)) return true;
    return false;
  });

  const prevWinners: { team: Team; matchCode: string; rankText: string }[] = [];
  const prevLosers: { team: Team; matchCode: string; rankText: string }[] = [];

  prevFinishedMatches.forEach((m) => {
    if (!m || !m.home || !m.away) return;
    let homeSets = 0;
    let awaySets = 0;
    for (let s = 1; s <= 5; s++) {
      const sc = m.scores && (m.scores[`set${s}` as keyof typeof m.scores] as { home: number; away: number });
      if (sc && (sc.home > 0 || sc.away > 0)) {
        if (sc.home > sc.away) homeSets++;
        else if (sc.away > sc.home) awaySets++;
      }
    }
    if (m.scores?.pen?.played) {
      if (m.scores.pen.home > m.scores.pen.away) homeSets++;
      else if (m.scores.pen.away > m.scores.pen.home) awaySets++;
    }

    const codeStr = m.code || 'Trận';
    if (homeSets > awaySets) {
      prevWinners.push({ team: m.home, matchCode: codeStr, rankText: `Thắng ${codeStr}` });
      prevLosers.push({ team: m.away, matchCode: codeStr, rankText: `Thua ${codeStr}` });
    } else if (awaySets > homeSets) {
      prevWinners.push({ team: m.away, matchCode: codeStr, rankText: `Thắng ${codeStr}` });
      prevLosers.push({ team: m.home, matchCode: codeStr, rankText: `Thua ${codeStr}` });
    }
  });

  // Determine qualified pool
  let qualifiedPool: { team: Team; rankText: string }[] = [];
  if (advRule === 'top1') {
    qualifiedPool = top1Teams.map((i) => ({ team: i.team, rankText: i.rankText }));
  } else if (advRule === 'top2') {
    qualifiedPool = top2Teams.map((i) => ({ team: i.team, rankText: i.rankText }));
  } else if (advRule === 'prev_winners') {
    qualifiedPool = prevWinners.map((i) => ({ team: i.team, rankText: i.rankText }));
  } else {
    // Manual selection
    qualifiedPool = effectiveStageTeams
      .filter((t) => t && selectedManualTeamIds.includes(t.id))
      .map((t) => ({ team: t, rankText: t.group || (resolvedStageSource === 'athletes' ? 'VĐV' : 'Đội') }));
  }

  // Generate Knockout Pairings
  const generatedKnockoutPairs: {
    home: Team;
    away: Team;
    label: string;
    stageTitle: string;
  }[] = [];

  const roundTitle =
    roundPreset === 'quarter'
      ? 'Tứ Kết'
      : roundPreset === 'semi'
      ? 'Bán Kết'
      : roundPreset === 'final_and_third'
      ? 'Chung Kết & Tranh Hạng Ba'
      : roundPreset === 'playoff'
      ? 'Vòng 2 / Play-off'
      : customRoundTitle || 'Vòng Đấu';

  let didCrossPair = false;
  if (advRule === 'top2' && pairingMethod === 'cross' && availableGroups.length >= 2) {
    const groupA = availableGroups[0];
    const groupB = availableGroups[1];
    const standingsA = safeStandings[groupA] || [];
    const standingsB = safeStandings[groupB] || [];

    if (
      standingsA.length >= 2 &&
      standingsB.length >= 2 &&
      standingsA[0]?.team &&
      standingsB[1]?.team &&
      standingsB[0]?.team &&
      standingsA[1]?.team
    ) {
      didCrossPair = true;
      generatedKnockoutPairs.push({
        home: standingsA[0].team,
        away: standingsB[1].team,
        label: `Trận 1: Nhất ${groupA} (${standingsA[0].team.name || ''}) vs Nhì ${groupB} (${standingsB[1].team.name || ''})`,
        stageTitle: roundTitle,
      });
      generatedKnockoutPairs.push({
        home: standingsB[0].team,
        away: standingsA[1].team,
        label: `Trận 2: Nhất ${groupB} (${standingsB[0].team.name || ''}) vs Nhì ${groupA} (${standingsA[1].team.name || ''})`,
        stageTitle: roundTitle,
      });
    }

    if (availableGroups.length >= 4) {
      const groupC = availableGroups[2];
      const groupD = availableGroups[3];
      const standingsC = safeStandings[groupC] || [];
      const standingsD = safeStandings[groupD] || [];

      if (
        standingsC.length >= 2 &&
        standingsD.length >= 2 &&
        standingsC[0]?.team &&
        standingsD[1]?.team &&
        standingsD[0]?.team &&
        standingsC[1]?.team
      ) {
        generatedKnockoutPairs.push({
          home: standingsC[0].team,
          away: standingsD[1].team,
          label: `Trận 3: Nhất ${groupC} vs Nhì ${groupD}`,
          stageTitle: roundTitle,
        });
        generatedKnockoutPairs.push({
          home: standingsD[0].team,
          away: standingsC[1].team,
          label: `Trận 4: Nhất ${groupD} vs Nhì ${groupC}`,
          stageTitle: roundTitle,
        });
      }
    }
  }

  if (!didCrossPair) {
    if (roundPreset === 'final_and_third' && advRule === 'prev_winners' && prevWinners.length >= 2) {
      if (prevWinners[0]?.team && prevWinners[1]?.team) {
        generatedKnockoutPairs.push({
          home: prevWinners[0].team,
          away: prevWinners[1].team,
          label: `Chung Kết: ${prevWinners[0].team.name || ''} vs ${prevWinners[1].team.name || ''}`,
          stageTitle: 'Chung Kết',
        });
      }
      if (prevLosers.length >= 2 && prevLosers[0]?.team && prevLosers[1]?.team) {
        generatedKnockoutPairs.push({
          home: prevLosers[0].team,
          away: prevLosers[1].team,
          label: `Tranh Hạng Ba: ${prevLosers[0].team.name || ''} vs ${prevLosers[1].team.name || ''}`,
          stageTitle: 'Tranh Hạng Ba',
        });
      }
    } else {
      // Sequential or random pairing from qualifiedPool
      const pool = [...qualifiedPool].filter((i) => i && i.team);
      if (pairingMethod === 'random') {
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
      }

      for (let i = 0; i < pool.length - 1; i += 2) {
        const homeItem = pool[i];
        const awayItem = pool[i + 1];
        if (!homeItem?.team || !awayItem?.team) continue;
        const pairNum = Math.floor(i / 2) + 1;
        generatedKnockoutPairs.push({
          home: homeItem.team,
          away: awayItem.team,
          label: `Cặp ${pairNum}: ${homeItem.team.name || ''} (${homeItem.rankText || ''}) vs ${awayItem.team.name || ''} (${awayItem.rankText || ''})`,
          stageTitle: roundTitle,
        });
      }
    }
  }

  // --- SUBMISSION HANDLERS ---
  const handleApplyGroupSchedule = () => {
    if (previewGroupMatches.length === 0) {
      alert('Không có đủ đội trong bảng/khối để tạo lịch! Cần tối thiểu 2 đội trong cùng một bảng.');
      return;
    }

    const tParts = (groupStartTime || '08:00').split(':');
    const startHr = parseInt(tParts[0], 10) || 8;
    const startMin = parseInt(tParts[1], 10) || 0;
    let minOffset = startHr * 60 + startMin;
    let seq = (groupAppendMode ? scopedMatches.length : 0) + 1;

    const newMatches: Match[] = previewGroupMatches.map((item, idx) => {
      const h = Math.floor(minOffset / 60);
      const m = minOffset % 60;
      const timeStr = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
      minOffset += groupInterval || 45;

      const resolvedSportId =
        selectedSportId !== 'ALL'
          ? selectedSportId
          : item.home.sportId || (config?.activeSportId !== 'ALL' ? config.activeSportId : safeSports[0]?.id || 'volleyball');

      return {
        id: 'M_' + Date.now() + '_' + (seq + idx),
        tournamentId: item.home.tournamentId || resolvedTournamentId,
        tournamentName: item.home.tournamentName || resolvedTournamentName,
        sportId: resolvedSportId,
        categoryId:
          selectedCategoryId !== 'ALL'
            ? selectedCategoryId
            : item.home.categoryId ||
              (config?.activeCategoryId && config.activeCategoryId !== 'ALL'
                ? config.activeCategoryId
                : undefined),
        categoryName:
          selectedCategoryId !== 'ALL'
            ? categoriesList.find((c) => c.id === selectedCategoryId)?.name
            : item.home.categoryName,
        code: `Trận ${(seq + idx).toString().padStart(2, '0')}`,
        stage: item.stage,
        pitch: item.pitch,
        date: groupStartDate || new Date().toISOString().slice(0, 10),
        time: timeStr,
        home: item.home,
        away: item.away,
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
        refereeName: config?.referee,
        secretaryName: config?.secretary,
        notes: `Vòng bảng ${item.group} (${item.venueLabel}) - ${roundRobinLegs === 1 ? '1 lượt' : 'Lượt về'}`,
      };
    });

    const notice = `Đã tạo ${newMatches.length} trận đấu vòng bảng ${
      selectedGroup === 'ALL' ? 'cho tất cả các bảng' : `bảng ${selectedGroup}`
    }!`;
    onApplyMatches(newMatches, groupAppendMode, notice);
    onClose();
  };

  const handleApplyKnockoutSchedule = () => {
    if (generatedKnockoutPairs.length === 0) {
      alert(
        'Chưa có đủ cặp đấu để tạo vòng này! Vui lòng chọn ít nhất 2 đội hoặc chọn tab "Tự Chọn Đội".'
      );
      return;
    }

    const tParts = (koStartTime || '08:00').split(':');
    const startHr = parseInt(tParts[0], 10) || 8;
    const startMin = parseInt(tParts[1], 10) || 0;
    let minOffset = startHr * 60 + startMin;
    let seq = safeMatches.length + 1;

    let targetPitch = koPitch || 'Sân 1';
    if (koPitchOption === 'main') targetPitch = 'Sân 1 (Điểm chính)';
    else if (koPitchOption === 'branch') targetPitch = 'Sân 1 (Phân hiệu)';

    const newMatches: Match[] = generatedKnockoutPairs.map((pair, idx) => {
      const h = Math.floor(minOffset / 60);
      const m = minOffset % 60;
      const timeStr = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
      minOffset += koInterval || 60;

      let prefix = 'Trận';
      if (pair.stageTitle.includes('Bán Kết')) prefix = `BK ${idx + 1}`;
      else if (pair.stageTitle.includes('Tứ Kết')) prefix = `TK ${idx + 1}`;
      else if (pair.stageTitle.includes('Chung Kết')) prefix = 'CK';
      else if (pair.stageTitle.includes('Hạng Ba')) prefix = 'Hạng 3';
      else prefix = `Trận ${(seq + idx).toString().padStart(2, '0')}`;

      const resolvedSportId =
        selectedSportId !== 'ALL'
          ? selectedSportId
          : pair.home.sportId || (config?.activeSportId !== 'ALL' ? config.activeSportId : safeSports[0]?.id || 'volleyball');

      return {
        id: 'M_KO_' + Date.now() + '_' + (seq + idx),
        tournamentId: pair.home.tournamentId || resolvedTournamentId,
        tournamentName: pair.home.tournamentName || resolvedTournamentName,
        sportId: resolvedSportId,
        categoryId:
          selectedCategoryId !== 'ALL'
            ? selectedCategoryId
            : pair.home.categoryId ||
              (config?.activeCategoryId && config.activeCategoryId !== 'ALL'
                ? config.activeCategoryId
                : undefined),
        categoryName:
          selectedCategoryId !== 'ALL'
            ? categoriesList.find((c) => c.id === selectedCategoryId)?.name
            : pair.home.categoryName,
        code: prefix,
        stage: pair.stageTitle,
        pitch: targetPitch,
        date: koStartDate || new Date().toISOString().slice(0, 10),
        time: timeStr,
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
        refereeName: config?.referee,
        secretaryName: config?.secretary,
        notes: `${pair.stageTitle}: ${pair.label}`,
      };
    });

    const notice = `Đã tạo ${newMatches.length} trận đấu cho vòng ${roundTitle} thành công!`;
    onApplyMatches(newMatches, true, notice);
    onClose();
  };

  const handleToggleManualTeam = (teamId: string) => {
    setSelectedManualTeamIds((prev) =>
      prev.includes(teamId) ? prev.filter((id) => id !== teamId) : [...prev, teamId]
    );
  };

  const handleApplyChessSchedule = () => {
    setChessErrorMsg(null);
    if (chessActiveParticipants.length < 2) {
      setChessErrorMsg(
        'Cần tối thiểu 2 kỳ thủ/đội tham gia. Vui lòng thêm ở mục Danh Sách Đội hoặc chuyển nguồn sang Hồ Sơ VĐV!'
      );
      return;
    }
    if (previewChessSchedule.matches.length === 0) {
      setChessErrorMsg('Chưa sinh được cặp đấu nào cho cấu hình hiện tại.');
      return;
    }

    const stampedChessMatches = previewChessSchedule.matches.map((m) => ({
      ...m,
      tournamentId: m.home?.tournamentId || m.tournamentId || resolvedTournamentId,
      tournamentName: m.home?.tournamentName || m.tournamentName || resolvedTournamentName,
    }));

    const sportTitle = effectiveChessSport?.name || chessSideLabels.sportLabel;
    const formatTitle =
      chessFormat === 'swiss'
        ? `Hệ Thụy Sĩ - Ván ${chessSwissRoundNumber}`
        : `Vòng tròn ${chessRrLegs === 2 ? '2 lượt ' : ''}theo ván`;

    const notice = `Đã xếp lịch ${sportTitle} (${formatTitle}): ${stampedChessMatches.length} bàn/ván đấu!`;
    onApplyMatches(stampedChessMatches, chessAppendMode, notice);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-6 max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center text-white shadow-sm">
              <Wand2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base sm:text-lg text-slate-900 dark:text-white flex items-center gap-2">
                <span>Tạo Lịch Thi Đấu Tự Động & Phân Nhánh Vòng Đấu</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 font-bold">
                  2 Địa Điểm (Điểm Chính / Phân Hiệu)
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Tự động xếp vòng tròn theo bảng/khối và tạo các vòng Tứ kết, Bán kết, Chung kết
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Global Sport & Category Scope Selector */}
        <div className="px-5 py-2.5 bg-sky-50/60 dark:bg-sky-950/30 border-b border-sky-100 dark:border-sky-900/40 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-sky-600" />
            <span className="font-bold text-slate-700 dark:text-slate-300">Phạm vi áp dụng:</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tournaments.length > 0 && (
              <select
                value={selectedTournamentId}
                onChange={(e) => setSelectedTournamentId(e.target.value)}
                className="px-2.5 py-1 text-xs font-semibold bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 rounded-lg outline-none cursor-pointer"
                title="Chọn giải đấu để lọc đội và gắn lịch"
              >
                <option value="ALL">🏆 Tất cả giải đấu</option>
                {tournaments.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.name} ({tr.year})
                  </option>
                ))}
              </select>
            )}

            {safeSports.length > 0 && (
              <select
                value={selectedSportId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedSportId(nextId);
                  setSelectedCategoryId('ALL');
                  const spObj = safeSports.find((sp) => sp.id === nextId);
                  if (isMindSport(nextId, spObj)) {
                    setActiveTab('chess_xiangqi');
                  } else if (activeTab === 'chess_xiangqi') {
                    setActiveTab('group_stage');
                  }
                }}
                className="px-2.5 py-1 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg outline-none cursor-pointer"
              >
                <option value="ALL">👉 Tất cả các môn</option>
                {safeSports.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}

            {categoriesList.length > 0 && selectedSportId !== 'ALL' && (
              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                className="px-2.5 py-1 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg outline-none cursor-pointer"
              >
                <option value="ALL">👉 Tất cả nội dung ({currentSport?.name})</option>
                {categoriesList.map((c) => (
                  <option key={c.id} value={c.id}>
                    Nội dung: {c.name}
                  </option>
                ))}
              </select>
            )}

            <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 font-bold text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800">
              {resolvedStageSource === 'athletes'
                ? `${effectiveStageTeams.length} VĐV cá nhân`
                : `${activeSportTeams.length} đội khả dụng`}
            </span>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="px-5 pt-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('group_stage')}
            className={`pb-3 px-3 text-xs font-bold transition flex items-center gap-2 border-b-2 cursor-pointer ${
              activeTab === 'group_stage'
                ? 'border-sky-600 text-sky-600 dark:text-sky-400'
                : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>1. Lịch Vòng Bảng (Theo Bảng / Khối)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('knockout_stage')}
            className={`pb-3 px-3 text-xs font-bold transition flex items-center gap-2 border-b-2 cursor-pointer ${
              activeTab === 'knockout_stage'
                ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
            }`}
          >
            <GitBranch className="w-4 h-4" />
            <span>2. Vòng Loại Trực Tiếp (Knockout)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('chess_xiangqi');
              if (!isMindSport(selectedSportId, currentSport)) {
                const defaultChess = safeSports.find((s) => s.id === 'xiangqi') || safeSports.find((s) => s.id === 'chess');
                if (defaultChess) {
                  setSelectedSportId(defaultChess.id);
                  setSelectedCategoryId('ALL');
                }
              }
            }}
            className={`pb-3 px-3 text-xs font-bold transition flex items-center gap-2 border-b-2 cursor-pointer ${
              activeTab === 'chess_xiangqi'
                ? 'border-amber-600 text-amber-700 dark:text-amber-400'
                : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
            }`}
          >
            <Crown className="w-4 h-4" />
            <span>3. Cờ Tướng / Cờ Vua (Hệ Thụy Sĩ & Vòng Tròn)</span>
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* ===================== TAB 1: GROUP STAGE ===================== */}
          {activeTab === 'group_stage' && (
            <div className="space-y-5">
              {/* Target Group Selector */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-sky-600" />
                    <span>Chọn Bảng / Khối & Nguồn Tham Gia</span>
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(scopedAthleteParticipants.length > 0 || activeSportTeams.length > 0) && (
                      <div className="inline-flex items-center p-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px]">
                        <button
                          type="button"
                          onClick={() => setStageParticipantSource('teams')}
                          className={`px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${
                            resolvedStageSource === 'teams'
                              ? 'bg-sky-600 text-white'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Theo Đội ({activeSportTeams.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setStageParticipantSource('athletes')}
                          className={`px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${
                            resolvedStageSource === 'athletes'
                              ? 'bg-sky-600 text-white'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          VĐV Cá Nhân ({scopedAthleteParticipants.length})
                        </button>
                      </div>
                    )}
                    <span className="text-xs text-slate-400">
                      Tổng:{' '}
                      <strong className="text-sky-600 dark:text-sky-400">
                        {teamsInSelection.length}{' '}
                        {resolvedStageSource === 'athletes' ? 'VĐV' : 'đội'}
                      </strong>{' '}
                      ({availableGroups.length} bảng)
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Phạm vi bảng thi đấu:
                    </label>
                    <select
                      value={selectedGroup}
                      onChange={(e) => setSelectedGroup(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-sky-500 font-medium"
                    >
                      <option value="ALL">👉 Tất cả các bảng ({availableGroups.length} bảng)</option>
                      {availableGroups.map((g) => {
                        const count = effectiveStageTeams.filter((t) => t?.group === g).length;
                        const venue = getVenueForGroup(g);
                        const venueTag = venue === 'branch' ? 'Phân hiệu' : 'Điểm chính';
                        return (
                          <option key={g} value={g}>
                            Bảng: {g} ({count} {resolvedStageSource === 'athletes' ? 'VĐV' : 'đội'}) · [{venueTag}]
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Thể thức vòng tròn:
                    </label>
                    <select
                      value={roundRobinLegs}
                      onChange={(e) => setRoundRobinLegs(Number(e.target.value) as 1 | 2)}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-sky-500 font-medium"
                    >
                      <option value={1}>Vòng tròn 1 lượt (Mỗi cặp gặp nhau 1 trận)</option>
                      <option value={2}>Vòng tròn 2 lượt (Lượt đi & Lượt về)</option>
                    </select>
                  </div>
                </div>

                {/* Append or Replace Mode */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={groupAppendMode}
                      onChange={(e) => setGroupAppendMode(e.target.checked)}
                      className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500"
                    />
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      Tạo nối tiếp vào lịch hiện tại (Không xóa các trận đã có)
                    </span>
                  </label>
                </div>
              </div>

              {/* Time and Venue Settings */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Ngày Bắt Đầu</span>
                  </label>
                  <input
                    type="date"
                    value={groupStartDate}
                    onChange={(e) => setGroupStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Giờ Bắt Đầu</span>
                  </label>
                  <input
                    type="time"
                    value={groupStartTime}
                    onChange={(e) => setGroupStartTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Giãn Cách Trận
                  </label>
                  <select
                    value={groupInterval}
                    onChange={(e) => setGroupInterval(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                  >
                    <option value={30}>30 phút/trận</option>
                    <option value={45}>45 phút/trận</option>
                    <option value={60}>60 phút/trận</option>
                    <option value={90}>90 phút/trận</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Phân Bổ Sân</span>
                  </label>
                  <select
                    value={groupPitchOption}
                    onChange={(e) => setGroupPitchOption(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none font-semibold text-sky-600 dark:text-sky-400"
                  >
                    <option value="venue_auto">📍 Theo 2 Địa Điểm (Khuyên dùng)</option>
                    <option value="alternating">Luân phiên Sân 1 & 2</option>
                    <option value="single">Chỉ 1 Sân (Sân 1)</option>
                    <option value="custom">Sân tùy chỉnh...</option>
                  </select>
                  {groupPitchOption === 'custom' && (
                    <input
                      type="text"
                      value={customPitchName}
                      onChange={(e) => setCustomPitchName(e.target.value)}
                      placeholder="Tên sân..."
                      className="mt-1.5 w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg outline-none"
                    />
                  )}
                </div>
              </div>

              {/* Preview Box */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-sky-500" />
                    Xem Trước Lịch Đấu Sinh Ra ({previewGroupMatches.length} trận)
                  </span>
                  <span className="text-slate-400 font-normal">
                    {teamsInSelection.length < 2 && (
                      <span className="text-rose-500 font-bold">Cần tối thiểu 2 đội trong cùng một bảng</span>
                    )}
                  </span>
                </div>

                <div className="max-h-60 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                  {previewGroupMatches.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400 space-y-2">
                      <p>Chưa tạo được trận đấu nào cho các thiết lập hiện tại.</p>
                      {effectiveStageTeams.length === 0 ? (
                        <p className="text-amber-600 dark:text-amber-400 font-medium">
                          Chưa có đội hoặc VĐV cá nhân nào trong phạm vi lọc này. Bạn có thể chuyển nguồn sang &quot;VĐV Cá Nhân&quot; hoặc thêm đội ở Danh Sách Đội.
                        </p>
                      ) : (
                        <p className="text-slate-500">
                          Đã tìm thấy {effectiveStageTeams.length}{' '}
                          {resolvedStageSource === 'athletes' ? 'VĐV' : 'đội'} trong {availableGroups.length} bảng. Hãy đảm bảo mỗi bảng có ít nhất 2 suất để tạo cặp đấu vòng tròn!
                        </p>
                      )}
                    </div>
                  ) : (
                    previewGroupMatches.map((p, idx) => (
                      <div
                        key={idx}
                        className="p-3 flex items-center justify-between text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="w-6 h-6 rounded-lg bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 font-mono font-bold flex items-center justify-center text-[10px]">
                            {idx + 1}
                          </span>
                          <div>
                            <span className="font-bold text-slate-800 dark:text-slate-200">
                              {p.home?.name || 'Đội 1'}
                            </span>{' '}
                            <span className="text-slate-400 font-normal">vs</span>{' '}
                            <span className="font-bold text-slate-800 dark:text-slate-200">
                              {p.away?.name || 'Đội 2'}
                            </span>
                            <span className="ml-2 text-[10px] text-slate-400 font-semibold">
                              ({p.stage})
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400 text-[11px] font-mono">
                          <span>{p.time}</span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-600 dark:text-slate-300 font-sans">
                            {p.pitch}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Action */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  Hủy Bỏ
                </button>
                <button
                  type="button"
                  disabled={previewGroupMatches.length === 0}
                  onClick={handleApplyGroupSchedule}
                  className="px-6 py-2.5 bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-md cursor-pointer"
                >
                  <Wand2 className="w-4 h-4" />
                  <span>Xác Nhận Xếp Lịch Vòng Bảng ({previewGroupMatches.length} Trận)</span>
                </button>
              </div>
            </div>
          )}

          {/* ===================== TAB 2: KNOCKOUT / ADVANCED ROUNDS ===================== */}
          {activeTab === 'knockout_stage' && (
            <div className="space-y-5">
              {/* Step 1: Choose Round Type */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <GitBranch className="w-4 h-4 text-indigo-600" />
                  <span>Bước 1: Chọn Vòng Đấu Cần Tạo</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'semi', label: 'Bán Kết (2 trận)', desc: 'Top 4 đội' },
                    { id: 'quarter', label: 'Tứ Kết (4 trận)', desc: 'Top 8 đội' },
                    { id: 'final_and_third', label: 'Chung Kết & Tranh Hạng 3', desc: 'Trận tranh ngôi vương' },
                    { id: 'playoff', label: 'Vòng 2 / Play-off', desc: 'Vòng đấu phụ' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRoundPreset(item.id as any)}
                      className={`p-3 text-left rounded-xl border text-xs transition cursor-pointer ${
                        roundPreset === item.id
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200 font-bold ring-2 ring-indigo-500/20'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-bold">{item.label}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{item.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 2: Qualification Rule */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-amber-500" />
                    <span>Bước 2: Điều Lệ Tuyển Chọn Đội Vào Vòng</span>
                  </div>
                  <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                    Đủ điều kiện: {qualifiedPool.length} đội
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setAdvRule('top2')}
                    className={`p-3 text-left rounded-xl border text-xs transition cursor-pointer ${
                      advRule === 'top2'
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200 font-bold'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="font-bold flex items-center gap-1.5">
                      <span>Top 2 Mỗi Bảng</span>
                      <span className="px-1.5 py-0.2 rounded text-[9px] bg-indigo-200 dark:bg-indigo-900 text-indigo-800 dark:text-indigo-200">
                        BXH
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Nhất & Nhì theo Bảng Xếp Hạng
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAdvRule('top1')}
                    className={`p-3 text-left rounded-xl border text-xs transition cursor-pointer ${
                      advRule === 'top1'
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200 font-bold'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="font-bold flex items-center gap-1.5">
                      <span>Top 1 Mỗi Bảng</span>
                      <span className="px-1.5 py-0.2 rounded text-[9px] bg-amber-200 dark:bg-amber-900 text-amber-800 dark:text-amber-200">
                        Nhất
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Chỉ lấy đội Nhất các bảng
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAdvRule('prev_winners')}
                    className={`p-3 text-left rounded-xl border text-xs transition cursor-pointer ${
                      advRule === 'prev_winners'
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200 font-bold'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="font-bold">Đội Thắng Trước</div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Thắng TK vào BK, thắng BK vào CK ({prevWinners.length} đội)
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAdvRule('manual')}
                    className={`p-3 text-left rounded-xl border text-xs transition cursor-pointer ${
                      advRule === 'manual'
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200 font-bold'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="font-bold">Tự Chọn Đội</div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Tự chọn đội bóng tham gia vòng này ({selectedManualTeamIds.length} đội đã chọn)
                    </div>
                  </button>
                </div>

                {/* Manual Team / Athlete Selector if advRule === 'manual' */}
                {advRule === 'manual' && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                      <span>
                        Tích chọn các {resolvedStageSource === 'athletes' ? 'VĐV cá nhân' : 'đội'} vào vòng đấu này:
                      </span>
                      <div className="flex items-center gap-2">
                        {(scopedAthleteParticipants.length > 0 || activeSportTeams.length > 0) && (
                          <div className="inline-flex items-center p-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px]">
                            <button
                              type="button"
                              onClick={() => setStageParticipantSource('teams')}
                              className={`px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${
                                resolvedStageSource === 'teams'
                                  ? 'bg-indigo-600 text-white'
                                  : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              Theo Đội ({activeSportTeams.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setStageParticipantSource('athletes')}
                              className={`px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${
                                resolvedStageSource === 'athletes'
                                  ? 'bg-indigo-600 text-white'
                                  : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              VĐV Cá Nhân ({scopedAthleteParticipants.length})
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedManualTeamIds([])}
                          className="text-xs text-rose-500 hover:underline cursor-pointer"
                        >
                          Bỏ chọn tất cả
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                      {effectiveStageTeams.map((t) => {
                        if (!t) return null;
                        const isSelected = selectedManualTeamIds.includes(t.id);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => handleToggleManualTeam(t.id)}
                            className={`p-2 rounded-lg border text-xs text-left flex items-center justify-between transition cursor-pointer ${
                              isSelected
                                ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200 font-bold'
                                : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <span className="truncate">{t.name || 'Đội'}</span>
                            <span className="text-[10px] text-slate-400 ml-1 shrink-0">
                              {isSelected ? <Check className="w-3.5 h-3.5 text-indigo-600" /> : t.group || ''}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Qualified Teams Display */}
                {advRule !== 'manual' && (
                  <div className="pt-2">
                    <div className="text-[11px] font-semibold text-slate-500 mb-1.5 flex items-center justify-between">
                      <span>Danh sách các đội được xét duyệt vào vòng:</span>
                      {qualifiedPool.length === 0 && (
                        <button
                          type="button"
                          onClick={() => setAdvRule('manual')}
                          className="text-indigo-600 hover:underline text-[11px] font-bold"
                        >
                          👉 Bấm để Tự Chọn Đội ngay
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                      {qualifiedPool.length === 0 ? (
                        <span className="text-slate-400 text-xs italic">
                          Chưa có kết quả bảng xếp hạng hoàn chỉnh. Bạn có thể bấm nút "Tự Chọn Đội" ở trên để chọn các đội vào Bán kết/Chung kết ngay mà không cần đợi vòng bảng!
                        </span>
                      ) : (
                        qualifiedPool.map((q, idx) => (
                          <span
                            key={idx}
                            className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300 rounded-lg flex items-center gap-1.5"
                          >
                            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                            <strong>{q.team?.name || 'Đội'}</strong>
                            <span className="text-[10px] text-slate-400 font-normal">({q.rankText})</span>
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Step 3: Pairing Scheme */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Shuffle className="w-4 h-4 text-sky-600" />
                  <span>Bước 3: Phương Thức Ghép Cặp Thi Đấu</span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setPairingMethod('cross')}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      pairingMethod === 'cross'
                        ? 'border-sky-600 bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600'
                    }`}
                  >
                    Ghép Cặp Chéo Chuẩn (Nhất bảng A vs Nhì bảng B...)
                  </button>

                  <button
                    type="button"
                    onClick={() => setPairingMethod('random')}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      pairingMethod === 'random'
                        ? 'border-sky-600 bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600'
                    }`}
                  >
                    🎲 Bốc Thăm Ngẫu Nhiên
                  </button>
                </div>
              </div>

              {/* Step 4: Schedule Time & Pitch */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Ngày Thi Đấu
                  </label>
                  <input
                    type="date"
                    value={koStartDate}
                    onChange={(e) => setKoStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Giờ Bắt Đầu
                  </label>
                  <input
                    type="time"
                    value={koStartTime}
                    onChange={(e) => setKoStartTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Giãn Cách Trận
                  </label>
                  <select
                    value={koInterval}
                    onChange={(e) => setKoInterval(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                  >
                    <option value={45}>45 phút/trận</option>
                    <option value={60}>60 phút/trận</option>
                    <option value={90}>90 phút/trận</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Sân Thi Đấu
                  </label>
                  <select
                    value={koPitchOption}
                    onChange={(e) => setKoPitchOption(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                  >
                    <option value="main">📍 Điểm chính - Sân 1</option>
                    <option value="branch">🏫 Phân hiệu - Sân 1</option>
                    <option value="custom">Sân tự nhập...</option>
                  </select>
                  {koPitchOption === 'custom' && (
                    <input
                      type="text"
                      value={koPitch}
                      onChange={(e) => setKoPitch(e.target.value)}
                      placeholder="Tên sân..."
                      className="mt-1.5 w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg outline-none"
                    />
                  )}
                </div>
              </div>

              {/* Step 5: Knockout Preview */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-indigo-500" />
                    Các Cặp Đấu Vòng {roundTitle} Sẽ Được Tạo ({generatedKnockoutPairs.length} trận)
                  </span>
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                  {generatedKnockoutPairs.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400">
                      Chưa đủ thông tin để ghép cặp vòng này. Vui lòng chọn điều lệ phù hợp hoặc chọn tab "Tự Chọn Đội" để bổ sung đội!
                    </div>
                  ) : (
                    generatedKnockoutPairs.map((pair, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 flex items-center justify-between text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-7 h-7 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-bold flex items-center justify-center text-xs">
                            {idx + 1}
                          </span>
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                              <span>{pair.home?.name || 'Đội 1'}</span>
                              <span className="text-slate-400 font-normal">vs</span>
                              <span>{pair.away?.name || 'Đội 2'}</span>
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">{pair.label}</div>
                          </div>
                        </div>

                        <div className="text-right">
                          <span className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 rounded-lg text-[10px] font-bold">
                            {pair.stageTitle}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  Hủy Bỏ
                </button>
                <button
                  type="button"
                  disabled={generatedKnockoutPairs.length === 0}
                  onClick={handleApplyKnockoutSchedule}
                  className="px-6 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-md cursor-pointer"
                >
                  <Trophy className="w-4 h-4" />
                  <span>
                    Xác Nhận & Thêm Vòng {roundTitle} ({generatedKnockoutPairs.length} Trận)
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* ===================== TAB 3: CHESS / XIANGQI SCHEDULER ===================== */}
          {activeTab === 'chess_xiangqi' && (
            <div className="space-y-5">
              {/* Top Info & Sport Quick Switch */}
              <div className="p-4 bg-gradient-to-br from-amber-50 to-orange-50/60 dark:from-amber-950/40 dark:to-slate-950 rounded-2xl border border-amber-200/80 dark:border-amber-800/60 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span className="text-xs font-extrabold uppercase tracking-wider text-amber-900 dark:text-amber-200">
                      Xếp Lịch Thi Đấu {chessSideLabels.sportLabel} (Cân Bằng Tiên / Hậu)
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {['xiangqi', 'chess'].map((sid) => {
                      const sp = safeSports.find((x) => x.id === sid);
                      if (!sp) return null;
                      const isSel = effectiveChessSportId === sid;
                      return (
                        <button
                          key={sid}
                          type="button"
                          onClick={() => {
                            setSelectedSportId(sid);
                            setSelectedCategoryId('ALL');
                          }}
                          className={`px-3 py-1 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            isSel
                              ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-amber-200 dark:border-slate-700 hover:bg-amber-50'
                          }`}
                        >
                          {sp.icon} {sp.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Format Selection */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setChessFormat('swiss')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      chessFormat === 'swiss'
                        ? 'border-amber-600 bg-white dark:bg-slate-900 ring-2 ring-amber-500/25 shadow-xs'
                        : 'border-amber-200/70 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                        Hệ Thụy Sĩ (Swiss System)
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                        Khuyên dùng
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      Ghép cặp từng ván theo điểm số & hệ số Buchholz, tránh gặp lại đối thủ, tự động luân phiên {chessSideLabels.homeShort} / {chessSideLabels.awayShort} & xử lý Miễn đấu (Bye).
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setChessFormat('round_robin')}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                      chessFormat === 'round_robin'
                        ? 'border-sky-600 bg-white dark:bg-slate-900 ring-2 ring-sky-500/25 shadow-xs'
                        : 'border-amber-200/70 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                        Vòng Tròn Theo Ván (Berger)
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300">
                        Ít kỳ thủ (≤ 10)
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      Xếp trọn bộ các ván đấu đồng thời trên nhiều bàn theo chuẩn Berger, cân bằng số ván đi Tiên/Hậu (1 lượt hoặc 2 lượt).
                    </p>
                  </button>
                </div>
              </div>

              {/* Participant Source & Scope */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-amber-600" />
                    <span>Bước 1: Chọn Nguồn Kỳ Thủ / Đội ({chessActiveParticipants.length} đã chọn)</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setChessParticipantSource('teams');
                        setChessExcludedIds([]);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        chessParticipantSource === 'teams'
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Từ Danh Sách Đội ({chessTeamPool.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setChessParticipantSource('athletes');
                        setChessExcludedIds([]);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        chessParticipantSource === 'athletes'
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Từ Hồ Sơ VĐV ({chessAthletePool.length})
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Lọc theo Khối / Bảng (hoặc gộp chung 1 bảng):
                    </label>
                    <select
                      value={chessGroupFilter}
                      onChange={(e) => {
                        setChessGroupFilter(e.target.value);
                        setChessExcludedIds([]);
                      }}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none font-medium"
                    >
                      <option value="ALL">👉 Gộp chung tất cả Khối / Bảng (1 BXH chung)</option>
                      {availableGroups.map((g) => (
                        <option key={g} value={g}>
                          Chỉ lấy bảng/khối: {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  {chessFormat === 'swiss' ? (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Tổng Số Ván Dự Kiến:
                        </label>
                        <select
                          value={chessSwissTotalRounds}
                          onChange={(e) => setChessSwissTotalRounds(Number(e.target.value))}
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none font-medium"
                        >
                          <option value={3}>3 ván</option>
                          <option value={5}>5 ván</option>
                          <option value={7}>7 ván</option>
                          <option value={9}>9 ván</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Xếp Cặp Ván Số:
                        </label>
                        <select
                          value={chessSwissRoundNumber}
                          onChange={(e) => setChessSwissRoundNumber(Number(e.target.value))}
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-amber-400 dark:border-amber-700 rounded-xl outline-none font-bold text-amber-700 dark:text-amber-300"
                        >
                          {Array.from(
                            { length: Math.max(chessSwissTotalRounds, swissRoundInfo.nextRoundNumber) },
                            (_, idx) => idx + 1
                          ).map((r) => (
                            <option key={r} value={r}>
                              Ván {r}{' '}
                              {swissRoundInfo.existingRounds.includes(r)
                                ? '(Đã có)'
                                : r === swissRoundInfo.nextRoundNumber
                                ? '(Đề xuất)'
                                : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Số Lượt Vòng Tròn:
                        </label>
                        <select
                          value={chessRrLegs}
                          onChange={(e) => setChessRrLegs(Number(e.target.value) as 1 | 2)}
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none font-medium"
                        >
                          <option value={1}>1 lượt (Mỗi cặp 1 ván)</option>
                          <option value={2}>2 lượt (Đổi Tiên/Hậu)</option>
                        </select>
                      </div>
                      <div className="flex items-end pb-1">
                        <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={chessRrShuffle}
                            onChange={(e) => setChessRrShuffle(e.target.checked)}
                            className="w-4 h-4 rounded text-amber-600"
                          />
                          <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                            <ShuffleIcon className="w-3.5 h-3.5 text-amber-500" />
                            <span>Bốc thăm mã số</span>
                          </span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                {/* Swiss Status / Seeding */}
                {chessFormat === 'swiss' && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {swissRoundInfo.existingRounds.length > 0 ? (
                        <span>
                          Đã có lịch:{' '}
                          <strong className="text-slate-700 dark:text-slate-200">
                            {swissRoundInfo.existingRounds.map((r) => `Ván ${r}`).join(', ')}
                          </strong>
                          {swissRoundInfo.unfinishedInLatestRound > 0 && (
                            <span className="ml-2 text-amber-600 dark:text-amber-400 font-semibold">
                              · Lưu ý: Ván {swissRoundInfo.latestRoundNumber} còn{' '}
                              {swissRoundInfo.unfinishedInLatestRound} bàn chưa kết thúc
                            </span>
                          )}
                        </span>
                      ) : (
                        <span>Chưa có ván nào. Hệ thống sẽ tạo Ván 1 cho Hệ Thụy Sĩ.</span>
                      )}
                    </div>

                    {chessSwissRoundNumber === 1 && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-500">Chia cặp Ván 1:</span>
                        <button
                          type="button"
                          onClick={() => setChessSwissSeeding('split')}
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                            chessSwissSeeding === 'split'
                              ? 'bg-amber-600 text-white'
                              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Nửa trên vs Nửa dưới
                        </button>
                        <button
                          type="button"
                          onClick={() => setChessSwissSeeding('random')}
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                            chessSwissSeeding === 'random'
                              ? 'bg-amber-600 text-white'
                              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Ngẫu nhiên
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Participant Chips */}
                {chessRawPool.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Nhấn vào tên kỳ thủ/đội để bật/tắt tham gia lượt xếp lịch này:</span>
                      {chessExcludedIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setChessExcludedIds([])}
                          className="text-sky-600 hover:underline font-bold cursor-pointer"
                        >
                          Chọn lại tất cả ({chessRawPool.length})
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {chessRawPool.map((p) => {
                        const isIncluded = !chessExcludedIds.includes(p.id);
                        const stat = chessCurrentStats.find((st) => st.team.id === p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() =>
                              setChessExcludedIds((prev) =>
                                prev.includes(p.id)
                                  ? prev.filter((id) => id !== p.id)
                                  : [...prev, p.id]
                              )
                            }
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition flex items-center gap-1 cursor-pointer ${
                              isIncluded
                                ? 'bg-white dark:bg-slate-900 border-amber-300 dark:border-amber-700 text-slate-800 dark:text-slate-200'
                                : 'bg-slate-100 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 text-slate-400 line-through opacity-60'
                            }`}
                          >
                            <span>{p.name}</span>
                            {stat && stat.played > 0 && (
                              <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400">
                                ({stat.points}đ)
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Time & Venue Configuration */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Ngày Thi Đấu
                  </label>
                  <input
                    type="date"
                    value={chessStartDate}
                    onChange={(e) => setChessStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Giờ Bắt Đầu Ván
                  </label>
                  <input
                    type="time"
                    value={chessStartTime}
                    onChange={(e) => setChessStartTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Thời Lượng Mỗi Ván
                  </label>
                  <select
                    value={chessRoundDuration}
                    onChange={(e) => setChessRoundDuration(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                  >
                    <option value={30}>30 phút/ván (Cờ nhanh)</option>
                    <option value={45}>45 phút/ván</option>
                    <option value={60}>60 phút/ván (Chuẩn)</option>
                    <option value={90}>90 phút/ván (Cờ tiêu chuẩn)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Địa Điểm / Bàn Đấu
                  </label>
                  <select
                    value={chessVenueMode}
                    onChange={(e) => setChessVenueMode(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none font-semibold text-amber-700 dark:text-amber-400"
                  >
                    <option value="auto">📍 Tự động theo Khối/Bảng</option>
                    <option value="main">Bàn tại Điểm chính</option>
                    <option value="branch">Bàn tại Phân hiệu</option>
                    <option value="custom">Tự nhập phòng cờ...</option>
                  </select>
                  {chessVenueMode === 'custom' && (
                    <input
                      type="text"
                      value={chessCustomVenue}
                      onChange={(e) => setChessCustomVenue(e.target.value)}
                      placeholder="VD: Phòng Tin học 1"
                      className="mt-1.5 w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg outline-none"
                    />
                  )}
                </div>
              </div>

              {/* Append Option */}
              <div className="flex items-center justify-between px-1">
                <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={chessAppendMode}
                    onChange={(e) => setChessAppendMode(e.target.checked)}
                    className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500"
                  />
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Nối tiếp vào lịch hiện tại (Giữ nguyên các ván trước & môn khác)
                  </span>
                </label>
              </div>

              {chessErrorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{chessErrorMsg}</span>
                </div>
              )}

              {previewChessSchedule.warnings.map((w, wIdx) => (
                <div
                  key={wIdx}
                  className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}

              {/* Preview Box */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300 gap-2">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    Xem Trước Cặp Đấu {chessSideLabels.sportLabel} ({previewChessSchedule.matches.length} bàn)
                  </span>
                  <div className="flex items-center gap-3 text-[11px] font-semibold">
                    <span>{chessSideLabels.homeIcon} {chessSideLabels.homeLabel}</span>
                    <span>{chessSideLabels.awayIcon} {chessSideLabels.awayLabel}</span>
                  </div>
                </div>

                <div className="max-h-64 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                  {previewChessSchedule.matches.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400 space-y-1.5">
                      <p>Chưa có đủ kỳ thủ/đội cho môn {effectiveChessSport?.name || 'Cờ'}.</p>
                      <p className="text-amber-600 dark:text-amber-400 font-medium">
                        Hãy thêm đội/kỳ thủ tại tab &quot;Danh Sách Đội&quot; hoặc chuyển sang nguồn &quot;Từ Hồ Sơ VĐV&quot; ở trên.
                      </p>
                    </div>
                  ) : (
                    previewChessSchedule.matches.map((m, idx) => {
                      const isBye = Boolean(m.isBye || isByeTeam(m.away));
                      return (
                        <div
                          key={idx}
                          className={`p-3 flex flex-wrap items-center justify-between text-xs gap-2 ${
                            isBye
                              ? 'bg-emerald-50/60 dark:bg-emerald-950/20'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="px-2 py-1 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-mono font-bold text-[10px]">
                              {m.code}
                            </span>
                            {isBye ? (
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-emerald-700 dark:text-emerald-300">
                                  {m.home.name}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 text-[10px] font-bold">
                                  MIỄN ĐẤU (BYE +1đ)
                                </span>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                                  <span>{chessSideLabels.homeIcon}</span>
                                  <span>{m.home.name}</span>
                                </span>
                                <span className="text-slate-400 font-normal px-1">vs</span>
                                <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                                  <span>{chessSideLabels.awayIcon}</span>
                                  <span>{m.away.name}</span>
                                </span>
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                            <span>{m.stage}</span>
                            <span>·</span>
                            <span>{m.time}</span>
                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-600 dark:text-slate-300 font-sans">
                              {m.pitch}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {previewChessSchedule.restNotes.length > 0 && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                    Lượt nghỉ (số lượng lẻ): {previewChessSchedule.restNotes.join(' · ')}
                  </p>
                )}
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  Hủy Bỏ
                </button>
                <button
                  type="button"
                  disabled={previewChessSchedule.matches.length === 0}
                  onClick={handleApplyChessSchedule}
                  className="px-6 py-2.5 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-md cursor-pointer"
                >
                  <Crown className="w-4 h-4" />
                  <span>
                    Xác Nhận Tạo Lịch{' '}
                    {chessFormat === 'swiss' ? `Ván ${chessSwissRoundNumber}` : 'Vòng Tròn'} (
                    {previewChessSchedule.matches.length} Bàn)
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const ScheduleGeneratorModal: React.FC<ScheduleGeneratorModalProps> = (props) => {
  if (!props.isOpen) return null;

  return (
    <ErrorBoundary fallbackTitle="Không thể mở popup xếp lịch thi đấu" onReset={props.onClose}>
      <ScheduleGeneratorModalInner {...props} />
    </ErrorBoundary>
  );
};
