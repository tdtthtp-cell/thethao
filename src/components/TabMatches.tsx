import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  Play,
  Pause,
  Plus,
  Minus,
  FileText,
  Volume2,
  Trash2,
  Wand2,
  Clock,
  Edit,
  X,
  Sparkles,
  CheckCircle2,
  Users,
  AlertCircle,
  AlertTriangle,
  Keyboard,
  Shield,
  Lock,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  FileDown,
  FileSpreadsheet,
  Download,
  CheckSquare,
  Square,
  LogIn,
  Printer,
} from 'lucide-react';
import { Athlete, Match, Sport, StandingItem, Team, Tournament, TournamentConfig, UserAccount, UserProfile } from '../types';
import { playRefereeWhistle, playScoreChime } from '../services/sound';
import { sendSmartNotification } from '../services/notifications';
import {
  exportMatchMinutesToDocx,
  exportMatchMinutesToPdf,
  exportScheduleToDocx,
  exportScheduleToPdf,
  printSchedule,
} from '../services/export';
import { downloadMatchScheduleImportTemplateExcel } from '../services/matchImport';
import {
  canUserEditAnyScore,
  canUserEditSchedule,
  canUserScoreMatch,
  DEFAULT_TOURNAMENT_ID,
  getMindSportSideLabels,
  isMindSport,
  isSuperAdminUser,
  isUserAssignedToMatch,
  matchesCategoryScope,
  matchesSportScope,
  matchesTournamentScope,
} from '../services/initialData';
import { isByeTeam } from '../services/chessScheduler';
import { ScheduleGeneratorModal } from './ScheduleGeneratorModal';
import { MatchReorderModal } from './MatchReorderModal';

interface TabMatchesProps {
  matches: Match[];
  teams: Team[];
  athletes?: Athlete[];
  sports: Sport[];
  tournaments?: Tournament[];
  users?: UserAccount[];
  config: TournamentConfig;
  user: UserProfile;
  standingsByGroup?: Record<string, StandingItem[]>;
  onNavigateTab?: (tabId: string) => void;
  onUpdateMatch: (match: Match) => void;
  onAddMatch: (match: Match) => void;
  onDeleteMatch: (id: string) => void;
  onDeleteMultipleMatches?: (ids: string[]) => void;
  onOpenMatchExcelImport?: () => void;
  onGenerateSchedule: (customTeamsList?: Team[], startDate?: string, startHour?: number, intervalMinutes?: number) => void;
  onApplyMatchesBatch?: (newMatches: Match[], appendMode: boolean, noticeMsg: string) => void;
  onReorderMatches?: (reorderedMatches: Match[], noticeMsg?: string) => void;
  onOpenMinutes: (match: Match) => void;
  onOpenEditMatch: (match: Match) => void;
  onOpenLogin?: () => void;
}

