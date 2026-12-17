import React, { useState, useEffect } from 'react';
import {
  X,
  FolderOpen,
  Save,
  Download,
  Upload,
  Flame,
  Lock,
  CheckCircle2,
  AlertCircle,
  Trophy,
  Users,
  Shield,
  Calendar,
  FileJson,
  Crown,
} from 'lucide-react';
import {
  Athlete,
  AuditLog,
  Match,
  Sport,
  Team,
  Tournament,
  TournamentConfig,
  UserAccount,
  UserProfile,
} from '../types';
import { exportTournamentBackupJSON } from '../services/export';
import { canUserSyncFirestore, DEFAULT_TOURNAMENT_ID, isSuperAdminUser } from '../services/initialData';

interface TournamentFileModalProps {
  isOpen: boolean;
  initialMode?: 'save' | 'open';
  onClose: () => void;
  config: TournamentConfig;
  tournaments?: Tournament[];
  sports: Sport[];
  teams: Team[];
  athletes: Athlete[];
  matches: Match[];
  auditLogs?: AuditLog[];
  currentUser: UserProfile;
  users: UserAccount[];
  onLoadTournamentData: (
    data: {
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
  ) => Promise<void> | void;
  onSyncCurrentToFirestore: () => Promise<void>;
  onOpenAuth?: () => void;
}

export const TournamentFileModal: React.FC<TournamentFileModalProps> = ({
  isOpen,
  initialMode = 'save',
  onClose,
  config,
  tournaments = [],
  sports,
  teams,
  athletes,
  matches,
  auditLogs = [],
  currentUser,
  users,
  onLoadTournamentData,
  onSyncCurrentToFirestore,
  onOpenAuth,
}) => {
  const [activeTab, setActiveTab] = useState<'save' | 'open'>(initialMode);
  const [customFileName, setCustomFileName] = useState<string>('');
  const [saveScope, setSaveScope] = useState<'all' | 'active_sport'>('all');
  const [tournamentTitleOverride, setTournamentTitleOverride] = useState<string>('');

  // Open file states
  const [parsedPreview, setParsedPreview] = useState<{
    fileName: string;
    data: {
      config?: TournamentConfig;
      tournaments?: Tournament[];
      sports?: Sport[];
      teams?: Team[];
      athletes?: Athlete[];
      matches?: Match[];
      auditLogs?: AuditLog[];
      timestamp?: string;
    };
  } | null>(null);
  const [syncOnOpen, setSyncOnOpen] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const isSuperAdmin = isSuperAdminUser(currentUser);
  const hasFirestorePerm = canUserSyncFirestore(currentUser, users);
  const activeSport = sports.find((s) => s.id === config.activeSportId) || sports[0];

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialMode);
      const baseName = (config.tournamentName || `Giai_The_Thao_${config.year}`).trim();
      setCustomFileName(baseName);
      setTournamentTitleOverride(config.tournamentName || '');
      setParsedPreview(null);
      setNotice(null);
      setSyncOnOpen(hasFirestorePerm);
    }
  }, [isOpen, initialMode, config.tournamentName, config.year, hasFirestorePerm]);

  if (!isOpen) return null;

  // Compute counts based on saveScope
  const scopedTeams =
    saveScope === 'all'
      ? teams
      : teams.filter((t) => !t.sportId || t.sportId === config.activeSportId);
  const scopedAthletes =
    saveScope === 'all'
      ? athletes
      : athletes.filter((a) => !a.sportId || a.sportId === config.activeSportId);
  const scopedMatches =
    saveScope === 'all'
      ? matches
      : matches.filter((m) => !m.sportId || m.sportId === config.activeSportId);

  const handleSaveTournamentJson = (e: React.FormEvent) => {
    e.preventDefault();
    const finalFileName = (customFileName || config.tournamentName || 'Giai_Dau').trim();
    const activeTourId =
      config.activeTournamentId && config.activeTournamentId !== 'ALL'
        ? config.activeTournamentId
        : tournaments[0]?.id || DEFAULT_TOURNAMENT_ID;
    const savedConfig: TournamentConfig = {
      ...config,
      activeTournamentId: activeTourId,
      tournamentName: (tournamentTitleOverride || config.tournamentName).trim(),
    };

    const payload = {
      format: 'HTP_TOURNAMENT_JSON_V1',
      tournamentId: activeTourId,
      tournamentName: savedConfig.tournamentName,
      savedBy: currentUser.displayName || currentUser.username || 'Khách',
      timestamp: new Date().toISOString(),
      scope: saveScope,
      config: savedConfig,
      tournaments,
      sports,
      teams: scopedTeams,
      athletes: scopedAthletes,
      matches: scopedMatches,
      auditLogs,
    };

    exportTournamentBackupJSON(payload, finalFileName);
    const displayFile = finalFileName.toLowerCase().endsWith('.json')
      ? finalFileName
      : `${finalFileName}.json`;
    setNotice({
      type: 'success',
      text: `Đã lưu giải đấu ra tệp "${displayFile}" thành công! (${scopedTeams.length} đội, ${scopedAthletes.length} VĐV, ${scopedMatches.length} trận đấu)`,
    });
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('Định dạng tệp JSON không hợp lệ');
        }
        if (!parsed.config && !Array.isArray(parsed.teams) && !Array.isArray(parsed.matches)) {
          throw new Error('Tệp JSON này không chứa dữ liệu giải đấu (config, teams, matches).');
        }
        setParsedPreview({
          fileName: file.name,
          data: parsed,
        });
      } catch (err: any) {
        setParsedPreview(null);
        setNotice({
          type: 'error',
          text: err?.message || 'Không thể đọc tệp JSON. Vui lòng kiểm tra lại định dạng tệp (*.json)!',
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmOpenTournament = async () => {
    if (!parsedPreview) return;
    setIsSyncing(true);
    setNotice(null);
    try {
      const shouldSync = hasFirestorePerm && syncOnOpen;
      await onLoadTournamentData(parsedPreview.data, shouldSync, parsedPreview.fileName);
      setNotice({
        type: 'success',
        text: `Đã mở giải đấu từ tệp "${parsedPreview.fileName}" thành công!${
          shouldSync
            ? ' Đã đồng bộ dữ liệu giải đấu lên Firestore.'
            : ' Dữ liệu đã được nạp trên thiết bị này.'
        }`,
      });
      setTimeout(() => {
        onClose();
      }, 900);
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || 'Lỗi khi nạp dữ liệu giải đấu từ tệp JSON.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePushCurrentToFirestore = async () => {
    if (!hasFirestorePerm) return;
    setIsSyncing(true);
    setNotice(null);
    try {
      await onSyncCurrentToFirestore();
      setNotice({
        type: 'success',
        text: 'Đã đồng bộ toàn bộ dữ liệu giải đấu hiện tại lên Firestore thành công!',
      });
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || 'Lỗi khi đồng bộ dữ liệu lên Firestore.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto animate-in fade-in">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 my-6">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-600 to-indigo-600 flex items-center justify-center text-white shadow-xs shrink-0">
              <FileJson className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>Quản Lý Tệp Giải Đấu (*.json) & Đồng Bộ</span>
              </h3>
              <p className="text-xs text-slate-400">
                Lưu hoặc Mở từng giải đấu riêng biệt ra tệp *.json với tên tệp tùy chọn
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

        {/* Firestore Permission Banner */}
        <div
          className={`p-3.5 rounded-2xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            hasFirestorePerm
              ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
          }`}
        >
          <div className="flex items-start sm:items-center gap-2.5">
            {hasFirestorePerm ? (
              <Flame className="w-4 h-4 text-amber-500 fill-amber-500 shrink-0 mt-0.5 sm:mt-0" />
            ) : (
              <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
            )}
            <div>
              {isSuperAdmin ? (
                <span>
                  Tài khoản <strong className="font-extrabold">Super Admin ({currentUser.email || currentUser.username})</strong>: Bạn có toàn quyền đồng bộ giải đấu lên Firestore và phân quyền cho người dùng khác.
                </span>
              ) : hasFirestorePerm ? (
                <span>
                  Tài khoản <strong>{currentUser.displayName || currentUser.username}</strong> đã được <strong>Super Admin phân quyền</strong> cho phép đồng bộ dữ liệu lên Firestore.
                </span>
              ) : (
                <span>
                  <strong>Chế độ lưu cục bộ & tệp *.json:</strong> Chỉ có <strong>Super Admin (tdtt.htp@gmail.com)</strong> hoặc người dùng được Super Admin phân quyền mới có thể đồng bộ dữ liệu lên Firestore.
                </span>
              )}
            </div>
          </div>

          {hasFirestorePerm ? (
            <button
              type="button"
              disabled={isSyncing}
              onClick={handlePushCurrentToFirestore}
              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl text-xs transition flex items-center gap-1.5 shrink-0 cursor-pointer shadow-2xs disabled:opacity-50"
              title="Đồng bộ toàn bộ dữ liệu giải đấu đang mở lên Firestore"
            >
              <Flame className="w-3.5 h-3.5 fill-white" />
              <span>{isSyncing ? 'Đang đồng bộ...' : 'Đồng Bộ Firestore Ngay'}</span>
            </button>
          ) : (
            onOpenAuth && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl text-xs transition shrink-0 cursor-pointer"
              >
                Đăng Nhập Super Admin
              </button>
            )
          )}
        </div>

        {/* Mode Tabs: Lưu Giải Đấu vs Mở Giải Đấu */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl">
          <button
            type="button"
            onClick={() => {
              setActiveTab('save');
              setNotice(null);
            }}
            className={`py-2.5 px-4 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'save'
                ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Save className="w-4 h-4" />
            <span>1. Lưu Giải Đấu (*.json)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('open');
              setNotice(null);
            }}
            className={`py-2.5 px-4 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'open'
                ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FolderOpen className="w-4 h-4" />
            <span>2. Mở Giải Đấu (*.json)</span>
          </button>
        </div>

        {/* Status Notice */}
        {notice && (
          <div
            className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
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
          </div>
        )}

        {/* TAB 1: SAVE TOURNAMENT TO *.JSON */}
        {activeTab === 'save' && (
          <form onSubmit={handleSaveTournamentJson} className="space-y-4">
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3.5">
              <div>
                <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1">
                  Tên tệp lưu giải đấu (*.json) — Đặt tùy ý theo từng giải đấu *
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      required
                      value={customFileName}
                      onChange={(e) => setCustomFileName(e.target.value)}
                      placeholder="VD: Hoi_Thao_20_11_Bong_Chuyen_2026"
                      className="w-full px-3.5 py-2.5 pr-16 text-xs font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-sky-500"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-slate-400">
                      .json
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setCustomFileName(
                        `${config.tournamentName}_${activeSport?.name || ''}`.trim()
                      )
                    }
                    className="px-3 py-2.5 bg-slate-200/80 hover:bg-slate-300/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-[11px] font-bold transition cursor-pointer shrink-0"
                    title="Gợi ý đặt tên theo Giải đấu + Môn hiện tại"
                  >
                    + Tên Môn
                  </button>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Tệp sẽ được tải về máy tính với tên:{' '}
                  <strong className="text-sky-600 dark:text-sky-400 font-mono">
                    {(customFileName || 'Giai_Dau').trim().replace(/\.json$/i, '')}.json
                  </strong>
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Tiêu đề Giải Đấu lưu bên trong tệp
                </label>
                <input
                  type="text"
                  value={tournamentTitleOverride}
                  onChange={(e) => setTournamentTitleOverride(e.target.value)}
                  placeholder="VD: HỘI THAO MỪNG NGÀY NHÀ GIÁO VIỆT NAM 20.11"
                  className="w-full px-3.5 py-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Phạm vi dữ liệu giải đấu cần lưu
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSaveScope('all')}
                    className={`p-3 rounded-xl border text-left text-xs transition cursor-pointer ${
                      saveScope === 'all'
                        ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/40 text-sky-900 dark:text-sky-200 font-bold'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <div>Lưu toàn bộ giải đấu hiện tại</div>
                    <div className="text-[11px] font-normal opacity-80 mt-0.5">
                      Gồm tất cả các môn, toàn bộ đội, VĐV và lịch đấu
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSaveScope('active_sport')}
                    className={`p-3 rounded-xl border text-left text-xs transition cursor-pointer ${
                      saveScope === 'active_sport'
                        ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-950/40 text-sky-900 dark:text-sky-200 font-bold'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <div>Chỉ lưu riêng môn: {activeSport?.name}</div>
                    <div className="text-[11px] font-normal opacity-80 mt-0.5">
                      Tách riêng môn {activeSport?.name} thành 1 tệp giải đấu độc lập
                    </div>
                  </button>
                </div>
              </div>

              {/* Summary Stats */}
              <div className="grid grid-cols-3 gap-2.5 pt-1">
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center gap-2.5">
                  <Shield className="w-4 h-4 text-sky-500 shrink-0" />
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase font-bold">Số Đội</div>
                    <div className="text-sm font-black text-slate-800 dark:text-slate-100">
                      {scopedTeams.length} đội
                    </div>
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-emerald-500 shrink-0" />
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase font-bold">Vận Động Viên</div>
                    <div className="text-sm font-black text-slate-800 dark:text-slate-100">
                      {scopedAthletes.length} VĐV
                    </div>
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-amber-500 shrink-0" />
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase font-bold">Lịch Đấu</div>
                    <div className="text-sm font-black text-slate-800 dark:text-slate-100">
                      {scopedMatches.length} trận
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-extrabold transition flex items-center gap-2 shadow-sm cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>
                  Lưu Giải Đấu ({(customFileName || 'Giai_Dau').trim().replace(/\.json$/i, '')}.json)
                </span>
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: OPEN TOURNAMENT FROM *.JSON */}
        {activeTab === 'open' && (
          <div className="space-y-4">
            <div className="p-5 rounded-2xl border-2 border-dashed border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <FolderOpen className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Chọn Tệp Giải Đấu (*.json) Từ Máy Tính Để Mở
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Mỗi giải đấu được lưu thành một tệp <code>*.json</code> riêng biệt. Chọn tệp của giải đấu bạn muốn mở để nạp toàn bộ danh sách đội, VĐV, lịch thi đấu và bảng xếp hạng.
                </p>
              </div>

              <label className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-extrabold transition shadow-sm cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>Chọn Tệp Giải Đấu (*.json)</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </label>
            </div>

            {/* Preview of Selected Tournament JSON File */}
            {parsedPreview && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-emerald-300 dark:border-emerald-800 space-y-3.5 animate-in fade-in">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-black uppercase">
                      Tệp đã chọn: {parsedPreview.fileName}
                    </span>
                    <h4 className="text-sm font-black text-slate-900 dark:text-white mt-1 flex items-center gap-1.5">
                      <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>
                        {parsedPreview.data.config?.tournamentName ||
                          parsedPreview.fileName.replace(/\.json$/i, '')}
                      </span>
                    </h4>
                    {parsedPreview.data.timestamp && (
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Thời gian lưu tệp:{' '}
                        {new Date(parsedPreview.data.timestamp).toLocaleString('vi-VN')}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] text-slate-400 font-bold uppercase">Số Đội</div>
                    <div className="text-sm font-black text-sky-600 dark:text-sky-400">
                      {Array.isArray(parsedPreview.data.teams) ? parsedPreview.data.teams.length : 0} đội
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] text-slate-400 font-bold uppercase">Vận Động Viên</div>
                    <div className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                      {Array.isArray(parsedPreview.data.athletes)
                        ? parsedPreview.data.athletes.length
                        : 0}{' '}
                      VĐV
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] text-slate-400 font-bold uppercase">Số Trận Đấu</div>
                    <div className="text-sm font-black text-amber-600 dark:text-amber-400">
                      {Array.isArray(parsedPreview.data.matches)
                        ? parsedPreview.data.matches.length
                        : 0}{' '}
                      trận
                    </div>
                  </div>
                </div>

                {/* Firestore Sync Option on Open */}
                {hasFirestorePerm ? (
                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncOnOpen}
                      onChange={(e) => setSyncOnOpen(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded text-amber-600 cursor-pointer"
                    />
                    <div className="text-amber-900 dark:text-amber-200">
                      <div className="font-bold flex items-center gap-1">
                        <Crown className="w-3.5 h-3.5 text-amber-600" />
                        <span>Đồng bộ giải đấu vừa mở lên Firestore</span>
                      </div>
                      <p className="text-[11px] opacity-85 mt-0.5">
                        Cập nhật giải đấu này lên cơ sở dữ liệu Firestore để các thiết bị khác cùng xem và chấm điểm trực tiếp.
                      </p>
                    </div>
                  </label>
                ) : (
                  <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      Giải đấu sẽ được mở trên máy này. (Chỉ Super Admin hoặc tài khoản được Super Admin phân quyền mới đồng bộ lên Firestore).
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setParsedPreview(null)}
                    className="px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Chọn Tệp Khác
                  </button>
                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={handleConfirmOpenTournament}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isSyncing ? 'Đang nạp giải đấu...' : 'Xác Nhận Mở Giải Đấu Này'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
