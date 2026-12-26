import type { TDocumentDefinitions, Content, TableCell as PdfTableCell } from 'pdfmake/interfaces';
import { Match, StandingItem, TournamentConfig } from '../types';
import { getMindSportSideLabels, isMindSport } from './initialData';
import { calculateMatchMinutesPoints } from './export';

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFilename(raw: string): string {
  return (raw || 'tai_lieu')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .trim();
}

function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getTodayVi(): string {
  return new Date().toLocaleDateString('vi-VN');
}

function getDateIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function getMatchSportId(match: Match, config: TournamentConfig): string {
  return match.sportId || config.activeSportId || 'volleyball';
}

function getSetColumnsForMatch(match: Match, config: TournamentConfig): number[] {
  const has4 = Boolean(match.scores.set4 && (match.scores.set4.home > 0 || match.scores.set4.away > 0));
  const has5 = Boolean(match.scores.set5 && (match.scores.set5.home > 0 || match.scores.set5.away > 0));
  if (has5 || (config.matchSetsRule || 3) >= 5) {
    return [1, 2, 3, 4, 5];
  }
  if (has4) {
    return [1, 2, 3, 4];
  }
  return [1, 2, 3];
}

function getSetScore(match: Match, setNum: number): { home: number; away: number } {
  const sc = match.scores[`set${setNum}` as keyof typeof match.scores] as
    | { home: number; away: number }
    | undefined;
  return sc ? { home: sc.home || 0, away: sc.away || 0 } : { home: 0, away: 0 };
}

function getScheduleScoreText(match: Match, config: TournamentConfig): string {
  if (match.isBye) return 'BYE (+1đ)';
  if (match.status !== 'FINISHED' && match.status !== 'LIVE') return '-';
  const spId = getMatchSportId(match, config);
  if (isMindSport(spId)) {
    return `${match.scores.set1.home} - ${match.scores.set1.away}`;
  }
  if (spId === 'football') {
    let text = `${match.scores.set1.home} - ${match.scores.set1.away}`;
    if (match.scores.pen?.played) {
      text += ` (Pen: ${match.scores.pen.home}-${match.scores.pen.away})`;
    }
    return text;
  }
  let hW = 0;
  let aW = 0;
  const maxSets = Math.max(config.matchSetsRule || 3, 5);
  for (let s = 1; s <= maxSets; s++) {
    const sc = getSetScore(match, s);
    if (sc.home > 0 || sc.away > 0) {
      if (sc.home > sc.away) hW++;
      else if (sc.away > sc.home) aW++;
    }
  }
  return `${hW} - ${aW}`;
}

function getMatchStatusLabel(status: Match['status']): string {
  if (status === 'FINISHED') return 'Đã kết thúc';
  if (status === 'LIVE') return 'Đang thi đấu';
  return 'Chưa thi đấu';
}

function isStandingsMindSport(config: TournamentConfig): boolean {
  return isMindSport(config.activeSportId);
}

// ============================================================================
// ISOLATED IFRAME PRINT ENGINE (A4 crisp vector printing without window.open)
// ============================================================================

