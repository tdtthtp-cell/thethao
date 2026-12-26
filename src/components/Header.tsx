import React from 'react';
import {
  Trophy,
  Shield,
  Bell,
  Sun,
  Moon,
  Lock,
  UserCheck,
  Palette,
  LayoutDashboard,
  Users,
  Calendar,
  BarChart3,
  FileText,
  Settings,
  Flame,
  LogIn,
  LogOut,
  History,
  FolderOpen,
  Crown,
  SlidersHorizontal,
} from 'lucide-react';
import { Tournament, TournamentConfig, UserProfile } from '../types';
import { canManageTournament, getRoleLabel, isSuperAdminUser, sortSportsByOrder } from '../services/initialData';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  config: TournamentConfig;
  user: UserProfile;
  tournaments?: Tournament[];
  sports: import('../types').Sport[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  onSelectTournament?: (tournamentId: string) => void;
  onOpenTournamentManager?: () => void;
  onSelectSport: (sportId: string) => void;
  onSelectCategory: (categoryId: string) => void;
  onOpenAuth: () => void;
  onOpenTournamentFile?: (mode: 'save' | 'open') => void;
  canSyncFirestore?: boolean;
  onOpenNotifications: () => void;
  unreadNotificationsCount: number;
  onOpenAuditLogs?: () => void;
  auditLogsCount?: number;
  isDark: boolean;
  onToggleDark: () => void;
  onThemeColorChange: (color: TournamentConfig['themeColor']) => void;
  syncStatus?: 'synced' | 'connecting' | 'error';
  onOpenReports?: () => void;
  onLogout?: () => void;
}

const GoogleIcon = () => (
  <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
    />
  </svg>
);

const getSportEmoji = (id: string, code: string = ''): string => {
  const s = (id + ' ' + code).toLowerCase();
  if (s.includes('volley') || s.includes('chuyen')) return '🏐';
  if (s.includes('foot') || (s.includes('da') && !s.includes('cau'))) return '⚽';
  if (s.includes('badminton') || s.includes('cau long')) return '🏸';
  if (s.includes('table') || s.includes('ban')) return '🏓';
  if (s.includes('shuttle') || s.includes('da cau')) return '👟';
  if (s.includes('tug') || s.includes('keo co')) return '🪢';
  if (s.includes('xiangqi') || s.includes('tuong')) return '🏮';
  if (s.includes('chess') || s.includes('vua')) return '♔';
  return '🏆';
};

