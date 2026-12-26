import React, { useState, useMemo } from 'react';
import {
  FileSpreadsheet,
  FileDown,
  FileText,
  Printer,
  ShieldCheck,
  KeyRound,
  Download,
  Upload,
  Lock,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { Athlete, Match, Sport, StandingItem, Team, Tournament, TournamentConfig } from '../types';
import {
  getEffectiveAthleteScope,
  matchesCategoryScope,
  matchesSportScope,
  matchesTournamentScope,
} from '../services/initialData';
import {
  exportTournamentToExcel,
  exportMatchMinutesToDocx,
  exportStandingsToDocx,
  exportScheduleToDocx,
  exportMatchMinutesToPdf,
  exportStandingsToPdf,
  exportScheduleToPdf,
  printMatchMinutes,
  printStandings,
  printSchedule,
  exportTournamentBackupJSON,
  exportEncryptedBackupPackage,
  importEncryptedBackupPackage,
} from '../services/export';

interface TabReportsProps {
  config: TournamentConfig;
  tournaments?: Tournament[];
  sports?: Sport[];
  teams: Team[];
  athletes: Athlete[];
  matches: Match[];
  standingsByGroup: Record<string, StandingItem[]>;
  onRestoreState: (state: unknown) => void;
  onOpenReportsModal?: () => void;
}

export const TabReports: React.FC<TabReportsProps> = ({
  config,
  tournaments = [],
  sports = [],
  teams,
  athletes,
  matches,
  standingsByGroup,
  onRestoreState,
  onOpenReportsModal,
}) => {
  const [encryptPassword, setEncryptPassword] = useState('');
  const [decryptPassword, setDecryptPassword] = useState('');
  const [customJsonFileName, setCustomJsonFileName] = useState(
    () => config.tournamentName || 'Hoi_Thao_20_11'
  );
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const currentSport = useMemo(
    () =>
      config.activeSportId === 'ALL'
        ? undefined
        : sports.find((s) => s.id === config.activeSportId) || sports[0],
    [sports, config.activeSportId]
  );

  const scopedTeams = useMemo(
    () =>
      teams.filter(
        (t) =>
          matchesTournamentScope(t.tournamentId, config.activeTournamentId) &&
          matchesSportScope(t.sportId, config.activeSportId) &&
          matchesCategoryScope(t.categoryId, t.gender, config.activeCategoryId, currentSport)
      ),
    [teams, config.activeTournamentId, config.activeSportId, config.activeCategoryId, currentSport]
  );

  const scopedAthletes = useMemo(
    () =>
      athletes.filter((a) => {
        const sc = getEffectiveAthleteScope(a, teams);
        return (
          matchesTournamentScope(sc.tournamentId, config.activeTournamentId) &&
          matchesSportScope(sc.sportId, config.activeSportId) &&
          matchesCategoryScope(sc.categoryId, sc.gender, config.activeCategoryId, currentSport)
        );
      }),
    [athletes, teams, config.activeTournamentId, config.activeSportId, config.activeCategoryId, currentSport]
  );

  const scopedMatches = useMemo(
    () =>
      matches.filter(
        (m) =>
          matchesTournamentScope(m.tournamentId, config.activeTournamentId) &&
          matchesSportScope(m.sportId, config.activeSportId) &&
          matchesCategoryScope(m.categoryId, undefined, config.activeCategoryId, currentSport)
      ),
    [matches, config.activeTournamentId, config.activeSportId, config.activeCategoryId, currentSport]
  );

  const [selectedMatchForWord, setSelectedMatchForWord] = useState<string>(scopedMatches[0]?.id || '');

  const handleExportExcel = () => {
    try {
      exportTournamentToExcel(config, scopedTeams, scopedAthletes, scopedMatches, standingsByGroup);
      setNotice({ text: 'Đã xuất file Excel (.xlsx) thành công!', type: 'success' });
    } catch (e) {
      console.error(e);
      setNotice({ text: 'Lỗi khi xuất tệp Excel.', type: 'error' });
    }
  };

  const handleExportWordMinutes = async () => {
    const targetMatch = scopedMatches.find((m) => m.id === selectedMatchForWord) || scopedMatches[0];
    if (!targetMatch) {
      setNotice({ text: 'Chưa có trận đấu nào để xuất biên bản.', type: 'error' });
      return;
    }
    try {
      await exportMatchMinutesToDocx(targetMatch, config);
      setNotice({ text: `Đã xuất biên bản trận ${targetMatch.code} sang Word (.docx)!`, type: 'success' });
    } catch (e) {
      console.error(e);
      setNotice({ text: 'Lỗi khi xuất biên bản Word (.docx).', type: 'error' });
    }
  };

  const handleExportPdfMinutes = async () => {
    const targetMatch = scopedMatches.find((m) => m.id === selectedMatchForWord) || scopedMatches[0];
    if (!targetMatch) {
      setNotice({ text: 'Chưa có trận đấu nào để xuất biên bản PDF.', type: 'error' });
      return;
    }
    try {
      await exportMatchMinutesToPdf(targetMatch, config);
      setNotice({ text: `Đã xuất biên bản trận ${targetMatch.code} sang PDF!`, type: 'success' });
    } catch (e) {
      console.error(e);
      setNotice({ text: 'Lỗi khi xuất biên bản PDF.', type: 'error' });
    }
  };

  const handlePrintMinutes = () => {
    const targetMatch = scopedMatches.find((m) => m.id === selectedMatchForWord) || scopedMatches[0];
    if (!targetMatch) {
      setNotice({ text: 'Chưa có trận đấu nào để in biên bản.', type: 'error' });
      return;
    }
    printMatchMinutes(targetMatch, config);
  };

  const handleExportWordStandings = async () => {
    try {
      await exportStandingsToDocx(config, standingsByGroup, 'ALL');
      setNotice({ text: 'Đã xuất Bảng Xếp Hạng toàn giải sang Word (.docx)!', type: 'success' });
    } catch (e) {
      console.error(e);
      setNotice({ text: 'Lỗi khi xuất bảng xếp hạng Word (.docx).', type: 'error' });
    }
  };

  const handleExportPdfStandings = async () => {
    try {
      await exportStandingsToPdf(config, standingsByGroup, 'ALL');
      setNotice({ text: 'Đã xuất Bảng Xếp Hạng toàn giải sang PDF!', type: 'success' });
    } catch (e) {
      console.error(e);
      setNotice({ text: 'Lỗi khi xuất bảng xếp hạng PDF.', type: 'error' });
    }
  };

  const handleExportWordSchedule = async () => {
    try {
      await exportScheduleToDocx(config, scopedMatches, 'ALL');
      setNotice({ text: 'Đã xuất Lịch Thi Đấu & Kết Quả sang Word (.docx)!', type: 'success' });
    } catch (e) {
      console.error(e);
      setNotice({ text: 'Lỗi khi xuất lịch thi đấu Word (.docx).', type: 'error' });
    }
  };

  const handleExportPdfSchedule = async () => {
    try {
      await exportScheduleToPdf(config, scopedMatches, 'ALL');
      setNotice({ text: 'Đã xuất Lịch Thi Đấu & Kết Quả sang PDF!', type: 'success' });
    } catch (e) {
      console.error(e);
      setNotice({ text: 'Lỗi khi xuất lịch thi đấu PDF.', type: 'error' });
    }
  };

  const handleExportJsonBackup = () => {
    const fullData = {
      config,
      tournaments,
      teams: scopedTeams,
      athletes: scopedAthletes,
      matches: scopedMatches,
      timestamp: new Date().toISOString(),
    };
    const finalName = customJsonFileName.trim() || config.tournamentName || 'Giai_Dau';
    exportTournamentBackupJSON(fullData, finalName);
    setNotice({
      text: `Đã lưu tệp giải đấu "${finalName.endsWith('.json') ? finalName : `${finalName}.json`}" thành công!`,
      type: 'success',
    });
  };

  const handleImportJsonBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);
        if (!parsed || typeof parsed !== 'object' || (!parsed.config && !parsed.teams && !parsed.matches)) {
          setNotice({ text: 'Tệp JSON không đúng định dạng giải đấu!', type: 'error' });
          return;
        }
        onRestoreState(parsed);
        setNotice({
          text: `Đã mở giải đấu từ tệp "${file.name}" thành công!`,
          type: 'success',
        });
      } catch (err) {
        console.error(err);
        setNotice({ text: 'Không thể đọc tệp JSON. Vui lòng kiểm tra lại tệp!', type: 'error' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportEncryptedPackage = async () => {
    if (!encryptPassword.trim()) {
      alert('Vui lòng nhập mật khẩu bảo vệ để mã hóa AES-256!');
      return;
    }
    const fullData = {
      config,
      tournaments,
      teams: scopedTeams,
      athletes: scopedAthletes,
      matches: scopedMatches,
      timestamp: new Date().toISOString(),
    };
    try {
      await exportEncryptedBackupPackage(fullData, encryptPassword.trim());
      setEncryptPassword('');
      setNotice({ text: 'Đã mã hóa và xuất gói sao lưu E2EE AES-256 an toàn!', type: 'success' });
    } catch (e) {
      console.error(e);
      setNotice({ text: 'Lỗi trong quá trình mã hóa gói sao lưu.', type: 'error' });
    }
  };

  const handleImportEncryptedFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!decryptPassword.trim()) {
      alert('Vui lòng nhập mật khẩu giải mã trước khi tải tệp lên!');
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const content = event.target?.result as string;
        const restored = await importEncryptedBackupPackage(content, decryptPassword.trim());
        onRestoreState(restored);
        setDecryptPassword('');
        setNotice({ text: 'Giải mã và khôi phục dữ liệu giải đấu thành công!', type: 'success' });
      } catch (err) {
        console.error(err);
        setNotice({ text: 'Mật khẩu giải mã không đúng hoặc tệp không hợp lệ!', type: 'error' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-sky-600" />
            Báo Cáo & Xuất Dữ Liệu Hành Chính Chuẩn
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Xuất file Word (.docx), PDF cho bảng xếp hạng, lịch đấu, biên bản, sổ báo cáo Excel (.xlsx) và sao lưu AES-256
          </p>
        </div>

        {onOpenReportsModal && (
          <button
            type="button"
            onClick={onOpenReportsModal}
            className="px-4 py-2.5 bg-gradient-to-r from-sky-600 via-indigo-600 to-purple-600 hover:from-sky-500 hover:to-purple-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-md cursor-pointer shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Mở Popup Báo Cáo & In Ấn Nhanh</span>
          </button>
        )}
      </div>

      {/* Quick Word & Print Toolbar */}
      <div className="bg-gradient-to-r from-sky-50 via-indigo-50 to-purple-50 dark:from-slate-900 dark:to-slate-850 p-4 sm:p-5 rounded-2xl border border-sky-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center font-bold">
            <FileDown className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              Tải Nhanh File Word (.docx) & PDF Cho Giải Đấu
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Biểu mẫu hành chính thể thao học đường chuẩn: có quốc hiệu, đơn vị trường học và chữ ký
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportWordStandings}
            className="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>BXH (.docx)</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdfStandings}
            className="px-3 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>BXH (PDF)</span>
          </button>
          <button
            type="button"
            onClick={handleExportWordSchedule}
            className="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Lịch Đấu (.docx)</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdfSchedule}
            className="px-3 py-2 bg-rose-700 hover:bg-rose-600 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Lịch Đấu (PDF)</span>
          </button>
          <button
            type="button"
            onClick={handleExportWordMinutes}
            className="px-3 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Biên Bản (.docx)</span>
          </button>
        </div>
      </div>

      {/* Notice Message */}
      {notice && (
        <div
          className={`p-4 rounded-2xl flex items-center justify-between text-xs font-semibold ${
            notice.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            )}
            <span>{notice.text}</span>
          </div>
          <button onClick={() => setNotice(null)} className="text-xs underline">
            Đóng
          </button>
        </div>
      )}

      {/* Primary Export Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Card 1: Excel Workbook */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Xuất Sổ Báo Cáo Excel (.xlsx)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Tạo tệp bảng tính hoàn chỉnh gồm 3 sheet: Bảng Xếp Hạng tổng hợp, Danh Sách Vận Động Viên và Lịch Đấu & Kết Quả.
            </p>
          </div>

          <button
            onClick={handleExportExcel}
            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-xs"
          >
            <Download className="w-4 h-4" />
            <span>Tải Xuống File Excel</span>
          </button>
        </div>

        {/* Card 2: Word Match Minutes */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <FileDown className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Biên Bản Trận Đấu (.docx / PDF)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Xuất biên bản thi đấu chính thức theo thể thức văn bản hành chính Việt Nam, có quốc hiệu, đơn vị và phần chữ ký 3 bên.
            </p>

            <div className="pt-1">
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">Chọn trận đấu cần xuất:</label>
              <select
                value={selectedMatchForWord}
                onChange={(e) => setSelectedMatchForWord(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg outline-none"
              >
                {scopedMatches.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code}: {m.home.name} vs {m.away.name} ({m.status})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleExportWordMinutes}
              className="py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1 shadow-xs cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>.docx</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdfMinutes}
              className="py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1 shadow-xs cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={handlePrintMinutes}
              className="py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1 shadow-xs cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In</span>
            </button>
          </div>
        </div>

        {/* Card 3: Print / PDF */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300">
              <Printer className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              In A4 & Xuất PDF Trực Tiếp
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              In bảng xếp hạng hoặc lịch thi đấu khổ A4 ngang hoặc tải xuống tệp PDF sắc nét với đầy đủ dấu tiếng Việt.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => printStandings(config, standingsByGroup, 'ALL')}
              className="py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In BXH</span>
            </button>
            <button
              type="button"
              onClick={() => printSchedule(config, scopedMatches, 'ALL')}
              className="py-2.5 bg-slate-700 hover:bg-slate-600 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In Lịch Đấu</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdfStandings}
              className="py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF BXH</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdfSchedule}
              className="py-2 bg-rose-700 hover:bg-rose-600 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF Lịch Đấu</span>
            </button>
          </div>
        </div>
      </div>

      {/* Encrypted Backup & Restore Package (E2EE AES-256) */}
      <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-6">
        <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/60 flex items-center justify-center text-sky-600 dark:text-sky-400">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Sao Lưu & Khôi Phục Mã Hóa Mật Khẩu (E2EE AES-256)
            </h3>
            <p className="text-xs text-slate-400">
              Xuất hoặc nhập toàn bộ dữ liệu giải đấu được mã hóa bằng thuật toán AES-GCM 256-bit kết hợp PBKDF2
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Export encrypted */}
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-sky-500" />
              Xuất Gói Sao Lưu Mã Hóa
            </div>
            <p className="text-xs text-slate-500">
              Đặt mật khẩu riêng để bảo vệ tệp. Khi nhập lại bắt buộc phải có mật khẩu này để giải mã:
            </p>
            <input
              type="password"
              value={encryptPassword}
              onChange={(e) => setEncryptPassword(e.target.value)}
              placeholder="Nhập mật khẩu bảo vệ gói sao lưu..."
              className="w-full px-3.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
            />
            <button
              onClick={handleExportEncryptedPackage}
              className="w-full py-2 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất Gói Mã Hóa (.enc.json)</span>
            </button>
          </div>

          {/* Import encrypted */}
          <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Upload className="w-4 h-4 text-emerald-500" />
              Khôi Phục Từ Gói Mã Hóa
            </div>
            <p className="text-xs text-slate-500">
              Nhập mật khẩu đã đặt khi xuất tệp, sau đó chọn tệp <code>.enc.json</code> để khôi phục:
            </p>
            <input
              type="password"
              value={decryptPassword}
              onChange={(e) => setDecryptPassword(e.target.value)}
              placeholder="Mật khẩu giải mã..."
              className="w-full px-3.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl outline-none"
            />
            <label className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 cursor-pointer text-center">
              <Upload className="w-3.5 h-3.5" />
              <span>Chọn Tệp & Khôi Phục</span>
              <input
                type="file"
                accept=".json"
                onChange={handleImportEncryptedFile}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 space-y-2.5">
            <div className="text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
              <Download className="w-4 h-4 text-amber-600" />
              <span>Lưu Giải Đấu Riêng Biệt (*.json)</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={customJsonFileName}
                onChange={(e) => setCustomJsonFileName(e.target.value)}
                placeholder="Nhập tên tệp giải đấu..."
                className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-xl outline-none font-semibold"
              />
              <span className="text-xs font-mono font-bold text-amber-700 dark:text-amber-400">.json</span>
            </div>
            <button
              type="button"
              onClick={handleExportJsonBackup}
              className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Lưu Tệp Giải Đấu (.json)</span>
            </button>
          </div>

          <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/70 flex flex-col justify-between space-y-2.5">
            <div>
              <div className="text-xs font-bold text-sky-900 dark:text-sky-300 flex items-center gap-1.5">
                <Upload className="w-4 h-4 text-sky-600" />
                <span>Mở Giải Đấu Từ Tệp (*.json)</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Chọn tệp <code>*.json</code> của từng giải đấu đã lưu trên máy để mở và làm việc ngay.
              </p>
            </div>
            <label className="w-full py-2 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-xl text-xs transition flex items-center justify-center gap-1.5 cursor-pointer text-center">
              <Upload className="w-3.5 h-3.5" />
              <span>Chọn Tệp Giải Đấu (*.json) Để Mở</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleImportJsonBackup}
                className="hidden"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