function printHtmlDocument(title: string, bodyHtml: string, landscape = false) {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';

  const pageSize = landscape ? 'A4 landscape' : 'A4 portrait';
  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: ${pageSize}; margin: 14mm 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Times New Roman', Times, serif;
      font-size: 12pt;
      line-height: 1.4;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 0;
    }
    table { width: 100%; border-collapse: collapse; }
    .header-table td { border: none; padding: 0 4px; vertical-align: top; text-align: center; }
    .data-table th, .data-table td {
      border: 1px solid #334155;
      padding: 6px 7px;
      font-size: 10.5pt;
      vertical-align: middle;
    }
    .data-table th {
      background-color: #f1f5f9 !important;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      font-weight: bold;
    }
    .sig-table { margin-top: 28px; page-break-inside: avoid; }
    .sig-table td { border: none; text-align: center; vertical-align: top; padding: 0 6px; font-size: 11pt; }
    .sig-space { height: 64px; }
    .text-center { text-align: center; }
    .text-left { text-align: left; }
    .text-right { text-align: right; }
    .font-bold { font-weight: bold; }
    .italic { font-style: italic; }
    .uppercase { text-transform: uppercase; }
    .underline { text-decoration: underline; text-underline-offset: 3px; }
    .accent { color: #1e3a8a; }
    .win { color: #15803d; font-weight: bold; }
    .loss { color: #b91c1c; font-weight: bold; }
    .muted { color: #475569; }
    .group-block { page-break-inside: avoid; margin-bottom: 18px; }
    .group-title { margin: 14px 0 6px 0; font-size: 12pt; font-weight: bold; color: #1e3a8a; text-transform: uppercase; }
    tr { page-break-inside: avoid; }
  </style>
</head>
<body>${bodyHtml}</body>
</html>`;

  document.body.appendChild(iframe);

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 1500);
  };

  iframe.onload = () => {
    try {
      const win = iframe.contentWindow;
      if (win) {
        win.focus();
        setTimeout(() => {
          win.print();
          cleanup();
        }, 120);
      } else {
        cleanup();
      }
    } catch {
      cleanup();
    }
  };

  iframe.srcdoc = html;
}

function buildOfficialHeaderHtml(config: TournamentConfig): string {
  return `
    <table class="header-table" style="margin-bottom: 14px;">
      <tr>
        <td style="width: 46%;">
          <div style="font-size: 11pt; text-transform: uppercase;">${escapeHtml(config.schoolName || 'TRƯỜNG THPT HUỲNH TẤN PHÁT')}</div>
          <div style="font-size: 11pt; font-weight: bold; text-transform: uppercase; margin-top: 2px;">
            <span class="underline">${escapeHtml(config.deptName || 'BAN TỔ CHỨC HỘI THAO')}</span>
          </div>
        </td>
        <td style="width: 54%;">
          <div style="font-size: 11pt; font-weight: bold; text-transform: uppercase;">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
          <div style="font-size: 11pt; font-weight: bold; margin-top: 2px;">
            <span class="underline">Độc lập - Tự do - Hạnh phúc</span>
          </div>
        </td>
      </tr>
    </table>
  `;
}

export function printMatchMinutes(match: Match, config: TournamentConfig) {
  const spId = getMatchSportId(match, config);
  const isFootball = spId === 'football';
  const isChess = isMindSport(spId);
  const chessSides = getMindSportSideLabels(spId);
  const refereeName = match.refereeName || config.referee || 'Bồ Công Lâm';
  const secretaryName = match.secretaryName || config.secretary || 'Trần Thị Thu Hồng';
  const calc = calculateMatchMinutesPoints(match, config);
  const setCols = getSetColumnsForMatch(match, config);

  let headerCols = '';
  let homeCols = '';
  let awayCols = '';

  if (isChess) {
    headerCols = `
      <th class="text-left" style="width: 34%;">Kỳ thủ / Đội</th>
      <th class="text-center" style="width: 22%;">Quân cầm</th>
      <th class="text-center" style="width: 14%;">Điểm ván</th>
      <th class="text-center" style="width: 30%;">Kết quả chung cuộc</th>`;
    homeCols = `
      <td class="text-left font-bold">${escapeHtml(match.home.name)}</td>
      <td class="text-center">${escapeHtml(chessSides.homeLabel)}</td>
      <td class="text-center">${match.scores.set1.home}</td>
      <td class="text-center font-bold accent">${calc.homeTournamentPts} điểm</td>`;
    awayCols = `
      <td class="text-left font-bold">${escapeHtml(match.away.name)}</td>
      <td class="text-center">${escapeHtml(chessSides.awayLabel)}</td>
      <td class="text-center">${match.scores.set1.away}</td>
      <td class="text-center font-bold accent">${calc.awayTournamentPts} điểm</td>`;
  } else if (isFootball) {
    headerCols = `
      <th class="text-left" style="width: 34%;">Đội thi đấu</th>
      <th class="text-center" style="width: 18%;">Hiệp chính</th>
      <th class="text-center" style="width: 18%;">Luân lưu (Pen)</th>
      <th class="text-center" style="width: 30%;">Kết quả chung cuộc</th>`;
    homeCols = `
      <td class="text-left font-bold">${escapeHtml(match.home.name)}</td>
      <td class="text-center">${match.scores.set1.home}</td>
      <td class="text-center">${match.scores.pen?.played ? match.scores.pen.home : '-'}</td>
      <td class="text-center font-bold accent">${calc.homeTournamentPts} điểm</td>`;
    awayCols = `
      <td class="text-left font-bold">${escapeHtml(match.away.name)}</td>
      <td class="text-center">${match.scores.set1.away}</td>
      <td class="text-center">${match.scores.pen?.played ? match.scores.pen.away : '-'}</td>
      <td class="text-center font-bold accent">${calc.awayTournamentPts} điểm</td>`;
  } else {
    headerCols = `
      <th class="text-left">Đội thi đấu</th>
      ${setCols.map((s) => `<th class="text-center" style="width: 58px;">Set ${s}</th>`).join('')}
      <th class="text-center" style="width: 140px;">Kết quả chung cuộc</th>`;
    homeCols = `
      <td class="text-left font-bold">${escapeHtml(match.home.name)}</td>
      ${setCols.map((s) => `<td class="text-center">${getSetScore(match, s).home}</td>`).join('')}
      <td class="text-center font-bold accent">${calc.homeTournamentPts} điểm</td>`;
    awayCols = `
      <td class="text-left font-bold">${escapeHtml(match.away.name)}</td>
      ${setCols.map((s) => `<td class="text-center">${getSetScore(match, s).away}</td>`).join('')}
      <td class="text-center font-bold accent">${calc.awayTournamentPts} điểm</td>`;
  }

  const bodyHtml = `
    ${buildOfficialHeaderHtml(config)}
    <div class="text-center" style="margin: 18px 0 14px 0;">
      <h2 style="margin: 0; font-size: 16pt; font-weight: bold; text-transform: uppercase;">BIÊN BẢN THI ĐẤU THỂ THAO</h2>
      <div class="italic muted" style="margin-top: 4px; font-size: 11pt;">Giải đấu: ${escapeHtml(config.tournamentName)}</div>
      <div class="font-bold accent" style="margin-top: 4px; font-size: 13pt;">
        ${escapeHtml(match.code)}: ${escapeHtml(match.home.name)} — ${escapeHtml(match.away.name)} (${escapeHtml(match.stage)})
      </div>
    </div>

    <table class="header-table" style="margin: 14px 0 10px 0; font-size: 11.5pt;">
      <tr>
        <td style="width: 50%; text-align: left;">
          <div style="margin-bottom: 3px;"><strong>Thời gian:</strong> ${escapeHtml(match.time)} ngày ${escapeHtml(match.date || getDateIso())}</div>
          <div><strong>${isChess ? 'Bàn thi đấu' : 'Sân thi đấu'}:</strong> ${escapeHtml(match.pitch)}</div>
        </td>
        <td style="width: 50%; text-align: right;">
          <div style="margin-bottom: 3px;"><strong>Trọng tài chính:</strong> ${escapeHtml(refereeName)}</div>
          <div><strong>Thư ký bàn:</strong> ${escapeHtml(secretaryName)}</div>
        </td>
      </tr>
    </table>

    <table class="data-table" style="margin-top: 10px;">
      <thead><tr>${headerCols}</tr></thead>
      <tbody>
        <tr>${homeCols}</tr>
        <tr>${awayCols}</tr>
      </tbody>
    </table>

    <p class="italic muted" style="font-size: 10.5pt; margin: 8px 0 16px 0;">${escapeHtml(calc.noteText)}</p>

    <div style="margin: 14px 0 18px 0; font-size: 12pt; line-height: 1.6;">
      <div class="font-bold">Kết luận:</div>
      <div>${isChess ? 'Kỳ thủ thắng cuộc' : 'Đội thắng cuộc'}: <span class="win">${escapeHtml(calc.winnerName || '(Chờ kết thúc trận)')}</span></div>
      <div>${isChess ? 'Kỳ thủ thua cuộc' : 'Đội thua cuộc'}: <span class="loss">${escapeHtml(calc.loserName || '(Xác định sau khi kết thúc trận)')}</span></div>
      <div class="italic muted" style="font-size: 11pt; margin-top: 6px;">
        Biên bản thi đấu kết thúc vào cùng ngày. Các bên đã đọc, xác nhận kết quả chính xác và nhất trí ký tên dưới đây.
      </div>
    </div>

    <table class="sig-table">
      <tr>
        <td style="width: 33%;">
          <div class="font-bold uppercase">TRỌNG TÀI CHÍNH</div>
          <div class="italic muted" style="font-size: 10pt;">(Ký và ghi rõ họ tên)</div>
          <div class="sig-space"></div>
          <div class="font-bold">${escapeHtml(refereeName)}</div>
        </td>
        <td style="width: 33%;">
          <div class="font-bold uppercase">THƯ KÝ BÀN</div>
          <div class="italic muted" style="font-size: 10pt;">(Ký và ghi rõ họ tên)</div>
          <div class="sig-space"></div>
          <div class="font-bold">${escapeHtml(secretaryName)}</div>
        </td>
        <td style="width: 34%;">
          <div class="font-bold uppercase">${isChess ? 'ĐẠI DIỆN KỲ THỦ' : 'ĐẠI DIỆN ĐỘI BÓNG'}</div>
          <div class="loss" style="font-size: 10pt; margin-top: 2px;">
            ${escapeHtml(calc.loserName ? `(${calc.loserName} - Bên thua)` : '(Xác định sau trận)')}
          </div>
          <div class="italic muted" style="font-size: 10pt;">(Ký và ghi rõ họ tên)</div>
          <div class="sig-space"></div>
        </td>
      </tr>
    </table>
  `;

  printHtmlDocument(`Biên bản ${match.code}`, bodyHtml, false);
}

export function printStandings(
  config: TournamentConfig,
  standingsByGroup: Record<string, StandingItem[]>,
  selectedGroup?: string
) {
  const isChess = isStandingsMindSport(config);
  const groupsToExport =
    selectedGroup && selectedGroup !== 'ALL'
      ? { [selectedGroup]: standingsByGroup[selectedGroup] || [] }
      : standingsByGroup;

  const tablesHtml = Object.entries(groupsToExport)
    .map(([groupName, items]) => {
      const rows =
        items.length === 0
          ? `<tr><td colspan="${isChess ? 9 : 11}" class="text-center muted">Chưa có dữ liệu thi đấu</td></tr>`
          : items
              .map((item, idx) => {
                const diff = item.ptsFor - item.ptsAgainst;
                const note = idx === 0 ? 'Nhất bảng' : idx === 1 ? 'Nhì bảng' : idx === 2 ? 'Ba bảng' : '';
                if (isChess) {
                  return `<tr>
                    <td class="text-center">${idx + 1}</td>
                    <td class="text-left font-bold">${escapeHtml(item.team.name)}</td>
                    <td class="text-center">${escapeHtml(groupName)}</td>
                    <td class="text-center">${item.played}</td>
                    <td class="text-center">${item.won}</td>
                    <td class="text-center">${item.drawn}</td>
                    <td class="text-center">${item.lost}</td>
                    <td class="text-center">${item.buchholz ?? 0}</td>
                    <td class="text-center font-bold accent">${item.points}</td>
                  </tr>`;
                }
                return `<tr>
                  <td class="text-center">${idx + 1}</td>
                  <td class="text-left font-bold">${escapeHtml(item.team.name)}</td>
                  <td class="text-center">${escapeHtml(groupName)}</td>
                  <td class="text-center">${item.played}</td>
                  <td class="text-center">${item.won}</td>
                  <td class="text-center">${item.drawn}</td>
                  <td class="text-center">${item.lost}</td>
                  <td class="text-center">${item.ptsFor} - ${item.ptsAgainst}</td>
                  <td class="text-center">${diff > 0 ? '+' : ''}${diff}</td>
                  <td class="text-center font-bold accent">${item.points}</td>
                  <td class="text-center">${note}</td>
                </tr>`;
              })
              .join('');

      const thead = isChess
        ? `<tr>
            <th style="width: 44px;">Hạng</th>
            <th class="text-left">Kỳ Thủ / Đội</th>
            <th style="width: 90px;">Bảng/Khối</th>
            <th style="width: 56px;">Số Ván</th>
            <th style="width: 52px;">Thắng</th>
            <th style="width: 50px;">Hòa</th>
            <th style="width: 50px;">Thua</th>
            <th style="width: 85px;">Buchholz</th>
            <th style="width: 75px;">Tổng Điểm</th>
          </tr>`
        : `<tr>
            <th style="width: 44px;">Hạng</th>
            <th class="text-left">Tên Đội (Lớp)</th>
            <th style="width: 90px;">Bảng/Khối</th>
            <th style="width: 52px;">Trận</th>
            <th style="width: 48px;">Thắng</th>
            <th style="width: 46px;">Hòa</th>
            <th style="width: 46px;">Thua</th>
            <th style="width: 82px;">Điểm Số</th>
            <th style="width: 66px;">Hiệu Số</th>
            <th style="width: 72px;">Tổng Điểm</th>
            <th style="width: 88px;">Ghi Chú</th>
          </tr>`;

      return `
        <div class="group-block">
          <div class="group-title">BẢNG THI ĐẤU: ${escapeHtml(groupName)}</div>
          <table class="data-table">
            <thead>${thead}</thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    })
    .join('');

  const bodyHtml = `
    ${buildOfficialHeaderHtml(config)}
    <div class="text-center" style="margin: 14px 0 16px 0;">
      <h2 style="margin: 0; font-size: 15pt; font-weight: bold; text-transform: uppercase;">BẢNG XẾP HẠNG GIẢI THI ĐẤU THỂ THAO</h2>
      <div class="font-bold accent" style="margin-top: 4px; font-size: 12pt;">${escapeHtml(config.tournamentName)}</div>
      <div class="italic muted" style="font-size: 10.5pt; margin-top: 2px;">Thời điểm lập bảng: Ngày ${getTodayVi()}</div>
    </div>
    ${tablesHtml || '<p class="text-center muted">Chưa có bảng đấu nào.</p>'}
    <table class="sig-table">
      <tr>
        <td style="width: 33%;">
          <div class="font-bold uppercase">TỔ TRƯỞNG CHUYÊN MÔN</div>
          <div class="italic muted" style="font-size: 10pt;">(Ký, ghi rõ họ tên)</div>
          <div class="sig-space"></div>
        </td>
        <td style="width: 33%;">
          <div class="font-bold uppercase">TRỌNG TÀI CHÍNH</div>
          <div class="italic muted" style="font-size: 10pt;">(Ký, ghi rõ họ tên)</div>
          <div class="sig-space"></div>
          <div class="font-bold">${escapeHtml(config.referee || '')}</div>
        </td>
        <td style="width: 34%;">
          <div class="font-bold uppercase">TRƯỞNG BAN TỔ CHỨC</div>
          <div class="italic muted" style="font-size: 10pt;">(Ký, ghi rõ họ tên)</div>
          <div class="sig-space"></div>
          <div class="font-bold">${escapeHtml(config.organizer || '')}</div>
        </td>
      </tr>
    </table>
  `;

  printHtmlDocument(`Bảng xếp hạng - ${config.tournamentName}`, bodyHtml, true);
}

export function printSchedule(
  config: TournamentConfig,
  matches: Match[],
  selectedStage?: string
) {
  const targetMatches =
    selectedStage && selectedStage !== 'ALL'
      ? matches.filter((m) => m.stage === selectedStage)
      : matches;

  const rows =
    targetMatches.length === 0
      ? `<tr><td colspan="11" class="text-center muted">Chưa có trận đấu nào</td></tr>`
      : targetMatches
          .map(
            (m, idx) => `<tr>
              <td class="text-center">${idx + 1}</td>
              <td class="text-center font-bold">${escapeHtml(m.code)}</td>
              <td class="text-center">${escapeHtml(m.stage)}</td>
              <td class="text-center">${escapeHtml(m.date || '')}</td>
              <td class="text-center">${escapeHtml(m.time)}</td>
              <td class="text-center">${escapeHtml(m.pitch)}</td>
              <td class="text-right font-bold">${escapeHtml(m.home.name)}</td>
              <td class="text-center font-bold accent" style="background-color:#f8fafc;">${escapeHtml(getScheduleScoreText(m, config))}</td>
              <td class="text-left font-bold">${escapeHtml(m.away.name)}</td>
              <td class="text-center">${escapeHtml(getMatchStatusLabel(m.status))}</td>
              <td class="text-center">${escapeHtml(m.refereeName || config.referee || '')}</td>
            </tr>`
          )
          .join('');

  const bodyHtml = `
    ${buildOfficialHeaderHtml(config)}
    <div class="text-center" style="margin: 14px 0 16px 0;">
      <h2 style="margin: 0; font-size: 15pt; font-weight: bold; text-transform: uppercase;">LỊCH THI ĐẤU VÀ KẾT QUẢ GIẢI THỂ THAO</h2>
      <div class="font-bold accent" style="margin-top: 4px; font-size: 12pt;">${escapeHtml(config.tournamentName)}</div>
      <div class="italic muted" style="font-size: 10.5pt; margin-top: 2px;">
        Ngày xuất văn bản: ${getTodayVi()}${selectedStage && selectedStage !== 'ALL' ? ` · Vòng/Bảng: ${escapeHtml(selectedStage)}` : ''}
      </div>
    </div>
    <table class="data-table">
      <thead>
        <tr>
          <th style="width: 34px;">STT</th>
          <th style="width: 66px;">Mã Trận</th>
          <th style="width: 82px;">Vòng/Bảng</th>
          <th style="width: 78px;">Ngày</th>
          <th style="width: 52px;">Giờ</th>
          <th style="width: 82px;">Sân/Bàn</th>
          <th class="text-right">Đội 1 (Nhà)</th>
          <th style="width: 70px;">Tỉ Số</th>
          <th class="text-left">Đội 2 (Khách)</th>
          <th style="width: 82px;">Trạng Thái</th>
          <th style="width: 96px;">Trọng Tài</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    <table class="sig-table">
      <tr>
        <td style="width: 33%;">
          <div class="font-bold uppercase">THƯ KÝ BÀN</div>
          <div class="italic muted" style="font-size: 10pt;">(Ký, ghi rõ họ tên)</div>
          <div class="sig-space"></div>
          <div class="font-bold">${escapeHtml(config.secretary || '')}</div>
        </td>
        <td style="width: 33%;">
          <div class="font-bold uppercase">TRỌNG TÀI CHÍNH</div>
          <div class="italic muted" style="font-size: 10pt;">(Ký, ghi rõ họ tên)</div>
          <div class="sig-space"></div>
          <div class="font-bold">${escapeHtml(config.referee || '')}</div>
        </td>
        <td style="width: 34%;">
          <div class="font-bold uppercase">TRƯỞNG BAN TỔ CHỨC</div>
          <div class="italic muted" style="font-size: 10pt;">(Ký, ghi rõ họ tên)</div>
          <div class="sig-space"></div>
          <div class="font-bold">${escapeHtml(config.organizer || '')}</div>
        </td>
      </tr>
    </table>
  `;

  printHtmlDocument(`Lịch thi đấu - ${config.tournamentName}`, bodyHtml, true);
}

// ============================================================================
// REAL WORD (.DOCX) EXPORTERS (OOXML via `docx` package, lazy-loaded)
// ============================================================================

async function loadDocx() {
  return await import('docx');
}

export async function exportMatchMinutesToDocx(match: Match, config: TournamentConfig): Promise<void> {
  const {
    Document,
    Packer,
    Paragraph,
    Table,
    TableRow,
    TableCell,
    TextRun,
    AlignmentType,
    BorderStyle,
    WidthType,
    ShadingType,
    UnderlineType,
    VerticalAlign,
  } = await loadDocx();

  const spId = getMatchSportId(match, config);
  const isFootball = spId === 'football';
  const isChess = isMindSport(spId);
  const chessSides = getMindSportSideLabels(spId);
  const refereeName = match.refereeName || config.referee || 'Bồ Công Lâm';
  const secretaryName = match.secretaryName || config.secretary || 'Trần Thị Thu Hồng';
  const calc = calculateMatchMinutesPoints(match, config);
  const setCols = getSetColumnsForMatch(match, config);

  const FONT = 'Times New Roman';
  const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const noBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };
  const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: '64748B' };
  const cellBorders = { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder };
  const cellMargins = { top: 90, bottom: 90, left: 120, right: 120 };

  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: noBorder,
      bottom: noBorder,
      left: noBorder,
      right: noBorder,
      insideHorizontal: noBorder,
      insideVertical: noBorder,
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 46, type: WidthType.PERCENTAGE },
            borders: noBorders,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: (config.schoolName || 'TRƯỜNG THPT HUỲNH TẤN PHÁT').toUpperCase(),
                    font: FONT,
                    size: 22,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40 },
                children: [
                  new TextRun({
                    text: (config.deptName || 'BAN TỔ CHỨC HỘI THAO').toUpperCase(),
                    font: FONT,
                    size: 22,
                    bold: true,
                    underline: { type: UnderlineType.SINGLE },
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 54, type: WidthType.PERCENTAGE },
            borders: noBorders,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
                    font: FONT,
                    size: 22,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40 },
                children: [
                  new TextRun({
                    text: 'Độc lập - Tự do - Hạnh phúc',
                    font: FONT,
                    size: 22,
                    bold: true,
                    underline: { type: UnderlineType.SINGLE },
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const metaTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: noBorder,
      bottom: noBorder,
      left: noBorder,
      right: noBorder,
      insideHorizontal: noBorder,
      insideVertical: noBorder,
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: noBorders,
            children: [
              new Paragraph({
                spacing: { after: 60 },
                children: [
                  new TextRun({ text: 'Thời gian: ', font: FONT, size: 24, bold: true }),
                  new TextRun({ text: `${match.time} ngày ${match.date || getDateIso()}`, font: FONT, size: 24 }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({ text: isChess ? 'Bàn thi đấu: ' : 'Sân thi đấu: ', font: FONT, size: 24, bold: true }),
                  new TextRun({ text: match.pitch, font: FONT, size: 24 }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: noBorders,
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { after: 60 },
                children: [
                  new TextRun({ text: 'Trọng tài chính: ', font: FONT, size: 24, bold: true }),
                  new TextRun({ text: refereeName, font: FONT, size: 24 }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({ text: 'Thư ký bàn: ', font: FONT, size: 24, bold: true }),
                  new TextRun({ text: secretaryName, font: FONT, size: 24 }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const makeHeaderCell = (text: string, widthPct: number, align: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.CENTER) =>
    new TableCell({
      width: { size: widthPct, type: WidthType.PERCENTAGE },
      borders: cellBorders,
      margins: cellMargins,
      verticalAlign: VerticalAlign.CENTER,
      shading: { fill: 'F0F4F8', type: ShadingType.CLEAR },
      children: [
        new Paragraph({
          alignment: align,
          children: [new TextRun({ text, font: FONT, size: 22, bold: true })],
        }),
      ],
    });

  const makeBodyCell = (
    text: string,
    widthPct: number,
    options?: { align?: (typeof AlignmentType)[keyof typeof AlignmentType]; bold?: boolean; color?: string }
  ) =>
    new TableCell({
      width: { size: widthPct, type: WidthType.PERCENTAGE },
      borders: cellBorders,
      margins: cellMargins,
      verticalAlign: VerticalAlign.CENTER,
      children: [
        new Paragraph({
          alignment: options?.align || AlignmentType.CENTER,
          children: [
            new TextRun({
              text,
              font: FONT,
              size: 22,
              bold: options?.bold,
              color: options?.color,
            }),
          ],
        }),
      ],
    });

  let scoreRows: InstanceType<typeof TableRow>[] = [];
  if (isChess) {
    scoreRows = [
      new TableRow({
        tableHeader: true,
        children: [
          makeHeaderCell('Kỳ thủ / Đội', 36, AlignmentType.LEFT),
          makeHeaderCell('Quân cầm', 22),
          makeHeaderCell('Điểm ván', 14),
          makeHeaderCell('Kết quả chung cuộc', 28),
        ],
      }),
      new TableRow({
        children: [
          makeBodyCell(match.home.name, 36, { align: AlignmentType.LEFT, bold: true }),
          makeBodyCell(chessSides.homeLabel, 22),
          makeBodyCell(String(match.scores.set1.home), 14),
          makeBodyCell(`${calc.homeTournamentPts} điểm`, 28, { bold: true, color: '1E3A8A' }),
        ],
      }),
      new TableRow({
        children: [
          makeBodyCell(match.away.name, 36, { align: AlignmentType.LEFT, bold: true }),
          makeBodyCell(chessSides.awayLabel, 22),
          makeBodyCell(String(match.scores.set1.away), 14),
          makeBodyCell(`${calc.awayTournamentPts} điểm`, 28, { bold: true, color: '1E3A8A' }),
        ],
      }),
    ];
  } else if (isFootball) {
    scoreRows = [
      new TableRow({
        tableHeader: true,
        children: [
          makeHeaderCell('Đội thi đấu', 34, AlignmentType.LEFT),
          makeHeaderCell('Hiệp chính', 18),
          makeHeaderCell('Luân lưu (Pen)', 18),
          makeHeaderCell('Kết quả chung cuộc', 30),
        ],
      }),
      new TableRow({
        children: [
          makeBodyCell(match.home.name, 34, { align: AlignmentType.LEFT, bold: true }),
          makeBodyCell(String(match.scores.set1.home), 18),
          makeBodyCell(match.scores.pen?.played ? String(match.scores.pen.home) : '-', 18),
          makeBodyCell(`${calc.homeTournamentPts} điểm`, 30, { bold: true, color: '1E3A8A' }),
        ],
      }),
      new TableRow({
        children: [
          makeBodyCell(match.away.name, 34, { align: AlignmentType.LEFT, bold: true }),
          makeBodyCell(String(match.scores.set1.away), 18),
          makeBodyCell(match.scores.pen?.played ? String(match.scores.pen.away) : '-', 18),
          makeBodyCell(`${calc.awayTournamentPts} điểm`, 30, { bold: true, color: '1E3A8A' }),
        ],
      }),
    ];
  } else {
    const setW = Math.floor(42 / setCols.length);
    const nameW = 32;
    const resW = 100 - nameW - setW * setCols.length;
    scoreRows = [
      new TableRow({
        tableHeader: true,
        children: [
          makeHeaderCell('Đội thi đấu', nameW, AlignmentType.LEFT),
          ...setCols.map((s) => makeHeaderCell(`Set ${s}`, setW)),
          makeHeaderCell('Kết quả chung cuộc', resW),
        ],
      }),
      new TableRow({
        children: [
          makeBodyCell(match.home.name, nameW, { align: AlignmentType.LEFT, bold: true }),
          ...setCols.map((s) => makeBodyCell(String(getSetScore(match, s).home), setW)),
          makeBodyCell(`${calc.homeTournamentPts} điểm`, resW, { bold: true, color: '1E3A8A' }),
        ],
      }),
      new TableRow({
        children: [
          makeBodyCell(match.away.name, nameW, { align: AlignmentType.LEFT, bold: true }),
          ...setCols.map((s) => makeBodyCell(String(getSetScore(match, s).away), setW)),
          makeBodyCell(`${calc.awayTournamentPts} điểm`, resW, { bold: true, color: '1E3A8A' }),
        ],
      }),
    ];
  }

  const scoreTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: scoreRows,
  });

  const sigTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: noBorder,
      bottom: noBorder,
      left: noBorder,
      right: noBorder,
      insideHorizontal: noBorder,
      insideVertical: noBorder,
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 33, type: WidthType.PERCENTAGE },
            borders: noBorders,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: 'TRỌNG TÀI CHÍNH', font: FONT, size: 22, bold: true })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40, after: 760 },
                children: [new TextRun({ text: '(Ký và ghi rõ họ tên)', font: FONT, size: 20, italics: true, color: '475569' })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: refereeName, font: FONT, size: 22, bold: true })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 33, type: WidthType.PERCENTAGE },
            borders: noBorders,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: 'THƯ KÝ BÀN', font: FONT, size: 22, bold: true })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 40, after: 760 },
                children: [new TextRun({ text: '(Ký và ghi rõ họ tên)', font: FONT, size: 20, italics: true, color: '475569' })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: secretaryName, font: FONT, size: 22, bold: true })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 34, type: WidthType.PERCENTAGE },
            borders: noBorders,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: isChess ? 'ĐẠI DIỆN KỲ THỦ' : 'ĐẠI DIỆN ĐỘI BÓNG', font: FONT, size: 22, bold: true })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 30 },
                children: [
                  new TextRun({
                    text: calc.loserName ? `(${calc.loserName} - Bên thua)` : '(Tên bên thua xác định sau trận)',
                    font: FONT,
                    size: 20,
                    bold: true,
                    color: 'B91C1C',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 30, after: 720 },
                children: [new TextRun({ text: '(Ký và ghi rõ họ tên)', font: FONT, size: 20, italics: true, color: '475569' })],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 900, bottom: 900, left: 950, right: 950 },
          },
        },
        children: [
          headerTable,
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 340, after: 80 },
            children: [
              new TextRun({
                text: 'BIÊN BẢN THI ĐẤU THỂ THAO',
                font: FONT,
                size: 32,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: `Giải đấu: ${config.tournamentName}`,
                font: FONT,
                size: 22,
                italics: true,
                color: '334155',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 280 },
            children: [
              new TextRun({
                text: `${match.code}: ${match.home.name} — ${match.away.name} (${match.stage})`,
                font: FONT,
                size: 26,
                bold: true,
                color: '1E3A8A',
              }),
            ],
          }),
          metaTable,
          new Paragraph({ spacing: { before: 220, after: 0 }, children: [] }),
          scoreTable,
          new Paragraph({
            spacing: { before: 120, after: 260 },
            children: [
              new TextRun({
                text: calc.noteText,
                font: FONT,
                size: 20,
                italics: true,
                color: '334155',
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 80 },
            children: [new TextRun({ text: 'Kết luận:', font: FONT, size: 24, bold: true })],
          }),
          new Paragraph({
            spacing: { after: 60 },
            children: [
              new TextRun({ text: isChess ? 'Kỳ thủ thắng cuộc: ' : 'Đội thắng cuộc: ', font: FONT, size: 24 }),
              new TextRun({
                text: calc.winnerName || '(Chờ kết thúc trận)',
                font: FONT,
                size: 24,
                bold: true,
                color: '15803D',
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 100 },
            children: [
              new TextRun({ text: isChess ? 'Kỳ thủ thua cuộc: ' : 'Đội thua cuộc: ', font: FONT, size: 24 }),
              new TextRun({
                text: calc.loserName || '(Xác định sau khi kết thúc trận)',
                font: FONT,
                size: 24,
                bold: true,
                color: 'B91C1C',
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 400 },
            children: [
              new TextRun({
                text: 'Biên bản thi đấu kết thúc vào cùng ngày. Các bên đã đọc, xác nhận kết quả chính xác và nhất trí ký tên dưới đây.',
                font: FONT,
                size: 22,
                italics: true,
                color: '334155',
              }),
            ],
          }),
          sigTable,
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const fileName = `BienBan_${sanitizeFilename(match.code)}_${sanitizeFilename(match.home.name)}_vs_${sanitizeFilename(match.away.name)}.docx`;
  triggerBlobDownload(blob, fileName);
}

export async function exportStandingsToDocx(
  config: TournamentConfig,
  standingsByGroup: Record<string, StandingItem[]>,
  selectedGroup?: string
): Promise<void> {
  const {
    Document,
    Packer,
    Paragraph,
    Table,
    TableRow,
    TableCell,
    TextRun,
    AlignmentType,
    BorderStyle,
    WidthType,
    ShadingType,
    UnderlineType,
    VerticalAlign,
    PageOrientation,
  } = await loadDocx();

  const isChess = isStandingsMindSport(config);
  const groupsToExport =
    selectedGroup && selectedGroup !== 'ALL'
      ? { [selectedGroup]: standingsByGroup[selectedGroup] || [] }
      : standingsByGroup;

  const FONT = 'Times New Roman';
  const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const noBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };
  const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: '334155' };
  const cellBorders = { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder };
  const cellMargins = { top: 70, bottom: 70, left: 80, right: 80 };

  const headerCell = (text: string, widthPct: number, align: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.CENTER) =>
    new TableCell({
      width: { size: widthPct, type: WidthType.PERCENTAGE },
      borders: cellBorders,
      margins: cellMargins,
      verticalAlign: VerticalAlign.CENTER,
      shading: { fill: 'F1F5F9', type: ShadingType.CLEAR },
      children: [new Paragraph({ alignment: align, children: [new TextRun({ text, font: FONT, size: 20, bold: true })] })],
    });

  const dataCell = (
    text: string,
    widthPct: number,
    options?: { align?: (typeof AlignmentType)[keyof typeof AlignmentType]; bold?: boolean; color?: string }
  ) =>
    new TableCell({
      width: { size: widthPct, type: WidthType.PERCENTAGE },
      borders: cellBorders,
      margins: cellMargins,
      verticalAlign: VerticalAlign.CENTER,
      children: [
        new Paragraph({
          alignment: options?.align || AlignmentType.CENTER,
          children: [new TextRun({ text, font: FONT, size: 20, bold: options?.bold, color: options?.color })],
        }),
      ],
    });

  const docChildren: (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[] = [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder, insideHorizontal: noBorder, insideVertical: noBorder },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 45, type: WidthType.PERCENTAGE },
              borders: noBorders,
              children: [
                new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: (config.schoolName || '').toUpperCase(), font: FONT, size: 22 })] }),
                new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 40 }, children: [new TextRun({ text: (config.deptName || '').toUpperCase(), font: FONT, size: 22, bold: true, underline: { type: UnderlineType.SINGLE } })] }),
              ],
            }),
            new TableCell({
              width: { size: 55, type: WidthType.PERCENTAGE },
              borders: noBorders,
              children: [
                new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', font: FONT, size: 22, bold: true })] }),
                new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 40 }, children: [new TextRun({ text: 'Độc lập - Tự do - Hạnh phúc', font: FONT, size: 22, bold: true, underline: { type: UnderlineType.SINGLE } })] }),
              ],
            }),
          ],
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 280, after: 60 },
      children: [new TextRun({ text: 'BẢNG XẾP HẠNG GIẢI THI ĐẤU THỂ THAO', font: FONT, size: 30, bold: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 40 },
      children: [new TextRun({ text: config.tournamentName, font: FONT, size: 24, bold: true, color: '1E3A8A' })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [new TextRun({ text: `Thời điểm lập bảng: Ngày ${getTodayVi()}`, font: FONT, size: 20, italics: true, color: '475569' })],
    }),
  ];

  Object.entries(groupsToExport).forEach(([groupName, items]) => {
    docChildren.push(
      new Paragraph({
        spacing: { before: 200, after: 80 },
        children: [new TextRun({ text: `BẢNG THI ĐẤU: ${groupName.toUpperCase()}`, font: FONT, size: 24, bold: true, color: '1E3A8A' })],
      })
    );

    const headerRow = isChess
      ? new TableRow({
          tableHeader: true,
          children: [
            headerCell('Hạng', 7),
            headerCell('Kỳ Thủ / Đội', 26, AlignmentType.LEFT),
            headerCell('Bảng/Khối', 13),
            headerCell('Số Ván', 9),
            headerCell('Thắng', 8),
            headerCell('Hòa', 8),
            headerCell('Thua', 8),
            headerCell('Buchholz', 11),
            headerCell('Tổng Điểm', 10),
          ],
        })
      : new TableRow({
          tableHeader: true,
          children: [
            headerCell('Hạng', 6),
            headerCell('Tên Đội (Lớp)', 22, AlignmentType.LEFT),
            headerCell('Bảng/Khối', 11),
            headerCell('Trận', 6),
            headerCell('Thắng', 6),
            headerCell('Hòa', 6),
            headerCell('Thua', 6),
            headerCell('Điểm Số', 10),
            headerCell('Hiệu Số', 8),
            headerCell('Tổng Điểm', 9),
            headerCell('Ghi Chú', 10),
          ],
        });

    const bodyRows =
      items.length === 0
        ? [
            new TableRow({
              children: [
                new TableCell({
                  columnSpan: isChess ? 9 : 11,
                  borders: cellBorders,
                  margins: cellMargins,
                  children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Chưa có dữ liệu thi đấu', font: FONT, size: 20, italics: true })] })],
                }),
              ],
            }),
          ]
        : items.map((item, idx) => {
            const diff = item.ptsFor - item.ptsAgainst;
            const note = idx === 0 ? 'Nhất bảng' : idx === 1 ? 'Nhì bảng' : idx === 2 ? 'Ba bảng' : '';
            if (isChess) {
              return new TableRow({
                children: [
                  dataCell(String(idx + 1), 7),
                  dataCell(item.team.name, 26, { align: AlignmentType.LEFT, bold: true }),
                  dataCell(groupName, 13),
                  dataCell(String(item.played), 9),
                  dataCell(String(item.won), 8),
                  dataCell(String(item.drawn), 8),
                  dataCell(String(item.lost), 8),
                  dataCell(String(item.buchholz ?? 0), 11),
                  dataCell(String(item.points), 10, { bold: true, color: '1E40AF' }),
                ],
              });
            }
            return new TableRow({
              children: [
                dataCell(String(idx + 1), 6),
                dataCell(item.team.name, 22, { align: AlignmentType.LEFT, bold: true }),
                dataCell(groupName, 11),
                dataCell(String(item.played), 6),
                dataCell(String(item.won), 6),
                dataCell(String(item.drawn), 6),
                dataCell(String(item.lost), 6),
                dataCell(`${item.ptsFor} - ${item.ptsAgainst}`, 10),
                dataCell(`${diff > 0 ? '+' : ''}${diff}`, 8),
                dataCell(String(item.points), 9, { bold: true, color: '1E40AF' }),
                dataCell(note, 10),
              ],
            });
          });

    docChildren.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [headerRow, ...bodyRows],
      })
    );
  });

  docChildren.push(new Paragraph({ spacing: { before: 320 }, children: [] }));
  docChildren.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder, insideHorizontal: noBorder, insideVertical: noBorder },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 33, type: WidthType.PERCENTAGE },
              borders: noBorders,
              children: [
                new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'TỔ TRƯỞNG CHUYÊN MÔN', font: FONT, size: 22, bold: true })] }),
                new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 40, after: 720 }, children: [new TextRun({ text: '(Ký, ghi rõ họ tên)', font: FONT, size: 20, italics: true, color: '475569' })] }),
              ],
            }),
            new TableCell({
              width: { size: 33, type: WidthType.PERCENTAGE },
              borders: noBorders,
              children: [
                new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'TRỌNG TÀI CHÍNH', font: FONT, size: 22, bold: true })] }),
                new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 40, after: 720 }, children: [new TextRun({ text: '(Ký, ghi rõ họ tên)', font: FONT, size: 20, italics: true, color: '475569' })] }),
                new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: config.referee || '', font: FONT, size: 22, bold: true })] }),
              ],
            }),
            new TableCell({
              width: { size: 34, type: WidthType.PERCENTAGE },
              borders: noBorders,
              children: [
                new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'TRƯỞNG BAN TỔ CHỨC', font: FONT, size: 22, bold: true })] }),
                new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 40, after: 720 }, children: [new TextRun({ text: '(Ký, ghi rõ họ tên)', font: FONT, size: 20, italics: true, color: '475569' })] }),
                new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: config.organizer || '', font: FONT, size: 22, bold: true })] }),
              ],
            }),
          ],
        }),
      ],
    })
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { orientation: PageOrientation.LANDSCAPE },
            margin: { top: 750, bottom: 750, left: 750, right: 750 },
          },
        },
        children: docChildren,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(blob, `BangXepHang_${getDateIso()}.docx`);
}