export const Header: React.FC<HeaderProps> = ({
  config,
  user,
  tournaments = [],
  sports,
  activeTab,
  onTabChange,
  onSelectTournament,
  onOpenTournamentManager,
  onSelectSport,
  onSelectCategory,
  onOpenAuth,
  onOpenTournamentFile,
  canSyncFirestore = false,
  onOpenNotifications,
  unreadNotificationsCount,
  onOpenAuditLogs,
  auditLogsCount = 0,
  isDark,
  onToggleDark,
  onThemeColorChange,
  syncStatus = 'synced',
  onOpenReports,
  onLogout,
}) => {
  const [showThemePicker, setShowThemePicker] = React.useState(false);
  const isSuperAdmin = isSuperAdminUser(user);

  const orderedSports = React.useMemo(
    () => sortSportsByOrder(sports, config.sportOrder),
    [sports, config.sportOrder]
  );

  const activeTournamentId = config.activeTournamentId || tournaments[0]?.id || 'ALL';
  const activeTournament =
    activeTournamentId !== 'ALL'
      ? tournaments.find((t) => t.id === activeTournamentId) || tournaments[0]
      : null;

  const isAllSports = config.activeSportId === 'ALL';
  const activeSport = isAllSports
    ? undefined
    : orderedSports.find((s) => s.id === config.activeSportId) || orderedSports[0];
  const activeCategoryId = config.activeCategoryId || 'ALL';
  const activeCategoryObj = activeSport?.categories?.find(
    (c) => c.id === activeCategoryId || c.name === activeCategoryId
  );

  const isAssignedToCurrentSport =
    !user.assignedSports ||
    user.assignedSports.length === 0 ||
    user.role === 'admin' ||
    user.assignedSports.includes(activeSport?.id || '');

  const userAssignedCategoriesText =
    user.assignedCategories && user.assignedCategories.length > 0
      ? user.assignedCategories.join(', ')
      : 'Tất cả nội dung';

  const navLinks = [
    { id: 'overview', label: 'Tổng Quan', icon: LayoutDashboard },
    { id: 'teams', label: 'Danh Sách Đội', icon: Shield },
    { id: 'athletes', label: 'Vận Động Viên', icon: Users },
    { id: 'matches', label: 'Lịch Đấu & Tỉ Số', icon: Calendar },
    { id: 'standings', label: 'Bảng Xếp Hạng', icon: BarChart3 },
    { id: 'reports', label: 'Báo Cáo & Xuất File', icon: FileText },
    { id: 'settings', label: 'Cấu Hình & Phân Quyền', icon: Settings },
  ];

  const colorThemes = [
    { id: 'blue', label: 'Xanh Lam (Mặc định)', bg: 'bg-sky-500' },
    { id: 'emerald', label: 'Xanh Lá (Emerald)', bg: 'bg-emerald-500' },
    { id: 'amber', label: 'Vàng Cam (Amber)', bg: 'bg-amber-500' },
    { id: 'rose', label: 'Hồng Đỏ (Rose)', bg: 'bg-rose-500' },
    { id: 'violet', label: 'Tím Đậm (Violet)', bg: 'bg-violet-500' },
  ];

  const isLoggedIn = user.role !== 'viewer';

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 transition-colors shadow-xs no-print">
      {/* 1. Main Header Row */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between lg:grid lg:grid-cols-[1fr_auto_1fr] gap-3 py-2.5 min-h-[64px]">
          {/* Left: Brand & School Info */}
          <div className="flex items-center gap-3 shrink-0 lg:justify-self-start">
            <div className="w-10 h-10 rounded-xl bg-sky-600 flex items-center justify-center text-white shadow-xs shrink-0">
              <Trophy className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 leading-tight">
                {config.schoolName}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                <span>{config.deptName}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-block px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-600 dark:text-slate-300 font-bold">
                  Năm {config.year || new Date().getFullYear()}
                </span>
              </div>
            </div>
          </div>

          {/* Center: Tournament Name (Centered horizontally on desktop) */}
          <div className="hidden lg:flex flex-col items-center justify-center text-center px-3 lg:justify-self-center">
            <h1 className="text-base xl:text-lg font-black tracking-tight text-slate-900 dark:text-white uppercase text-center leading-snug">
              {activeTournamentId === 'ALL'
                ? 'HỆ THỐNG QUẢN LÝ NHIỀU GIẢI ĐẤU'
                : activeTournament?.name || config.tournamentName}
            </h1>
          </div>

          {/* Right: Actions - Grouped Inward Utility Cluster + Explicit Login/Logout Buttons */}
          <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 lg:justify-self-end">
            {/* PWA Install */}
            <PWAInstallButton />

            {/* Quick Save / Open Separate Tournament (*.json) Button */}
            {onOpenTournamentFile && (
              <div className="flex items-center bg-slate-100/90 dark:bg-slate-800/80 p-1 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
                <button
                  type="button"
                  onClick={() => onOpenTournamentFile('save')}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold text-sky-700 dark:text-sky-300 hover:bg-white dark:hover:bg-slate-700 transition cursor-pointer whitespace-nowrap"
                  title="Lưu hoặc Mở tệp giải đấu riêng biệt (*.json: đặt tên tùy ý)"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                  <span className="hidden sm:inline">Lưu / Mở Giải (.json)</span>
                </button>
              </div>
            )}

            {/* Inward Compact Utility Cluster: Flame Sync, Notifications, Theme Color, Dark/Light Mode */}
            <div className="flex items-center gap-0.5 bg-slate-100/90 dark:bg-slate-800/80 p-1 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
              {/* Nút 'Đồng bộ Firestore' (Chỉ Super Admin hoặc tài khoản được Super Admin phân quyền mới đồng bộ lên Firestore) */}
              <button
                type="button"
                onClick={() => {
                  if (onOpenTournamentFile) {
                    onOpenTournamentFile('save');
                  } else {
                    onOpenAuth();
                  }
                }}
                className={`p-2 rounded-xl transition cursor-pointer relative ${
                  canSyncFirestore && syncStatus === 'synced'
                    ? 'text-amber-500 hover:text-amber-600 dark:text-amber-400'
                    : syncStatus === 'connecting'
                    ? 'text-amber-400 animate-pulse'
                    : 'text-slate-400 hover:text-slate-500'
                }`}
                title={
                  canSyncFirestore
                    ? isSuperAdmin
                      ? 'Super Admin (tdtt.htp@gmail.com): Đang bật quyền đồng bộ dữ liệu lên Firestore'
                      : 'Tài khoản đã được Super Admin phân quyền đồng bộ dữ liệu lên Firestore'
                    : 'Chế độ chỉ đọc từ Firestore — Chỉ Super Admin (tdtt.htp@gmail.com) hoặc tài khoản được Super Admin phân quyền mới có thể đồng bộ lên Firestore'
                }
                aria-label="Đồng bộ Firestore"
              >
                <Flame
                  className={`w-4 h-4 ${
                    canSyncFirestore && syncStatus === 'synced'
                      ? 'fill-amber-500 text-amber-500 drop-shadow-[0_0_6px_rgba(245,158,11,0.5)]'
                      : syncStatus === 'connecting'
                      ? 'fill-amber-400/40 text-amber-400 animate-bounce'
                      : 'text-slate-400'
                  }`}
                />
                {canSyncFirestore && syncStatus === 'synced' ? (
                  <span className="absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-500 ring-1 ring-white dark:ring-slate-900" />
                ) : (
                  <span className="absolute bottom-0.5 right-0.5 w-3 h-3 rounded-full bg-slate-500 text-white flex items-center justify-center shadow-2xs">
                    <Lock className="w-2 h-2" />
                  </span>
                )}
              </button>

              {/* Notification Bell */}
              <button
                type="button"
                onClick={onOpenNotifications}
                className="relative p-2 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-xl hover:bg-white dark:hover:bg-slate-700 transition cursor-pointer"
                title="Thông báo thời gian thực"
                aria-label="Thông báo"
              >
                <Bell className="w-4 h-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center">
                    {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                  </span>
                )}
              </button>

              {/* Audit Log / History Button (Protected: Requires Login) */}
              {onOpenAuditLogs && (
                <button
                  type="button"
                  onClick={() => {
                    if (!isLoggedIn) {
                      onOpenAuth();
                      return;
                    }
                    onOpenAuditLogs();
                  }}
                  className="relative p-2 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-xl hover:bg-white dark:hover:bg-slate-700 transition cursor-pointer"
                  title={
                    isLoggedIn
                      ? 'Nhật ký quản lý & lịch sử thao tác (Audit Trail)'
                      : 'Nhật ký hoạt động (Chỉ cho phép xem khi đã đăng nhập)'
                  }
                  aria-label="Nhật ký quản lý"
                >
                  <History className={`w-4 h-4 ${isLoggedIn ? 'text-indigo-500' : 'text-slate-400'}`} />
                  {!isLoggedIn ? (
                    <span className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-2xs">
                      <Lock className="w-2 h-2" />
                    </span>
                  ) : (
                    auditLogsCount > 0 && (
                      <span className="absolute top-1 right-1 px-1 min-w-[14px] h-3.5 rounded-full bg-indigo-500 text-white text-[9px] font-extrabold flex items-center justify-center">
                        {auditLogsCount > 99 ? '99+' : auditLogsCount}
                      </span>
                    )
                  )}
                </button>
              )}

              {/* Theme Color Picker */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowThemePicker(!showThemePicker)}
                  className="p-2 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-xl hover:bg-white dark:hover:bg-slate-700 transition cursor-pointer"
                  title="Đổi chủ đề màu sắc"
                  aria-label="Chủ đề màu sắc"
                >
                  <Palette className="w-4 h-4 text-sky-500" />
                </button>

                {showThemePicker && (
                  <div className="absolute right-0 mt-2 w-44 rounded-xl bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800 p-2 z-50 space-y-1">
                    <div className="text-[11px] font-bold text-slate-400 px-2 py-1 uppercase">Chọn chủ đề</div>
                    {colorThemes.map((col) => (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => {
                          onThemeColorChange(col.id as any);
                          setShowThemePicker(false);
                        }}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                      >
                        <span className={`w-3 h-3 rounded-full ${col.bg}`} />
                        <span>{col.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Dark / Light Toggle */}
              <button
                type="button"
                onClick={onToggleDark}
                className="p-2 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-xl hover:bg-white dark:hover:bg-slate-700 transition cursor-pointer"
                title="Giao diện Sáng/Tối"
                aria-label="Đổi giao diện"
              >
                {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>

            {/* Auth Buttons: Display User Name Only (No "Đăng nhập:" prefix) + Dedicated "Đăng xuất" button */}
            {!isLoggedIn ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition whitespace-nowrap shadow-2xs cursor-pointer"
                title="Đăng nhập vào hệ thống giải đấu"
              >
                <LogIn className="w-3.5 h-3.5 text-sky-600" />
                <span>Đăng nhập</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border transition whitespace-nowrap shadow-2xs cursor-pointer max-w-[220px] truncate ${
                    isSuperAdmin
                      ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700 hover:bg-amber-100'
                      : user.authProvider === 'google'
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-800 hover:bg-blue-100'
                      : user.role === 'admin'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 hover:bg-emerald-100'
                      : 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-800 hover:bg-sky-100'
                  }`}
                  title={`Tài khoản: ${user.displayName || user.username} (${getRoleLabel(user.role, isSuperAdmin)})${
                    user.authProvider === 'email'
                      ? user.emailVerified
                        ? ' · Đã xác thực email'
                        : ' · Chưa xác thực email'
                      : ''
                  }`}
                >
                  {user.authProvider === 'google' ? (
                    <GoogleIcon />
                  ) : isSuperAdmin ? (
                    <Crown className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  ) : user.role === 'admin' ? (
                    <Shield className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <UserCheck className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  )}
                  <span className="truncate">
                    {user.displayName || user.username}
                  </span>
                  {isSuperAdmin && (
                    <span className="px-1.5 py-0.2 rounded-md bg-amber-500 text-white text-[9px] font-black uppercase shrink-0">
                      Super Admin
                    </span>
                  )}
                  {!isSuperAdmin && user.role === 'member' && (
                    <span className="hidden sm:inline px-1.5 py-0.2 rounded-md bg-sky-200/80 dark:bg-sky-900 text-sky-800 dark:text-sky-200 text-[9px] font-bold shrink-0">
                      Thành viên
                    </span>
                  )}
                  {user.authProvider === 'email' && user.emailVerified === false && (
                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" title="Email chưa được xác thực" />
                  )}
                </button>

                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="flex items-center gap-1 px-2.5 py-2 text-xs font-bold rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition shadow-2xs cursor-pointer shrink-0"
                    title="Đăng xuất khỏi phiên làm việc hiện tại"
                  >
                    <LogOut className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span className="hidden sm:inline">Đăng xuất</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Mobile / Tablet Centered Tournament Name */}
        <div className="lg:hidden pb-2.5 pt-0.5 text-center border-t border-slate-100 dark:border-slate-800/60">
          <h1 className="text-xs sm:text-sm md:text-base font-black tracking-tight text-slate-900 dark:text-white uppercase text-center leading-snug">
            {activeTournamentId === 'ALL'
              ? 'HỆ THỐNG QUẢN LÝ NHIỀU GIẢI ĐẤU'
              : activeTournament?.name || config.tournamentName}
          </h1>
        </div>
      </div>

      {/* 2. Multi-Tournament, Multi-Sport & Category Dropdown Bar */}
      <div className="border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 px-4 sm:px-6 lg:px-8 py-2">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_auto] gap-2 items-center">
            {/* Dropdown 1: Giải đấu */}
            <div className="flex items-center gap-1.5 min-w-0">
              <label
                htmlFor="header-tournament-select"
                className="text-[11px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0"
              >
                Giải đấu:
              </label>
              <select
                id="header-tournament-select"
                value={activeTournamentId}
                onChange={(e) => onSelectTournament && onSelectTournament(e.target.value)}
                className="w-full min-w-0 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800 outline-none focus:ring-2 focus:ring-sky-500 truncate cursor-pointer"
                title="Chọn giải đấu đang làm việc"
              >
                <option value="ALL">
                  Tất cả giải đấu ({tournaments.length})
                </option>
                {tournaments.map((t) => {
                  const assigned = user.role === 'admin' && canManageTournament(user, t);
                  return (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.year}){assigned && !isSuperAdmin ? ' ✓' : ''}
                    </option>
                  );
                })}
              </select>
              {user.role === 'admin' && onOpenTournamentManager && (
                <button
                  type="button"
                  onClick={onOpenTournamentManager}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/50 transition whitespace-nowrap shrink-0 cursor-pointer"
                  title="Tạo mới, chỉnh sửa hoặc phân quyền Admin theo giải đấu"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden xl:inline">Quản lý giải</span>
                </button>
              )}
            </div>

            {/* Dropdown 2: Môn thi đấu */}
            <div className="flex items-center gap-1.5 min-w-0">
              <label
                htmlFor="header-sport-select"
                className="text-[11px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0"
              >
                Môn thi đấu:
              </label>
              <select
                id="header-sport-select"
                value={config.activeSportId || 'ALL'}
                onChange={(e) => onSelectSport(e.target.value)}
                className="w-full min-w-0 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800 outline-none focus:ring-2 focus:ring-sky-500 truncate cursor-pointer"
                title="Chọn môn thi đấu"
              >
                <option value="ALL">
                  Tất cả các môn ({orderedSports.length})
                </option>
                {orderedSports.map((sp) => {
                  const emoji = getSportEmoji(sp.id, sp.code);
                  const isAssigned =
                    (user.role === 'referee' || user.role === 'secretary') &&
                    user.assignedSports &&
                    user.assignedSports.includes(sp.id);
                  return (
                    <option key={sp.id} value={sp.id}>
                      {emoji} {sp.name}{isAssigned ? ' ✓' : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Dropdown 3: Nội dung */}
            <div className="flex items-center gap-1.5 min-w-0">
              <label
                htmlFor="header-category-select"
                className="text-[11px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0"
              >
                Nội dung:
              </label>
              <select
                id="header-category-select"
                value={isAllSports ? 'ALL' : activeCategoryId}
                onChange={(e) => onSelectCategory(e.target.value)}
                disabled={isAllSports || !activeSport?.categories || activeSport.categories.length === 0}
                className="w-full min-w-0 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-800 outline-none focus:ring-2 focus:ring-sky-500 disabled:opacity-55 truncate cursor-pointer"
                title="Chọn nội dung thi đấu"
              >
                <option value="ALL">
                  {isAllSports
                    ? 'Tất cả nội dung (chọn 1 môn)'
                    : `Tất cả nội dung (${activeSport?.categories?.length || 0})`}
                </option>
                {!isAllSports &&
                  activeSport?.categories?.map((cat) => {
                    const isCatAssigned =
                      (user.role === 'referee' || user.role === 'secretary') &&
                      user.assignedCategories &&
                      (user.assignedCategories.includes(cat.id) || user.assignedCategories.includes(cat.name));
                    return (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}{isCatAssigned ? ' ✓' : ''}
                      </option>
                    );
                  })}
              </select>
            </div>

            {/* Unboxed Active Context Metadata */}
            <div className="hidden lg:flex items-center justify-end gap-1.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
              <span>{isAllSports ? 'Tất cả các môn' : activeSport?.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {activeCategoryObj ? activeCategoryObj.name : 'Tất cả nội dung'}
              </span>
            </div>
          </div>

          {/* Referee / Secretary Assignment Scope Notice */}
          {(user.role === 'referee' || user.role === 'secretary') && (
            <div className="mt-2 pt-1.5 border-t border-slate-200/60 dark:border-slate-800/60 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  <strong>Phân công:</strong>{' '}
                  <span className="font-semibold text-sky-600 dark:text-sky-400">
                    {user.assignedSports && user.assignedSports.length > 0
                      ? orderedSports.filter((s) => user.assignedSports?.includes(s.id)).map((s) => s.name).join(', ')
                      : 'Tất cả các môn'}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">{userAssignedCategoriesText}</span>
                </span>
              </div>
              {!isAssignedToCurrentSport && user.assignedSports && user.assignedSports.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSelectSport(user.assignedSports![0])}
                  className="text-xs text-sky-600 dark:text-sky-400 hover:underline font-semibold cursor-pointer"
                >
                  ← Về môn được phân công ({orderedSports.find((s) => s.id === user.assignedSports![0])?.name})
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 3. Responsive Dedicated Navigation Bar - Vừa Thân Web */}
      <div className="border-t border-slate-200/70 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav
            className="flex items-center gap-1 sm:gap-2 overflow-x-auto py-2 no-scrollbar scroll-smooth"
            aria-label="Tabs điều hướng giải đấu"
          >
            {navLinks.map((link) => {
              const isActive = activeTab === link.id;
              const Icon = link.icon;
              return (
                <button
                  key={link.id}
                  onClick={() => {
                    if (link.id === 'reports' && onOpenReports) {
                      onOpenReports();
                    } else {
                      onTabChange(link.id);
                    }
                  }}
                  className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{link.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
};