export const TabMatches: React.FC<TabMatchesProps> = ({
  matches,
  teams,
  athletes = [],
  sports,
  tournaments = [],
  users = [],
  config,
  user,
  standingsByGroup = {},
  onNavigateTab,
  onUpdateMatch,
  onAddMatch,
  onDeleteMatch,
  onDeleteMultipleMatches,
  onOpenMatchExcelImport,
  onGenerateSchedule,
  onApplyMatchesBatch,
  onReorderMatches,
  onOpenMinutes,
  onOpenEditMatch,
  onOpenLogin,
}) => {
  const [filterGroup, setFilterGroup] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [isReorderModalOpen, setIsReorderModalOpen] = useState(false);
  const [activeScoringMatchId, setActiveScoringMatchId] = useState<string | null>(
    matches.find((m) => m.status === 'LIVE')?.id || null
  );
  const [quickScoreMatch, setQuickScoreMatch] = useState<Match | null>(null);
  const [isScheduleGeneratorModalOpen, setIsScheduleGeneratorModalOpen] = useState(false);
  const [scheduleNotice, setScheduleNotice] = useState<string | null>(null);
  const [matchToDelete, setMatchToDelete] = useState<Match | null>(null);

  // Multi-match selection and bulk delete states
  const [selectedMatchIds, setSelectedMatchIds] = useState<string[]>([]);
  const [isConfirmBulkDeleteModalOpen, setIsConfirmBulkDeleteModalOpen] = useState(false);
  const [isConfirmDeleteAllModalOpen, setIsConfirmDeleteAllModalOpen] = useState(false);

  const isAllSports = config.activeSportId === 'ALL';
  const currentSport = isAllSports
    ? undefined
    : sports.find((s) => s.id === config.activeSportId) || sports[0];
  const isFootball = currentSport?.code === 'FOOTBALL' || config.activeSportId === 'football';
  const isChessOrXiangqi = isMindSport(config.activeSportId, currentSport);
  const chessSideLabels = getMindSportSideLabels(config.activeSportId, currentSport);
  const maxSets = currentSport?.maxSets || 3;

  const activeTournament = useMemo(
    () => tournaments.find((t) => t.id === config.activeTournamentId),
    [tournaments, config.activeTournamentId]
  );

  const scopedTeams = useMemo(() => {
    return teams.filter(
      (t) =>
        matchesTournamentScope(t.tournamentId, config.activeTournamentId) &&
        matchesSportScope(t.sportId, config.activeSportId) &&
        matchesCategoryScope(t.categoryId, t.gender, config.activeCategoryId, currentSport)
    );
  }, [teams, config.activeTournamentId, config.activeSportId, config.activeCategoryId, currentSport]);

  const scopedMatches = useMemo(() => {
    return matches.filter(
      (m) =>
        matchesTournamentScope(m.tournamentId, config.activeTournamentId) &&
        matchesSportScope(m.sportId, config.activeSportId) &&
        matchesCategoryScope(m.categoryId, undefined, config.activeCategoryId, currentSport)
    );
  }, [matches, config.activeTournamentId, config.activeSportId, config.activeCategoryId, currentSport]);

  const allAvailableGroups = useMemo(() => {
    const set = new Set<string>();
    (config.customGroups || []).forEach((g) => {
      if (g && g.trim()) set.add(g.trim());
    });
    scopedTeams.forEach((t) => {
      if (t.group && t.group.trim()) set.add(t.group.trim());
    });
    scopedMatches.forEach((m) => {
      if (m.stage && m.stage.trim()) set.add(m.stage.trim());
    });
    return Array.from(set);
  }, [config.customGroups, scopedTeams, scopedMatches]);

  const extraStages = useMemo(() => {
    const groupSet = new Set(allAvailableGroups);
    const set = new Set<string>();
    scopedMatches.forEach((m) => {
      if (m.stage && !groupSet.has(m.stage)) {
        set.add(m.stage);
      }
    });
    return Array.from(set);
  }, [scopedMatches, allAvailableGroups]);

  const isAdmin = user.role === 'admin' || isSuperAdminUser(user);
  const canManageSchedule = canUserEditSchedule(user, users);
  const canScoreAll = canUserEditAnyScore(user, users);
  const isOfficialRole = user.role === 'referee' || user.role === 'secretary';
  const canScore = canScoreAll || isOfficialRole;

  // Timer interval for live matches
  useEffect(() => {
    const timer = setInterval(() => {
      matches.forEach((m) => {
        if (m.status === 'LIVE' && m.timer?.running) {
          const updated: Match = {
            ...m,
            timer: {
              ...m.timer,
              elapsedSeconds: m.timer.elapsedSeconds + 1,
            },
          };
          onUpdateMatch(updated);
        }
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [matches, onUpdateMatch]);

  // Check if current user has permission to score this specific match
  const canManageMatch = (m: Match): boolean => canUserScoreMatch(user, m, users);

  const filteredMatches = scopedMatches.filter((m) => {
    // Stage & Status filter
    const matchGrp = filterGroup === 'ALL' || m.stage === filterGroup;
    const matchStat = filterStatus === 'ALL' || m.status === filterStatus;
    return matchGrp && matchStat;
  });

  const areAllFilteredMatchesSelected =
    filteredMatches.length > 0 &&
    filteredMatches.every((m) => selectedMatchIds.includes(m.id));

  const handleToggleSelectAllMatches = () => {
    if (areAllFilteredMatchesSelected) {
      const filteredIdSet = new Set(filteredMatches.map((m) => m.id));
      setSelectedMatchIds((prev) => prev.filter((id) => !filteredIdSet.has(id)));
    } else {
      setSelectedMatchIds((prev) => {
        const next = new Set(prev);
        filteredMatches.forEach((m) => next.add(m.id));
        return Array.from(next);
      });
    }
  };

  const handleToggleMatchSelect = (matchId: string) => {
    setSelectedMatchIds((prev) => {
      if (prev.includes(matchId)) {
        return prev.filter((id) => id !== matchId);
      }
      return [...prev, matchId];
    });
  };

  const handleExecuteBulkDelete = () => {
    if (selectedMatchIds.length === 0) return;
    const count = selectedMatchIds.length;
    if (onDeleteMultipleMatches) {
      onDeleteMultipleMatches(selectedMatchIds);
    } else {
      selectedMatchIds.forEach((id) => onDeleteMatch(id));
    }
    setSelectedMatchIds([]);
    setIsConfirmBulkDeleteModalOpen(false);
    setScheduleNotice(`Đã xóa thành công ${count} trận đấu khỏi lịch thi đấu!`);
  };

  const handleExecuteDeleteAll = () => {
    const allMatchesInScope = matches.filter(
      (m) =>
        matchesTournamentScope(m.tournamentId, config.activeTournamentId) &&
        matchesSportScope(m.sportId, config.activeSportId)
    );
    const ids = allMatchesInScope.map((m) => m.id);
    if (ids.length === 0) return;
    if (onDeleteMultipleMatches) {
      onDeleteMultipleMatches(ids);
    } else {
      ids.forEach((id) => onDeleteMatch(id));
    }
    setSelectedMatchIds([]);
    setIsConfirmDeleteAllModalOpen(false);
    setScheduleNotice(`Đã xóa toàn bộ ${ids.length} trận đấu của môn ${currentSport?.name || 'Tất cả các môn'}!`);
  };

  const activeMatch = matches.find((m) => m.id === activeScoringMatchId) || filteredMatches[0] || scopedMatches[0];
  const canManageActiveMatch = activeMatch ? canManageMatch(activeMatch) : false;

  const handleScoreChange = (
    matchId: string,
    setNum: number | 'pen',
    teamSide: 'home' | 'away',
    delta: number
  ) => {
    const m = matches.find((item) => item.id === matchId);
    if (!m) return;

    const isChess = isMindSport(m.sportId || config.activeSportId, currentSport);
    const normalizeVal = (val: number) =>
      Math.max(0, isChess ? Math.round(val * 2) / 2 : val);

    const newScores = { ...m.scores };
    if (setNum === 'pen') {
      const current = newScores.pen[teamSide];
      newScores.pen[teamSide] = normalizeVal(current + delta);
      newScores.pen.played = true;
    } else if (setNum === 1) {
      newScores.set1 = { ...newScores.set1, [teamSide]: normalizeVal(newScores.set1[teamSide] + delta) };
    } else if (setNum === 2) {
      newScores.set2 = { ...newScores.set2, [teamSide]: normalizeVal(newScores.set2[teamSide] + delta) };
    } else if (setNum === 3) {
      newScores.set3 = { ...newScores.set3, [teamSide]: normalizeVal(newScores.set3[teamSide] + delta) };
    } else if (setNum === 4) {
      newScores.set4 = { ...newScores.set4, [teamSide]: normalizeVal(newScores.set4[teamSide] + delta) };
    } else if (setNum === 5) {
      newScores.set5 = { ...newScores.set5, [teamSide]: normalizeVal(newScores.set5[teamSide] + delta) };
    }

    if (delta > 0) {
      playScoreChime();
      const scoringTeam = teamSide === 'home' ? m.home.name : m.away.name;
      sendSmartNotification(
        `ĐIỂM SỐ MỚI: ${scoringTeam}`,
        `${scoringTeam} vừa ghi điểm trong ${m.code}!`,
        'score'
      );
    }

    const hasAnyScore =
      newScores.set1.home > 0 ||
      newScores.set1.away > 0 ||
      newScores.set2.home > 0 ||
      newScores.set2.away > 0 ||
      newScores.set3.home > 0 ||
      newScores.set3.away > 0 ||
      newScores.set4.home > 0 ||
      newScores.set4.away > 0 ||
      newScores.set5.home > 0 ||
      newScores.set5.away > 0 ||
      (newScores.pen?.played && (newScores.pen.home > 0 || newScores.pen.away > 0));

    const updated: Match = {
      ...m,
      status: m.status === 'UPCOMING' && hasAnyScore ? 'LIVE' : m.status,
      scores: newScores,
    };
    onUpdateMatch(updated);
  };

  // Direct score setting from keyboard input
  const handleDirectScoreSet = (
    matchId: string,
    setNum: number | 'pen',
    teamSide: 'home' | 'away',
    newVal: number
  ) => {
    const m = matches.find((item) => item.id === matchId);
    if (!m) return;

    const isChess = isMindSport(m.sportId || config.activeSportId, currentSport);
    const validVal = isNaN(newVal)
      ? 0
      : Math.max(0, isChess ? Math.round(newVal * 2) / 2 : Math.floor(newVal));
    const newScores = { ...m.scores };

    if (setNum === 'pen') {
      newScores.pen = {
        ...newScores.pen,
        [teamSide]: validVal,
        played: true,
      };
    } else if (setNum === 1) {
      newScores.set1 = { ...newScores.set1, [teamSide]: validVal };
    } else if (setNum === 2) {
      newScores.set2 = { ...newScores.set2, [teamSide]: validVal };
    } else if (setNum === 3) {
      newScores.set3 = { ...newScores.set3, [teamSide]: validVal };
    } else if (setNum === 4) {
      newScores.set4 = { ...newScores.set4, [teamSide]: validVal };
    } else if (setNum === 5) {
      newScores.set5 = { ...newScores.set5, [teamSide]: validVal };
    }

    const hasAnyScore =
      newScores.set1.home > 0 ||
      newScores.set1.away > 0 ||
      newScores.set2.home > 0 ||
      newScores.set2.away > 0 ||
      newScores.set3.home > 0 ||
      newScores.set3.away > 0 ||
      newScores.set4.home > 0 ||
      newScores.set4.away > 0 ||
      newScores.set5.home > 0 ||
      newScores.set5.away > 0 ||
      (newScores.pen?.played && (newScores.pen.home > 0 || newScores.pen.away > 0));

    const updated: Match = {
      ...m,
      status: m.status === 'UPCOMING' && hasAnyScore ? 'LIVE' : m.status,
      scores: newScores,
    };
    onUpdateMatch(updated);
  };

  // Quick 1-click chess/xiangqi result (1-0, 0.5-0.5, 0-1)
  const handleQuickChessResult = (
    targetMatch: Match,
    homePts: number,
    awayPts: number,
    finishMatch: boolean = true
  ) => {
    if (!targetMatch) return;
    playScoreChime();
    const updated: Match = {
      ...targetMatch,
      status: finishMatch ? 'FINISHED' : 'LIVE',
      timer: { ...targetMatch.timer, running: false },
      scores: {
        ...targetMatch.scores,
        set1: { home: homePts, away: awayPts },
      },
    };
    onUpdateMatch(updated);
    if (quickScoreMatch?.id === targetMatch.id) {
      setQuickScoreMatch(updated);
    }
  };

  const handleToggleTimer = (matchId: string) => {
    const m = matches.find((item) => item.id === matchId);
    if (!m) return;

    const nextRunning = !m.timer.running;
    const nextStatus = nextRunning ? 'LIVE' : m.status;

    if (nextRunning) {
      playRefereeWhistle();
      sendSmartNotification(
        `BẮT ĐẦU TRẬN ĐẤU: ${m.code}`,
        `${m.home.name} vs ${m.away.name} đang tranh tài trên ${m.pitch}!`,
        'match_start'
      );
    }

    const updated: Match = {
      ...m,
      status: nextStatus,
      timer: {
        ...m.timer,
        running: nextRunning,
      },
    };
    onUpdateMatch(updated);
  };

  const handleFinishMatch = (matchId: string) => {
    const m = matches.find((item) => item.id === matchId);
    if (!m) return;

    playRefereeWhistle();
    const updated: Match = {
      ...m,
      status: 'FINISHED',
      timer: {
        ...m.timer,
        running: false,
      },
    };
    onUpdateMatch(updated);
    sendSmartNotification(
      `KẾT THÚC TRẬN ĐẤU: ${m.code}`,
      `Trận đấu giữa ${m.home.name} và ${m.away.name} đã kết thúc!`,
      'score'
    );
  };

  const handleQuickShiftMatch = (matchId: string, direction: -1 | 1) => {
    const idx = matches.findIndex((m) => m.id === matchId);
    if (idx < 0) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= matches.length) return;

    const next = [...matches];
    const temp = next[idx];
    next[idx] = next[targetIdx];
    next[targetIdx] = temp;

    const notice = `Đã đổi vị trí ${temp.code || 'trận đấu'} với ${next[idx].code || 'trận đấu'} thành công!`;
    if (onReorderMatches) {
      onReorderMatches(next, notice);
    } else if (onApplyMatchesBatch) {
      onApplyMatchesBatch(next, false, notice);
    }
    setScheduleNotice(notice);
  };

  const handleAddNewManualMatch = () => {
    const candidateTeams = scopedTeams.length >= 2 ? scopedTeams : teams;
    if (candidateTeams.length < 2) {
      alert('Chưa có đủ danh sách đội thi đấu (cần ít nhất 2 đội). Ban tổ chức vui lòng thêm danh sách các lớp/đội (10A1, 10A2...) tại mục "Danh Sách Đội" trước khi tạo trận đấu!');
      onNavigateTab?.('teams');
      return;
    }

    const homeTeam: Team = candidateTeams[0];
    const awayTeam: Team = candidateTeams[1];
    const activeCategory = currentSport?.categories?.find((c) => c.id === config.activeCategoryId);
    const targetTourId =
      config.activeTournamentId && config.activeTournamentId !== 'ALL'
        ? config.activeTournamentId
        : homeTeam.tournamentId || tournaments[0]?.id || DEFAULT_TOURNAMENT_ID;
    const targetTourName =
      tournaments.find((t) => t.id === targetTourId)?.name ||
      homeTeam.tournamentName ||
      config.tournamentName;

    const newM: Match = {
      id: 'M_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      tournamentId: targetTourId,
      tournamentName: targetTourName,
      sportId: !isAllSports ? config.activeSportId : homeTeam.sportId || sports[0]?.id || 'volleyball',
      categoryId: config.activeCategoryId && config.activeCategoryId !== 'ALL' ? config.activeCategoryId : undefined,
      categoryName: activeCategory?.name,
      code: `Trận ${(scopedMatches.length + 1).toString().padStart(2, '0')}`,
      stage: homeTeam.group || config.customGroups[0] || 'Khối 10',
      pitch: 'Sân 1',
      date: new Date().toISOString().slice(0, 10),
      time: '08:30',
      home: homeTeam,
      away: awayTeam,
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
      notes: activeCategory ? `Nội dung: ${activeCategory.name}` : 'Trận đấu tạo thủ công',
    };
    onAddMatch(newM);
    onOpenEditMatch(newM);
  };

  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Scheduling Actions */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xl">{currentSport?.icon || '🏆'}</span>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-5 h-5 text-sky-600" />
              Lịch Thi Đấu & Cập Nhật Tỉ Số Trực Tiếp
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Giải: <strong className="text-emerald-600 dark:text-emerald-400">{activeTournament?.name || (config.activeTournamentId === 'ALL' ? 'Tất cả giải đấu' : config.tournamentName)}</strong>
            {' · '}Môn: <strong className="text-sky-600 dark:text-sky-400">{currentSport?.name || 'Tất cả các môn'}</strong>
            {config.activeCategoryId && config.activeCategoryId !== 'ALL' && currentSport && (
              <span> · Nội dung: <strong className="text-purple-600 dark:text-purple-400">{currentSport.categories?.find((c) => c.id === config.activeCategoryId)?.name || config.activeCategoryId}</strong></span>
            )}
            {' '}({isChessOrXiangqi ? 'Ván cờ' : `${maxSets} set`} · {config.year || new Date().getFullYear()})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageSchedule ? (
            <>
              <button
                type="button"
                onClick={() => {
                  handleAddNewManualMatch();
                  setScheduleNotice('Đã tạo một trận đấu mới! Vui lòng kiểm tra và lưu thông tin chi tiết trên biểu mẫu.');
                }}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5 text-sky-600" />
                <span>Thêm Trận Thủ Công</span>
              </button>
              <button
                type="button"
                onClick={() => setIsScheduleGeneratorModalOpen(true)}
                className="px-4 py-2 bg-gradient-to-r from-sky-600 via-indigo-600 to-purple-600 hover:from-sky-500 hover:to-purple-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Wand2 className="w-4 h-4" />
                <span>Xếp Lịch & Tạo Vòng Đấu</span>
              </button>
              <button
                type="button"
                onClick={() => setIsReorderModalOpen(true)}
                className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/70 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border border-indigo-200/60 dark:border-indigo-800/60 shadow-2xs"
                title="Mở bảng điều chỉnh và đổi thứ tự các trận đấu"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Đổi Thứ Tự Trận</span>
              </button>

              {/* Excel Schedule Import */}
              {onOpenMatchExcelImport && (
                <button
                  type="button"
                  onClick={onOpenMatchExcelImport}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                  title="Nhập toàn bộ lịch thi đấu từ tệp Excel (.xlsx, .xls, .csv)"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Nhập Lịch Excel</span>
                </button>
              )}

              {/* Download Excel Template */}
              <button
                type="button"
                onClick={() => downloadMatchScheduleImportTemplateExcel(sports, config, scopedTeams.length > 0 ? scopedTeams : teams)}
                className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border border-slate-200 dark:border-slate-700 shadow-2xs"
                title="Tải tệp mẫu Excel lịch thi đấu chuẩn (.xlsx)"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Mẫu Lịch (.xlsx)</span>
              </button>
            </>
          ) : user.role === 'viewer' ? (
            <button
              type="button"
              onClick={onOpenLogin}
              className="px-4 py-2 bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
              title="Đăng nhập để xếp lịch và quản lý lịch thi đấu"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Đăng Nhập Để Xếp Lịch</span>
            </button>
          ) : null}

          {/* Export Schedule to Word (.docx), PDF & Print */}
          <button
            type="button"
            onClick={() => void exportScheduleToDocx(config, scopedMatches, filterGroup)}
            className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
            title="Xuất toàn bộ lịch thi đấu ra tệp Microsoft Word (.docx)"
          >
            <FileDown className="w-4 h-4" />
            <span>Lịch (.docx)</span>
          </button>
          <button
            type="button"
            onClick={() => void exportScheduleToPdf(config, scopedMatches, filterGroup)}
            className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
            title="Xuất lịch thi đấu ra tệp PDF"
          >
            <FileText className="w-4 h-4" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={() => printSchedule(config, scopedMatches, filterGroup)}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
            title="In lịch thi đấu ra giấy A4 ngang"
          >
            <Printer className="w-4 h-4" />
            <span>In Lịch</span>
          </button>

          {canScore && (
            <button
              type="button"
              onClick={playRefereeWhistle}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              title="Thổi còi trọng tài"
            >
              <Volume2 className="w-4 h-4 text-amber-500" />
              <span>Thổi Còi</span>
            </button>
          )}
        </div>
      </div>

      {/* Role Notice Banner */}
      {!canManageSchedule && user.role === 'viewer' && (
        <div className="p-3.5 bg-amber-50 dark:bg-amber-950/40 rounded-2xl border border-amber-200/80 dark:border-amber-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
            <Lock className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Chế độ xem (Chỉ đọc)</strong>: Đăng nhập hoặc đăng ký tài khoản email (tự động là Thành viên) để in lịch thi đấu và nhận phân quyền từ Ban Tổ Chức.
            </span>
          </div>
          {onOpenLogin && (
            <button
              type="button"
              onClick={onOpenLogin}
              className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold transition flex items-center gap-1.5 shrink-0 shadow-2xs cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Đăng Nhập / Đăng Ký</span>
            </button>
          )}
        </div>
      )}

      {!canManageSchedule && user.role === 'member' && (
        <div className="p-3.5 bg-sky-50 dark:bg-sky-950/40 rounded-2xl border border-sky-200/80 dark:border-sky-800/80 flex flex-wrap items-center justify-between gap-3 text-xs text-sky-900 dark:text-sky-200">
          <div className="flex items-center gap-2.5">
            <Printer className="w-4 h-4 text-sky-600 shrink-0" />
            <span>
              <strong>Tài khoản Thành viên</strong>: Bạn có thể xem, tải Word/PDF và <strong>in lịch thi đấu</strong>. Chỉ khi Super Admin / Admin phân quyền bạn mới có thể chỉnh sửa lịch hoặc nhập/sửa kết quả.
            </span>
          </div>
        </div>
      )}

      {!canManageSchedule && isOfficialRole && (
        <div className="p-3.5 bg-indigo-50 dark:bg-indigo-950/40 rounded-2xl border border-indigo-200/80 dark:border-indigo-800/80 flex flex-wrap items-center justify-between gap-3 text-xs text-indigo-900 dark:text-indigo-200">
          <div className="flex items-center gap-2.5">
            <Shield className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>
              <strong>{user.role === 'referee' ? 'Trọng tài' : 'Thư ký'}</strong>: Bạn có thể nhập và sửa kết quả cho các trận đấu <strong>được phân công</strong> cho bạn. Chỉnh sửa lịch đấu do Admin/Super Admin thực hiện.
            </span>
          </div>
        </div>
      )}

      {/* Schedule Feedback Banner */}
      {scheduleNotice && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-2xl flex items-center justify-between gap-3 text-emerald-800 dark:text-emerald-200 text-xs shadow-xs">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-semibold">{scheduleNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setScheduleNotice(null)}
            className="p-1 text-emerald-600 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-200 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* LIVE SCORING CONSOLE */}
      {activeMatch && canScore && (
        <div className="bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white p-6 sm:p-8 rounded-3xl border border-sky-800/60 shadow-xl space-y-6">
          {!canManageActiveMatch && !canScoreAll && (
            <div className="p-3 bg-amber-500/20 border border-amber-500/40 rounded-2xl text-amber-200 text-xs flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <strong>Chế độ chỉ xem:</strong> Bạn không được phân công làm trọng tài/thư ký cho trận đấu {activeMatch.code} này nên không thể thay đổi điểm số hoặc thời gian.
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-sky-500 text-slate-950 text-xs font-black rounded-lg">
                {activeMatch.code}
              </span>
              <span className="text-xs text-slate-300 font-semibold">{activeMatch.stage} · {activeMatch.pitch}</span>
              {activeMatch.categoryName && (
                <span className="text-xs px-2 py-0.5 rounded-md bg-purple-500/30 text-purple-200 border border-purple-400/30 font-medium">
                  {activeMatch.categoryName}
                </span>
              )}
              {activeMatch.status === 'LIVE' && (
                <span className="flex items-center gap-1.5 text-xs font-bold text-rose-400">
                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                  ĐANG THI ĐẤU
                </span>
              )}
            </div>

            {/* Match Clock Controls */}
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-950/80 rounded-xl border border-white/15">
                <Clock className="w-3.5 h-3.5 text-sky-400" />
                <span className="font-mono text-sm font-bold text-amber-300">
                  {formatTimer(activeMatch.timer?.elapsedSeconds || 0)}
                </span>
              </div>

              <button
                onClick={() => handleToggleTimer(activeMatch.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
                  activeMatch.timer?.running
                    ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                }`}
              >
                {activeMatch.timer?.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{activeMatch.timer?.running ? 'Tạm Dừng' : 'Bấm Giờ'}</span>
              </button>

              <button
                onClick={() => handleFinishMatch(activeMatch.id)}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1"
              >
                <span>Hoàn Thành Trận</span>
              </button>

              {(isAdmin || canScore) && (
                <button
                  onClick={() => onOpenEditMatch(activeMatch)}
                  className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition flex items-center gap-1"
                >
                  <Edit className="w-3.5 h-3.5" />
                  <span>Sửa Lịch</span>
                </button>
              )}
            </div>
          </div>

          {/* Touch & Keyboard Score Controller */}
          <div className="grid grid-cols-1 md:grid-cols-7 items-center gap-6">
            {/* Team Home */}
            <div className="md:col-span-3 text-center space-y-3">
              <div className="text-lg sm:text-xl font-extrabold text-white truncate" title={activeMatch.home.name}>
                {activeMatch.home.name}
              </div>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => handleScoreChange(activeMatch.id, isFootball || isChessOrXiangqi ? 1 : activeMatch.timer?.currentSet || 1, 'home', isChessOrXiangqi ? -0.5 : -1)}
                  className="w-11 h-11 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 text-white flex items-center justify-center transition border border-white/10 cursor-pointer"
                  title={isChessOrXiangqi ? 'Giảm 0.5 điểm' : 'Giảm 1 điểm'}
                >
                  <Minus className="w-5 h-5" />
                </button>
                <div className="flex flex-col items-center gap-1">
                  <input
                    type="number"
                    min="0"
                    step={isChessOrXiangqi ? '0.5' : '1'}
                    value={
                      isFootball || isChessOrXiangqi
                        ? activeMatch.scores.set1.home
                        : (activeMatch.scores[`set${activeMatch.timer?.currentSet || 1}` as keyof typeof activeMatch.scores] as { home: number; away: number }).home
                    }
                    onChange={(e) => {
                      const currentSet = isFootball || isChessOrXiangqi ? 1 : activeMatch.timer?.currentSet || 1;
                      const parsed = isChessOrXiangqi ? parseFloat(e.target.value) : parseInt(e.target.value, 10);
                      handleDirectScoreSet(activeMatch.id, currentSet, 'home', parsed);
                    }}
                    className="w-24 py-2 bg-slate-950/95 rounded-2xl border-2 border-sky-400/60 text-amber-300 font-mono text-3xl font-black text-center outline-none focus:ring-4 focus:ring-sky-500/40 focus:border-sky-300 transition cursor-text selection:bg-amber-400 selection:text-slate-950"
                    title="Nhập tỉ số trực tiếp từ bàn phím hoặc dùng phím mũi tên"
                  />
                  <span className="text-[10px] text-slate-400 flex items-center gap-1">
                    <Keyboard className="w-3 h-3 text-sky-400" />
                    <span>{isChessOrXiangqi ? chessSideLabels.homeShort : 'Gõ bàn phím'}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleScoreChange(activeMatch.id, isFootball || isChessOrXiangqi ? 1 : activeMatch.timer?.currentSet || 1, 'home', isChessOrXiangqi ? 0.5 : 1)}
                  className="w-11 h-11 rounded-2xl bg-sky-500 hover:bg-sky-400 active:scale-95 text-slate-950 flex items-center justify-center transition font-bold shadow-lg shadow-sky-500/20 cursor-pointer"
                  title={isChessOrXiangqi ? 'Tăng 0.5 điểm' : 'Tăng 1 điểm (+1)'}
                >
                  <Plus className="w-6 h-6" />
                </button>
              </div>
            </div>

            {/* Center Divider / Set Selector */}
            <div className="md:col-span-1 text-center space-y-2">
              <span className="text-xs uppercase font-extrabold tracking-wider text-slate-400 block">
                {isFootball ? 'Bàn Thắng' : isChessOrXiangqi ? 'Kết Quả Ván' : `Set ${activeMatch.timer?.currentSet || 1}`}
              </span>
              {!isFootball && !isChessOrXiangqi && (
                <div className="flex justify-center gap-1">
                  {[1, 2, 3, 4, 5].slice(0, maxSets).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        const updated: Match = {
                          ...activeMatch,
                          timer: { ...activeMatch.timer, currentSet: s },
                        };
                        onUpdateMatch(updated);
                      }}
                      className={`w-7 h-7 rounded-lg text-xs font-bold transition cursor-pointer ${
                        (activeMatch.timer?.currentSet || 1) === s
                          ? 'bg-sky-500 text-slate-950 font-black'
                          : 'bg-white/10 text-slate-300 hover:bg-white/20'
                      }`}
                      title={`Chuyển sang Set ${s}`}
                    >
                      S{s}
                    </button>
                  ))}
                </div>
              )}
              {isChessOrXiangqi && (
                <div className="flex flex-col gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => handleQuickChessResult(activeMatch, 1, 0, true)}
                    className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black transition cursor-pointer"
                  >
                    1 - 0 ({chessSideLabels.homeShort} thắng)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickChessResult(activeMatch, 0.5, 0.5, true)}
                    className="px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black transition cursor-pointer"
                  >
                    ½ - ½ (Hòa)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickChessResult(activeMatch, 0, 1, true)}
                    className="px-2 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-black transition cursor-pointer"
                  >
                    0 - 1 ({chessSideLabels.awayShort} thắng)
                  </button>
                </div>
              )}
            </div>

            {/* Team Away */}
            <div className="md:col-span-3 text-center space-y-3">
              <div className="text-lg sm:text-xl font-extrabold text-white truncate" title={activeMatch.away.name}>
                {activeMatch.away.name}
              </div>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => handleScoreChange(activeMatch.id, isFootball || isChessOrXiangqi ? 1 : activeMatch.timer?.currentSet || 1, 'away', isChessOrXiangqi ? -0.5 : -1)}
                  className="w-11 h-11 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 text-white flex items-center justify-center transition border border-white/10 cursor-pointer"
                  title="Giảm điểm"
                >
                  <Minus className="w-5 h-5" />
                </button>
                <div className="flex flex-col items-center gap-1">
                  <input
                    type="number"
                    min="0"
                    step={isChessOrXiangqi ? '0.5' : '1'}
                    value={
                      isFootball || isChessOrXiangqi
                        ? activeMatch.scores.set1.away
                        : (activeMatch.scores[`set${activeMatch.timer?.currentSet || 1}` as keyof typeof activeMatch.scores] as { home: number; away: number }).away
                    }
                    onChange={(e) => {
                      const currentSet = isFootball || isChessOrXiangqi ? 1 : activeMatch.timer?.currentSet || 1;
                      const parsed = isChessOrXiangqi ? parseFloat(e.target.value) : parseInt(e.target.value, 10);
                      handleDirectScoreSet(activeMatch.id, currentSet, 'away', parsed);
                    }}
                    className="w-24 py-2 bg-slate-950/95 rounded-2xl border-2 border-sky-400/60 text-amber-300 font-mono text-3xl font-black text-center outline-none focus:ring-4 focus:ring-sky-500/40 focus:border-sky-300 transition cursor-text selection:bg-amber-400 selection:text-slate-950"
                    title="Nhập tỉ số trực tiếp từ bàn phím hoặc dùng phím mũi tên"
                  />
                  <span className="text-[10px] text-slate-400 flex items-center gap-1">
                    <Keyboard className="w-3 h-3 text-sky-400" />
                    <span>{isChessOrXiangqi ? chessSideLabels.awayShort : 'Gõ bàn phím'}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleScoreChange(activeMatch.id, isFootball || isChessOrXiangqi ? 1 : activeMatch.timer?.currentSet || 1, 'away', isChessOrXiangqi ? 0.5 : 1)}
                  className="w-11 h-11 rounded-2xl bg-sky-500 hover:bg-sky-400 active:scale-95 text-slate-950 flex items-center justify-center transition font-bold shadow-lg shadow-sky-500/20 cursor-pointer"
                  title={isChessOrXiangqi ? 'Tăng 0.5 điểm' : 'Tăng 1 điểm (+1)'}
                >
                  <Plus className="w-6 h-6" />
                </button>
              </div>
            </div>
          </div>

          {/* Full Set Keyboard Input Matrix (hidden for Chess/Xiangqi where 1 - 0 / ½ - ½ / 0 - 1 is used) */}
          {!isChessOrXiangqi && (
          <div className="pt-4 border-t border-white/10 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between text-xs gap-2">
              <span className="font-extrabold text-sky-300 flex items-center gap-1.5 uppercase tracking-wider text-[11px] sm:text-xs">
                <Keyboard className="w-4 h-4 text-sky-400" />
                <span>Nhập Tỉ Số Trực Tiếp Các Set Bằng Bàn Phím (Dùng Phím Tab Để Chuyển Ô)</span>
              </span>
              <span className="text-slate-400 text-[11px]">
                Gõ trực tiếp tỉ số từng hiệp/set
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {[1, 2, 3, 4, 5].slice(0, isFootball ? 1 : maxSets).map((s) => {
                const setKey = `set${s}` as keyof typeof activeMatch.scores;
                const setScore = activeMatch.scores[setKey] as { home: number; away: number };
                const isCurrent = (activeMatch.timer?.currentSet || 1) === s;

                return (
                  <div
                    key={s}
                    className={`p-2.5 rounded-2xl border transition ${
                      isCurrent
                        ? 'bg-sky-950/80 border-sky-400 ring-2 ring-sky-400/40'
                        : 'bg-slate-950/60 border-white/10 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-300 mb-2">
                      <span className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${isCurrent ? 'bg-sky-400 animate-pulse' : 'bg-slate-600'}`} />
                        Set {s}
                      </span>
                      {!isFootball && (
                        <button
                          type="button"
                          onClick={() => {
                            const updated: Match = {
                              ...activeMatch,
                              timer: { ...activeMatch.timer, currentSet: s },
                            };
                            onUpdateMatch(updated);
                          }}
                          className={`text-[10px] px-1.5 py-0.5 rounded cursor-pointer ${
                            isCurrent ? 'bg-sky-500 text-slate-950 font-black' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {isCurrent ? 'Đang đấu' : 'Chọn set'}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex-1 text-center">
                        <span className="block text-[10px] text-slate-400 truncate font-semibold mb-1" title={activeMatch.home.name}>
                          {activeMatch.home.name}
                        </span>
                        <input
                          type="number"
                          min="0"
                          value={setScore?.home ?? 0}
                          onChange={(e) => handleDirectScoreSet(activeMatch.id, s, 'home', parseInt(e.target.value, 10))}
                          className="w-full py-1 text-center font-mono font-black text-lg bg-slate-900 border border-white/20 rounded-xl text-amber-300 outline-none focus:ring-2 focus:ring-sky-400 focus:border-sky-400"
                          placeholder="0"
                          title={`Điểm Set ${s} - ${activeMatch.home.name}`}
                        />
                      </div>
                      <span className="font-mono text-slate-500 font-bold text-sm pt-4">:</span>
                      <div className="flex-1 text-center">
                        <span className="block text-[10px] text-slate-400 truncate font-semibold mb-1" title={activeMatch.away.name}>
                          {activeMatch.away.name}
                        </span>
                        <input
                          type="number"
                          min="0"
                          value={setScore?.away ?? 0}
                          onChange={(e) => handleDirectScoreSet(activeMatch.id, s, 'away', parseInt(e.target.value, 10))}
                          className="w-full py-1 text-center font-mono font-black text-lg bg-slate-900 border border-white/20 rounded-xl text-amber-300 outline-none focus:ring-2 focus:ring-sky-400 focus:border-sky-400"
                          placeholder="0"
                          title={`Điểm Set ${s} - ${activeMatch.away.name}`}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Pen penalty shootout if football */}
              {isFootball && (
                <div className="p-2.5 rounded-2xl bg-slate-950/60 border border-white/10">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-300 mb-2">
                    <span>Sút Luân Lưu (Pen)</span>
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex-1 text-center">
                      <span className="block text-[10px] text-slate-400 truncate font-semibold mb-1">
                        {activeMatch.home.name}
                      </span>
                      <input
                        type="number"
                        min="0"
                        value={activeMatch.scores.pen.home}
                        onChange={(e) => handleDirectScoreSet(activeMatch.id, 'pen', 'home', parseInt(e.target.value, 10))}
                        className="w-full py-1 text-center font-mono font-black text-lg bg-slate-900 border border-white/20 rounded-xl text-amber-300 outline-none focus:ring-2 focus:ring-sky-400"
                        placeholder="0"
                        title={`Pen - ${activeMatch.home.name}`}
                      />
                    </div>
                    <span className="font-mono text-slate-500 font-bold text-sm pt-4">:</span>
                    <div className="flex-1 text-center">
                      <span className="block text-[10px] text-slate-400 truncate font-semibold mb-1">
                        {activeMatch.away.name}
                      </span>
                      <input
                        type="number"
                        min="0"
                        value={activeMatch.scores.pen.away}
                        onChange={(e) => handleDirectScoreSet(activeMatch.id, 'pen', 'away', parseInt(e.target.value, 10))}
                        className="w-full py-1 text-center font-mono font-black text-lg bg-slate-900 border border-white/20 rounded-xl text-amber-300 outline-none focus:ring-2 focus:ring-sky-400"
                        placeholder="0"
                        title={`Pen - ${activeMatch.away.name}`}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
          )}
        </div>
      )}

      {/* Matches List Filter */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 font-medium">Bảng / Vòng Đấu:</span>
          <select
            value={filterGroup}
            onChange={(e) => setFilterGroup(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold"
          >
            <option value="ALL">👉 Tất cả bảng & vòng đấu ({scopedMatches.length} trận)</option>
            <optgroup label="Vòng Bảng / Khối">
              {allAvailableGroups.map((g) => (
                <option key={g} value={g}>
                  {g} ({scopedMatches.filter((m) => m.stage === g).length} trận)
                </option>
              ))}
            </optgroup>
            {extraStages.length > 0 && (
              <optgroup label="Vòng Loại Trực Tiếp / Vòng Sau">
                {extraStages.map((s: string) => (
                  <option key={s} value={s}>
                    {s} ({scopedMatches.filter((m: Match) => m.stage === s).length} trận)
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageSchedule && filteredMatches.length > 0 && (
            <button
              type="button"
              onClick={handleToggleSelectAllMatches}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
              title={areAllFilteredMatchesSelected ? 'Bỏ chọn các trận' : 'Chọn toàn bộ trận trong danh sách lọc'}
            >
              {areAllFilteredMatchesSelected ? (
                <>
                  <CheckSquare className="w-3.5 h-3.5 text-sky-600" />
                  <span>Bỏ chọn</span>
                </>
              ) : (
                <>
                  <Square className="w-3.5 h-3.5 text-slate-400" />
                  <span>Chọn tất cả ({filteredMatches.length})</span>
                </>
              )}
            </button>
          )}

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium">Trạng thái:</span>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="LIVE">Đang thi đấu</option>
              <option value="UPCOMING">Sắp diễn ra</option>
              <option value="FINISHED">Đã kết thúc</option>
            </select>
          </div>
        </div>
      </div>

      {/* Matches Cards */}
      <div className="space-y-4">
        {filteredMatches.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 p-8 sm:p-10 text-center rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center mx-auto">
              <Calendar className="w-6 h-6" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Chưa có trận đấu nào trong lịch thi đấu
              </h4>
              <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                Ban tổ chức có thể tạo lịch thi đấu tự động theo vòng tròn bảng đấu (hỗ trợ 2 địa điểm: Điểm chính và Phân hiệu) hoặc thêm trận đấu thủ công.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {canManageSchedule ? (
                <>
                  <button
                    type="button"
                    onClick={() => setIsScheduleGeneratorModalOpen(true)}
                    className="px-5 py-2.5 bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-md cursor-pointer"
                  >
                    <Wand2 className="w-4 h-4" />
                    <span>Xếp Lịch & Tạo Vòng Đấu Ngay</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleAddNewManualMatch}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-sky-600" />
                    <span>Thêm Trận Thủ Công</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    alert('Vui lòng đăng nhập tài khoản Quản trị (Admin) hoặc Trọng tài/Thư ký ở góc trên bên phải để tạo lịch thi đấu!');
                  }}
                  className="px-5 py-2.5 bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-md cursor-pointer"
                >
                  <Lock className="w-4 h-4 text-amber-300" />
                  <span>Đăng Nhập Để Xếp Lịch Thi Đấu</span>
                </button>
              )}

              {scopedTeams.length < 2 && onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('teams')}
                  className="px-4 py-2.5 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  <span>Đăng Ký Đội / VĐV Trước ({scopedTeams.length} đội)</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          filteredMatches.map((m) => {
            const mIsChess = isMindSport(m.sportId || config.activeSportId, currentSport) || Boolean(m.isBye);
            const mChessSides = getMindSportSideLabels(m.sportId || config.activeSportId, currentSport);
            let scoreSummary = '';
            let isHomeWin = false, isAwayWin = false;

            if (mIsChess) {
              const hs = m.scores.set1.home;
              const as = m.scores.set1.away;
              const fmt = (v: number) => (v === 0.5 ? '½' : `${v}`);
              scoreSummary = m.isBye || isByeTeam(m.away) ? `${fmt(hs)} - 0` : `${fmt(hs)} - ${fmt(as)}`;
              if (hs > as) isHomeWin = true;
              else if (as > hs) isAwayWin = true;
            } else if (isFootball) {
              scoreSummary = `${m.scores.set1.home} : ${m.scores.set1.away}`;
              if (m.scores.pen.played) {
                scoreSummary += ` (Pen: ${m.scores.pen.home}-${m.scores.pen.away})`;
              }
              if (m.scores.set1.home > m.scores.set1.away) isHomeWin = true;
              else if (m.scores.set1.away > m.scores.set1.home) isAwayWin = true;
            } else {
              let hSets = 0, aSets = 0;
              for (let s = 1; s <= maxSets; s++) {
                const sc = m.scores[`set${s}` as keyof typeof m.scores] as { home: number; away: number };
                if (sc && sc.home > sc.away) hSets++;
                else if (sc && sc.away > sc.home) aSets++;
              }
              scoreSummary = `${hSets} : ${aSets}`;
              if (hSets > aSets) isHomeWin = true;
              else if (aSets > hSets) isAwayWin = true;
            }

            return (
              <div
                key={m.id}
                className={`bg-white dark:bg-slate-900 p-5 rounded-3xl border transition shadow-2xs space-y-4 ${
                  activeScoringMatchId === m.id
                    ? 'border-sky-500 ring-2 ring-sky-500/20'
                    : 'border-slate-200/80 dark:border-slate-800'
                }`}
              >
                {/* Match Header */}
                <div className="flex flex-wrap items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 gap-2">
                  <div className="flex items-center gap-2">
                    {canManageSchedule && (
                      <input
                        type="checkbox"
                        checked={selectedMatchIds.includes(m.id)}
                        onChange={() => handleToggleMatchSelect(m.id)}
                        className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 cursor-pointer mr-0.5"
                        title="Chọn trận đấu này để xóa hoặc xử lý hàng loạt"
                      />
                    )}
                    <span className="px-2.5 py-1 bg-sky-600 text-white font-bold rounded-lg text-xs">
                      {m.code}
                    </span>

                    {/* Quick Move Up/Down Buttons */}
                    {canManageSchedule && (
                      <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 border border-slate-200/80 dark:border-slate-700/80">
                        <button
                          type="button"
                          onClick={() => handleQuickShiftMatch(m.id, -1)}
                          disabled={matches.findIndex((item) => item.id === m.id) === 0}
                          className="p-1 text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 disabled:opacity-20 transition cursor-pointer"
                          title="Đổi lên trước 1 trận"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickShiftMatch(m.id, 1)}
                          disabled={matches.findIndex((item) => item.id === m.id) === matches.length - 1}
                          className="p-1 text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 disabled:opacity-20 transition cursor-pointer"
                          title="Đổi xuống sau 1 trận"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {m.stage} · {m.pitch}
                    </span>
                    <span className="text-xs text-slate-400">· {m.date || ''} {m.time}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Edit Match Schedule Button: Only Admin / Super Admin / delegated canEditSchedule */}
                    {canManageSchedule && (
                      <button
                        onClick={() => onOpenEditMatch(m)}
                        className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                        title="Chỉnh sửa lịch đấu, phân công trọng tài/thư ký & thông tin trận"
                      >
                        <Edit className="w-3.5 h-3.5 text-sky-600" />
                        <span>Sửa Lịch</span>
                      </button>
                    )}

                    {canScore && canManageMatch(m) ? (
                      <>
                        {isOfficialRole && !canScoreAll && isUserAssignedToMatch(user, m, users) && (
                          <span
                            className="px-2 py-1 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-lg text-[10px] font-bold"
                            title="Bạn được phân công nhập/sửa kết quả trận này"
                          >
                            Được phân công
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setQuickScoreMatch(m)}
                          className="px-3 py-1.5 bg-sky-50 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/70 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border border-sky-200/60 dark:border-sky-800/60"
                          title="Nhập tỉ số tất cả các set bằng bàn phím"
                        >
                          <Keyboard className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                          <span>Nhập Điểm</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveScoringMatchId(m.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                            activeScoringMatchId === m.id
                              ? 'bg-sky-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                          }`}
                        >
                          <Play className="w-3 h-3" />
                          <span>Bàn Tỉ Số</span>
                        </button>
                      </>
                    ) : (
                      canScore && !canScoreAll && (
                        <span
                          className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800/60 text-slate-500 rounded-xl text-[11px] font-medium flex items-center gap-1 border border-slate-200/60 dark:border-slate-800"
                          title="Bạn không được phân công làm trọng tài/thư ký cho trận đấu này"
                        >
                          <Lock className="w-3 h-3 text-slate-400" />
                          <span>Ngoài phân công</span>
                        </span>
                      )
                    )}

                    <button
                      onClick={() => onOpenMinutes(m)}
                      className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                      title="Xem và in biên bản thi đấu trực tiếp"
                    >
                      <FileText className="w-3.5 h-3.5 text-sky-600" />
                      <span>Biên Bản</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void exportMatchMinutesToDocx(m, config)}
                      className="px-3 py-1.5 bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/70 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border border-blue-200/60 dark:border-blue-800/60 shadow-2xs"
                      title="Tải biên bản thi đấu của trận này bằng file Word (.docx)"
                    >
                      <FileDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>Word (.docx)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void exportMatchMinutesToPdf(m, config)}
                      className="px-2.5 py-1.5 bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/70 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer border border-rose-200/60 dark:border-rose-800/60 shadow-2xs"
                      title="Tải biên bản thi đấu của trận này bằng file PDF"
                    >
                      <FileText className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                      <span>PDF</span>
                    </button>

                    {canManageSchedule && (
                      <button
                        type="button"
                        onClick={() => setMatchToDelete(m)}
                        className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-xl transition cursor-pointer"
                        title="Xóa trận đấu này"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Scoreboard Row */}
                <div className="grid grid-cols-7 items-center">
                  <div className={`col-span-3 text-right pr-4 font-bold text-sm sm:text-base ${isHomeWin ? 'text-sky-600 dark:text-sky-400 font-extrabold' : 'text-slate-800 dark:text-slate-200'}`}>
                    {mIsChess && <span className="mr-1.5 text-xs" title={mChessSides.homeLabel}>{mChessSides.homeIcon}</span>}
                    {m.home.name}
                  </div>
                  <div className="col-span-1 text-center py-2 px-3 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                      {m.isBye ? 'Bye' : 'Tỉ số'}
                    </span>
                    <span className="font-mono text-lg font-black text-slate-900 dark:text-white">
                      {scoreSummary}
                    </span>
                  </div>
                  <div className={`col-span-3 text-left pl-4 font-bold text-sm sm:text-base ${isAwayWin ? 'text-sky-600 dark:text-sky-400 font-extrabold' : 'text-slate-800 dark:text-slate-200'}`}>
                    {mIsChess && !m.isBye && !isByeTeam(m.away) && (
                      <span className="mr-1.5 text-xs" title={mChessSides.awayLabel}>{mChessSides.awayIcon}</span>
                    )}
                    {m.isBye || isByeTeam(m.away) ? (
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                        MIỄN ĐẤU (+1đ)
                      </span>
                    ) : (
                      m.away.name
                    )}
                  </div>
                </div>

                {/* Quick 1-click Chess Result Bar or Set details summary */}
                {mIsChess ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold">
                        {mChessSides.homeIcon} {mChessSides.homeShort} vs {mChessSides.awayIcon} {mChessSides.awayShort}
                      </span>
                      {m.schedulingFormat === 'swiss' && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                          Hệ Thụy Sĩ
                        </span>
                      )}
                    </div>
                    {canScore && canManageMatch(m) && !m.isBye && !isByeTeam(m.away) && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-slate-400">Chốt nhanh:</span>
                        <button
                          type="button"
                          onClick={() => handleQuickChessResult(m, 1, 0, true)}
                          className="px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800 cursor-pointer"
                        >
                          1 - 0
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickChessResult(m, 0.5, 0.5, true)}
                          className="px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-bold border border-amber-200 dark:border-amber-800 cursor-pointer"
                        >
                          ½ - ½
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickChessResult(m, 0, 1, true)}
                          className="px-2 py-0.5 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 font-bold border border-sky-200 dark:border-sky-800 cursor-pointer"
                        >
                          0 - 1
                        </button>
                      </div>
                    )}
                  </div>
                ) : !isFootball && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500">
                    {[1, 2, 3, 4, 5].slice(0, maxSets).map((s) => {
                      const sc = m.scores[`set${s}` as keyof typeof m.scores] as { home: number; away: number };
                      return (
                        <span key={s} className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80 font-mono">
                          Set {s}: {sc?.home ?? 0} - {sc?.away ?? 0}
                        </span>
                      );
                    })}
                  </div>
                )}

                {(m.lastUpdatedBy || m.createdBy) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-400 dark:text-slate-500">
                    {m.lastUpdatedBy ? (
                      <span>Cập nhật: <strong className="font-semibold text-slate-600 dark:text-slate-400">{m.lastUpdatedBy}</strong>{m.lastUpdatedAt ? ` (${m.lastUpdatedAt})` : ''}</span>
                    ) : <span />}
                    {m.createdBy && (
                      <span>Tạo: {m.createdBy}</span>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Auto Schedule & Knockout Rounds Progression Modal */}
      <ScheduleGeneratorModal
        isOpen={isScheduleGeneratorModalOpen}
        onClose={() => setIsScheduleGeneratorModalOpen(false)}
        teams={teams}
        athletes={athletes}
        matches={matches}
        tournaments={tournaments}
        config={config}
        sports={sports}
        standingsByGroup={standingsByGroup}
        onApplyMatches={(newMatches, appendMode, noticeMsg) => {
          if (onApplyMatchesBatch) {
            onApplyMatchesBatch(newMatches, appendMode, noticeMsg);
          } else {
            if (appendMode) {
              newMatches.forEach((m) => onAddMatch(m));
            } else {
              onGenerateSchedule(teams);
            }
          }
          setScheduleNotice(noticeMsg);
        }}
      />

      {/* Match Reorder Modal */}
      <MatchReorderModal
        isOpen={isReorderModalOpen}
        onClose={() => setIsReorderModalOpen(false)}
        matches={matches}
        config={config}
        onSaveReorder={(reorderedMatches, noticeMsg) => {
          if (onReorderMatches) {
            onReorderMatches(reorderedMatches, noticeMsg);
          } else if (onApplyMatchesBatch) {
            onApplyMatchesBatch(reorderedMatches, false, noticeMsg);
          }
          setScheduleNotice(noticeMsg);
        }}
      />

      {/* Delete Match Confirmation Modal */}
      {matchToDelete && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setMatchToDelete(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4 overflow-y-auto"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 my-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                  Xác Nhận Xóa Trận Đấu
                </h3>
                <p className="text-xs text-slate-400">
                  Hành động này sẽ xóa trận đấu khỏi CSDL đám mây
                </p>
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-500">Mã trận:</span>
                <span className="font-mono font-black text-slate-900 dark:text-white px-2 py-0.5 bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 rounded-md">
                  {matchToDelete.code}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-500">Cặp đấu:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {matchToDelete.home?.name || 'Đội 1'} vs {matchToDelete.away?.name || 'Đội 2'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-500">Bảng / Sân:</span>
                <span className="text-slate-600 dark:text-slate-400 font-semibold">
                  {matchToDelete.stage} · {matchToDelete.pitch}
                </span>
              </div>
              {matchToDelete.time && (
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-500">Thời gian:</span>
                  <span className="font-mono text-slate-600 dark:text-slate-400">
                    {matchToDelete.date ? `${matchToDelete.date} ` : ''}{matchToDelete.time}
                  </span>
                </div>
              )}
            </div>

            <p className="text-xs text-rose-600/90 dark:text-rose-400/90 leading-relaxed bg-rose-50 dark:bg-rose-950/40 p-3 rounded-xl border border-rose-200/60 dark:border-rose-900/60">
              ⚠️ Lưu ý: Khi xóa, toàn bộ điểm số các set và diễn biến của trận đấu này sẽ bị loại bỏ khỏi lịch thi đấu và bảng xếp hạng.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setMatchToDelete(null)}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Hủy Bỏ
              </button>
              <button
                type="button"
                onClick={() => {
                  const idToDelete = matchToDelete.id;
                  const codeToDelete = matchToDelete.code || 'Trận đấu';
                  onDeleteMatch(idToDelete);
                  setMatchToDelete(null);
                  setScheduleNotice(`Đã xóa vĩnh viễn ${codeToDelete} khỏi lịch thi đấu!`);
                }}
                className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 active:scale-95 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Xác Nhận Xóa</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dedicated Quick Keyboard Score Entry Modal */}
      {quickScoreMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 my-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/60 flex items-center justify-center text-sky-600 dark:text-sky-400">
                  <Keyboard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    Nhập Tỉ Số Từ Bàn Phím ({quickScoreMatch.code})
                  </h3>
                  <p className="text-xs text-slate-400">
                    {quickScoreMatch.home.name} vs {quickScoreMatch.away.name} ({quickScoreMatch.stage})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickScoreMatch(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-2 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Match Status selector */}
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 mb-1.5">
                  Trạng Thái Trận Đấu
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'UPCOMING', label: 'Sắp Diễn Ra' },
                    { id: 'LIVE', label: 'Đang Thi Đấu' },
                    { id: 'FINISHED', label: 'Đã Kết Thúc' },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        const updated: Match = {
                          ...quickScoreMatch,
                          status: st.id as Match['status'],
                        };
                        setQuickScoreMatch(updated);
                        onUpdateMatch(updated);
                      }}
                      className={`py-2 px-1 text-xs font-bold rounded-xl border text-center transition cursor-pointer ${
                        quickScoreMatch.status === st.id
                          ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 ring-2 ring-sky-500/20 font-black'
                          : 'border-slate-200 dark:border-slate-800 text-slate-400 hover:text-slate-600'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Set Scores Table Inputs */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <Keyboard className="w-4 h-4 text-sky-600" />
                    <span>Bảng Điểm Từng Set (Nhập Trực Tiếp Từ Bàn Phím)</span>
                  </span>
                  <span className="text-[11px] text-sky-600 dark:text-sky-400 font-semibold">Phím Tab nhảy ô</span>
                </div>

                {isChessOrXiangqi && (
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => handleQuickChessResult(quickScoreMatch, 1, 0, true)}
                      className="py-2 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                    >
                      1 - 0 ({chessSideLabels.homeShort} thắng)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickChessResult(quickScoreMatch, 0.5, 0.5, true)}
                      className="py-2 px-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
                    >
                      ½ - ½ (Hòa)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickChessResult(quickScoreMatch, 0, 1, true)}
                      className="py-2 px-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                    >
                      0 - 1 ({chessSideLabels.awayShort} thắng)
                    </button>
                  </div>
                )}

                <div className="space-y-2">
                  {[1, 2, 3, 4, 5].slice(0, isFootball || isChessOrXiangqi ? 1 : maxSets).map((s) => {
                    const setKey = `set${s}` as 'set1' | 'set2' | 'set3' | 'set4' | 'set5';
                    const setScore = quickScoreMatch.scores[setKey];

                    return (
                      <div
                        key={s}
                        className="flex items-center justify-between p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 gap-2 sm:gap-3"
                      >
                        <div className="w-14 sm:w-16 text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0">
                          {isChessOrXiangqi ? 'Ván đấu' : isFootball ? 'Tỉ số' : `Set ${s}`}
                        </div>
                        <div className="flex-1 flex items-center justify-end gap-2">
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate max-w-[90px] sm:max-w-[120px]" title={quickScoreMatch.home.name}>
                            {quickScoreMatch.home.name}
                          </span>
                          <input
                            type="number"
                            min="0"
                            step={isChessOrXiangqi ? '0.5' : '1'}
                            value={setScore?.home ?? 0}
                            onChange={(e) => {
                              const rawVal = isChessOrXiangqi
                                ? parseFloat(e.target.value)
                                : parseInt(e.target.value, 10);
                              const val = Math.max(0, isNaN(rawVal) ? 0 : rawVal);
                              const newScores = { ...quickScoreMatch.scores };
                              if (s === 1) newScores.set1 = { ...newScores.set1, home: val };
                              else if (s === 2) newScores.set2 = { ...newScores.set2, home: val };
                              else if (s === 3) newScores.set3 = { ...newScores.set3, home: val };
                              else if (s === 4) newScores.set4 = { ...newScores.set4, home: val };
                              else if (s === 5) newScores.set5 = { ...newScores.set5, home: val };

                              const updated: Match = {
                                ...quickScoreMatch,
                                status:
                                  quickScoreMatch.status === 'UPCOMING' && val > 0
                                    ? 'FINISHED'
                                    : quickScoreMatch.status,
                                scores: newScores,
                              };
                              setQuickScoreMatch(updated);
                              onUpdateMatch(updated);
                            }}
                            className="w-16 py-1.5 text-center font-mono font-black text-base bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-sky-500 selection:bg-amber-400 selection:text-slate-950"
                            title={`Điểm Set ${s} - ${quickScoreMatch.home.name}`}
                          />
                        </div>
                        <span className="text-slate-400 font-bold">:</span>
                        <div className="flex-1 flex items-center justify-start gap-2">
                          <input
                            type="number"
                            min="0"
                            step={isChessOrXiangqi ? '0.5' : '1'}
                            value={setScore?.away ?? 0}
                            onChange={(e) => {
                              const rawVal = isChessOrXiangqi
                                ? parseFloat(e.target.value)
                                : parseInt(e.target.value, 10);
                              const val = Math.max(0, isNaN(rawVal) ? 0 : rawVal);
                              const newScores = { ...quickScoreMatch.scores };
                              if (s === 1) newScores.set1 = { ...newScores.set1, away: val };
                              else if (s === 2) newScores.set2 = { ...newScores.set2, away: val };
                              else if (s === 3) newScores.set3 = { ...newScores.set3, away: val };
                              else if (s === 4) newScores.set4 = { ...newScores.set4, away: val };
                              else if (s === 5) newScores.set5 = { ...newScores.set5, away: val };

                              const updated: Match = {
                                ...quickScoreMatch,
                                status:
                                  quickScoreMatch.status === 'UPCOMING' && val > 0
                                    ? 'FINISHED'
                                    : quickScoreMatch.status,
                                scores: newScores,
                              };
                              setQuickScoreMatch(updated);
                              onUpdateMatch(updated);
                            }}
                            className="w-16 py-1.5 text-center font-mono font-black text-base bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-sky-500 selection:bg-amber-400 selection:text-slate-950"
                            title={`Điểm Set ${s} - ${quickScoreMatch.away.name}`}
                          />
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate max-w-[90px] sm:max-w-[120px]" title={quickScoreMatch.away.name}>
                            {quickScoreMatch.away.name}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {isFootball && (
                    <div className="flex items-center justify-between p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 gap-2 sm:gap-3">
                      <div className="w-14 sm:w-16 text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0">
                        Sút Pen
                      </div>
                      <div className="flex-1 flex items-center justify-end gap-2">
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate max-w-[90px] sm:max-w-[120px]">
                          {quickScoreMatch.home.name}
                        </span>
                        <input
                          type="number"
                          min="0"
                          value={quickScoreMatch.scores.pen.home}
                          onChange={(e) => {
                            const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                            const updated: Match = {
                              ...quickScoreMatch,
                              status:
                                quickScoreMatch.status === 'UPCOMING' && val > 0
                                  ? 'FINISHED'
                                  : quickScoreMatch.status,
                              scores: {
                                ...quickScoreMatch.scores,
                                pen: { ...quickScoreMatch.scores.pen, home: val, played: true },
                              },
                            };
                            setQuickScoreMatch(updated);
                            onUpdateMatch(updated);
                          }}
                          className="w-16 py-1.5 text-center font-mono font-black text-base bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                        />
                      </div>
                      <span className="text-slate-400 font-bold">:</span>
                      <div className="flex-1 flex items-center justify-start gap-2">
                        <input
                          type="number"
                          min="0"
                          value={quickScoreMatch.scores.pen.away}
                          onChange={(e) => {
                            const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                            const updated: Match = {
                              ...quickScoreMatch,
                              status:
                                quickScoreMatch.status === 'UPCOMING' && val > 0
                                  ? 'FINISHED'
                                  : quickScoreMatch.status,
                              scores: {
                                ...quickScoreMatch.scores,
                                pen: { ...quickScoreMatch.scores.pen, away: val, played: true },
                              },
                            };
                            setQuickScoreMatch(updated);
                            onUpdateMatch(updated);
                          }}
                          className="w-16 py-1.5 text-center font-mono font-black text-base bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg outline-none focus:ring-2 focus:ring-sky-500"
                        />
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate max-w-[90px] sm:max-w-[120px]">
                          {quickScoreMatch.away.name}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void exportMatchMinutesToDocx(quickScoreMatch, config)}
                    className="px-3 py-2 bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/70 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border border-blue-200/60 dark:border-blue-800/60"
                    title="Xuất biên bản trận đấu này ra file Word (.docx)"
                  >
                    <FileDown className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>Word (.docx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void exportMatchMinutesToPdf(quickScoreMatch, config)}
                    className="px-3 py-2 bg-rose-50 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/70 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border border-rose-200/60 dark:border-rose-800/60"
                    title="Xuất biên bản trận đấu này ra file PDF"
                  >
                    <FileText className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    <span>PDF</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenMinutes(quickScoreMatch)}
                    className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                    title="Mở biên bản thi đấu chính thức để xem và in"
                  >
                    <FileText className="w-4 h-4 text-sky-400" />
                    <span>In Biên Bản</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setQuickScoreMatch(null)}
                    className="px-4 py-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                    title="Thoát khỏi cửa sổ nhập điểm"
                  >
                    <X className="w-4 h-4" />
                    <span>Thoát</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const sc = quickScoreMatch.scores;
                      const hasAnyScore =
                        sc.set1.home > 0 ||
                        sc.set1.away > 0 ||
                        sc.set2.home > 0 ||
                        sc.set2.away > 0 ||
                        sc.set3.home > 0 ||
                        sc.set3.away > 0 ||
                        sc.set4.home > 0 ||
                        sc.set4.away > 0 ||
                        sc.set5.home > 0 ||
                        sc.set5.away > 0 ||
                        (sc.pen?.played && (sc.pen.home > 0 || sc.pen.away > 0));
                      const finalMatch: Match = {
                        ...quickScoreMatch,
                        status:
                          quickScoreMatch.status === 'UPCOMING' && hasAnyScore
                            ? 'FINISHED'
                            : quickScoreMatch.status,
                      };
                      onUpdateMatch(finalMatch);
                      setQuickScoreMatch(null);
                    }}
                    className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                  >
                    Hoàn Tất & Lưu
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Floating Bulk Action Bar */}
      {selectedMatchIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-slate-900/95 dark:bg-slate-800/95 backdrop-blur-md text-white px-5 py-3 rounded-2xl shadow-2xl border border-slate-700 flex flex-wrap items-center justify-between gap-4 max-w-2xl w-[92%] animate-in slide-in-from-bottom-5">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-sky-600 text-white font-extrabold text-xs flex items-center justify-center">
              {selectedMatchIds.length}
            </span>
            <span className="text-xs font-bold">
              Đã chọn {selectedMatchIds.length} / {filteredMatches.length} trận đấu
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManageSchedule && (
              <>
                <button
                  type="button"
                  onClick={() => setIsConfirmBulkDeleteModalOpen(true)}
                  className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Xóa {selectedMatchIds.length} Trận Đã Chọn</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsConfirmDeleteAllModalOpen(true)}
                  className="px-3 py-1.5 bg-rose-950/80 hover:bg-rose-900 text-rose-300 border border-rose-800/80 rounded-xl text-xs font-semibold transition cursor-pointer"
                  title="Xóa toàn bộ các trận đấu của môn thể thao hiện tại"
                >
                  <span>Xóa Toàn Bộ Lịch</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setSelectedMatchIds([])}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              Hủy chọn
            </button>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Bulk Delete Selected Matches */}
      {isConfirmBulkDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Xác nhận xóa hàng loạt {selectedMatchIds.length} trận đấu?
              </h3>
              <p className="text-xs text-slate-500">
                Thao tác này sẽ xóa vĩnh viễn các trận đấu đã chọn khỏi hệ thống giải đấu và đồng bộ hóa cơ sở dữ liệu.
              </p>
            </div>

            {/* List of matches to delete preview */}
            <div className="max-h-48 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {matches
                .filter((m) => selectedMatchIds.includes(m.id))
                .map((m) => (
                  <div key={m.id} className="p-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                        {m.code}
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {m.home.name} vs {m.away.name}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {m.stage} {m.time ? `· ${m.time}` : ''}
                    </span>
                  </div>
                ))}
            </div>

            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 rounded-xl border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300">
              ⚠️ <strong>Cảnh báo:</strong> Điểm số, set thắng, thẻ phạt và kết quả của các trận này sẽ bị xóa khỏi bảng xếp hạng giải đấu.
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsConfirmBulkDeleteModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Hủy Bỏ
              </button>
              <button
                type="button"
                onClick={handleExecuteBulkDelete}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Xác Nhận Xóa {selectedMatchIds.length} Trận</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Delete All Matches in Sport */}
      {isConfirmDeleteAllModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-rose-200 dark:border-rose-900/80 p-6 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6 text-rose-600" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Xóa TOÀN BỘ lịch thi đấu môn {currentSport?.name || 'Tất cả các môn'}?
              </h3>
              <p className="text-xs text-slate-500">
                Toàn bộ các trận đấu của môn {currentSport?.name || 'Tất cả các môn'} ({matches.filter((m) => matchesTournamentScope(m.tournamentId, config.activeTournamentId) && matchesSportScope(m.sportId, config.activeSportId)).length} trận) sẽ bị xóa hoàn toàn khỏi hệ thống.
              </p>
            </div>

            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 rounded-xl border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300 font-semibold">
              ⚠️ Thao tác này không thể hoàn tác! Bạn có thể sử dụng lại tính năng &quot;Xếp Lịch & Tạo Vòng Đấu&quot; hoặc &quot;Nhập Lịch Excel&quot; để tạo lịch mới sau khi xóa.
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsConfirmDeleteAllModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Hủy Bỏ
              </button>
              <button
                type="button"
                onClick={handleExecuteDeleteAll}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Xác Nhận Xóa Toàn Bộ</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