export async function exportScheduleToDocx(
  config: TournamentConfig,
  matches: Match[],
  selectedStage?: string
): Promise<void> {
  const {
    Document,
    Packer,
    Paragraph,
    Table,
    TableRow,
    TableCell,
    TextRun,
    AlignmentType,
    BorderStyle,
    WidthType,
    ShadingType,
    UnderlineType,
    VerticalAlign,
    PageOrientation,
  } = await loadDocx();

  const targetMatches =
    selectedStage && selectedStage !== 'ALL'
      ? matches.filter((m) => m.stage === selectedStage)
      : matches;

  const FONT = 'Times New Roman';
  const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const noBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };
  const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: '334155' };
  const cellBorders = { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder };
  const cellMargins = { top: 70, bottom: 70, left: 70, right: 70 };

  const headerCell = (text: string, widthPct: number, align: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.CENTER) =>
    new TableCell({
      width: { size: widthPct, type: WidthType.PERCENTAGE },
      borders: cellBorders,
      margins: cellMargins,
      verticalAlign: VerticalAlign.CENTER,
      shading: { fill: 'F1F5F9', type: ShadingType.CLEAR },
      children: [new Paragraph({ alignment: align, children: [new TextRun({ text, font: FONT, size: 19, bold: true })] })],
    });

  const dataCell = (
    text: string,
    widthPct: number,
    options?: { align?: (typeof AlignmentType)[keyof typeof AlignmentType]; bold?: boolean; color?: string; fill?: string }
  ) =>
    new TableCell({
      width: { size: widthPct, type: WidthType.PERCENTAGE },
      borders: cellBorders,
      margins: cellMargins,
      verticalAlign: VerticalAlign.CENTER,
      shading: options?.fill ? { fill: options.fill, type: ShadingType.CLEAR } : undefined,
      children: [
        new Paragraph({
          alignment: options?.align || AlignmentType.CENTER,
          children: [new TextRun({ text, font: FONT, size: 19, bold: options?.bold, color: options?.color })],
        }),
      ],
    });

  const scheduleRows =
    targetMatches.length === 0
      ? [
          new TableRow({
            children: [
              new TableCell({
                columnSpan: 11,
                borders: cellBorders,
                margins: cellMargins,
                children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Chưa có trận đấu nào', font: FONT, size: 20, italics: true })] })],
              }),
            ],
          }),
        ]
      : targetMatches.map(
          (m, idx) =>
            new TableRow({
              children: [
                dataCell(String(idx + 1), 4),
                dataCell(m.code, 7, { bold: true }),
                dataCell(m.stage, 9),
                dataCell(m.date || '', 9),
                dataCell(m.time, 6),
                dataCell(m.pitch, 9),
                dataCell(m.home.name, 14, { align: AlignmentType.RIGHT, bold: true }),
                dataCell(getScheduleScoreText(m, config), 8, { bold: true, color: '1E3A8A', fill: 'F8FAFC' }),
                dataCell(m.away.name, 14, { align: AlignmentType.LEFT, bold: true }),
                dataCell(getMatchStatusLabel(m.status), 9),
                dataCell(m.refereeName || config.referee || '', 11),
              ],
            })
        );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { orientation: PageOrientation.LANDSCAPE },
            margin: { top: 750, bottom: 750, left: 650, right: 650 },
          },
        },
        children: [
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder, insideHorizontal: noBorder, insideVertical: noBorder },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: 45, type: WidthType.PERCENTAGE },
                    borders: noBorders,
                    children: [
                      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: (config.schoolName || '').toUpperCase(), font: FONT, size: 22 })] }),
                      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 40 }, children: [new TextRun({ text: (config.deptName || '').toUpperCase(), font: FONT, size: 22, bold: true, underline: { type: UnderlineType.SINGLE } })] }),
                    ],
                  }),
                  new TableCell({
                    width: { size: 55, type: WidthType.PERCENTAGE },
                    borders: noBorders,
                    children: [
                      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', font: FONT, size: 22, bold: true })] }),
                      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 40 }, children: [new TextRun({ text: 'Độc lập - Tự do - Hạnh phúc', font: FONT, size: 22, bold: true, underline: { type: UnderlineType.SINGLE } })] }),
                    ],
                  }),
                ],
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 260, after: 60 },
            children: [new TextRun({ text: 'LỊCH THI ĐẤU VÀ KẾT QUẢ GIẢI THỂ THAO', font: FONT, size: 30, bold: true })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 40 },
            children: [new TextRun({ text: config.tournamentName, font: FONT, size: 24, bold: true, color: '1E3A8A' })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: `Ngày xuất văn bản: ${getTodayVi()}${selectedStage && selectedStage !== 'ALL' ? ` · Vòng/Bảng: ${selectedStage}` : ''}`,
                font: FONT,
                size: 20,
                italics: true,
                color: '475569',
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                tableHeader: true,
                children: [
                  headerCell('STT', 4),
                  headerCell('Mã Trận', 7),
                  headerCell('Vòng/Bảng', 9),
                  headerCell('Ngày', 9),
                  headerCell('Giờ', 6),
                  headerCell('Sân/Bàn', 9),
                  headerCell('Đội 1 (Nhà)', 14, AlignmentType.RIGHT),
                  headerCell('Tỉ Số', 8),
                  headerCell('Đội 2 (Khách)', 14, AlignmentType.LEFT),
                  headerCell('Trạng Thái', 9),
                  headerCell('Trọng Tài', 11),
                ],
              }),
              ...scheduleRows,
            ],
          }),
          new Paragraph({ spacing: { before: 320 }, children: [] }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder, insideHorizontal: noBorder, insideVertical: noBorder },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: 33, type: WidthType.PERCENTAGE },
                    borders: noBorders,
                    children: [
                      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'THƯ KÝ BÀN', font: FONT, size: 22, bold: true })] }),
                      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 40, after: 720 }, children: [new TextRun({ text: '(Ký, ghi rõ họ tên)', font: FONT, size: 20, italics: true, color: '475569' })] }),
                      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: config.secretary || '', font: FONT, size: 22, bold: true })] }),
                    ],
                  }),
                  new TableCell({
                    width: { size: 33, type: WidthType.PERCENTAGE },
                    borders: noBorders,
                    children: [
                      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'TRỌNG TÀI CHÍNH', font: FONT, size: 22, bold: true })] }),
                      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 40, after: 720 }, children: [new TextRun({ text: '(Ký, ghi rõ họ tên)', font: FONT, size: 20, italics: true, color: '475569' })] }),
                      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: config.referee || '', font: FONT, size: 22, bold: true })] }),
                    ],
                  }),
                  new TableCell({
                    width: { size: 34, type: WidthType.PERCENTAGE },
                    borders: noBorders,
                    children: [
                      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'TRƯỞNG BAN TỔ CHỨC', font: FONT, size: 22, bold: true })] }),
                      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 40, after: 720 }, children: [new TextRun({ text: '(Ký, ghi rõ họ tên)', font: FONT, size: 20, italics: true, color: '475569' })] }),
                      new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: config.organizer || '', font: FONT, size: 22, bold: true })] }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(blob, `LichThiDau_${getDateIso()}.docx`);
}

