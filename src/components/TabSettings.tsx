import React, { useState } from 'react';
import {
  Sliders,
  School,
  Shield,
  Palette,
  RotateCcw,
  Plus,
  X,
  Check,
  Trophy,
  Edit2,
  Trash2,
  UserPlus,
  MapPin,
  ChevronUp,
  ChevronDown,
  ArrowUpDown,
  Crown,
  Flame,
} from 'lucide-react';
import {
  RankingCriterionConfig,
  RankingCriterionRule,
  SetPointRules,
  Sport,
  Tournament,
  TournamentConfig,
  UserAccount,
  UserProfile,
  UserRole,
} from '../types';
import {
  canManageTournament,
  DEFAULT_RANKING_CRITERIA,
  DEFAULT_SET_POINT_RULES,
  DEFAULT_VENUES,
  getEffectiveSetPointRules,
  getRoleLabel,
  isSuperAdminUser,
  sortSportsByOrder,
} from '../services/initialData';
import {
  RANKING_RULE_OPTIONS,
  getRuleForCriterion,
  getDirectionForCriterion,
} from './TabStandings';

interface TabSettingsProps {
  config: TournamentConfig;
  tournaments?: Tournament[];
  sports: Sport[];
  users: UserAccount[];
  currentUser: UserProfile;
  onUpdateConfig: (newConfig: TournamentConfig) => void;
  onSelectTournament?: (tournamentId: string) => void;
  onOpenTournamentManager?: () => void;
  onOpenAddSport: () => void;
  onOpenEditSport: (sport: Sport) => void;
  onDeleteSport: (sportId: string) => void;
  onSaveUser: (user: UserAccount) => void;
  onDeleteUser: (userId: string) => void;
  onResetDemoData: () => void;
}

