import * as XLSX from 'xlsx';
import { Athlete, Match, StandingItem, Team, TournamentConfig } from '../types';
import { encryptFullDataPackage, decryptFullDataPackage } from './crypto';
import {
  computeSetMatchTournamentPoints,
  getEffectiveSetPointRules,
  getMindSportSideLabels,
  isMindSport,
} from './initialData';

/**
 * Export full tournament workbook to Excel (.xlsx)
 */
export function exportTournamentToExcel(
  config: TournamentConfig,
  _teams: Team[],
  athletes: Athlete[],
  matches: Match[],
  standingsByGroup: Record<string, StandingItem[]>
) {
  const wb = XLSX.utils.book_new();

  // 1. Sheet: Bảng Xếp Hạng
  const standingsRows: (string | number)[][] = [
    ['BẢNG XẾP HẠNG GIẢI THI ĐẤU THỂ THAO'],
    [`Đơn vị: ${config.schoolName} - ${config.deptName}`],
    [`Giải đấu: ${config.tournamentName}`],
    [`Ngày xuất báo cáo: ${new Date().toLocaleDateString('vi-VN')}`],
    [],
    ['Khối/Bảng', 'Hạng', 'Tên Đội', 'Số Trận', 'Thắng', 'Hòa', 'Thua', 'Điểm Số (T/B)', 'Hiệu Số', 'Tổng Điểm', 'Phong Độ'],
  ];

  Object.entries(standingsByGroup).forEach(([groupName, items]) => {
    items.forEach((item, idx) => {
      standingsRows.push([
        groupName,
        idx + 1,
        item.team.name,
        item.played,
        item.won,
        item.drawn,
        item.lost,
        `${item.ptsFor} / ${item.ptsAgainst}`,
        item.ptsFor - item.ptsAgainst,
        item.points,
        item.form.join('-') || 'Chưa đấu',
      ]);
    });
    standingsRows.push([]);
  });

  const wsStandings = XLSX.utils.aoa_to_sheet(standingsRows);
  XLSX.utils.book_append_sheet(wb, wsStandings, 'BangXepHang');

  // 2. Sheet: Danh Sách Vận Động Viên
  const athleteRows: (string | number)[][] = [
    ['DANH SÁCH VẬN ĐỘNG VIÊN ĐĂNG KÝ'],
    ['STT', 'Họ Và Tên', 'Đội / Lớp', 'Khối / Bảng', 'Số Áo', 'Vị Trí', 'Ngày Sinh', 'Trạng Thái Hồ Sơ', 'Điểm/Bàn Thắng', 'Thẻ Vàng', 'Thẻ Đỏ', 'MVP'],
  ];

  athletes.forEach((ath, idx) => {
    athleteRows.push([
      idx + 1,
      ath.name,
      ath.teamName,
      ath.group,
      ath.jerseyNumber,
      ath.position,
      ath.dateOfBirth,
      ath.status === 'approved' ? 'Đã duyệt' : ath.status === 'pending' ? 'Chờ duyệt' : 'Cần bổ sung',
      ath.goalsOrPoints,
      ath.yellowCards,
      ath.redCards,
      ath.mvpCount,
    ]);
  });

  const wsAthletes = XLSX.utils.aoa_to_sheet(athleteRows);
  XLSX.utils.book_append_sheet(wb, wsAthletes, 'DanhSachVDV');

  // 3. Sheet: Lịch Thi Đấu & Kết Quả
  const matchRows: (string | number)[][] = [
    ['LỊCH THI ĐẤU VÀ KẾT QUẢ'],
    ['Mã Trận', 'Bảng/Khối', 'Sân Đấu', 'Thời Gian', 'Đội Nhà', 'Tỉ Số', 'Đội Khách', 'Trạng Thái', 'Chi Tiết Set / Bàn Thắng'],
  ];

  matches.forEach((m) => {
    const isFootball = (m.sportId || config.activeSportId) === 'football';
    const isChess = isMindSport(m.sportId || config.activeSportId);
    let scoreDisplay = '';
    let details = '';

    if (isChess) {
      scoreDisplay = `${m.scores.set1.home} - ${m.scores.set1.away}`;
      const sides = getMindSportSideLabels(m.sportId || config.activeSportId);
      details = m.isBye ? 'Miễn đấu (Bye)' : `${sides.homeShort} vs ${sides.awayShort}`;
    } else if (isFootball) {
      scoreDisplay = `${m.scores.set1.home} - ${m.scores.set1.away}`;
      if (m.scores.pen.played) {
        scoreDisplay += ` (Pen: ${m.scores.pen.home}-${m.scores.pen.away})`;
      }
      details = `Hiệp chính: ${m.scores.set1.home}-${m.scores.set1.away}`;
    } else {
      let hWins = 0, aWins = 0;
      const sets: string[] = [];
      for (let s = 1; s <= (config.matchSetsRule || 3); s++) {
        const sc = m.scores[`set${s}` as keyof typeof m.scores] as { home: number; away: number };
        if (sc && (sc.home > 0 || sc.away > 0)) {
          sets.push(`S${s}:${sc.home}-${sc.away}`);
          if (sc.home > sc.away) hWins++;
          else if (sc.away > sc.home) aWins++;
        }
      }
      scoreDisplay = `${hWins} - ${aWins}`;
      details = sets.join(', ') || 'Chưa diễn ra';
    }

    matchRows.push([
      m.code,
      m.stage,
      m.pitch,
      `${m.date} ${m.time}`,
      m.home.name,
      scoreDisplay,
      m.away.name,
      m.status === 'FINISHED' ? 'Đã kết thúc' : m.status === 'LIVE' ? 'Đang thi đấu' : 'Sắp diễn ra',
      details,
    ]);
  });

  const wsMatches = XLSX.utils.aoa_to_sheet(matchRows);
  XLSX.utils.book_append_sheet(wb, wsMatches, 'LichThiDau');

  const dateStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `BaoCao_GiaiDau_${dateStr}.xlsx`);
}

