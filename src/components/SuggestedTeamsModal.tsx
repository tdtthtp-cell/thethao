import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Search,
  CheckSquare,
  Square,
  Shield,
  Plus,
  CopyCheck,
  Sparkles,
  Check,
} from 'lucide-react';
import { Sport, Team, TeamGender, Tournament, TournamentConfig } from '../types';
import {
  DEFAULT_TOURNAMENT_ID,
  SUGGESTED_SCHOOL_TEAMS,
  matchesCategoryScope,
  matchesSportScope,
  matchesTournamentScope,
  sortSportsByOrder,
} from '../services/initialData';

interface SuggestedTeamsModalProps {
  isOpen: boolean;
  onClose: () => void;
  teams: Team[];
  tournaments: Tournament[];
  sports: Sport[];
  config: TournamentConfig;
  defaultTargetTournamentId?: string;
  defaultTargetSportId?: string;
  defaultTargetCategoryId?: string;
  onImportSuggestedTeams: (selectedTeams: Team[], newGroups?: string[]) => void;
  onOpenCreateNewTeam?: () => void;
}

interface CandidateTeamItem {
  key: string;
  name: string;
  group: string;
  gender: TeamGender;
  coachName: string;
  contactPhone?: string;
  color: string;
  sourceLabel: string;
  alreadyExistsInTarget: boolean;
}

