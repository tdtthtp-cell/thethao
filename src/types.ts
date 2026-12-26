export type UserRole = 'admin' | 'referee' | 'secretary' | 'athlete' | 'member' | 'viewer';

export interface UserProfile {
  uid?: string;
  role: UserRole;
  username: string;
  displayName: string;
  title: string;
  email?: string;
  emailVerified?: boolean;
  avatarUrl?: string;
  authProvider?: 'local' | 'google' | 'email';
  isSuperAdmin?: boolean;
  canSyncFirestore?: boolean;
  canEditSchedule?: boolean;
  canEditScores?: boolean;
  assignedSports?: string[]; // IDs of sports assigned to this referee/secretary (e.g. ['badminton'])
  assignedCategories?: string[]; // IDs or names of categories assigned (e.g. ['Đơn nam', 'Đôi nam nữ'])
  assignedTournaments?: string[]; // IDs of tournaments assigned to this admin/official
}

export interface UserAccount {
  id: string;
  uid?: string;
  username: string;
  password: string;
  displayName: string;
  role: UserRole;
  title: string;
  email?: string;
  emailVerified?: boolean;
  authProvider?: 'local' | 'google' | 'email';
  isSuperAdmin?: boolean;
  canSyncFirestore?: boolean;
  canEditSchedule?: boolean;
  canEditScores?: boolean;
  securityQuestion?: string;
  securityAnswer?: string;
  createdAt: string;
  assignedSports?: string[];
  assignedCategories?: string[];
  assignedTournaments?: string[];
}

export type RankingCriterionRule =
  | 'points'
  | 'head_to_head'
  | 'matches_won'
  | 'matches_lost'
  | 'set_difference'
  | 'set_ratio'
  | 'sets_won'
  | 'sets_lost'
  | 'point_difference'
  | 'point_ratio'
  | 'points_scored'
  | 'points_conceded'
  | 'buchholz'
  | 'custom';

export type RankingCriterionType = RankingCriterionRule | string;

export interface RankingCriterionConfig {
  id: RankingCriterionType;
  label: string;
  enabled: boolean;
  order: number;
  rule?: RankingCriterionRule;
  direction?: 'desc' | 'asc'; // 'desc' = cao hơn xếp trên (mặc định), 'asc' = ít hơn xếp trên
  description?: string;
}

export type SportType =
  | 'volleyball'
  | 'badminton'
  | 'tabletennis'
  | 'football'
  | 'shuttlecock'
  | 'tugofwar'
  | 'xiangqi'
  | 'chess'
  | string;

export interface SportCategory {
  id: string;
  name: string; // e.g. "Nam", "Nữ", "Đơn nam", "Đơn nữ", "Đôi nam", "Đôi nữ", "Đôi nam nữ"
  gender?: 'male' | 'female' | 'mixed';
  type?: 'singles' | 'doubles' | 'team';
}

export interface SetPointRules {
  mode: 'set_score' | 'fixed'; // 'set_score': Tính điểm theo tỉ số Set (2-0/3-0 vs 2-1/3-2); 'fixed': Điểm cố định Thắng/Hòa/Thua
  winClearPts: number;  // Điểm khi thắng 2-0 (3 set) hoặc 3-0, 3-1 (5 set) — mặc định: 3
  winClosePts: number;  // Điểm khi thắng 2-1 (3 set) hoặc 3-2 (5 set) — mặc định: 2
  lossClosePts: number; // Điểm khi thua 1-2 (3 set) hoặc 2-3 (5 set) — mặc định: 1
  lossClearPts: number; // Điểm khi thua 0-2 (3 set) hoặc 0-3, 1-3 (5 set) — mặc định: 0
  fixedWinPts: number;  // Điểm thắng cố định (khi chọn mode = 'fixed') — mặc định: 3
  fixedDrawPts: number; // Điểm hòa cố định — mặc định: 1
  fixedLossPts: number; // Điểm thua cố định — mặc định: 0
}

export interface Sport {
  id: string;
  name: string;
  code: string;
  maxSets: number;
  pointScheme: 'standard' | 'custom';
  ptsWin: number;
  ptsDraw: number;
  ptsLoss: number;
  ptsWinClose?: number;  // Điểm thắng sát nút (2-1 hoặc 3-2), mặc định 2
  ptsLossClose?: number; // Điểm thua sát nút (1-2 hoặc 2-3), mặc định 1
  ptsLossClear?: number; // Điểm thua cách biệt (0-2 hoặc 0-3), mặc định 0
  setPointRules?: SetPointRules;
  icon?: string;
  description?: string;
  categories?: SportCategory[]; // Multiple categories / events per sport
}

export type PointScheme = 'standard' | 'custom';

export type MatchStatus = 'UPCOMING' | 'LIVE' | 'FINISHED';

export type TeamGender = 'male' | 'female' | 'mixed';

export interface Team {
  id: string;
  tournamentId?: string; // Tournament this team belongs to
  tournamentName?: string;
  sportId?: string; // Sport this team participates in
  categoryId?: string; // Event/category (e.g. 'Đơn nam', 'Đôi nam', 'Nam')
  categoryName?: string;
  name: string;
  group: string;
  gender?: TeamGender | string;
  coachName?: string;
  contactPhone?: string;
  color?: string;
  createdBy?: string;
  createdAt?: string;
  lastUpdatedBy?: string;
  lastUpdatedAt?: string;
}