// ============================================================================
// REAL PDF (.PDF) EXPORTERS (Vector PDF via `pdfmake` + Roboto Vietnamese font)
// ============================================================================

let pdfMakeReady: Promise<typeof import('pdfmake/build/pdfmake')> | null = null;

async function getPdfMake() {
  if (!pdfMakeReady) {
    pdfMakeReady = (async () => {
      const pdfMakeMod = await import('pdfmake/build/pdfmake');
      const vfsMod = await import('pdfmake/build/vfs_fonts');
      const pm =
        pdfMakeMod.default && typeof pdfMakeMod.default.createPdf === 'function'
          ? pdfMakeMod.default
          : pdfMakeMod;
      const rawVfs = (vfsMod as unknown as { default?: unknown; pdfMake?: { vfs?: Record<string, string> } }).default || vfsMod;
      const vfs =
        rawVfs && typeof rawVfs === 'object' && 'pdfMake' in rawVfs && (rawVfs as { pdfMake?: { vfs?: Record<string, string> } }).pdfMake?.vfs
          ? (rawVfs as { pdfMake: { vfs: Record<string, string> } }).pdfMake.vfs
          : (rawVfs as Record<string, string>);
      if (vfs && typeof pm.addVirtualFileSystem === 'function') {
        pm.addVirtualFileSystem(vfs);
      }
      return pm;
    })();
  }
  return await pdfMakeReady;
}