export interface MatchMinutesPointsResult {
  homeTournamentPts: number;
  awayTournamentPts: number;
  homeSetsWon: number;
  awaySetsWon: number;
  homeTotalScore: number;
  awayTotalScore: number;
  noteText: string;
  winnerName: string;
  loserName: string;
}

/**
 * Compute official tournament points (3, 2, 1, 0) and explanatory note
 * according to sport rules:
 * - Win 2-0 / 3-0 / 3-1: 3 pts, Loser: 0 pts
 * - Win 2-1 / 3-2: 2 pts, Loser: 1 pt
 * - Football regulation win: 3 pts (loser 0)
 * - Football penalty win: 2 pts (loser 1)
 * - Football draw: 1 pt each
 * - Unplayed / 0-0: 0 pts each
 */
export function calculateMatchMinutesPoints(
  match: Match,
  config: TournamentConfig
): MatchMinutesPointsResult {
  const isFootball = (match.sportId || config.activeSportId) === 'football';
  const isChess = isMindSport(match.sportId || config.activeSportId);

  if (isChess) {
    const s1 = match.scores.set1;
    const sides = getMindSportSideLabels(match.sportId || config.activeSportId);
    const hasPlayed = match.status === 'FINISHED' || s1.home > 0 || s1.away > 0;
    let homePts = 0;
    let awayPts = 0;
    let winnerName = '';
    let loserName = '';

    if (match.isBye) {
      homePts = 1;
      winnerName = match.home.name;
      loserName = 'Miễn đấu (Bye)';
    } else if (hasPlayed) {
      if (s1.home > s1.away) {
        homePts = 1;
        awayPts = 0;
        winnerName = match.home.name;
        loserName = match.away.name;
      } else if (s1.away > s1.home) {
        homePts = 0;
        awayPts = 1;
        winnerName = match.away.name;
        loserName = match.home.name;
      } else {
        homePts = 0.5;
        awayPts = 0.5;
        winnerName = 'Hòa (0.5 - 0.5)';
        loserName = 'Không có (Hòa)';
      }
    }

    return {
      homeTournamentPts: homePts,
      awayTournamentPts: awayPts,
      homeSetsWon: s1.home,
      awaySetsWon: s1.away,
      homeTotalScore: s1.home,
      awayTotalScore: s1.away,
      noteText: `* Ghi chú: ${sides.homeLabel}: ${match.home.name} (${s1.home}đ) — ${sides.awayLabel}: ${match.away.name} (${s1.away}đ).`,
      winnerName,
      loserName,
    };
  }

  if (isFootball) {
    const s1 = match.scores.set1;
    const pen = match.scores.pen;
    let homePts = 0;
    let awayPts = 0;
    let winnerName = '';
    let loserName = '';

    const hasPlayed =
      match.status === 'FINISHED' ||
      match.status === 'LIVE' ||
      s1.home > 0 ||
      s1.away > 0 ||
      pen?.played;

    if (!hasPlayed) {
      homePts = 0;
      awayPts = 0;
    } else if (s1.home > s1.away) {
      homePts = 3;
      awayPts = 0;
      winnerName = match.home.name;
      loserName = match.away.name;
    } else if (s1.away > s1.home) {
      homePts = 0;
      awayPts = 3;
      winnerName = match.away.name;
      loserName = match.home.name;
    } else {
      // Hòa hiệp chính
      if (pen?.played) {
        if (pen.home > pen.away) {
          homePts = 2;
          awayPts = 1;
          winnerName = `${match.home.name} (Thắng pen)`;
          loserName = match.away.name;
        } else if (pen.away > pen.home) {
          homePts = 1;
          awayPts = 2;
          winnerName = `${match.away.name} (Thắng pen)`;
          loserName = match.home.name;
        } else {
          homePts = 1;
          awayPts = 1;
        }
      } else {
        homePts = 1;
        awayPts = 1;
      }
    }

    const penInfo = pen?.played ? ` (Luân lưu Pen: ${pen.home} - ${pen.away})` : '';
    const noteText = `* Ghi chú: Tổng điểm các set (số bàn thắng): ${match.home.name}: ${s1.home} bàn; ${match.away.name}: ${s1.away} bàn${penInfo}.`;

    return {
      homeTournamentPts: homePts,
      awayTournamentPts: awayPts,
      homeSetsWon: s1.home,
      awaySetsWon: s1.away,
      homeTotalScore: s1.home,
      awayTotalScore: s1.away,
      noteText,
      winnerName,
      loserName,
    };
  }

  // Set-based sports (Bóng chuyền, Cầu lông, Bóng bàn)
  let homeSetsWon = 0;
  let awaySetsWon = 0;
  let homeTotalPts = 0;
  let awayTotalPts = 0;

  for (let s = 1; s <= 5; s++) {
    const sc = match.scores[`set${s}` as keyof typeof match.scores] as
      | { home: number; away: number }
      | undefined;
    if (sc) {
      homeTotalPts += sc.home;
      awayTotalPts += sc.away;
      if (sc.home > sc.away) homeSetsWon++;
      else if (sc.away > sc.home) awaySetsWon++;
    }
  }

  let homeTournamentPts = 0;
  let awayTournamentPts = 0;
  let winnerName = '';
  let loserName = '';

  const hasScore =
    homeTotalPts > 0 ||
    awayTotalPts > 0 ||
    homeSetsWon > 0 ||
    awaySetsWon > 0 ||
    match.status === 'FINISHED';

  const rules = getEffectiveSetPointRules(undefined, config);

  if (!hasScore) {
    homeTournamentPts = 0;
    awayTournamentPts = 0;
  } else if (homeSetsWon > awaySetsWon) {
    winnerName = match.home.name;
    loserName = match.away.name;
    const pts = computeSetMatchTournamentPoints(homeSetsWon, awaySetsWon, rules);
    homeTournamentPts = pts.homePts;
    awayTournamentPts = pts.awayPts;
  } else if (awaySetsWon > homeSetsWon) {
    winnerName = match.away.name;
    loserName = match.home.name;
    const pts = computeSetMatchTournamentPoints(homeSetsWon, awaySetsWon, rules);
    homeTournamentPts = pts.homePts;
    awayTournamentPts = pts.awayPts;
  } else {
    // Tỉ số set hòa (nếu có trận giao hữu hoặc chưa phân thắng bại)
    if (match.status === 'FINISHED' && (homeTotalPts > 0 || awayTotalPts > 0)) {
      if (homeTotalPts > awayTotalPts) {
        winnerName = match.home.name;
        loserName = match.away.name;
        homeTournamentPts = rules.mode === 'fixed' ? rules.fixedWinPts : rules.winClosePts;
        awayTournamentPts = rules.mode === 'fixed' ? rules.fixedLossPts : rules.lossClosePts;
      } else if (awayTotalPts > homeTotalPts) {
        winnerName = match.away.name;
        loserName = match.home.name;
        awayTournamentPts = rules.mode === 'fixed' ? rules.fixedWinPts : rules.winClosePts;
        homeTournamentPts = rules.mode === 'fixed' ? rules.fixedLossPts : rules.lossClosePts;
      } else {
        homeTournamentPts = rules.fixedDrawPts;
        awayTournamentPts = rules.fixedDrawPts;
      }
    } else {
      homeTournamentPts = 0;
      awayTournamentPts = 0;
    }
  }

  const noteText = `* Ghi chú: Tổng điểm các set (số bàn thắng): ${match.home.name}: ${homeTotalPts} điểm; ${match.away.name}: ${awayTotalPts} điểm (Tỉ số set: ${homeSetsWon} - ${awaySetsWon}).`;

  return {
    homeTournamentPts,
    awayTournamentPts,
    homeSetsWon,
    awaySetsWon,
    homeTotalScore: homeTotalPts,
    awayTotalScore: awayTotalPts,
    noteText,
    winnerName,
    loserName,
  };
}