export const SuggestedTeamsModal: React.FC<SuggestedTeamsModalProps> = ({
  isOpen,
  onClose,
  teams,
  tournaments,
  sports,
  config,
  defaultTargetTournamentId,
  defaultTargetSportId,
  defaultTargetCategoryId,
  onImportSuggestedTeams,
  onOpenCreateNewTeam,
}) => {
  const orderedSports = useMemo(
    () => sortSportsByOrder(sports, config.sportOrder),
    [sports, config.sportOrder]
  );

  const [targetTournamentId, setTargetTournamentId] = useState<string>(
    defaultTargetTournamentId && defaultTargetTournamentId !== 'ALL'
      ? defaultTargetTournamentId
      : config.activeTournamentId && config.activeTournamentId !== 'ALL'
      ? config.activeTournamentId
      : tournaments[0]?.id || DEFAULT_TOURNAMENT_ID
  );
  const [targetSportId, setTargetSportId] = useState<string>(
    defaultTargetSportId && defaultTargetSportId !== 'ALL'
      ? defaultTargetSportId
      : config.activeSportId && config.activeSportId !== 'ALL'
      ? config.activeSportId
      : orderedSports[0]?.id || 'volleyball'
  );
  const [targetCategoryId, setTargetCategoryId] = useState<string>(
    defaultTargetCategoryId && defaultTargetCategoryId !== 'ALL'
      ? defaultTargetCategoryId
      : config.activeCategoryId && config.activeCategoryId !== 'ALL'
      ? config.activeCategoryId
      : ''
  );

  const [sourceTab, setSourceTab] = useState<'existing_tournaments' | 'school_templates'>(
    'existing_tournaments'
  );
  const [sourceTournamentFilter, setSourceTournamentFilter] = useState<string>('ALL_OTHER');
  const [sourceSportFilter, setSourceSportFilter] = useState<string>('ALL');
  const [templateGroupFilter, setTemplateGroupFilter] = useState<string>('ALL');
  const [templateGenderOverride, setTemplateGenderOverride] = useState<'auto' | TeamGender>('auto');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());

  const targetSportObj = useMemo(
    () => orderedSports.find((s) => s.id === targetSportId) || null,
    [orderedSports, targetSportId]
  );

  const otherTournamentsWithTeams = useMemo(() => {
    return tournaments.filter((tr) => tr.id !== targetTournamentId);
  }, [tournaments, targetTournamentId]);

  useEffect(() => {
    if (isOpen) {
      const initTour =
        defaultTargetTournamentId && defaultTargetTournamentId !== 'ALL'
          ? defaultTargetTournamentId
          : config.activeTournamentId && config.activeTournamentId !== 'ALL'
          ? config.activeTournamentId
          : tournaments[0]?.id || DEFAULT_TOURNAMENT_ID;
      const initSport =
        defaultTargetSportId && defaultTargetSportId !== 'ALL'
          ? defaultTargetSportId
          : config.activeSportId && config.activeSportId !== 'ALL'
          ? config.activeSportId
          : orderedSports[0]?.id || 'volleyball';
      const initCat =
        defaultTargetCategoryId && defaultTargetCategoryId !== 'ALL'
          ? defaultTargetCategoryId
          : config.activeCategoryId && config.activeCategoryId !== 'ALL'
          ? config.activeCategoryId
          : '';

      setTargetTournamentId(initTour);
      setTargetSportId(initSport);
      setTargetCategoryId(initCat);

      const hasExternalExistingTeams = teams.some(
        (t) =>
          !matchesTournamentScope(t.tournamentId, initTour) ||
          !matchesSportScope(t.sportId, initSport)
      );
      setSourceTab(hasExternalExistingTeams ? 'existing_tournaments' : 'school_templates');
      setSourceTournamentFilter('ALL_OTHER');
      setSourceSportFilter('ALL');
      setTemplateGroupFilter('ALL');
      setTemplateGenderOverride('auto');
      setSearchQuery('');
      setSelectedKeys(new Set());
    }
  }, [
    isOpen,
    defaultTargetTournamentId,
    defaultTargetSportId,
    defaultTargetCategoryId,
    config.activeTournamentId,
    config.activeSportId,
    config.activeCategoryId,
    tournaments,
    orderedSports,
    teams,
  ]);

  // Teams already existing in the exact target scope
  const targetExistingNameSet = useMemo(() => {
    const names = new Set<string>();
    teams.forEach((t) => {
      if (
        matchesTournamentScope(t.tournamentId, targetTournamentId) &&
        matchesSportScope(t.sportId, targetSportId) &&
        matchesCategoryScope(
          t.categoryId,
          t.gender,
          targetCategoryId || 'ALL',
          targetSportObj
        )
      ) {
        names.add(`${t.name.trim().toLowerCase()}__${(t.group || '').trim().toLowerCase()}`);
      }
    });
    return names;
  }, [teams, targetTournamentId, targetSportId, targetCategoryId, targetSportObj]);

  // Candidate list from existing teams (other tournaments or other sports/categories)
  const existingCandidates = useMemo<CandidateTeamItem[]>(() => {
    const seen = new Map<string, CandidateTeamItem>();

    teams.forEach((t) => {
      const tTourId = t.tournamentId && t.tournamentId.trim() !== '' ? t.tournamentId : DEFAULT_TOURNAMENT_ID;
      const tSportId = t.sportId && t.sportId.trim() !== '' ? t.sportId : 'volleyball';

      // Exclude teams already in exact same target tournament + sport + category
      const sameTour = tTourId === targetTournamentId;
      const sameSport = tSportId === targetSportId;
      const sameCat =
        !targetCategoryId ||
        matchesCategoryScope(t.categoryId, t.gender, targetCategoryId, targetSportObj);
      if (sameTour && sameSport && sameCat) return;

      if (sourceTournamentFilter === 'ALL_OTHER') {
        // Prefer teams from other tournaments; if filtering to all, still allow other sports
      } else if (tTourId !== sourceTournamentFilter) {
        return;
      }

      if (sourceSportFilter !== 'ALL' && tSportId !== sourceSportFilter) {
        return;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        if (
          !t.name.toLowerCase().includes(q) &&
          !(t.group || '').toLowerCase().includes(q) &&
          !(t.coachName || '').toLowerCase().includes(q)
        ) {
          return;
        }
      }

      const tourObj = tournaments.find((tr) => tr.id === tTourId);
      const sportObj = orderedSports.find((sp) => sp.id === tSportId);
      const sourceLabel = `${tourObj?.name || t.tournamentName || 'Giải trước'} · ${
        sportObj?.name || tSportId
      }${t.categoryName ? ` (${t.categoryName})` : ''}`;

      const dedupKey = `${t.name.trim().toLowerCase()}__${(t.group || '').trim().toLowerCase()}__${(
        t.gender || 'male'
      ).toString()}`;
      if (!seen.has(dedupKey)) {
        const targetDupKey = `${t.name.trim().toLowerCase()}__${(t.group || '').trim().toLowerCase()}`;
        seen.set(dedupKey, {
          key: `EXIST_${t.id}`,
          name: t.name.trim(),
          group: t.group || 'Khối 10',
          gender: (t.gender as TeamGender) || 'male',
          coachName: t.coachName || 'Giáo viên phụ trách',
          contactPhone: t.contactPhone,
          color: t.color || (t.gender === 'female' ? '#e11d48' : '#0284c7'),
          sourceLabel,
          alreadyExistsInTarget: targetExistingNameSet.has(targetDupKey),
        });
      }
    });

    return Array.from(seen.values());
  }, [
    teams,
    targetTournamentId,
    targetSportId,
    targetCategoryId,
    targetSportObj,
    sourceTournamentFilter,
    sourceSportFilter,
    searchQuery,
    tournaments,
    orderedSports,
    targetExistingNameSet,
  ]);

  // Candidate list from curated school class suggestions
  const templateGroups = useMemo(
    () => Array.from(new Set(SUGGESTED_SCHOOL_TEAMS.map((s) => s.group))),
    []
  );

  const templateCandidates = useMemo<CandidateTeamItem[]>(() => {
    const targetCatObj = targetSportObj?.categories?.find((c) => c.id === targetCategoryId);
    const inferredGender: TeamGender =
      templateGenderOverride !== 'auto'
        ? templateGenderOverride
        : targetCatObj?.gender === 'female'
        ? 'female'
        : targetCatObj?.gender === 'mixed'
        ? 'mixed'
        : 'male';

    return SUGGESTED_SCHOOL_TEAMS.filter((tpl) => {
      if (templateGroupFilter !== 'ALL' && tpl.group !== templateGroupFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        if (!tpl.name.toLowerCase().includes(q) && !tpl.group.toLowerCase().includes(q)) {
          return false;
        }
      }
      return true;
    }).map((tpl) => {
      const targetDupKey = `${tpl.name.trim().toLowerCase()}__${tpl.group.trim().toLowerCase()}`;
      return {
        key: `TPL_${tpl.name}_${tpl.group}`,
        name: tpl.name,
        group: tpl.group,
        gender: templateGenderOverride !== 'auto' ? inferredGender : targetCatObj?.gender || tpl.gender,
        coachName: tpl.coachName || 'Giáo viên phụ trách',
        color:
          (templateGenderOverride !== 'auto' ? inferredGender : targetCatObj?.gender || tpl.gender) === 'female'
            ? '#e11d48'
            : tpl.color || '#0284c7',
        sourceLabel: `Gợi ý lớp mẫu · ${tpl.group}`,
        alreadyExistsInTarget: targetExistingNameSet.has(targetDupKey),
      };
    });
  }, [
    templateGroupFilter,
    searchQuery,
    targetSportObj,
    targetCategoryId,
    templateGenderOverride,
    targetExistingNameSet,
  ]);

  const activeCandidates =
    sourceTab === 'existing_tournaments' ? existingCandidates : templateCandidates;

  const selectableCandidates = useMemo(
    () => activeCandidates.filter((c) => !c.alreadyExistsInTarget),
    [activeCandidates]
  );

  const selectedCount = useMemo(
    () => activeCandidates.filter((c) => selectedKeys.has(c.key) && !c.alreadyExistsInTarget).length,
    [activeCandidates, selectedKeys]
  );

  const handleToggleItem = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleSelectAllAvailable = () => {
    if (selectedCount === selectableCandidates.length && selectableCandidates.length > 0) {
      setSelectedKeys((prev) => {
        const next = new Set(prev);
        selectableCandidates.forEach((c) => next.delete(c.key));
        return next;
      });
    } else {
      setSelectedKeys((prev) => {
        const next = new Set(prev);
        selectableCandidates.forEach((c) => next.add(c.key));
        return next;
      });
    }
  };

  const handleConfirmImport = () => {
    const picked = activeCandidates.filter(
      (c) => selectedKeys.has(c.key) && !c.alreadyExistsInTarget
    );
    if (picked.length === 0) return;

    const targetTour = tournaments.find((tr) => tr.id === targetTournamentId);
    const targetCat = targetSportObj?.categories?.find((c) => c.id === targetCategoryId);

    const newTeams: Team[] = picked.map((item, idx) => ({
      id: `T_${Date.now()}_${Math.random().toString(36).substring(2, 6)}_${idx + 1}`,
      tournamentId: targetTournamentId,
      tournamentName: targetTour?.name || config.tournamentName,
      sportId: targetSportId,
      categoryId: targetCategoryId || undefined,
      categoryName: targetCat?.name || undefined,
      name: item.name,
      group: item.group,
      gender: item.gender,
      coachName: item.coachName,
      contactPhone: item.contactPhone,
      color: item.color,
    }));

    const newGroups = Array.from(new Set(newTeams.map((t) => t.group))).filter(
      (g) => !config.customGroups.includes(g)
    );

    onImportSuggestedTeams(newTeams, newGroups);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-4xl max-h-[92vh] bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <CopyCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                Chọn Đội Có Sẵn &amp; Gợi Ý Từ Giải Cũ
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Các đội từ giải cũ chỉ đóng vai trò gợi ý. Ban tổ chức tùy chọn các đội muốn tham gia giải mới hoặc tạo đội mới hoàn toàn.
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

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
          {/* Target Scope Selectors */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-950/60 rounded-2xl border border-slate-200/80 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
            {tournaments.length > 0 && (
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                  Đưa vào Giải Đấu
                </label>
                <select
                  value={targetTournamentId}
                  onChange={(e) => {
                    setTargetTournamentId(e.target.value);
                    setSelectedKeys(new Set());
                  }}
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 outline-none"
                >
                  {tournaments.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.name} ({tr.year})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                Môn Thi Đấu
              </label>
              <select
                value={targetSportId}
                onChange={(e) => {
                  setTargetSportId(e.target.value);
                  setTargetCategoryId('');
                  setSelectedKeys(new Set());
                }}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 outline-none"
              >
                {orderedSports.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                Nội Dung Thi Đấu
              </label>
              <select
                value={targetCategoryId}
                onChange={(e) => {
                  setTargetCategoryId(e.target.value);
                  setSelectedKeys(new Set());
                }}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 outline-none"
              >
                <option value="">Chung / Tất cả nội dung</option>
                {(targetSportObj?.categories || []).map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Source Switcher */}
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700 text-xs font-bold">
            <button
              type="button"
              onClick={() => setSourceTab('existing_tournaments')}
              className={`flex-1 py-2 px-3 rounded-xl transition flex items-center justify-center gap-2 cursor-pointer ${
                sourceTab === 'existing_tournaments'
                  ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>Đội Từ Giải Đấu Khác / Đã Có ({existingCandidates.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSourceTab('school_templates')}
              className={`flex-1 py-2 px-3 rounded-xl transition flex items-center justify-center gap-2 cursor-pointer ${
                sourceTab === 'school_templates'
                  ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Gợi Ý Lớp / Đội Mẫu ({templateCandidates.length})</span>
            </button>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm nhanh theo tên đội, lớp, bảng..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            {sourceTab === 'existing_tournaments' ? (
              <>
                {otherTournamentsWithTeams.length > 0 && (
                  <select
                    value={sourceTournamentFilter}
                    onChange={(e) => setSourceTournamentFilter(e.target.value)}
                    className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold"
                  >
                    <option value="ALL_OTHER">Tất cả giải đấu / môn khác</option>
                    {otherTournamentsWithTeams.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        Từ giải: {tr.name} ({tr.year})
                      </option>
                    ))}
                  </select>
                )}

                <select
                  value={sourceSportFilter}
                  onChange={(e) => setSourceSportFilter(e.target.value)}
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold"
                >
                  <option value="ALL">Tất cả môn nguồn</option>
                  {orderedSports.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      Môn nguồn: {sp.name}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <>
                <select
                  value={templateGroupFilter}
                  onChange={(e) => setTemplateGroupFilter(e.target.value)}
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold"
                >
                  <option value="ALL">Tất cả khối / bảng gợi ý</option>
                  {templateGroups.map((grp) => (
                    <option key={grp} value={grp}>
                      {grp}
                    </option>
                  ))}
                </select>

                <select
                  value={templateGenderOverride}
                  onChange={(e) =>
                    setTemplateGenderOverride(e.target.value as 'auto' | TeamGender)
                  }
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold"
                >
                  <option value="auto">Giới tính: Theo nội dung / mặc định</option>
                  <option value="male">Đặt tất cả là Đội Nam</option>
                  <option value="female">Đặt tất cả là Đội Nữ</option>
                  <option value="mixed">Đặt tất cả là Đội Hỗn hợp</option>
                </select>
              </>
            )}

            {selectableCandidates.length > 0 && (
              <button
                type="button"
                onClick={handleSelectAllAvailable}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {selectedCount === selectableCandidates.length ? (
                  <>
                    <CheckSquare className="w-3.5 h-3.5 text-sky-600" />
                    <span>Bỏ chọn tất cả</span>
                  </>
                ) : (
                  <>
                    <Square className="w-3.5 h-3.5 text-slate-400" />
                    <span>Chọn tất cả ({selectableCandidates.length})</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Candidate List */}
          {activeCandidates.length === 0 ? (
            <div className="p-10 text-center border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/60 dark:bg-slate-950/40 space-y-2">
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                {sourceTab === 'existing_tournaments'
                  ? 'Chưa có đội nào từ giải đấu khác hoặc môn khác để gợi ý'
                  : 'Không tìm thấy đội gợi ý phù hợp bộ lọc'}
              </p>
              <p className="text-xs text-slate-500">
                {sourceTab === 'existing_tournaments'
                  ? 'Bạn có thể chuyển sang tab "Gợi Ý Lớp / Đội Mẫu" hoặc tạo đội mới trực tiếp.'
                  : 'Thử xóa từ khóa tìm kiếm hoặc tạo đội mới theo tên tùy chỉnh.'}
              </p>
              {sourceTab === 'existing_tournaments' && (
                <button
                  type="button"
                  onClick={() => setSourceTab('school_templates')}
                  className="mt-2 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Xem Gợi Ý Lớp / Đội Mẫu
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
              {activeCandidates.map((item) => {
                const isChecked = selectedKeys.has(item.key) && !item.alreadyExistsInTarget;
                const genderText =
                  item.gender === 'female' ? 'Nữ' : item.gender === 'mixed' ? 'Hỗn hợp' : 'Nam';

                return (
                  <button
                    key={item.key}
                    type="button"
                    disabled={item.alreadyExistsInTarget}
                    onClick={() => handleToggleItem(item.key)}
                    className={`p-3 rounded-2xl border text-left transition flex items-start gap-2.5 ${
                      item.alreadyExistsInTarget
                        ? 'bg-slate-50 dark:bg-slate-950/50 border-slate-200 dark:border-slate-800 opacity-60 cursor-not-allowed'
                        : isChecked
                        ? 'bg-sky-50/70 dark:bg-sky-950/40 border-sky-500 ring-1 ring-sky-500/30 cursor-pointer'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-sky-400 cursor-pointer'
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded mt-0.5 flex items-center justify-center shrink-0 border ${
                        item.alreadyExistsInTarget
                          ? 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700'
                          : isChecked
                          ? 'bg-sky-600 border-sky-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {isChecked && <Check className="w-3 h-3" />}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                          {item.name}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {item.group} · {genderText}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                        {item.alreadyExistsInTarget ? 'Đã có trong giải đích' : item.sourceLabel}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span>
              Đã chọn <strong className="text-sky-600 dark:text-sky-400 font-bold tabular-nums">{selectedCount}</strong> đội gợi ý
            </span>
            {onOpenCreateNewTeam && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCreateNewTeam();
                }}
                className="text-sky-600 dark:text-sky-400 hover:underline font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Hoặc Tạo Đội Mới Thủ Công</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={handleConfirmImport}
              className="px-5 py-2 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <CopyCheck className="w-4 h-4" />
              <span>Thêm {selectedCount} Đội Đã Chọn Vào Giải</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