export interface Athlete {
  id: string;
  tournamentId?: string;
  tournamentName?: string;
  teamId: string;
  teamName: string;
  isIndividual?: boolean;
  sportId?: string;
  categoryId?: string;
  categoryName?: string;
  name: string;
  group: string;
  jerseyNumber: number;
  position: string;
  dateOfBirth: string;
  nationalIdEncrypted: string;
  phoneEncrypted: string;
  status: 'approved' | 'pending' | 'needs_revision';
  registeredAt: string;
  avatarUrl?: string;
  isCaptain?: boolean;
  goalsOrPoints: number;
  yellowCards: number;
  redCards: number;
  mvpCount: number;
  createdBy?: string;
  createdAt?: string;
  lastUpdatedBy?: string;
  lastUpdatedAt?: string;
}

export interface MatchEvent {
  id: string;
  timestamp: string;
  minute: number;
  type: 'goal' | 'point' | 'yellow_card' | 'red_card' | 'set_win' | 'pen' | 'sub' | 'note';
  teamId: string;
  athleteName?: string;
  description: string;
}

export interface MatchSetScores {
  set1: { home: number; away: number };
  set2: { home: number; away: number };
  set3: { home: number; away: number };
  set4: { home: number; away: number };
  set5: { home: number; away: number };
  pen: { home: number; away: number; played: boolean };
}

export interface MatchTimer {
  running: boolean;
  elapsedSeconds: number;
  currentSet: number;
}

export interface Match {
  id: string;
  tournamentId?: string;
  tournamentName?: string;
  sportId?: string; // which sport this match belongs to (e.g. 'volleyball', 'badminton')
  categoryId?: string; // which category/event (e.g. 'cat_male', 'cat_ms')
  categoryName?: string; // display name (e.g. 'Nam', 'Đơn nam', 'Đôi nam nữ')
  code: string;
  stage: string;
  pitch: string;
  date: string;
  time: string;
  home: Team;
  away: Team;
  status: MatchStatus;
  timer: MatchTimer;
  scores: MatchSetScores;
  currentServer?: 'home' | 'away';
  events: MatchEvent[];
  refereeName: string;
  refereeEmail?: string;
  refereeUserId?: string;
  secretaryName: string;
  secretaryEmail?: string;
  secretaryUserId?: string;
  notes?: string;
  groupName?: string; // Canonical group/category bucket for standings when stage is "Ván 1", "Ván 2"...
  roundNumber?: number; // Round number in Swiss / Berger chess scheduling (1, 2, 3...)
  boardNumber?: number; // Board number in chess/xiangqi (1, 2, 3...)
  schedulingFormat?: 'swiss' | 'round_robin' | 'knockout';
  isBye?: boolean; // True when player receives a Bye in Swiss round with odd participant count
  createdBy?: string;
  createdAt?: string;
  lastUpdatedBy?: string;
  lastUpdatedAt?: string;
}

export interface VenueConfig {
  id: string; // 'main' | 'branch' | custom ID
  name: string; // 'Điểm chính', 'Phân hiệu'
  code: string; // 'ĐC', 'PH'
  description?: string;
  isDefault?: boolean;
}

export interface Tournament {
  id: string;
  name: string;
  year: number;
  schoolName?: string;
  deptName?: string;
  organizer?: string;
  referee?: string;
  secretary?: string;
  customGroups?: string[];
  activeSportId?: string;
  adminUsernames?: string[]; // Admin usernames/emails assigned to manage this tournament
  status?: 'upcoming' | 'ongoing' | 'finished';
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TournamentConfig {
  year: number; // Actual tournament year (e.g. new Date().getFullYear())
  schoolName: string;
  deptName: string;
  tournamentName: string;
  organizer: string;
  referee: string;
  secretary: string;
  activeTournamentId?: string; // 'ALL' or specific Tournament.id
  activeSportId: string;
  activeCategoryId?: string; // 'ALL' or specific category id / name
  sportOrder?: string[]; // Ordered list of sport IDs for UI display
  sportType?: SportType;
  matchSetsRule?: number;
  customGroups: string[];
  venues?: VenueConfig[]; // Tournament locations (Điểm chính, Phân hiệu)
  rankingCriteria: RankingCriterionConfig[];
  setPointRules?: SetPointRules; // Quy tắc tính điểm trận đấu theo tỉ số Set do BTC quy định
  themeColor: 'blue' | 'emerald' | 'amber' | 'rose' | 'violet';
  e2eeEnabled: boolean;
  e2eePassphraseHash: string;
}

export interface StandingItem {
  team: Team;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  points: number;
  setsWon: number;
  setsLost: number;
  ptsFor: number;
  ptsAgainst: number;
  buchholz?: number;
  form: ('W' | 'D' | 'L')[];
}

export interface NotificationItem {
  id: string;
  timestamp: string;
  title: string;
  message: string;
  type: 'score' | 'match_start' | 'registration' | 'system' | 'standing';
  read: boolean;
}

export type AuditAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'bulk_delete'
  | 'import'
  | 'reorder'
  | 'clear'
  | 'score'
  | 'approve';

export type AuditEntityType = 'team' | 'athlete' | 'match' | 'schedule' | 'config';

export interface AuditLog {
  id: string;
  timestamp: string; // e.g. "12/11/2026 15:30:20"
  tournamentId?: string;
  tournamentName?: string;
  userId?: string;
  userName: string; // e.g. "admin (Ban Tổ Chức)" or "Trần Trọng Tài"
  userRole: UserRole;
  action: AuditAction;
  entityType: AuditEntityType;
  entityName?: string; // e.g. "Lớp 10A1", "Nguyễn Văn A (#10)", "Trận BK1 - 10A1 vs 10A2"
  description: string; // Human-friendly description of what was changed
}