import {
  exportMatchMinutesToDocx,
  exportStandingsToDocx,
  exportScheduleToDocx,
  exportMatchMinutesToPdf,
  exportStandingsToPdf,
  exportScheduleToPdf,
  printMatchMinutes,
  printStandings,
  printSchedule,
} from './documentExport';

export {
  exportMatchMinutesToDocx,
  exportStandingsToDocx,
  exportScheduleToDocx,
  exportMatchMinutesToPdf,
  exportStandingsToPdf,
  exportScheduleToPdf,
  printMatchMinutes,
  printStandings,
  printSchedule,
};

/**
 * Generate official administrative match minutes Word (.docx)
 */
export const exportMatchMinutesToWord = exportMatchMinutesToDocx;

/**
 * Export Standings to Word (.docx)
 */
export const exportStandingsToWord = exportStandingsToDocx;

/**
 * Export Match Schedule and Results to Word (.docx)
 */
export const exportScheduleToWord = exportScheduleToDocx;

/**
 * Export full tournament state into unencrypted JSON with customizable filename
 */
export function exportTournamentBackupJSON(data: unknown, customFileName?: string) {
  const jsonStr = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;

  let finalName = (customFileName || '').trim();
  if (!finalName) {
    const cfg = (data as { config?: TournamentConfig })?.config;
    finalName = cfg?.tournamentName
      ? cfg.tournamentName.trim()
      : `GiaiDau_${new Date().toISOString().slice(0, 10)}`;
  }
  // Remove illegal filesystem characters (\ / : * ? " < > |) while preserving Vietnamese characters, spaces, dots, hyphens
  finalName = finalName.replace(/[\\/:*?"<>|]/g, '_').trim();
  if (!finalName.toLowerCase().endsWith('.json')) {
    finalName += '.json';
  }

  a.download = finalName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Export password-protected encrypted backup package using AES-256
 */
export async function exportEncryptedBackupPackage(data: unknown, password: string) {
  const encryptedPayload = await encryptFullDataPackage(data, password);
  const blob = new Blob([encryptedPayload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Backup_Mahoa_AES256_${new Date().toISOString().slice(0, 10)}.enc.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Import encrypted backup package using password
 */
export async function importEncryptedBackupPackage(fileContent: string, password: string): Promise<unknown> {
  return await decryptFullDataPackage(fileContent, password);
}

/**
 * Sanitize Excel sheet name (max 31 chars, no invalid characters: \ / ? * : [ ])
 */
function sanitizeSheetName(raw: string, fallback = 'Sheet'): string {
  const cleaned = (raw || fallback).replace(/[\\/?*:[\]]/g, '_').trim();
  return (cleaned || fallback).slice(0, 31);
}

/**
 * Export athlete roster of a single team directly to an Excel (.xlsx) file
 */
export function exportTeamAthletesToExcel(
  team: Team,
  allAthletes: Athlete[],
  config?: TournamentConfig
) {
  const wb = XLSX.utils.book_new();
  const isIndividualBucket = !team.id || team.id.startsWith('__INDIVIDUAL__');

  const teamAthletes = allAthletes
    .filter((a) =>
      isIndividualBucket
        ? Boolean(a.isIndividual || !a.teamId)
        : a.teamId === team.id ||
          (!a.isIndividual &&
            Boolean(a.teamId) &&
            a.teamName.trim().toLowerCase() === team.name.trim().toLowerCase())
    )
    .sort((a, b) => (a.jerseyNumber || 0) - (b.jerseyNumber || 0));

  const headers = [
    'STT',
    'Họ Và Tên Vận Động Viên',
    'Số Áo',
    'Đội / Lớp',
    'Bảng / Khối',
    'Vị Trí Thi Đấu',
    'Ngày Sinh (YYYY-MM-DD)',
    'Trạng Thái Hồ Sơ',
    'Điểm / Bàn Thắng',
    'Thẻ Vàng',
    'Thẻ Đỏ',
    'MVP',
    'Ghi Chú',
  ];

  const rows: (string | number)[][] = teamAthletes.map((ath, idx) => [
    idx + 1,
    ath.name,
    ath.jerseyNumber,
    isIndividualBucket ? ath.teamName || 'Cá nhân (Tự do)' : team.name,
    isIndividualBucket ? ath.group || '' : team.group || ath.group || '',
    ath.position || 'Vận động viên',
    ath.dateOfBirth || '',
    ath.status === 'approved'
      ? 'Đã duyệt'
      : ath.status === 'pending'
      ? 'Chờ duyệt'
      : 'Cần bổ sung',
    ath.goalsOrPoints || 0,
    ath.yellowCards || 0,
    ath.redCards || 0,
    ath.mvpCount || 0,
    ath.isCaptain ? 'Đội trưởng' : ath.isIndividual || !ath.teamId ? 'Thi đấu cá nhân' : '',
  ]);

  const wsRoster = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  wsRoster['!cols'] = [
    { wch: 6 },  // STT
    { wch: 28 }, // Họ Và Tên
    { wch: 10 }, // Số Áo
    { wch: 16 }, // Đội / Lớp
    { wch: 18 }, // Bảng / Khối
    { wch: 22 }, // Vị Trí
    { wch: 20 }, // Ngày Sinh
    { wch: 16 }, // Trạng Thái
    { wch: 16 }, // Điểm/Bàn
    { wch: 10 }, // Thẻ Vàng
    { wch: 10 }, // Thẻ Đỏ
    { wch: 8 },  // MVP
    { wch: 18 }, // Ghi Chú
  ];

  const sheetName = isIndividualBucket
    ? 'VDV_CaNhan'
    : sanitizeSheetName(`VDV_${team.name}`, 'DanhSachVDV');
  XLSX.utils.book_append_sheet(wb, wsRoster, sheetName);

  // Sheet 2: Thông tin chi tiết đội bóng hoặc nhóm cá nhân
  const infoRows: (string | number)[][] = isIndividualBucket
    ? [
        ['DANH SÁCH VẬN ĐỘNG VIÊN THI ĐẤU CÁ NHÂN (KHÔNG THUỘC ĐỘI)'],
        ['Đơn vị tổ chức:', config ? `${config.schoolName} - ${config.deptName}` : 'Ban Tổ Chức Hội Thao'],
        ['Giải đấu:', team.tournamentName || config?.tournamentName || 'Hội Thao Học Sinh'],
        ['Hình thức:', 'Thi đấu cá nhân độc lập'],
        ['Tổng số VĐV đăng ký:', teamAthletes.length],
        ['Ngày xuất danh sách:', new Date().toLocaleDateString('vi-VN')],
      ]
    : [
        ['THÔNG TIN ĐỘI THI ĐẤU & DANH SÁCH VẬN ĐỘNG VIÊN'],
        ['Đơn vị tổ chức:', config ? `${config.schoolName} - ${config.deptName}` : 'Ban Tổ Chức Hội Thao'],
        ['Giải đấu:', config?.tournamentName || 'Hội Thao Học Sinh'],
        ['Tên Đội / Lớp:', team.name],
        ['Bảng / Khối:', team.group],
        [
          'Giới tính:',
          team.gender === 'female' ? 'Nữ' : team.gender === 'mixed' ? 'Hỗn hợp' : 'Nam',
        ],
        ['GVCN / HLV phụ trách:', team.coachName || 'Chưa cập nhật'],
        ['Tổng số VĐV đăng ký:', teamAthletes.length],
        ['Ngày xuất danh sách:', new Date().toLocaleDateString('vi-VN')],
      ];
  const wsInfo = XLSX.utils.aoa_to_sheet(infoRows);
  wsInfo['!cols'] = [{ wch: 26 }, { wch: 50 }];
  XLSX.utils.book_append_sheet(wb, wsInfo, isIndividualBucket ? 'ThongTin' : 'ThongTinDoi');

  const safeFileName = team.name.replace(/[^a-zA-Z0-9_\u00C0-\u1EF9,-]/g, '_');
  XLSX.writeFile(
    wb,
    isIndividualBucket ? 'DanhSach_VDV_CaNhan.xlsx' : `DanhSach_VDV_Doi_${safeFileName}.xlsx`
  );
}

/**
 * Export athlete rosters of all teams into a multi-sheet Excel workbook
 * (1 summary sheet + 1 dedicated sheet per team + VDV_CaNhan sheet if applicable)
 */
export function exportAllTeamsAthletesToExcel(
  teams: Team[],
  allAthletes: Athlete[],
  config?: TournamentConfig
) {
  const wb = XLSX.utils.book_new();

  // 1. Sheet Tổng hợp tất cả VĐV
  const summaryHeaders = [
    'STT',
    'Họ Và Tên Vận Động Viên',
    'Số Áo',
    'Đội / Lớp',
    'Bảng / Khối',
    'Vị Trí Thi Đấu',
    'Ngày Sinh (YYYY-MM-DD)',
    'Trạng Thái Hồ Sơ',
    'Điểm / Bàn Thắng',
    'Ghi Chú',
  ];

  const sortedAthletes = [...allAthletes].sort((a, b) => {
    const teamCmp = (a.teamName || '').localeCompare(b.teamName || '');
    if (teamCmp !== 0) return teamCmp;
    return (a.jerseyNumber || 0) - (b.jerseyNumber || 0);
  });

  const summaryRows: (string | number)[][] = sortedAthletes.map((ath, idx) => [
    idx + 1,
    ath.name,
    ath.jerseyNumber,
    ath.teamName || 'Cá nhân (Tự do)',
    ath.group,
    ath.position || 'Vận động viên',
    ath.dateOfBirth || '',
    ath.status === 'approved'
      ? 'Đã duyệt'
      : ath.status === 'pending'
      ? 'Chờ duyệt'
      : 'Cần bổ sung',
    ath.goalsOrPoints || 0,
    ath.isCaptain ? 'Đội trưởng' : ath.isIndividual || !ath.teamId ? 'Thi đấu cá nhân' : '',
  ]);

  const wsSummary = XLSX.utils.aoa_to_sheet([
    [config?.tournamentName || 'DANH SÁCH VẬN ĐỘNG VIÊN'],
    [
      `Đơn vị: ${config?.schoolName || ''} - ${config?.deptName || ''} | Ngày xuất: ${new Date().toLocaleDateString('vi-VN')}`,
    ],
    [],
    summaryHeaders,
    ...summaryRows,
  ]);
  wsSummary['!cols'] = [
    { wch: 6 },
    { wch: 28 },
    { wch: 10 },
    { wch: 16 },
    { wch: 18 },
    { wch: 22 },
    { wch: 20 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'TongHop_VDV');

  // 2. Tạo từng Sheet riêng cho mỗi đội
  const usedSheetNames = new Set<string>(['TongHop_VDV']);

  teams.forEach((team, tIdx) => {
    const teamAthletes = allAthletes
      .filter(
        (a) =>
          a.teamId === team.id ||
          (!a.isIndividual &&
            Boolean(a.teamId) &&
            a.teamName.trim().toLowerCase() === team.name.trim().toLowerCase())
      )
      .sort((a, b) => (a.jerseyNumber || 0) - (b.jerseyNumber || 0));

    const headers = [
      'STT',
      'Họ Và Tên Vận Động Viên',
      'Số Áo',
      'Đội / Lớp',
      'Bảng / Khối',
      'Vị Trí Thi Đấu',
      'Ngày Sinh (YYYY-MM-DD)',
      'Trạng Thái Hồ Sơ',
      'Điểm / Bàn Thắng',
      'Ghi Chú',
    ];

    const rows: (string | number)[][] = teamAthletes.map((ath, idx) => [
      idx + 1,
      ath.name,
      ath.jerseyNumber,
      team.name,
      team.group || ath.group || '',
      ath.position || 'Vận động viên',
      ath.dateOfBirth || '',
      ath.status === 'approved'
        ? 'Đã duyệt'
        : ath.status === 'pending'
        ? 'Chờ duyệt'
        : 'Cần bổ sung',
      ath.goalsOrPoints || 0,
      ath.isCaptain ? 'Đội trưởng' : '',
    ]);

    const wsTeam = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    wsTeam['!cols'] = [
      { wch: 6 },
      { wch: 28 },
      { wch: 10 },
      { wch: 16 },
      { wch: 18 },
      { wch: 22 },
      { wch: 20 },
      { wch: 16 },
      { wch: 16 },
      { wch: 18 },
    ];

    let candidateName = sanitizeSheetName(`${team.name}_${team.group}`, `Doi_${tIdx + 1}`);
    if (usedSheetNames.has(candidateName)) {
      candidateName = sanitizeSheetName(`${tIdx + 1}_${team.name}`, `Doi_${tIdx + 1}`);
    }
    usedSheetNames.add(candidateName);
    XLSX.utils.book_append_sheet(wb, wsTeam, candidateName);
  });

  // 3. Tạo thêm sheet riêng cho VĐV thi đấu cá nhân (không thuộc đội) nếu có
  const individualAthletes = allAthletes
    .filter((a) => Boolean(a.isIndividual || !a.teamId))
    .sort((a, b) => (a.jerseyNumber || 0) - (b.jerseyNumber || 0));

  if (individualAthletes.length > 0) {
    const indHeaders = [
      'STT',
      'Họ Và Tên Vận Động Viên',
      'Số Áo',
      'Đơn Vị / Lớp Tham Khảo',
      'Bảng / Khối',
      'Nội Dung Thi Đấu',
      'Ngày Sinh (YYYY-MM-DD)',
      'Trạng Thái Hồ Sơ',
      'Điểm / Thành Tích',
      'Ghi Chú',
    ];
    const indRows: (string | number)[][] = individualAthletes.map((ath, idx) => [
      idx + 1,
      ath.name,
      ath.jerseyNumber,
      ath.teamName || 'Cá nhân (Tự do)',
      ath.group || '',
      ath.categoryName || ath.sportId || '',
      ath.dateOfBirth || '',
      ath.status === 'approved'
        ? 'Đã duyệt'
        : ath.status === 'pending'
        ? 'Chờ duyệt'
        : 'Cần bổ sung',
      ath.goalsOrPoints || 0,
      'Thi đấu cá nhân',
    ]);
    const wsInd = XLSX.utils.aoa_to_sheet([indHeaders, ...indRows]);
    wsInd['!cols'] = [
      { wch: 6 },
      { wch: 28 },
      { wch: 10 },
      { wch: 22 },
      { wch: 18 },
      { wch: 22 },
      { wch: 20 },
      { wch: 16 },
      { wch: 16 },
      { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(wb, wsInd, 'VDV_CaNhan');
  }

  const dateStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `DanhSach_VDV_${dateStr}.xlsx`);
}