function buildPdfOfficialHeader(config: TournamentConfig): Content {
  return {
    table: {
      widths: ['46%', '54%'],
      body: [
        [
          {
            stack: [
              { text: (config.schoolName || 'TRƯỜNG THPT HUỲNH TẤN PHÁT').toUpperCase(), fontSize: 10, alignment: 'center' },
              { text: (config.deptName || 'BAN TỔ CHỨC HỘI THAO').toUpperCase(), fontSize: 10, bold: true, decoration: 'underline', alignment: 'center', margin: [0, 2, 0, 0] },
            ],
            border: [false, false, false, false],
          },
          {
            stack: [
              { text: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', fontSize: 10, bold: true, alignment: 'center' },
              { text: 'Độc lập - Tự do - Hạnh phúc', fontSize: 10, bold: true, decoration: 'underline', alignment: 'center', margin: [0, 2, 0, 0] },
            ],
            border: [false, false, false, false],
          },
        ],
      ],
    },
    layout: 'noBorders',
    margin: [0, 0, 0, 14],
  };
}

const pdfTableLayout = {
  hLineColor: () => '#64748b',
  vLineColor: () => '#64748b',
  hLineWidth: () => 0.6,
  vLineWidth: () => 0.6,
  paddingLeft: () => 5,
  paddingRight: () => 5,
  paddingTop: () => 5,
  paddingBottom: () => 5,
};

export async function exportMatchMinutesToPdf(match: Match, config: TournamentConfig): Promise<void> {
  const pm = await getPdfMake();
  const spId = getMatchSportId(match, config);
  const isFootball = spId === 'football';
  const isChess = isMindSport(spId);
  const chessSides = getMindSportSideLabels(spId);
  const refereeName = match.refereeName || config.referee || 'Bồ Công Lâm';
  const secretaryName = match.secretaryName || config.secretary || 'Trần Thị Thu Hồng';
  const calc = calculateMatchMinutesPoints(match, config);
  const setCols = getSetColumnsForMatch(match, config);

  let widths: (string | number)[];
  let tableBody: PdfTableCell[][];

  if (isChess) {
    widths = ['36%', '22%', '14%', '28%'];
    tableBody = [
      [
        { text: 'Kỳ thủ / Đội', bold: true, fillColor: '#f0f4f8', alignment: 'left' },
        { text: 'Quân cầm', bold: true, fillColor: '#f0f4f8', alignment: 'center' },
        { text: 'Điểm ván', bold: true, fillColor: '#f0f4f8', alignment: 'center' },
        { text: 'Kết quả chung cuộc', bold: true, fillColor: '#f0f4f8', alignment: 'center' },
      ],
      [
        { text: match.home.name, bold: true, alignment: 'left' },
        { text: chessSides.homeLabel, alignment: 'center' },
        { text: String(match.scores.set1.home), alignment: 'center' },
        { text: `${calc.homeTournamentPts} điểm`, bold: true, color: '#1e3a8a', alignment: 'center' },
      ],
      [
        { text: match.away.name, bold: true, alignment: 'left' },
        { text: chessSides.awayLabel, alignment: 'center' },
        { text: String(match.scores.set1.away), alignment: 'center' },
        { text: `${calc.awayTournamentPts} điểm`, bold: true, color: '#1e3a8a', alignment: 'center' },
      ],
    ];
  } else if (isFootball) {
    widths = ['34%', '18%', '18%', '30%'];
    tableBody = [
      [
        { text: 'Đội thi đấu', bold: true, fillColor: '#f0f4f8', alignment: 'left' },
        { text: 'Hiệp chính', bold: true, fillColor: '#f0f4f8', alignment: 'center' },
        { text: 'Luân lưu (Pen)', bold: true, fillColor: '#f0f4f8', alignment: 'center' },
        { text: 'Kết quả chung cuộc', bold: true, fillColor: '#f0f4f8', alignment: 'center' },
      ],
      [
        { text: match.home.name, bold: true, alignment: 'left' },
        { text: String(match.scores.set1.home), alignment: 'center' },
        { text: match.scores.pen?.played ? String(match.scores.pen.home) : '-', alignment: 'center' },
        { text: `${calc.homeTournamentPts} điểm`, bold: true, color: '#1e3a8a', alignment: 'center' },
      ],
      [
        { text: match.away.name, bold: true, alignment: 'left' },
        { text: String(match.scores.set1.away), alignment: 'center' },
        { text: match.scores.pen?.played ? String(match.scores.pen.away) : '-', alignment: 'center' },
        { text: `${calc.awayTournamentPts} điểm`, bold: true, color: '#1e3a8a', alignment: 'center' },
      ],
    ];
  } else {
    widths = ['*', ...setCols.map(() => 48), 115];
    tableBody = [
      [
        { text: 'Đội thi đấu', bold: true, fillColor: '#f0f4f8', alignment: 'left' },
        ...setCols.map((s) => ({ text: `Set ${s}`, bold: true, fillColor: '#f0f4f8', alignment: 'center' as const })),
        { text: 'Kết quả chung cuộc', bold: true, fillColor: '#f0f4f8', alignment: 'center' },
      ],
      [
        { text: match.home.name, bold: true, alignment: 'left' },
        ...setCols.map((s) => ({ text: String(getSetScore(match, s).home), alignment: 'center' as const })),
        { text: `${calc.homeTournamentPts} điểm`, bold: true, color: '#1e3a8a', alignment: 'center' },
      ],
      [
        { text: match.away.name, bold: true, alignment: 'left' },
        ...setCols.map((s) => ({ text: String(getSetScore(match, s).away), alignment: 'center' as const })),
        { text: `${calc.awayTournamentPts} điểm`, bold: true, color: '#1e3a8a', alignment: 'center' },
      ],
    ];
  }

  const docDef: TDocumentDefinitions = {
    pageSize: 'A4',
    pageOrientation: 'portrait',
    pageMargins: [40, 38, 40, 38],
    defaultStyle: { font: 'Roboto', fontSize: 10.5, color: '#0f172a', lineHeight: 1.3 },
    content: [
      buildPdfOfficialHeader(config),
      { text: 'BIÊN BẢN THI ĐẤU THỂ THAO', fontSize: 15, bold: true, alignment: 'center', margin: [0, 4, 0, 3] },
      { text: `Giải đấu: ${config.tournamentName}`, fontSize: 10, italics: true, color: '#334155', alignment: 'center' },
      {
        text: `${match.code}: ${match.home.name} — ${match.away.name} (${match.stage})`,
        fontSize: 12,
        bold: true,
        color: '#1e3a8a',
        alignment: 'center',
        margin: [0, 3, 0, 14],
      },
      {
        table: {
          widths: ['50%', '50%'],
          body: [
            [
              {
                stack: [
                  { text: [{ text: 'Thời gian: ', bold: true }, `${match.time} ngày ${match.date || getDateIso()}`] },
                  { text: [{ text: isChess ? 'Bàn thi đấu: ' : 'Sân thi đấu: ', bold: true }, match.pitch], margin: [0, 3, 0, 0] },
                ],
                border: [false, false, false, false],
              },
              {
                stack: [
                  { text: [{ text: 'Trọng tài chính: ', bold: true }, refereeName], alignment: 'right' },
                  { text: [{ text: 'Thư ký bàn: ', bold: true }, secretaryName], alignment: 'right', margin: [0, 3, 0, 0] },
                ],
                border: [false, false, false, false],
              },
            ],
          ],
        },
        layout: 'noBorders',
        margin: [0, 0, 0, 12],
      },
      {
        table: { headerRows: 1, widths, body: tableBody },
        layout: pdfTableLayout,
      },
      { text: calc.noteText, italics: true, fontSize: 9.5, color: '#334155', margin: [0, 6, 0, 14] },
      { text: 'Kết luận:', bold: true, margin: [0, 0, 0, 3] },
      {
        text: [
          isChess ? 'Kỳ thủ thắng cuộc: ' : 'Đội thắng cuộc: ',
          { text: calc.winnerName || '(Chờ kết thúc trận)', bold: true, color: '#15803d' },
        ],
        margin: [0, 0, 0, 2],
      },
      {
        text: [
          isChess ? 'Kỳ thủ thua cuộc: ' : 'Đội thua cuộc: ',
          { text: calc.loserName || '(Xác định sau khi kết thúc trận)', bold: true, color: '#b91c1c' },
        ],
        margin: [0, 0, 0, 6],
      },
      {
        text: 'Biên bản thi đấu kết thúc vào cùng ngày. Các bên đã đọc, xác nhận kết quả chính xác và nhất trí ký tên dưới đây.',
        italics: true,
        fontSize: 9.8,
        color: '#334155',
        margin: [0, 0, 0, 24],
      },
      {
        table: {
          widths: ['33%', '33%', '34%'],
          body: [
            [
              {
                stack: [
                  { text: 'TRỌNG TÀI CHÍNH', bold: true, alignment: 'center' },
                  { text: '(Ký và ghi rõ họ tên)', italics: true, fontSize: 9, color: '#475569', alignment: 'center', margin: [0, 2, 0, 46] },
                  { text: refereeName, bold: true, alignment: 'center' },
                ],
                border: [false, false, false, false],
              },
              {
                stack: [
                  { text: 'THƯ KÝ BÀN', bold: true, alignment: 'center' },
                  { text: '(Ký và ghi rõ họ tên)', italics: true, fontSize: 9, color: '#475569', alignment: 'center', margin: [0, 2, 0, 46] },
                  { text: secretaryName, bold: true, alignment: 'center' },
                ],
                border: [false, false, false, false],
              },
              {
                stack: [
                  { text: isChess ? 'ĐẠI DIỆN KỲ THỦ' : 'ĐẠI DIỆN ĐỘI BÓNG', bold: true, alignment: 'center' },
                  {
                    text: calc.loserName ? `(${calc.loserName} - Bên thua)` : '(Xác định sau trận)',
                    bold: true,
                    fontSize: 9,
                    color: '#b91c1c',
                    alignment: 'center',
                    margin: [0, 2, 0, 0],
                  },
                  { text: '(Ký và ghi rõ họ tên)', italics: true, fontSize: 9, color: '#475569', alignment: 'center', margin: [0, 2, 0, 34] },
                ],
                border: [false, false, false, false],
              },
            ],
          ],
        },
        layout: 'noBorders',
      },
    ],
  };

  const fileName = `BienBan_${sanitizeFilename(match.code)}_${sanitizeFilename(match.home.name)}_vs_${sanitizeFilename(match.away.name)}.pdf`;
  await pm.createPdf(docDef).download(fileName);
}

export async function exportStandingsToPdf(
  config: TournamentConfig,
  standingsByGroup: Record<string, StandingItem[]>,
  selectedGroup?: string
): Promise<void> {
  const pm = await getPdfMake();
  const isChess = isStandingsMindSport(config);
  const groupsToExport =
    selectedGroup && selectedGroup !== 'ALL'
      ? { [selectedGroup]: standingsByGroup[selectedGroup] || [] }
      : standingsByGroup;

  const content: Content[] = [
    buildPdfOfficialHeader(config),
    { text: 'BẢNG XẾP HẠNG GIẢI THI ĐẤU THỂ THAO', fontSize: 14.5, bold: true, alignment: 'center', margin: [0, 2, 0, 3] },
    { text: config.tournamentName, fontSize: 11.5, bold: true, color: '#1e3a8a', alignment: 'center' },
    { text: `Thời điểm lập bảng: Ngày ${getTodayVi()}`, fontSize: 9.5, italics: true, color: '#475569', alignment: 'center', margin: [0, 2, 0, 12] },
  ];

  Object.entries(groupsToExport).forEach(([groupName, items]) => {
    content.push({
      text: `BẢNG THI ĐẤU: ${groupName.toUpperCase()}`,
      fontSize: 11,
      bold: true,
      color: '#1e3a8a',
      margin: [0, 10, 0, 5],
    });

    const widths: (string | number)[] = isChess
      ? [36, '*', 80, 48, 46, 42, 42, 66, 66]
      : [34, '*', 74, 42, 42, 38, 38, 66, 52, 62, 72];

    const headerRow: PdfTableCell[] = isChess
      ? [
          { text: 'Hạng', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
          { text: 'Kỳ Thủ / Đội', bold: true, fillColor: '#f1f5f9', alignment: 'left' },
          { text: 'Bảng/Khối', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
          { text: 'Số Ván', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
          { text: 'Thắng', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
          { text: 'Hòa', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
          { text: 'Thua', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
          { text: 'Buchholz', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
          { text: 'Tổng Điểm', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
        ]
      : [
          { text: 'Hạng', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
          { text: 'Tên Đội (Lớp)', bold: true, fillColor: '#f1f5f9', alignment: 'left' },
          { text: 'Bảng/Khối', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
          { text: 'Trận', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
          { text: 'Thắng', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
          { text: 'Hòa', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
          { text: 'Thua', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
          { text: 'Điểm Số', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
          { text: 'Hiệu Số', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
          { text: 'Tổng Điểm', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
          { text: 'Ghi Chú', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
        ];

    const bodyRows: PdfTableCell[][] =
      items.length === 0
        ? [[{ text: 'Chưa có dữ liệu thi đấu', colSpan: isChess ? 9 : 11, alignment: 'center', italics: true, color: '#64748b' }, ...Array(isChess ? 8 : 10).fill({})]]
        : items.map((item, idx) => {
            const diff = item.ptsFor - item.ptsAgainst;
            const note = idx === 0 ? 'Nhất bảng' : idx === 1 ? 'Nhì bảng' : idx === 2 ? 'Ba bảng' : '';
            if (isChess) {
              return [
                { text: String(idx + 1), alignment: 'center' },
                { text: item.team.name, bold: true, alignment: 'left' },
                { text: groupName, alignment: 'center' },
                { text: String(item.played), alignment: 'center' },
                { text: String(item.won), alignment: 'center' },
                { text: String(item.drawn), alignment: 'center' },
                { text: String(item.lost), alignment: 'center' },
                { text: String(item.buchholz ?? 0), alignment: 'center' },
                { text: String(item.points), bold: true, color: '#1e40af', alignment: 'center' },
              ];
            }
            return [
              { text: String(idx + 1), alignment: 'center' },
              { text: item.team.name, bold: true, alignment: 'left' },
              { text: groupName, alignment: 'center' },
              { text: String(item.played), alignment: 'center' },
              { text: String(item.won), alignment: 'center' },
              { text: String(item.drawn), alignment: 'center' },
              { text: String(item.lost), alignment: 'center' },
              { text: `${item.ptsFor} - ${item.ptsAgainst}`, alignment: 'center' },
              { text: `${diff > 0 ? '+' : ''}${diff}`, alignment: 'center' },
              { text: String(item.points), bold: true, color: '#1e40af', alignment: 'center' },
              { text: note, alignment: 'center' },
            ];
          });

    content.push({
      table: { headerRows: 1, widths, body: [headerRow, ...bodyRows] },
      layout: pdfTableLayout,
      margin: [0, 0, 0, 6],
    });
  });

  content.push({
    table: {
      widths: ['33%', '33%', '34%'],
      body: [
        [
          {
            stack: [
              { text: 'TỔ TRƯỞNG CHUYÊN MÔN', bold: true, alignment: 'center' },
              { text: '(Ký, ghi rõ họ tên)', italics: true, fontSize: 9, color: '#475569', alignment: 'center', margin: [0, 2, 0, 44] },
            ],
            border: [false, false, false, false],
          },
          {
            stack: [
              { text: 'TRỌNG TÀI CHÍNH', bold: true, alignment: 'center' },
              { text: '(Ký, ghi rõ họ tên)', italics: true, fontSize: 9, color: '#475569', alignment: 'center', margin: [0, 2, 0, 44] },
              { text: config.referee || '', bold: true, alignment: 'center' },
            ],
            border: [false, false, false, false],
          },
          {
            stack: [
              { text: 'TRƯỞNG BAN TỔ CHỨC', bold: true, alignment: 'center' },
              { text: '(Ký, ghi rõ họ tên)', italics: true, fontSize: 9, color: '#475569', alignment: 'center', margin: [0, 2, 0, 44] },
              { text: config.organizer || '', bold: true, alignment: 'center' },
            ],
            border: [false, false, false, false],
          },
        ],
      ],
    },
    layout: 'noBorders',
    margin: [0, 24, 0, 0],
    unbreakable: true,
  });

  const docDef: TDocumentDefinitions = {
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [32, 30, 32, 30],
    defaultStyle: { font: 'Roboto', fontSize: 9.5, color: '#0f172a' },
    content,
  };

  await pm.createPdf(docDef).download(`BangXepHang_${getDateIso()}.pdf`);
}

export async function exportScheduleToPdf(
  config: TournamentConfig,
  matches: Match[],
  selectedStage?: string
): Promise<void> {
  const pm = await getPdfMake();
  const targetMatches =
    selectedStage && selectedStage !== 'ALL'
      ? matches.filter((m) => m.stage === selectedStage)
      : matches;

  const headerRow: PdfTableCell[] = [
    { text: 'STT', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
    { text: 'Mã Trận', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
    { text: 'Vòng/Bảng', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
    { text: 'Ngày', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
    { text: 'Giờ', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
    { text: 'Sân/Bàn', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
    { text: 'Đội 1 (Nhà)', bold: true, fillColor: '#f1f5f9', alignment: 'right' },
    { text: 'Tỉ Số', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
    { text: 'Đội 2 (Khách)', bold: true, fillColor: '#f1f5f9', alignment: 'left' },
    { text: 'Trạng Thái', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
    { text: 'Trọng Tài', bold: true, fillColor: '#f1f5f9', alignment: 'center' },
  ];

  const bodyRows: PdfTableCell[][] =
    targetMatches.length === 0
      ? [[{ text: 'Chưa có trận đấu nào', colSpan: 11, alignment: 'center', italics: true, color: '#64748b' }, ...Array(10).fill({})]]
      : targetMatches.map((m, idx) => [
          { text: String(idx + 1), alignment: 'center' },
          { text: m.code, bold: true, alignment: 'center' },
          { text: m.stage, alignment: 'center' },
          { text: m.date || '', alignment: 'center' },
          { text: m.time, alignment: 'center' },
          { text: m.pitch, alignment: 'center' },
          { text: m.home.name, bold: true, alignment: 'right' },
          { text: getScheduleScoreText(m, config), bold: true, color: '#1e3a8a', fillColor: '#f8fafc', alignment: 'center' },
          { text: m.away.name, bold: true, alignment: 'left' },
          { text: getMatchStatusLabel(m.status), alignment: 'center' },
          { text: m.refereeName || config.referee || '', alignment: 'center' },
        ]);

  const docDef: TDocumentDefinitions = {
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [28, 30, 28, 30],
    defaultStyle: { font: 'Roboto', fontSize: 8.8, color: '#0f172a' },
    content: [
      buildPdfOfficialHeader(config),
      { text: 'LỊCH THI ĐẤU VÀ KẾT QUẢ GIẢI THỂ THAO', fontSize: 14.5, bold: true, alignment: 'center', margin: [0, 2, 0, 3] },
      { text: config.tournamentName, fontSize: 11.5, bold: true, color: '#1e3a8a', alignment: 'center' },
      {
        text: `Ngày xuất văn bản: ${getTodayVi()}${selectedStage && selectedStage !== 'ALL' ? ` · Vòng/Bảng: ${selectedStage}` : ''}`,
        fontSize: 9.5,
        italics: true,
        color: '#475569',
        alignment: 'center',
        margin: [0, 2, 0, 12],
      },
      {
        table: {
          headerRows: 1,
          widths: [24, 48, 60, 56, 36, 62, '*', 50, '*', 60, 74],
          body: [headerRow, ...bodyRows],
        },
        layout: pdfTableLayout,
      },
      {
        table: {
          widths: ['33%', '33%', '34%'],
          body: [
            [
              {
                stack: [
                  { text: 'THƯ KÝ BÀN', bold: true, alignment: 'center' },
                  { text: '(Ký, ghi rõ họ tên)', italics: true, fontSize: 9, color: '#475569', alignment: 'center', margin: [0, 2, 0, 44] },
                  { text: config.secretary || '', bold: true, alignment: 'center' },
                ],
                border: [false, false, false, false],
              },
              {
                stack: [
                  { text: 'TRỌNG TÀI CHÍNH', bold: true, alignment: 'center' },
                  { text: '(Ký, ghi rõ họ tên)', italics: true, fontSize: 9, color: '#475569', alignment: 'center', margin: [0, 2, 0, 44] },
                  { text: config.referee || '', bold: true, alignment: 'center' },
                ],
                border: [false, false, false, false],
              },
              {
                stack: [
                  { text: 'TRƯỞNG BAN TỔ CHỨC', bold: true, alignment: 'center' },
                  { text: '(Ký, ghi rõ họ tên)', italics: true, fontSize: 9, color: '#475569', alignment: 'center', margin: [0, 2, 0, 44] },
                  { text: config.organizer || '', bold: true, alignment: 'center' },
                ],
                border: [false, false, false, false],
              },
            ],
          ],
        },
        layout: 'noBorders',
        margin: [0, 24, 0, 0],
        unbreakable: true,
      },
    ],
  };

  await pm.createPdf(docDef).download(`LichThiDau_${getDateIso()}.pdf`);
}
