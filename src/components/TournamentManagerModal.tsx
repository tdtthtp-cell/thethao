import React, { useState, useEffect } from 'react';
import {
  X,
  Trophy,
  Plus,
  Edit2,
  Trash2,
  Check,
  Crown,
  Shield,
  Users,
  Calendar,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  Athlete,
  Match,
  Team,
  Tournament,
  TournamentConfig,
  UserAccount,
  UserProfile,
} from '../types';
import {
  canManageTournament,
  DEFAULT_TOURNAMENT_ID,
  isSuperAdminUser,
  matchesTournamentScope,
} from '../services/initialData';

interface TournamentManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: TournamentConfig;
  tournaments: Tournament[];
  teams: Team[];
  athletes: Athlete[];
  matches: Match[];
  users: UserAccount[];
  currentUser: UserProfile;
  onSelectTournament: (tournamentId: string) => void;
  onSaveTournament: (tournament: Tournament) => void;
  onDeleteTournament: (tournamentId: string) => void;
  onGoToTeamsSetup?: () => void;
}

export const TournamentManagerModal: React.FC<TournamentManagerModalProps> = ({
  isOpen,
  onClose,
  config,
  tournaments,
  teams,
  athletes,
  matches,
  users,
  currentUser,
  onSelectTournament,
  onSaveTournament,
  onDeleteTournament,
  onGoToTeamsSetup,
}) => {
  const isSuperAdmin = isSuperAdminUser(currentUser);
  const isAdmin = currentUser.role === 'admin';
  const adminAccounts = users.filter((u) => u.role === 'admin' || isSuperAdminUser(u));

  const [mode, setMode] = useState<'list' | 'form'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string; showSetupHint?: boolean } | null>(null);

  const [name, setName] = useState('');
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [schoolName, setSchoolName] = useState(config.schoolName || 'THPT HUỲNH TẤN PHÁT');
  const [deptName, setDeptName] = useState(config.deptName || 'TỔ VẬT LÝ - GDTC');
  const [organizer, setOrganizer] = useState(config.organizer || 'admin');
  const [referee, setReferee] = useState(config.referee || '');
  const [secretary, setSecretary] = useState(config.secretary || '');
  const [groupsText, setGroupsText] = useState((config.customGroups || ['Khối 10', 'Khối 11', 'Khối 12']).join(', '));
  const [status, setStatus] = useState<'upcoming' | 'ongoing' | 'finished'>('ongoing');
  const [assignedAdmins, setAssignedAdmins] = useState<string[]>(['tdtt.htp@gmail.com']);

  useEffect(() => {
    if (isOpen) {
      setMode('list');
      setEditingId(null);
      setConfirmDeleteId(null);
      setNotice(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const openCreateForm = () => {
    const curYear = new Date().getFullYear();
    setEditingId(null);
    setName(`GIẢI THỂ THAO HỌC SINH NĂM ${curYear}`);
    setYear(curYear);
    setSchoolName(config.schoolName || 'THPT HUỲNH TẤN PHÁT');
    setDeptName(config.deptName || 'TỔ VẬT LÝ - GDTC');
    setOrganizer(currentUser.displayName || currentUser.username || config.organizer || 'admin');
    setReferee(config.referee || '');
    setSecretary(config.secretary || '');
    setGroupsText((config.customGroups || ['Khối 10', 'Khối 11', 'Khối 12']).join(', '));
    setStatus('ongoing');
    const defaults = Array.from(
      new Set(
        ['tdtt.htp@gmail.com', currentUser.username || currentUser.email || ''].filter(Boolean)
      )
    );
    setAssignedAdmins(defaults);
    setNotice(null);
    setMode('form');
  };

  const openEditForm = (t: Tournament) => {
    setEditingId(t.id);
    setName(t.name);
    setYear(t.year || new Date().getFullYear());
    setSchoolName(t.schoolName || config.schoolName);
    setDeptName(t.deptName || config.deptName);
    setOrganizer(t.organizer || config.organizer);
    setReferee(t.referee || config.referee);
    setSecretary(t.secretary || config.secretary);
    setGroupsText((t.customGroups && t.customGroups.length > 0 ? t.customGroups : config.customGroups).join(', '));
    setStatus(t.status || 'ongoing');
    setAssignedAdmins(
      t.adminUsernames && t.adminUsernames.length > 0
        ? t.adminUsernames
        : ['tdtt.htp@gmail.com', 'admin']
    );
    setNotice(null);
    setMode('form');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setNotice({ type: 'error', text: 'Vui lòng nhập tên giải đấu!' });
      return;
    }

    const parsedGroups = groupsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const existing = editingId ? tournaments.find((t) => t.id === editingId) : undefined;
    const nowIso = new Date().toISOString();

    const saved: Tournament = {
      id: existing?.id || `TOUR_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: name.trim(),
      year: Number(year) || new Date().getFullYear(),
      schoolName: schoolName.trim() || config.schoolName,
      deptName: deptName.trim() || config.deptName,
      organizer: organizer.trim() || config.organizer,
      referee: referee.trim(),
      secretary: secretary.trim(),
      customGroups: parsedGroups.length > 0 ? parsedGroups : ['Bảng A', 'Bảng B'],
      activeSportId: existing?.activeSportId || config.activeSportId || 'volleyball',
      adminUsernames: Array.from(new Set(['tdtt.htp@gmail.com', ...assignedAdmins])),
      status,
      createdBy: existing?.createdBy || currentUser.username || currentUser.email || 'admin',
      createdAt: existing?.createdAt || nowIso.slice(0, 10),
      updatedAt: nowIso,
    };

    onSaveTournament(saved);
    if (!editingId) {
      onSelectTournament(saved.id);
    }
    setNotice({
      type: 'success',
      text: editingId
        ? `Đã cập nhật thông tin giải "${saved.name}".`
        : `Đã tạo mới giải "${saved.name}" (không tự động nạp đội cũ). Bạn có thể chọn đội gợi ý từ giải cũ, tạo đội mới hoặc nhập VĐV cá nhân trực tiếp.`,
      showSetupHint: !editingId,
    });
    setMode('list');
  };

  const toggleAdminAssignment = (username: string) => {
    const normalized = username.trim();
    if (normalized.toLowerCase() === 'tdtt.htp@gmail.com') return; // Super Admin luôn có quyền
    setAssignedAdmins((prev) =>
      prev.includes(normalized)
        ? prev.filter((u) => u !== normalized)
        : [...prev, normalized]
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto animate-in fade-in">
      <div className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 my-6">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-600 flex items-center justify-center text-white shadow-xs shrink-0">
              <Trophy className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                Quản Lý Nhiều Giải Đấu & Phân Quyền Admin
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Super Admin quản lý toàn bộ hệ thống và phân quyền Admin phụ trách từng giải đấu riêng biệt
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Notice */}
        {notice && (
          <div
            className={`p-3 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
              notice.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400'
            }`}
          >
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{notice.text}</span>
            {notice.showSetupHint && onGoToTeamsSetup && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToTeamsSetup();
                }}
                className="ml-auto px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold shrink-0 cursor-pointer transition"
              >
                Chọn đội gợi ý / Tạo đội →
              </button>
            )}
          </div>
        )}

        {mode === 'list' ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Tổng số giải đấu:</span>
                <strong className="text-slate-900 dark:text-white tabular-nums">{tournaments.length}</strong>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    onSelectTournament('ALL');
                    onClose();
                  }}
                  className={`font-bold cursor-pointer ${
                    config.activeTournamentId === 'ALL'
                      ? 'text-sky-600 dark:text-sky-400 underline'
                      : 'text-slate-600 dark:text-slate-300 hover:text-sky-600'
                  }`}
                >
                  Xem tổng hợp tất cả giải
                </button>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  onClick={openCreateForm}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold transition shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tạo Giải Đấu Mới</span>
                </button>
              )}
            </div>

            <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
              {tournaments.map((t) => {
                const isActive = config.activeTournamentId === t.id;
                const canManageThis = canManageTournament(currentUser, t, users);
                const tTeams = teams.filter((tm) => matchesTournamentScope(tm.tournamentId, t.id, DEFAULT_TOURNAMENT_ID)).length;
                const tAthletes = athletes.filter((a) => matchesTournamentScope(a.tournamentId, t.id, DEFAULT_TOURNAMENT_ID)).length;
                const tMatches = matches.filter((m) => matchesTournamentScope(m.tournamentId, t.id, DEFAULT_TOURNAMENT_ID)).length;
                const statusLabel =
                  t.status === 'upcoming' ? 'Sắp diễn ra' : t.status === 'finished' ? 'Đã kết thúc' : 'Đang diễn ra';

                return (
                  <div
                    key={t.id}
                    className={`p-4 rounded-2xl border transition space-y-2.5 ${
                      isActive
                        ? 'border-sky-500 bg-sky-50/60 dark:bg-sky-950/30'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-black text-sm text-slate-900 dark:text-white truncate">
                            {t.name}
                          </h4>
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                            · Năm {t.year} · {statusLabel}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Shield className="w-3.5 h-3.5 text-sky-500" />
                            <strong className="text-slate-700 dark:text-slate-200">{tTeams}</strong> đội
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-emerald-500" />
                            <strong className="text-slate-700 dark:text-slate-200">{tAthletes}</strong> VĐV
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-amber-500" />
                            <strong className="text-slate-700 dark:text-slate-200">{tMatches}</strong> trận
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-semibold">Admin phụ trách:</span>{' '}
                          <span className="text-slate-700 dark:text-slate-200 font-mono">
                            {t.adminUsernames && t.adminUsernames.length > 0
                              ? t.adminUsernames.join(', ')
                              : 'tdtt.htp@gmail.com, admin'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectTournament(t.id);
                            onClose();
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                            isActive
                              ? 'bg-sky-600 text-white'
                              : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sky-700 dark:text-sky-300 hover:bg-sky-50'
                          }`}
                        >
                          {isActive ? '✓ Đang chọn' : 'Chọn giải này'}
                        </button>

                        {isAdmin && canManageThis && (
                          <button
                            type="button"
                            onClick={() => openEditForm(t)}
                            className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-sky-600 transition cursor-pointer"
                            title="Chỉnh sửa giải đấu & Admin"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {isAdmin && canManageThis && tournaments.length > 1 && (
                          confirmDeleteId === t.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteTournament(t.id);
                                  setConfirmDeleteId(null);
                                  setNotice({ type: 'success', text: `Đã xóa giải "${t.name}".` });
                                }}
                                className="px-2.5 py-1.5 rounded-xl bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                              >
                                Xác nhận xóa
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(t.id)}
                              className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                              title="Xóa giải đấu"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Tên Giải Đấu *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="VD: HỘI THAO MỪNG NGÀY NHÀ GIÁO VIỆT NAM 20.11"
                  className="w-full px-3 py-2 text-xs font-bold bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Năm tổ chức *
                </label>
                <input
                  type="number"
                  min={2020}
                  max={2050}
                  value={year}
                  onChange={(e) => setYear(parseInt(e.target.value) || new Date().getFullYear())}
                  className="w-full px-3 py-2 text-xs font-bold bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Đơn vị / Trường
                </label>
                <input
                  type="text"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Tổ chuyên môn
                </label>
                <input
                  type="text"
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Trạng thái giải
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'upcoming' | 'ongoing' | 'finished')}
                  className="w-full px-3 py-2 text-xs font-bold bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                >
                  <option value="upcoming">Sắp diễn ra</option>
                  <option value="ongoing">Đang diễn ra</option>
                  <option value="finished">Đã kết thúc</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Trưởng Ban Tổ Chức
                </label>
                <input
                  type="text"
                  value={organizer}
                  onChange={(e) => setOrganizer(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Trọng tài chính
                </label>
                <input
                  type="text"
                  value={referee}
                  onChange={(e) => setReferee(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Thư ký bàn
                </label>
                <input
                  type="text"
                  value={secretary}
                  onChange={(e) => setSecretary(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Danh sách Bảng / Khối mặc định (cách nhau bằng dấu phẩy)
              </label>
              <input
                type="text"
                value={groupsText}
                onChange={(e) => setGroupsText(e.target.value)}
                placeholder="VD: Khối 10, Khối 11, Khối 12"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
              />
            </div>

            {/* Assign Admins to Tournament */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-amber-500" />
                  Phân quyền Admin phụ trách giải đấu này
                </span>
                <span className="text-[11px] text-slate-400">
                  {isSuperAdmin ? 'Super Admin có thể phân công Admin cho từng giải' : 'Super Admin luôn có toàn quyền'}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {adminAccounts.map((acc) => {
                  const isSuper = isSuperAdminUser(acc);
                  const checked = isSuper || assignedAdmins.includes(acc.username);
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      disabled={!isSuperAdmin || isSuper}
                      onClick={() => toggleAdminAssignment(acc.username)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer disabled:cursor-default ${
                        checked
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {checked ? '✓ ' : ''}{acc.displayName} ({acc.username})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMode('list')}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
              >
                Quay lại
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Check className="w-4 h-4" />
                <span>{editingId ? 'Lưu Thay Đổi' : 'Tạo Giải Đấu'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