export const TabSettings: React.FC<TabSettingsProps> = ({
  config,
  tournaments = [],
  sports,
  users,
  currentUser,
  onUpdateConfig,
  onSelectTournament,
  onOpenTournamentManager,
  onOpenAddSport,
  onOpenEditSport,
  onDeleteSport,
  onSaveUser,
  onDeleteUser,
  onResetDemoData,
}) => {
  const [newGroupInput, setNewGroupInput] = useState('');
  const [newAccUser, setNewAccUser] = useState('');
  const [newAccName, setNewAccName] = useState('');
  const [newAccRole, setNewAccRole] = useState<UserRole>('referee');
  const [newAccPass, setNewAccPass] = useState('');
  const [newAccAssignedSports, setNewAccAssignedSports] = useState<string[]>(['volleyball']);
  const [newAccAssignedCategories, setNewAccAssignedCategories] = useState<string[]>(['Nam', 'Nữ']);
  const [newAccAssignedTournaments, setNewAccAssignedTournaments] = useState<string[]>([]);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [resetPassInput, setResetPassInput] = useState('');
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [statusNotice, setStatusNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Ranking criteria add/edit states
  const [editingCritId, setEditingCritId] = useState<string | null>(null);
  const [editCritLabel, setEditCritLabel] = useState('');
  const [editCritRule, setEditCritRule] = useState<RankingCriterionRule>('points');
  const [editCritDir, setEditCritDir] = useState<'desc' | 'asc'>('desc');
  const [editCritDesc, setEditCritDesc] = useState('');
  const [showAddCritForm, setShowAddCritForm] = useState(false);
  const [newCritLabel, setNewCritLabel] = useState('');
  const [newCritRule, setNewCritRule] = useState<RankingCriterionRule>('matches_won');
  const [newCritDir, setNewCritDir] = useState<'desc' | 'asc'>('desc');
  const [newCritDesc, setNewCritDesc] = useState('');

  const [newAccCanSyncFirestore, setNewAccCanSyncFirestore] = useState(false);
  const [newAccCanEditSchedule, setNewAccCanEditSchedule] = useState(false);
  const [newAccCanEditScores, setNewAccCanEditScores] = useState(false);

  const isAdmin = currentUser.role === 'admin' || isSuperAdminUser(currentUser);
  const isSuperAdmin = isSuperAdminUser(currentUser);
  const canManage = isAdmin;

  const handleChange = (key: keyof TournamentConfig, value: unknown) => {
    onUpdateConfig({
      ...config,
      [key]: value,
    });
  };

  const handleAddGroup = () => {
    const val = newGroupInput.trim();
    if (val && !config.customGroups.includes(val)) {
      onUpdateConfig({
        ...config,
        customGroups: [...config.customGroups, val],
      });
      setNewGroupInput('');
    }
  };

  const handleRemoveGroup = (groupToRemove: string) => {
    onUpdateConfig({
      ...config,
      customGroups: config.customGroups.filter((g) => g !== groupToRemove),
    });
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusNotice(null);
    if (!newAccUser.trim() || !newAccPass.trim()) {
      setStatusNotice({ type: 'error', text: 'Vui lòng điền đủ tên đăng nhập & mật khẩu!' });
      return;
    }
    if (users.length >= 30) {
      setStatusNotice({
        type: 'error',
        text: 'Hệ thống đã đạt giới hạn tối đa 30 tài khoản người dùng! Vui lòng xóa bớt tài khoản nếu muốn cấp thêm.',
      });
      return;
    }
    const exists = users.some(
      (u) => u.username.toLowerCase() === newAccUser.trim().toLowerCase()
    );
    if (exists) {
      setStatusNotice({
        type: 'error',
        text: `Tên đăng nhập "${newAccUser.trim()}" đã tồn tại! Vui lòng chọn tên đăng nhập khác.`,
      });
      return;
    }

    const newAcc: UserAccount = {
      id: 'U_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      username: newAccUser.trim(),
      password: newAccPass.trim(),
      displayName: newAccName.trim() || newAccUser.trim(),
      role: newAccRole,
      title: getRoleLabel(newAccRole),
      assignedSports: newAccRole === 'referee' || newAccRole === 'secretary' ? newAccAssignedSports : undefined,
      assignedCategories: newAccRole === 'referee' || newAccRole === 'secretary' ? newAccAssignedCategories : undefined,
      assignedTournaments:
        newAccAssignedTournaments.length > 0 ? newAccAssignedTournaments : undefined,
      createdAt: new Date().toISOString().slice(0, 10),
      canSyncFirestore: isSuperAdmin ? newAccCanSyncFirestore : false,
      canEditSchedule: newAccRole === 'admin' ? true : newAccCanEditSchedule,
      canEditScores: newAccRole === 'admin' ? true : newAccCanEditScores,
    };
    onSaveUser(newAcc);
    setNewAccUser('');
    setNewAccName('');
    setNewAccPass('');
    setNewAccAssignedTournaments([]);
    setNewAccCanSyncFirestore(false);
    setNewAccCanEditSchedule(false);
    setNewAccCanEditScores(false);
    setStatusNotice({
      type: 'success',
      text: `Đã cấp tài khoản "${newAcc.username}" (${newAcc.displayName}) thành công! (${users.length + 1}/30 tài khoản).`,
    });
  };

  return (
    <div className="space-y-6">
      {/* Settings Header */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Sliders className="w-5 h-5 text-sky-600" />
            Cấu Hình Giải Đấu & Quản Trị Hệ Thống
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Quản lý nhiều giải đấu, môn thi đấu, phân quyền Super Admin / Admin, tiêu chí xếp hạng và đồng bộ thời gian thực
          </p>
        </div>
      </div>

      {/* MULTI-TOURNAMENT MANAGEMENT OVERVIEW */}
      {tournaments.length > 0 && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 gap-2">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                Quản Lý Nhiều Giải Đấu & Phân Quyền Admin Giải ({tournaments.length})
              </h3>
              <p className="text-xs text-slate-400">
                Super Admin quản lý toàn bộ giải đấu; Admin phụ trách các giải được phân công
              </p>
            </div>

            {isAdmin && onOpenTournamentManager && (
              <button
                type="button"
                onClick={onOpenTournamentManager}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Quản Lý / Tạo Giải Đấu</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {tournaments.map((t) => {
              const isActive = config.activeTournamentId === t.id;
              const manageable = canManageTournament(currentUser, t, users);
              return (
                <div
                  key={t.id}
                  className={`p-4 rounded-2xl border transition flex flex-col justify-between gap-2.5 ${
                    isActive
                      ? 'border-sky-500 bg-sky-50/60 dark:bg-sky-950/40'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-sm text-slate-900 dark:text-white line-clamp-1">
                        {t.name}
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                        {t.year}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                      Admin: {t.adminUsernames?.join(', ') || 'tdtt.htp@gmail.com, admin'}
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-slate-800 text-xs">
                    {onSelectTournament && (
                      <button
                        type="button"
                        onClick={() => onSelectTournament(t.id)}
                        className={`font-bold cursor-pointer ${
                          isActive
                            ? 'text-sky-700 dark:text-sky-300'
                            : 'text-sky-600 dark:text-sky-400 hover:underline'
                        }`}
                      >
                        {isActive ? '✓ Đang làm việc' : 'Chuyển sang giải này'}
                      </button>
                    )}
                    {isAdmin && manageable && onOpenTournamentManager && (
                      <button
                        type="button"
                        onClick={onOpenTournamentManager}
                        className="text-slate-500 hover:text-sky-600 text-[11px] font-semibold cursor-pointer"
                      >
                        Chỉnh sửa
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* DYNAMIC SPORTS DISCIPLINE MANAGEMENT */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 gap-2">
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-sky-600" />
              Sắp Xếp & Quản Lý Môn Thi Đấu
            </h3>
            <p className="text-xs text-slate-400">
              Sắp xếp thứ tự hiển thị trên thanh điều hướng, thêm/sửa môn thi đấu, số ván và nội dung
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAddSport}
              className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm Môn Thi Đấu Mới</span>
            </button>
          )}
        </div>

        {(() => {
          const orderedSports = sortSportsByOrder(sports, config.sportOrder);
          const handleMoveSport = (index: number, dir: -1 | 1) => {
            const targetIdx = index + dir;
            if (targetIdx < 0 || targetIdx >= orderedSports.length) return;
            const ids = orderedSports.map((s) => s.id);
            const tmp = ids[index];
            ids[index] = ids[targetIdx];
            ids[targetIdx] = tmp;
            onUpdateConfig({ ...config, sportOrder: ids });
          };

          return (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {orderedSports.map((sp, idx) => {
                const isActive = config.activeSportId === sp.id;
                const catCount = sp.categories?.length || 0;
                const catPreview = sp.categories?.map((c) => c.name).join(' · ');

                return (
                  <div
                    key={sp.id}
                    className={`p-4 rounded-2xl border transition flex flex-col justify-between gap-3 ${
                      isActive
                        ? 'border-sky-500 bg-sky-50/60 dark:bg-sky-950/40'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-mono tabular-nums text-slate-400">
                            #{(idx + 1).toString().padStart(2, '0')}
                          </div>
                          <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                            {sp.name}
                          </div>
                        </div>
                        {isAdmin && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleMoveSport(idx, -1)}
                              disabled={idx === 0}
                              className="p-1 text-slate-400 hover:text-sky-600 disabled:opacity-30 rounded cursor-pointer"
                              title="Đưa lên trước"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveSport(idx, 1)}
                              disabled={idx === orderedSports.length - 1}
                              className="p-1 text-slate-400 hover:text-sky-600 disabled:opacity-30 rounded cursor-pointer"
                              title="Đưa xuống sau"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>{sp.maxSets} {sp.id === 'xiangqi' || sp.id === 'chess' ? 'ván' : 'set'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{sp.pointScheme === 'standard' ? 'Quy chuẩn' : 'Điểm cố định'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{catCount} nội dung</span>
                      </div>

                      {catPreview && (
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-1" title={catPreview}>
                          {catPreview}
                        </div>
                      )}
                    </div>

                    <div className="pt-2.5 flex items-center justify-between border-t border-slate-200/70 dark:border-slate-800 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateConfig({
                            ...config,
                            activeSportId: sp.id,
                            activeCategoryId: 'ALL',
                          })
                        }
                        className={`text-xs font-bold cursor-pointer ${
                          isActive
                            ? 'text-sky-700 dark:text-sky-300'
                            : 'text-sky-600 dark:text-sky-400 hover:underline'
                        }`}
                      >
                        {isActive ? '✓ Đang chọn' : 'Chọn môn này'}
                      </button>

                      {isAdmin && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenEditSport(sp)}
                            className="p-1.5 text-slate-500 hover:text-sky-600 rounded cursor-pointer"
                            title="Sửa môn thi đấu"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {orderedSports.length > 1 && (
                            <button
                              type="button"
                              onClick={() => onDeleteSport(sp.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                              title="Xóa môn thi đấu"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>

      {/* USER MANAGEMENT & ROLE-BASED ACCESS CONTROL */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-5">
        <div className="flex flex-wrap items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 gap-2">
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Shield className="w-4 h-4 text-sky-600" />
              <span>Phân Quyền Người Dùng, Mật Khẩu & Quyền Đồng Bộ Firestore</span>
            </h3>
            <p className="text-xs text-slate-400">
              Chỉ <strong>Super Admin (tdtt.htp@gmail.com)</strong> hoặc người dùng được Super Admin phân quyền mới có thể đồng bộ dữ liệu lên Cloud Firestore
            </p>
          </div>
          {isSuperAdmin ? (
            <span className="px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700 text-xs font-extrabold flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5 text-amber-600" />
              <span>Đang đăng nhập quyền Super Admin (tdtt.htp@gmail.com)</span>
            </span>
          ) : (
            <span className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold">
              Quyền phân quyền Firestore: Chỉ dành cho Super Admin (tdtt.htp@gmail.com)
            </span>
          )}
        </div>

        {isAdmin ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Create User Form */}
            <form onSubmit={handleCreateUser} className="p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-sky-500" />
                Cấp Tài Khoản Mới
              </div>

              {statusNotice && (
                <div
                  className={`p-2.5 rounded-xl text-xs font-medium border ${
                    statusNotice.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                      : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                  }`}
                >
                  {statusNotice.text}
                </div>
              )}

              <div>
                <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Tên đăng nhập *</label>
                <input
                  type="text"
                  required
                  value={newAccUser}
                  onChange={(e) => setNewAccUser(e.target.value)}
                  placeholder="VD: trongtai_2"
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Họ tên hiển thị</label>
                <input
                  type="text"
                  value={newAccName}
                  onChange={(e) => setNewAccName(e.target.value)}
                  placeholder="VD: Trọng tài Trần Văn C"
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Vai trò phân quyền</label>
                <select
                  value={newAccRole}
                  onChange={(e) => setNewAccRole(e.target.value as UserRole)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg outline-none"
                >
                  <option value="admin">Quản Trị Viên (Admin)</option>
                  <option value="referee">Trọng Tài Chính</option>
                  <option value="secretary">Thư Ký Bàn</option>
                  <option value="athlete">Đội Trưởng / VĐV</option>
                  <option value="member">Thành Viên (Xem & In Lịch)</option>
                  <option value="viewer">Khách Xem</option>
                </select>
              </div>

              {/* Assignment controls for Referee / Secretary */}
              {(newAccRole === 'referee' || newAccRole === 'secretary') && (
                <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="text-[11px] font-bold text-sky-700 dark:text-sky-300">
                    Phân Công Nhiệm Vụ Quản Lý
                  </div>

                  {/* Sports Assignment */}
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                      Môn thi đấu phụ trách:
                    </label>
                    <div className="flex flex-wrap gap-1">
                      {sports.map((sp) => {
                        const checked = newAccAssignedSports.includes(sp.id);
                        return (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() => {
                              if (checked) {
                                if (newAccAssignedSports.length > 1) {
                                  setNewAccAssignedSports(newAccAssignedSports.filter((id) => id !== sp.id));
                                }
                              } else {
                                setNewAccAssignedSports([...newAccAssignedSports, sp.id]);
                              }
                            }}
                            className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                              checked
                                ? 'bg-sky-600 text-white border-sky-600'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {checked ? '✓ ' : ''}{sp.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Categories Assignment */}
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                      Nội dung phụ trách:
                    </label>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => setNewAccAssignedCategories([])}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                          newAccAssignedCategories.length === 0
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        Tất cả nội dung
                      </button>
                      {/* Aggregate categories from assigned sports */}
                      {Array.from(
                        new Set(
                          sports
                            .filter((s) => newAccAssignedSports.includes(s.id))
                            .flatMap((s) => s.categories || [])
                            .map((c) => c.name)
                        )
                      ).map((catName) => {
                        const checked = newAccAssignedCategories.includes(catName);
                        return (
                          <button
                            key={catName}
                            type="button"
                            onClick={() => {
                              if (checked) {
                                setNewAccAssignedCategories(newAccAssignedCategories.filter((c) => c !== catName));
                              } else {
                                setNewAccAssignedCategories([...newAccAssignedCategories, catName]);
                              }
                            }}
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                              checked
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {checked ? '✓ ' : ''}{catName}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Assigned Tournaments for Admin / Referee / Secretary */}
              {tournaments.length > 0 && newAccRole !== 'viewer' && (
                <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="text-[10px] uppercase font-bold text-slate-400">
                    Giải đấu được phân công (để trống = tất cả):
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {tournaments.map((t) => {
                      const checked = newAccAssignedTournaments.includes(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            if (checked) {
                              setNewAccAssignedTournaments(newAccAssignedTournaments.filter((id) => id !== t.id));
                            } else {
                              setNewAccAssignedTournaments([...newAccAssignedTournaments, t.id]);
                            }
                          }}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                            checked
                              ? 'bg-amber-600 text-white border-amber-600'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {checked ? '✓ ' : ''}{t.name} ({t.year})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Mật khẩu cấp *</label>
                <input
                  type="password"
                  required
                  value={newAccPass}
                  onChange={(e) => setNewAccPass(e.target.value)}
                  placeholder="Mật khẩu..."
                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg outline-none"
                />
              </div>

              {newAccRole !== 'admin' && newAccRole !== 'viewer' && (
                <div className="space-y-1.5 p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl">
                  <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={newAccCanEditSchedule}
                      onChange={(e) => setNewAccCanEditSchedule(e.target.checked)}
                      className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
                    />
                    <span>Cho phép chỉnh sửa lịch thi đấu</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={newAccCanEditScores}
                      onChange={(e) => setNewAccCanEditScores(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                    />
                    <span>Cho phép nhập/sửa kết quả mọi trận đấu</span>
                  </label>
                </div>
              )}

              {isSuperAdmin && (
                <label className="flex items-center gap-2 p-2.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-xl cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newAccCanSyncFirestore}
                    onChange={(e) => setNewAccCanSyncFirestore(e.target.checked)}
                    className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
                  />
                  <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                    <span>Cho phép đồng bộ dữ liệu lên Cloud Firestore</span>
                  </div>
                </label>
              )}

              <button
                type="submit"
                className="w-full py-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-xl transition cursor-pointer shadow-xs"
              >
                Cấp Tài Khoản
              </button>
            </form>

            {/* Users Table */}
            <div className="lg:col-span-2 space-y-3">
              {/* Account Quota Bar (Up to 30 accounts) */}
              <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-sky-600" />
                    <span>Dung lượng tài khoản hệ thống:</span>
                  </span>
                  <span className="font-mono font-extrabold text-sky-600 dark:text-sky-400">
                    {users.length} / 30 tài khoản
                  </span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      users.length >= 30
                        ? 'bg-rose-500'
                        : users.length >= 25
                        ? 'bg-amber-500'
                        : 'bg-gradient-to-r from-sky-500 to-indigo-500'
                    }`}
                    style={{ width: `${Math.min(100, (users.length / 30) * 100)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Hỗ trợ tối đa 30 trọng tài, thư ký, HLV & BTC</span>
                  <span>Còn lại: {Math.max(0, 30 - users.length)} chỗ</span>
                </div>
              </div>

              {/* User search toolbar */}
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Danh Sách Tài Khoản Đã Cấp ({users.length})
                </div>
                <input
                  type="text"
                  value={userSearchQuery}
                  onChange={(e) => setUserSearchQuery(e.target.value)}
                  placeholder="Tìm tài khoản, họ tên..."
                  className="px-2.5 py-1 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg outline-none w-44"
                />
              </div>

              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl max-h-80 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800 text-slate-400 uppercase text-[10px] font-semibold sticky top-0">
                      <th className="p-2.5">Tài Khoản</th>
                      <th className="p-2.5">Họ Tên</th>
                      <th className="p-2.5">Vai Trò</th>
                      <th className="p-2.5">Phân Công Quản Lý</th>
                      <th className="p-2.5 text-center">Đồng Bộ Firestore</th>
                      <th className="p-2.5 text-right">Reset Mật Khẩu / Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {users
                      .filter(
                        (u) =>
                          !userSearchQuery.trim() ||
                          u.username.toLowerCase().includes(userSearchQuery.toLowerCase()) ||
                          u.displayName.toLowerCase().includes(userSearchQuery.toLowerCase()) ||
                          u.role.toLowerCase().includes(userSearchQuery.toLowerCase())
                      )
                      .map((u) => {
                        const uIsSuper = isSuperAdminUser(u);
                        const hasSyncRight = uIsSuper || Boolean(u.canSyncFirestore);
                        return (
                          <tr key={u.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                            <td className="p-2.5 font-bold font-mono text-sky-600 dark:text-sky-400">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span>{u.username}</span>
                                {uIsSuper && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black uppercase inline-flex items-center gap-0.5">
                                    <Crown className="w-2.5 h-2.5" />
                                    Super Admin
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="p-2.5 font-semibold text-slate-800 dark:text-slate-200">{u.displayName}</td>
                            <td className="p-2.5">
                              {uIsSuper ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                                  SUPER ADMIN
                                </span>
                              ) : (
                                <select
                                  value={u.role}
                                  onChange={(e) => {
                                    const nextRole = e.target.value as UserRole;
                                    if (nextRole === 'admin' && !isSuperAdmin) {
                                      setStatusNotice({ type: 'error', text: 'Chỉ Super Admin mới có quyền cấp vai trò Admin!' });
                                      return;
                                    }
                                    onSaveUser({
                                      ...u,
                                      role: nextRole,
                                      title: getRoleLabel(nextRole),
                                      canEditSchedule: nextRole === 'admin' ? true : u.canEditSchedule,
                                      canEditScores: nextRole === 'admin' ? true : u.canEditScores,
                                    });
                                    setStatusNotice({
                                      type: 'success',
                                      text: `Đã đổi vai trò "${u.displayName}" thành ${getRoleLabel(nextRole)}.`,
                                    });
                                  }}
                                  className="px-2 py-1 rounded-lg text-[10px] font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 outline-none cursor-pointer"
                                >
                                  <option value="member">Thành viên</option>
                                  <option value="referee">Trọng tài</option>
                                  <option value="secretary">Thư ký</option>
                                  <option value="athlete">Đội trưởng / VĐV</option>
                                  <option value="viewer">Khách xem</option>
                                  {(isSuperAdmin || u.role === 'admin') && (
                                    <option value="admin">Admin (BTC)</option>
                                  )}
                                </select>
                              )}
                            </td>
                            <td className="p-2.5 text-[11px]">
                              {u.role === 'admin' || uIsSuper ? (
                                <div className="space-y-0.5">
                                  <span className="text-slate-400 font-semibold">
                                    {uIsSuper ? 'Toàn quyền hệ thống & Cloud Firestore' : 'Admin giải đấu (Sửa lịch & kết quả)'}
                                  </span>
                                  {!uIsSuper && u.assignedTournaments && u.assignedTournaments.length > 0 && (
                                    <div className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                                      Giải: {tournaments.filter((t) => u.assignedTournaments?.includes(t.id)).map((t) => t.name).join(', ') || u.assignedTournaments.join(', ')}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="space-y-1">
                                  <div className="flex flex-wrap gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const next = !u.canEditSchedule;
                                        onSaveUser({ ...u, canEditSchedule: next });
                                        setStatusNotice({
                                          type: 'success',
                                          text: `${next ? 'Đã cấp' : 'Đã thu hồi'} quyền sửa lịch cho "${u.displayName}".`,
                                        });
                                      }}
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                        u.canEditSchedule
                                          ? 'bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-700'
                                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'
                                      }`}
                                    >
                                      {u.canEditSchedule ? '✓ ' : ''}Sửa lịch
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const next = !u.canEditScores;
                                        onSaveUser({ ...u, canEditScores: next });
                                        setStatusNotice({
                                          type: 'success',
                                          text: `${next ? 'Đã cấp' : 'Đã thu hồi'} quyền sửa mọi kết quả cho "${u.displayName}".`,
                                        });
                                      }}
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                                        u.canEditScores
                                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'
                                      }`}
                                    >
                                      {u.canEditScores ? '✓ ' : ''}Sửa điểm
                                    </button>
                                  </div>
                                  {u.authProvider === 'email' && (
                                    <div className={`text-[10px] font-bold ${u.emailVerified ? 'text-emerald-600' : 'text-amber-600'}`}>
                                      {u.emailVerified ? 'Email đã xác thực' : 'Email chờ xác thực'}
                                    </div>
                                  )}
                                  {u.assignedTournaments && u.assignedTournaments.length > 0 && (
                                    <div className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                                      Giải: {tournaments.filter((t) => u.assignedTournaments?.includes(t.id)).map((t) => t.name).join(', ')}
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="p-2.5 text-center">
                              {uIsSuper ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-100 dark:bg-orange-950/70 text-orange-700 dark:text-orange-300 text-[10px] font-extrabold border border-orange-300 dark:border-orange-800">
                                  <Flame className="w-3 h-3 text-orange-500 fill-orange-500" />
                                  Toàn quyền
                                </span>
                              ) : isSuperAdmin ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextState = !u.canSyncFirestore;
                                    onSaveUser({ ...u, canSyncFirestore: nextState });
                                    setStatusNotice({
                                      type: 'success',
                                      text: nextState
                                        ? `Đã CẤP quyền đồng bộ Firestore cho tài khoản "${u.username}" (${u.displayName}).`
                                        : `Đã THU HỒI quyền đồng bộ Firestore của tài khoản "${u.username}" (${u.displayName}).`,
                                    });
                                  }}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold transition cursor-pointer ${
                                    hasSyncRight
                                      ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-200'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 border border-slate-200 dark:border-slate-700'
                                  }`}
                                  title="Super Admin: Bấm để cấp hoặc thu hồi quyền đồng bộ lên Firestore"
                                >
                                  <Flame className={`w-3 h-3 ${hasSyncRight ? 'text-orange-500 fill-orange-500' : 'text-slate-400'}`} />
                                  <span>{hasSyncRight ? 'Đã cấp quyền' : 'Cấp quyền'}</span>
                                </button>
                              ) : (
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                    hasSyncRight
                                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                                  }`}
                                >
                                  <Flame className={`w-3 h-3 ${hasSyncRight ? 'text-orange-500' : 'text-slate-400'}`} />
                                  <span>{hasSyncRight ? 'Được phép' : 'Chưa cấp'}</span>
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 text-right">
                              {editingUserId === u.id ? (
                                <div className="flex items-center justify-end gap-1">
                                  <input
                                    type="text"
                                    placeholder="MK mới..."
                                    value={resetPassInput}
                                    onChange={(e) => setResetPassInput(e.target.value)}
                                    className="w-24 px-1.5 py-0.5 text-xs bg-slate-50 dark:bg-slate-900 border rounded"
                                  />
                                  <button
                                    onClick={() => {
                                      if (!resetPassInput.trim()) {
                                        setStatusNotice({ type: 'error', text: 'Vui lòng nhập mật khẩu mới cần reset!' });
                                        return;
                                      }
                                      onSaveUser({ ...u, password: resetPassInput.trim() });
                                      setEditingUserId(null);
                                      setResetPassInput('');
                                      setStatusNotice({
                                        type: 'success',
                                        text: `Đã đổi mật khẩu cho tài khoản "${u.username}" thành công!`,
                                      });
                                    }}
                                    className="px-2 py-0.5 bg-emerald-600 text-white rounded text-[11px] font-bold cursor-pointer"
                                  >
                                    Lưu
                                  </button>
                                  <button onClick={() => setEditingUserId(null)} className="text-slate-400 p-1 cursor-pointer">✕</button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    onClick={() => { setEditingUserId(u.id); setResetPassInput(''); }}
                                    className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-lg text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                                  >
                                    Reset MK
                                  </button>
                                  {u.username !== 'admin' && !uIsSuper && (
                                    <button
                                      onClick={() => onDeleteUser(u.id)}
                                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                      title="Xóa tài khoản"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-xs text-slate-500">
            Bạn cần đăng nhập với vai trò <strong>Quản Trị Viên (Admin)</strong> để quản lý phân quyền và cấp mật khẩu.
          </div>
        )}
      </div>

      {/* UNIT & OFFICIALS INFORMATION */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <School className="w-4 h-4 text-sky-600" />
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Thông Tin Đơn Vị & Ban Điều Hành
            </h3>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Năm Thi Đấu Thực Tế *
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="2020"
                  max="2050"
                  disabled={!isAdmin}
                  value={config.year || new Date().getFullYear()}
                  onChange={(e) => {
                    const yr = parseInt(e.target.value) || new Date().getFullYear();
                    handleChange('year', yr);
                  }}
                  className="w-32 px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none font-bold text-sky-600 dark:text-sky-400"
                />
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      const cur = new Date().getFullYear();
                      handleChange('year', cur);
                      handleChange('tournamentName', `GIẢI THỂ THAO HỌC SINH NĂM ${cur}`);
                    }}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
                  >
                    Lấy Năm Hiện Tại ({new Date().getFullYear()})
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Năm thi đấu tự động đồng bộ trên toàn bộ lịch thi đấu, biên bản và báo cáo văn bản.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Tên Giải Đấu
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={config.tournamentName}
                onChange={(e) => handleChange('tournamentName', e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Tên Trường / Cơ Sở
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={config.schoolName}
                onChange={(e) => handleChange('schoolName', e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">
                Tổ Chuyên Môn / Phòng Ban
              </label>
              <input
                type="text"
                disabled={!isAdmin}
                value={config.deptName}
                onChange={(e) => handleChange('deptName', e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
              />
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <span className="text-[11px] font-bold uppercase text-slate-400">Danh Sách Cán Bộ Điều Hành</span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Trưởng BTC</label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={config.organizer}
                    onChange={(e) => handleChange('organizer', e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Trọng tài chính</label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={config.referee}
                    onChange={(e) => handleChange('referee', e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Thư ký bàn</label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={config.secretary}
                    onChange={(e) => handleChange('secretary', e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* CUSTOM GROUPS / BLOCKS MANAGEMENT */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Bảng Đấu & Phân Khối Lớp
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {config.customGroups.map((grp) => (
                <span
                  key={grp}
                  className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 font-bold text-xs flex items-center gap-2"
                >
                  {grp}
                  {isAdmin && config.customGroups.length > 1 && (
                    <button
                      onClick={() => handleRemoveGroup(grp)}
                      className="text-rose-500 hover:text-rose-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>

          {isAdmin && (
            <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <input
                type="text"
                value={newGroupInput}
                onChange={(e) => setNewGroupInput(e.target.value)}
                placeholder="Tên bảng mới (VD: Bảng C, Khối 12 Nữ...)"
                className="flex-1 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
              />
              <button
                onClick={handleAddGroup}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm Bảng
              </button>
            </div>
          )}
        </div>
      </div>

      {/* RANKING CRITERIA & PRIORITY CONFIGURATION */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 gap-2">
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-sky-600" />
              Cấu Hình Tiêu Chí Xếp Hạng & Ưu Tiên
            </h3>
            <p className="text-xs text-slate-400">
              Ban tổ chức có thể thêm tiêu chí mới, chỉnh sửa quy tắc xét thứ hạng, bật/tắt và sắp xếp thứ tự ưu tiên
            </p>
          </div>

          {canManage ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onUpdateConfig({
                    ...config,
                    rankingCriteria: DEFAULT_RANKING_CRITERIA,
                    setPointRules: DEFAULT_SET_POINT_RULES,
                  });
                }}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Khôi Phục Mặc Định</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAddCritForm((prev) => !prev);
                  setEditingCritId(null);
                }}
                className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm Tiêu Chí Mới</span>
              </button>
            </div>
          ) : (
            <span className="px-3 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-bold">
              Chỉ Admin mới có quyền chỉnh sửa
            </span>
          )}
        </div>

        {/* Point Calculation Rules Box inside Settings */}
        {(() => {
          const rules: SetPointRules = getEffectiveSetPointRules(null, config);
          const updatePointRules = (patch: Partial<SetPointRules>) => {
            if (!canManage) return;
            handleChange('setPointRules', { ...DEFAULT_SET_POINT_RULES, ...rules, ...patch });
          };
          return (
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-amber-500" />
                    Quy Định Cách Tính Điểm Trận Đấu (Do Ban Tổ Chức Quy Định)
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Trong Bóng chuyền (3 set hoặc 5 set), điểm trận thắng có thể tính theo tỉ số Set (2-0 / 3-0: 3đ; 2-1 / 3-2: 2đ; thua 1-2 / 2-3: 1đ) hoặc điểm cố định
                  </p>
                </div>

                {canManage && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updatePointRules({
                          mode: 'set_score',
                          winClearPts: 3,
                          winClosePts: 2,
                          lossClosePts: 1,
                          lossClearPts: 0,
                        })
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        rules.mode === 'set_score'
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Theo tỉ số Set (3-2-1-0)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updatePointRules({
                          mode: 'fixed',
                          fixedWinPts: 2,
                          fixedDrawPts: 1,
                          fixedLossPts: 1,
                        })
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        rules.mode === 'fixed' && rules.fixedWinPts === 2
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Cố định (Thắng 2đ - Thua 1đ)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updatePointRules({
                          mode: 'fixed',
                          fixedWinPts: 3,
                          fixedDrawPts: 1,
                          fixedLossPts: 0,
                        })
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                        rules.mode === 'fixed' && rules.fixedWinPts === 3
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Cố định (Thắng 3đ - Thua 0đ)
                    </button>
                  </div>
                )}
              </div>

              {rules.mode === 'set_score' ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-emerald-200 dark:border-emerald-900/60 space-y-1">
                    <div className="font-extrabold text-emerald-700 dark:text-emerald-400 text-[11px]">
                      Thắng 2-0 hoặc 3-0 (3-1)
                    </div>
                    <div className="text-[10px] text-slate-400">Thắng cách biệt</div>
                    <div className="flex items-center gap-1.5 pt-1">
                      <input
                        type="number"
                        disabled={!canManage}
                        value={rules.winClearPts}
                        onChange={(e) => updatePointRules({ winClearPts: Number(e.target.value) || 0 })}
                        className="w-16 px-2 py-1 text-center font-mono font-black text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg outline-none"
                      />
                      <span className="text-[11px] font-bold text-slate-500">điểm</span>
                    </div>
                  </div>
                  <div className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-sky-200 dark:border-sky-900/60 space-y-1">
                    <div className="font-extrabold text-sky-700 dark:text-sky-400 text-[11px]">
                      Thắng 2-1 hoặc 3-2
                    </div>
                    <div className="text-[10px] text-slate-400">Thắng sát nút</div>
                    <div className="flex items-center gap-1.5 pt-1">
                      <input
                        type="number"
                        disabled={!canManage}
                        value={rules.winClosePts}
                        onChange={(e) => updatePointRules({ winClosePts: Number(e.target.value) || 0 })}
                        className="w-16 px-2 py-1 text-center font-mono font-black text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg outline-none"
                      />
                      <span className="text-[11px] font-bold text-slate-500">điểm</span>
                    </div>
                  </div>
                  <div className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-amber-200 dark:border-amber-900/60 space-y-1">
                    <div className="font-extrabold text-amber-700 dark:text-amber-400 text-[11px]">
                      Thua 1-2 hoặc 2-3
                    </div>
                    <div className="text-[10px] text-slate-400">Thua sát nút</div>
                    <div className="flex items-center gap-1.5 pt-1">
                      <input
                        type="number"
                        disabled={!canManage}
                        value={rules.lossClosePts}
                        onChange={(e) => updatePointRules({ lossClosePts: Number(e.target.value) || 0 })}
                        className="w-16 px-2 py-1 text-center font-mono font-black text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg outline-none"
                      />
                      <span className="text-[11px] font-bold text-slate-500">điểm</span>
                    </div>
                  </div>
                  <div className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-rose-200 dark:border-rose-900/60 space-y-1">
                    <div className="font-extrabold text-rose-700 dark:text-rose-400 text-[11px]">
                      Thua 0-2 hoặc 0-3 (1-3)
                    </div>
                    <div className="text-[10px] text-slate-400">Thua cách biệt</div>
                    <div className="flex items-center gap-1.5 pt-1">
                      <input
                        type="number"
                        disabled={!canManage}
                        value={rules.lossClearPts}
                        onChange={(e) => updatePointRules({ lossClearPts: Number(e.target.value) || 0 })}
                        className="w-16 px-2 py-1 text-center font-mono font-black text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg outline-none"
                      />
                      <span className="text-[11px] font-bold text-slate-500">điểm</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">Mọi trận Thắng:</span>
                    <input
                      type="number"
                      disabled={!canManage}
                      value={rules.fixedWinPts}
                      onChange={(e) => updatePointRules({ fixedWinPts: Number(e.target.value) || 0 })}
                      className="w-16 px-2 py-1 text-center font-mono font-black text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg outline-none"
                    />
                  </div>
                  <div className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="font-bold text-amber-700 dark:text-amber-400">Trận Hòa:</span>
                    <input
                      type="number"
                      disabled={!canManage}
                      value={rules.fixedDrawPts}
                      onChange={(e) => updatePointRules({ fixedDrawPts: Number(e.target.value) || 0 })}
                      className="w-16 px-2 py-1 text-center font-mono font-black text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg outline-none"
                    />
                  </div>
                  <div className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="font-bold text-rose-700 dark:text-rose-400">Mọi trận Thua:</span>
                    <input
                      type="number"
                      disabled={!canManage}
                      value={rules.fixedLossPts}
                      onChange={(e) => updatePointRules({ fixedLossPts: Number(e.target.value) || 0 })}
                      className="w-16 px-2 py-1 text-center font-mono font-black text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {showAddCritForm && canManage && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const ruleMeta = RANKING_RULE_OPTIONS.find((r) => r.value === newCritRule);
              const finalLabel = newCritLabel.trim() || ruleMeta?.label || 'Tiêu chí xếp hạng mới';
              const newItem: RankingCriterionConfig = {
                id: `crit_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                label: finalLabel,
                rule: newCritRule,
                direction: newCritDir,
                description: newCritDesc.trim() || ruleMeta?.hint,
                enabled: true,
                order: config.rankingCriteria.length + 1,
              };
              const updated = [...config.rankingCriteria, newItem].map((item, idx) => ({
                ...item,
                order: idx + 1,
              }));
              handleChange('rankingCriteria', updated);
              setNewCritLabel('');
              setNewCritDesc('');
              setShowAddCritForm(false);
            }}
            className="p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/80 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                <Plus className="w-4 h-4" />
                Thêm Tiêu Chí Xếp Hạng Mới
              </span>
              <button
                type="button"
                onClick={() => setShowAddCritForm(false)}
                className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Quy tắc tính toán *
                </label>
                <select
                  value={newCritRule}
                  onChange={(e) => {
                    const r = e.target.value as RankingCriterionRule;
                    setNewCritRule(r);
                    const meta = RANKING_RULE_OPTIONS.find((opt) => opt.value === r);
                    if (meta) {
                      setNewCritDir(meta.defaultDirection);
                      if (!newCritLabel.trim()) setNewCritLabel(meta.label);
                    }
                  }}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none font-semibold"
                >
                  {RANKING_RULE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Chiều ưu tiên *
                </label>
                <select
                  value={newCritDir}
                  onChange={(e) => setNewCritDir(e.target.value as 'desc' | 'asc')}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none font-semibold"
                >
                  <option value="desc">Cao hơn xếp trên (Giảm dần)</option>
                  <option value="asc">Ít hơn xếp trên (Tăng dần)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Tên hiển thị tiêu chí *
                </label>
                <input
                  type="text"
                  value={newCritLabel}
                  onChange={(e) => setNewCritLabel(e.target.value)}
                  placeholder="VD: Số trận thắng..."
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none font-semibold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Mô tả / Ghi chú
                </label>
                <input
                  type="text"
                  value={newCritDesc}
                  onChange={(e) => setNewCritDesc(e.target.value)}
                  placeholder="VD: Đội thắng nhiều trận hơn..."
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddCritForm(false)}
                className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Lưu & Thêm Tiêu Chí</span>
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {config.rankingCriteria.map((criterion, index) => {
            const isEditing = editingCritId === criterion.id;
            const rule = getRuleForCriterion(criterion);
            const direction = getDirectionForCriterion(criterion);
            const ruleMeta = RANKING_RULE_OPTIONS.find((r) => r.value === rule);
            const cleanLabel = criterion.label.replace(/^\d+\.\s*/, '');

            return (
              <div
                key={criterion.id}
                className={`p-3.5 rounded-2xl border transition text-xs ${
                  isEditing
                    ? 'md:col-span-2 bg-sky-50/50 dark:bg-sky-950/30 border-sky-400 dark:border-sky-700 ring-2 ring-sky-500/20'
                    : criterion.enabled
                    ? 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                    : 'bg-slate-50/50 dark:bg-slate-950/40 border-slate-200/60 dark:border-slate-800/60 opacity-70'
                }`}
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                          Tên tiêu chí *
                        </label>
                        <input
                          type="text"
                          value={editCritLabel}
                          onChange={(e) => setEditCritLabel(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                          Quy tắc tính *
                        </label>
                        <select
                          value={editCritRule}
                          onChange={(e) => setEditCritRule(e.target.value as RankingCriterionRule)}
                          className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none font-semibold"
                        >
                          {RANKING_RULE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                          Chiều ưu tiên
                        </label>
                        <select
                          value={editCritDir}
                          onChange={(e) => setEditCritDir(e.target.value as 'desc' | 'asc')}
                          className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none font-semibold"
                        >
                          <option value="desc">Cao hơn xếp trên</option>
                          <option value="asc">Ít hơn xếp trên</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                          Mô tả
                        </label>
                        <input
                          type="text"
                          value={editCritDesc}
                          onChange={(e) => setEditCritDesc(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingCritId(null)}
                        className="px-3 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!editCritLabel.trim()) return;
                          const updated = config.rankingCriteria.map((c) =>
                            c.id === criterion.id
                              ? {
                                  ...c,
                                  label: editCritLabel.trim(),
                                  rule: editCritRule,
                                  direction: editCritDir,
                                  description: editCritDesc.trim() || undefined,
                                }
                              : c
                          );
                          handleChange('rankingCriteria', updated);
                          setEditingCritId(null);
                        }}
                        className="px-3.5 py-1 bg-emerald-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Lưu Thay Đổi
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        disabled={!canManage}
                        checked={criterion.enabled}
                        onChange={() => {
                          const updated = config.rankingCriteria.map((c) =>
                            c.id === criterion.id ? { ...c, enabled: !c.enabled } : c
                          );
                          handleChange('rankingCriteria', updated);
                        }}
                        className="mt-0.5 w-4 h-4 rounded text-sky-600 outline-none cursor-pointer shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 font-black text-[10px]">
                            #{index + 1}
                          </span>
                          <span
                            className={`font-bold ${
                              criterion.enabled
                                ? 'text-slate-900 dark:text-white'
                                : 'text-slate-400 line-through'
                            }`}
                          >
                            {cleanLabel}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-0.5 font-semibold text-slate-600 dark:text-slate-300">
                            <ArrowUpDown className="w-2.5 h-2.5 text-sky-500" />
                            {direction === 'asc' ? 'Ít hơn xếp trên' : 'Cao hơn xếp trên'}
                          </span>
                          <span>• {ruleMeta?.label.split(' (')[0] || 'Tùy chỉnh'}</span>
                        </div>
                      </div>
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => {
                            const list = [...config.rankingCriteria];
                            const tmp = list[index];
                            list[index] = list[index - 1];
                            list[index - 1] = tmp;
                            handleChange(
                              'rankingCriteria',
                              list.map((it, idx) => ({ ...it, order: idx + 1 }))
                            );
                          }}
                          className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-30 cursor-pointer"
                          title="Lên trên"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === config.rankingCriteria.length - 1}
                          onClick={() => {
                            const list = [...config.rankingCriteria];
                            const tmp = list[index];
                            list[index] = list[index + 1];
                            list[index + 1] = tmp;
                            handleChange(
                              'rankingCriteria',
                              list.map((it, idx) => ({ ...it, order: idx + 1 }))
                            );
                          }}
                          className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-30 cursor-pointer"
                          title="Xuống dưới"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCritId(criterion.id);
                            setEditCritLabel(cleanLabel);
                            setEditCritRule(rule);
                            setEditCritDir(direction);
                            setEditCritDesc(criterion.description || '');
                          }}
                          className="p-1 text-slate-500 hover:text-sky-600 cursor-pointer"
                          title="Chỉnh sửa"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {config.rankingCriteria.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const filtered = config.rankingCriteria
                                .filter((c) => c.id !== criterion.id)
                                .map((it, idx) => ({ ...it, order: idx + 1 }));
                              handleChange('rankingCriteria', filtered);
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Xóa"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* VENUE CONFIGURATION (ĐỊA ĐIỂM THI ĐẤU: ĐIỂM CHÍNH & PHÂN HIỆU) */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 gap-2">
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <MapPin className="w-4 h-4 text-sky-600" />
              Địa Điểm Tổ Chức Thi Đấu (Điểm Chính & Phân Hiệu)
            </h3>
            <p className="text-xs text-slate-400">
              Giải đấu diễn ra tại 2 địa điểm cách xa nhau. Mặc định bảng K10, K11, K12 tại Điểm chính; Khối 10, Khối 11, Khối 12 tại Phân hiệu.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {(config.venues && config.venues.length > 0 ? config.venues : DEFAULT_VENUES).map((v) => {
            const isMain = v.id === 'main';
            return (
              <div
                key={v.id}
                className={`p-4 rounded-2xl border space-y-2.5 ${
                  isMain
                    ? 'bg-indigo-50/50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800'
                    : 'bg-amber-50/50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{isMain ? '📍' : '🏫'}</span>
                    <strong className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {v.name}
                    </strong>
                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      Mã: {v.code}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {v.description || (isMain ? 'Dành cho các bảng đấu K10, K11, K12' : 'Dành cho các bảng đấu Khối 10, Khối 11, Khối 12')}
                </p>

                {isAdmin && (
                  <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800/80 flex items-center gap-2 text-xs">
                    <input
                      type="text"
                      defaultValue={v.name}
                      onBlur={(e) => {
                        const newName = e.target.value.trim();
                        if (newName && newName !== v.name) {
                          const current = config.venues || DEFAULT_VENUES;
                          const updated = current.map((item) =>
                            item.id === v.id ? { ...item, name: newName } : item
                          );
                          handleChange('venues', updated);
                        }
                      }}
                      placeholder="Đổi tên địa điểm..."
                      className="flex-1 px-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg outline-none"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* COLOR THEME PRESETS */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <Palette className="w-4 h-4 text-sky-600" />
          <h3 className="font-bold text-sm text-slate-900 dark:text-white">
            Tùy Chỉnh Chủ Đề Màu Sắc Cá Nhân Hóa
          </h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { id: 'blue', label: 'Huỳnh Tấn Phát', color: 'bg-sky-500', hex: '#0284c7' },
            { id: 'emerald', label: 'Sân Cỏ (Emerald)', color: 'bg-emerald-500', hex: '#059669' },
            { id: 'amber', label: 'Hoàng Kim (Amber)', color: 'bg-amber-500', hex: '#d97706' },
            { id: 'rose', label: 'Nhiệt Huyết (Ruby)', color: 'bg-rose-500', hex: '#e11d48' },
            { id: 'violet', label: 'Thể Thao (Violet)', color: 'bg-violet-500', hex: '#7c3aed' },
          ].map((theme) => {
            const isSelected = config.themeColor === theme.id;
            return (
              <button
                key={theme.id}
                onClick={() => handleChange('themeColor', theme.id)}
                className={`p-3 rounded-2xl border text-left transition ${
                  isSelected
                    ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/40 ring-2 ring-sky-500/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className={`w-5 h-5 rounded-full ${theme.color} shadow-xs`} />
                  {isSelected && <Check className="w-3.5 h-3.5 text-sky-600" />}
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">{theme.label}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* DATA RESET */}
      {isAdmin && (
        <div className="p-4 bg-slate-100 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Làm trống toàn bộ dữ liệu mẫu (xóa sạch VĐV, Đội và Lịch đấu mẫu để bắt đầu giải đấu mới).
          </div>
          <button
            onClick={onResetDemoData}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 min-h-[44px]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Làm Trống Dữ Liệu
          </button>
        </div>
      )}
    </div>
  );
};
