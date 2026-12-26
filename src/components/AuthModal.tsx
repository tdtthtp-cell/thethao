import React, { useMemo, useState } from 'react';
import {
  X,
  Lock,
  Shield,
  LogOut,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Mail,
  UserPlus,
  Users,
  Crown,
  Flame,
  CalendarClock,
  ClipboardCheck,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import { UserAccount, UserProfile, UserRole } from '../types';
import {
  googleSignIn,
  loginWithEmail,
  registerWithEmail,
  resetPasswordByEmail,
  sendVerificationEmailToCurrentUser,
  reloadCurrentUser,
  formatFirebaseAuthError,
} from '../services/firebaseAuth';
import {
  findMatchingUserAccount,
  getRoleLabel,
  isSuperAdminUser,
  SUPER_ADMIN_EMAIL,
} from '../services/initialData';
import { saveSelfMemberProfile } from '../services/firestoreSync';

interface AuthModalProps {
  currentUser: UserProfile;
  users: UserAccount[];
  onLogin: (user: UserProfile) => void;
  onLogout: () => void;
  onClose: () => void;
  onSaveUser: (user: UserAccount) => void;
  onDeleteUser: (userId: string) => void;
}

type AuthTab = 'email_login' | 'register' | 'google' | 'local' | 'manage';

const GoogleIcon = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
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

export const AuthModal: React.FC<AuthModalProps> = ({
  currentUser,
  users,
  onLogin,
  onLogout,
  onClose,
  onSaveUser,
  onDeleteUser,
}) => {
  const isLoggedIn = currentUser.role !== 'viewer';
  const isSuperAdmin = isSuperAdminUser(currentUser);
  const isAdmin = currentUser.role === 'admin' || isSuperAdmin;

  const [activeTab, setActiveTab] = useState<AuthTab>(
    isAdmin ? 'manage' : 'email_login'
  );

  // Email Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showForgotEmail, setShowForgotEmail] = useState(false);

  // Registration state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');

  // Local internal login state
  const [localUsername, setLocalUsername] = useState('');
  const [localPassword, setLocalPassword] = useState('');

  // Manage users state
  const [userSearch, setUserSearch] = useState('');
  const [resetPassUserId, setResetPassUserId] = useState<string | null>(null);
  const [resetPassValue, setResetPassValue] = useState('');

  // Feedback
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const clearMessages = () => {
    setErrorMsg('');
    setSuccessMsg('');
  };

  const buildProfileFromFirebaseUser = (
    fbUser: { uid: string; email: string | null; displayName: string | null; emailVerified: boolean; photoURL: string | null },
    authProvider: 'email' | 'google'
  ): UserProfile => {
    const email = (fbUser.email || '').trim().toLowerCase();
    const isSuper = isSuperAdminUser({ email, username: email });
    const matched = findMatchingUserAccount(
      { uid: fbUser.uid, email, username: email, role: 'member', displayName: fbUser.displayName || email, title: '' },
      users
    );

    if (isSuper) {
      return {
        uid: fbUser.uid,
        role: 'admin',
        username: email,
        displayName: fbUser.displayName || matched?.displayName || 'Super Admin',
        title: 'Super Admin (Toàn quyền hệ thống & Đồng bộ Firestore)',
        email,
        emailVerified: fbUser.emailVerified,
        avatarUrl: fbUser.photoURL || undefined,
        authProvider,
        isSuperAdmin: true,
        canSyncFirestore: true,
        canEditSchedule: true,
        canEditScores: true,
      };
    }

    if (matched) {
      return {
        uid: fbUser.uid,
        role: matched.role || 'member',
        username: matched.username || email,
        displayName: matched.displayName || fbUser.displayName || email.split('@')[0],
        title: matched.title || getRoleLabel(matched.role || 'member'),
        email,
        emailVerified: fbUser.emailVerified,
        avatarUrl: fbUser.photoURL || undefined,
        authProvider,
        isSuperAdmin: false,
        canSyncFirestore: Boolean(matched.canSyncFirestore),
        canEditSchedule: Boolean(matched.canEditSchedule),
        canEditScores: Boolean(matched.canEditScores),
        assignedSports: matched.assignedSports,
        assignedCategories: matched.assignedCategories,
        assignedTournaments: matched.assignedTournaments,
      };
    }

    // Auto-approved Member for any newly registered or unlisted email/Google account
    return {
      uid: fbUser.uid,
      role: 'member',
      username: email,
      displayName: fbUser.displayName || email.split('@')[0],
      title: 'Thành viên (Được xem & in lịch thi đấu)',
      email,
      emailVerified: fbUser.emailVerified,
      avatarUrl: fbUser.photoURL || undefined,
      authProvider,
      isSuperAdmin: false,
      canSyncFirestore: false,
      canEditSchedule: false,
      canEditScores: false,
    };
  };

  const registerLocalRecordIfMissing = (profile: UserProfile) => {
    if (!profile.email) return;
    const matched = findMatchingUserAccount(profile, users);
    if (!matched) {
      const newAcc: UserAccount = {
        id: profile.uid || 'U_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        uid: profile.uid,
        username: profile.email.toLowerCase(),
        password: '',
        displayName: profile.displayName,
        role: isSuperAdminUser(profile) ? 'admin' : 'member',
        title: profile.title,
        email: profile.email.toLowerCase(),
        emailVerified: profile.emailVerified,
        authProvider: profile.authProvider,
        isSuperAdmin: Boolean(profile.isSuperAdmin),
        canSyncFirestore: Boolean(profile.canSyncFirestore),
        canEditSchedule: Boolean(profile.canEditSchedule),
        canEditScores: Boolean(profile.canEditScores),
        createdAt: new Date().toISOString().slice(0, 10),
      };
      onSaveUser(newAcc);
    } else if (
      matched.emailVerified !== profile.emailVerified ||
      (!matched.uid && profile.uid)
    ) {
      onSaveUser({
        ...matched,
        uid: profile.uid || matched.uid,
        emailVerified: profile.emailVerified,
        authProvider: profile.authProvider || matched.authProvider,
      });
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();
    if (!loginEmail.trim() || !loginPassword) {
      setErrorMsg('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }
    setIsLoading(true);
    try {
      const fbUser = await loginWithEmail(loginEmail, loginPassword);
      const profile = buildProfileFromFirebaseUser(fbUser, 'email');
      registerLocalRecordIfMissing(profile);
      await saveSelfMemberProfile({
        uid: fbUser.uid,
        email: fbUser.email || loginEmail.trim().toLowerCase(),
        displayName: profile.displayName,
        emailVerified: fbUser.emailVerified,
        authProvider: 'email',
      });
      onLogin(profile);
      if (fbUser.emailVerified) {
        setSuccessMsg(`Đăng nhập thành công! Chào mừng ${profile.displayName} (${getRoleLabel(profile.role, profile.isSuperAdmin)}).`);
        setTimeout(() => onClose(), 600);
      } else {
        setSuccessMsg('Đăng nhập thành công! Email của bạn chưa xác thực — vui lòng kiểm tra hộp thư hoặc bấm "Gửi lại email xác thực" ở phía trên.');
      }
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleEmailRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();
    if (!regName.trim() || !regEmail.trim() || !regPassword) {
      setErrorMsg('Vui lòng điền đầy đủ họ tên, email và mật khẩu.');
      return;
    }
    if (regPassword.length < 6) {
      setErrorMsg('Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setErrorMsg('Mật khẩu xác nhận không khớp.');
      return;
    }
    setIsLoading(true);
    try {
      const fbUser = await registerWithEmail(regEmail, regPassword, regName);
      const profile = buildProfileFromFirebaseUser(
        {
          uid: fbUser.uid,
          email: fbUser.email,
          displayName: regName.trim(),
          emailVerified: fbUser.emailVerified,
          photoURL: fbUser.photoURL,
        },
        'email'
      );
      registerLocalRecordIfMissing(profile);
      await saveSelfMemberProfile({
        uid: fbUser.uid,
        email: fbUser.email || regEmail.trim().toLowerCase(),
        displayName: regName.trim(),
        emailVerified: fbUser.emailVerified,
        authProvider: 'email',
      });
      onLogin(profile);
      setRegPassword('');
      setRegConfirmPassword('');
      setSuccessMsg(
        `Đăng ký thành công! Hệ thống đã tự động chấp thuận bạn là Thành viên (được xem và in lịch thi đấu). Vui lòng mở email ${regEmail.trim()} để bấm liên kết xác thực tài khoản.`
      );
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    clearMessages();
    if (!loginEmail.trim()) {
      setErrorMsg('Vui lòng nhập địa chỉ email của bạn để nhận liên kết đặt lại mật khẩu.');
      return;
    }
    setIsLoading(true);
    try {
      await resetPasswordByEmail(loginEmail);
      setSuccessMsg(`Đã gửi email đặt lại mật khẩu tới ${loginEmail.trim()}. Vui lòng kiểm tra hộp thư (kể cả mục Thư rác/Spam).`);
      setShowForgotEmail(false);
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    clearMessages();
    setIsLoading(true);
    try {
      const res = await googleSignIn();
      if (!res) {
        setErrorMsg('Không thể hoàn tất đăng nhập Google. Vui lòng thử lại.');
        return;
      }
      const profile = buildProfileFromFirebaseUser(res.user, 'google');
      registerLocalRecordIfMissing(profile);
      await saveSelfMemberProfile({
        uid: res.user.uid,
        email: res.user.email || '',
        displayName: profile.displayName,
        emailVerified: res.user.emailVerified,
        authProvider: 'google',
      });
      onLogin(profile);
      setSuccessMsg(`Đăng nhập Google thành công! Vai trò: ${getRoleLabel(profile.role, profile.isSuperAdmin)}.`);
      setTimeout(() => onClose(), 600);
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleLocalLogin = (e: React.FormEvent) => {
    e.preventDefault();
    clearMessages();
    const uClean = localUsername.trim().toLowerCase();
    const pClean = localPassword.trim();
    if (!uClean || !pClean) {
      setErrorMsg('Vui lòng nhập tên đăng nhập và mật khẩu nội bộ.');
      return;
    }
    const matched = users.find(
      (u) =>
        (u.username.toLowerCase() === uClean || (u.email && u.email.toLowerCase() === uClean)) &&
        Boolean(u.password) &&
        u.password === pClean
    );
    if (!matched) {
      setErrorMsg('Tên đăng nhập hoặc mật khẩu nội bộ không chính xác. Nếu bạn đăng ký bằng Email, vui lòng dùng tab "Đăng nhập Email".');
      return;
    }
    const isSuper = isSuperAdminUser(matched);
    onLogin({
      uid: matched.uid || matched.id,
      role: isSuper ? 'admin' : matched.role,
      username: matched.username,
      displayName: matched.displayName,
      title: isSuper ? 'Super Admin (Toàn quyền hệ thống & Đồng bộ Firestore)' : matched.title,
      email: matched.email,
      emailVerified: matched.emailVerified,
      authProvider: 'local',
      isSuperAdmin: isSuper,
      canSyncFirestore: isSuper || Boolean(matched.canSyncFirestore),
      canEditSchedule: isSuper || matched.role === 'admin' || Boolean(matched.canEditSchedule),
      canEditScores: isSuper || matched.role === 'admin' || Boolean(matched.canEditScores),
      assignedSports: matched.assignedSports,
      assignedCategories: matched.assignedCategories,
      assignedTournaments: matched.assignedTournaments,
    });
    onClose();
  };

  const handleResendVerification = async () => {
    clearMessages();
    setIsLoading(true);
    try {
      await sendVerificationEmailToCurrentUser();
      setSuccessMsg('Đã gửi lại email xác thực! Vui lòng mở hộp thư (kiểm tra cả mục Spam) và nhấp vào liên kết xác thực.');
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleCheckVerification = async () => {
    clearMessages();
    setIsLoading(true);
    try {
      const refreshed = await reloadCurrentUser();
      if (!refreshed) {
        setErrorMsg('Không tìm thấy phiên đăng nhập email hiện tại. Vui lòng đăng nhập lại.');
        return;
      }
      if (refreshed.emailVerified) {
        const updated = buildProfileFromFirebaseUser(refreshed, currentUser.authProvider === 'google' ? 'google' : 'email');
        registerLocalRecordIfMissing(updated);
        await saveSelfMemberProfile({
          uid: refreshed.uid,
          email: refreshed.email || currentUser.email || '',
          displayName: updated.displayName,
          emailVerified: true,
          authProvider: updated.authProvider === 'google' ? 'google' : 'email',
        });
        onLogin(updated);
        setSuccessMsg('Email đã được xác thực thành công! Tài khoản Thành viên của bạn đã sẵn sàng.');
      } else {
        setErrorMsg('Email vẫn chưa được xác thực. Vui lòng bấm liên kết xác thực trong hộp thư trước khi kiểm tra lại.');
      }
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter(
      (u) =>
        !q ||
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q) ||
        (u.email && u.email.toLowerCase().includes(q)) ||
        getRoleLabel(u.role, isSuperAdminUser(u)).toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const handleUpdateUserRole = (target: UserAccount, nextRole: UserRole) => {
    clearMessages();
    if (isSuperAdminUser(target)) return;
    if (nextRole === 'admin' && !isSuperAdmin) {
      setErrorMsg('Chỉ Super Admin mới có quyền nâng cấp tài khoản lên Admin!');
      return;
    }
    const updated: UserAccount = {
      ...target,
      role: nextRole,
      title: getRoleLabel(nextRole),
      canEditSchedule: nextRole === 'admin' ? true : target.canEditSchedule,
      canEditScores: nextRole === 'admin' ? true : target.canEditScores,
    };
    onSaveUser(updated);
    setSuccessMsg(`Đã cập nhật vai trò của "${target.displayName}" thành ${getRoleLabel(nextRole)}.`);
  };

  const tabs: { id: AuthTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'email_login', label: 'Đăng nhập', icon: Mail },
    { id: 'register', label: 'Đăng ký', icon: UserPlus },
    { id: 'google', label: 'Google', icon: Shield },
    { id: 'local', label: 'Nội bộ', icon: KeyRound },
    ...(isAdmin ? [{ id: 'manage' as AuthTab, label: 'Phân quyền', icon: Users }] : []),
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-950/80 flex items-center justify-center text-sky-600 dark:text-sky-400">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                Tài Khoản & Phân Quyền Hệ Thống
              </h2>
              <p className="text-[11px] text-slate-500">
                Đăng ký email tự động là Thành viên (in lịch thi đấu) · Super Admin/Admin phân quyền chỉnh sửa & nhập điểm
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Active Session Banner */}
        {isLoggedIn && (
          <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-sky-600 text-white font-bold flex items-center justify-center text-xs shrink-0">
                {(currentUser.displayName || currentUser.username || 'U').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {currentUser.displayName || currentUser.username}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      isSuperAdmin
                        ? 'bg-amber-400 text-slate-950'
                        : currentUser.role === 'admin'
                        ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                        : currentUser.role === 'member'
                        ? 'bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300'
                        : 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                    }`}
                  >
                    {getRoleLabel(currentUser.role, isSuperAdmin)}
                  </span>
                  {currentUser.authProvider === 'email' && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        currentUser.emailVerified
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                      }`}
                    >
                      {currentUser.emailVerified ? 'Đã xác thực email' : 'Chưa xác thực email'}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {currentUser.email || currentUser.username}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onLogout();
                clearMessages();
                setActiveTab('email_login');
              }}
              className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-rose-200 dark:border-rose-800"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Đăng xuất</span>
            </button>
          </div>
        )}

        {/* Email Verification Reminder Banner */}
        {isLoggedIn && currentUser.authProvider === 'email' && currentUser.emailVerified === false && (
          <div className="px-5 py-2.5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
            <div className="text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Vui lòng xác thực email <strong>{currentUser.email}</strong> để kích hoạt đầy đủ tính năng tài khoản.</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={isLoading}
                onClick={handleResendVerification}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3 h-3" />
                <span>Gửi lại</span>
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={handleCheckVerification}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700 font-bold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Tôi đã xác thực</span>
              </button>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="px-5 pt-3 flex items-center gap-1 border-b border-slate-100 dark:border-slate-800 overflow-x-auto shrink-0">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  clearMessages();
                  setActiveTab(tab.id);
                }}
                className={`px-3.5 py-2.5 text-xs font-bold border-b-2 transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-sky-600 text-sky-600 dark:text-sky-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* TAB 1: EMAIL LOGIN */}
          {activeTab === 'email_login' && (
            <form onSubmit={handleEmailLogin} className="space-y-3.5 max-w-md mx-auto">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Địa chỉ Email
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="vd: giaovien@gmail.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                />
              </div>
              {!showForgotEmail && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Mật khẩu
                  </label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Nhập mật khẩu..."
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                  />
                </div>
              )}

              {!showForgotEmail ? (
                <>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {isLoading ? 'Đang đăng nhập...' : 'Đăng Nhập Bằng Email'}
                  </button>
                  <div className="flex items-center justify-between text-xs pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        clearMessages();
                        setShowForgotEmail(true);
                      }}
                      className="text-slate-500 hover:text-sky-600 font-semibold cursor-pointer"
                    >
                      Quên mật khẩu?
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clearMessages();
                        setActiveTab('register');
                      }}
                      className="text-sky-600 hover:text-sky-700 font-bold cursor-pointer"
                    >
                      Chưa có tài khoản? Đăng ký ngay
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={handleForgotPassword}
                    className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition cursor-pointer disabled:opacity-50"
                  >
                    {isLoading ? 'Đang gửi email...' : 'Gửi Liên Kết Đặt Lại Mật Khẩu'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearMessages();
                      setShowForgotEmail(false);
                    }}
                    className="w-full py-2 text-xs text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
                  >
                    Quay lại đăng nhập
                  </button>
                </div>
              )}
            </form>
          )}

          {/* TAB 2: REGISTER MEMBER */}
          {activeTab === 'register' && (
            <form onSubmit={handleEmailRegister} className="space-y-3 max-w-md mx-auto">
              <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-xs text-sky-900 dark:text-sky-200">
                Tài khoản đăng ký bằng Email được <strong>tự động chấp thuận là Thành viên</strong> (có quyền xem và in/xuất lịch thi đấu). Super Admin/Admin sẽ phân quyền nếu bạn cần sửa lịch hoặc nhập kết quả.
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Họ và tên
                </label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="vd: Nguyễn Văn An"
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Email xác thực
                </label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="vd: nguyenvanan@gmail.com"
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Mật khẩu (≥ 6 ký tự)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Nhập lại mật khẩu
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isLoading ? 'Đang tạo tài khoản...' : 'Đăng Ký Thành Viên & Gửi Email Xác Thực'}
              </button>
            </form>
          )}

          {/* TAB 3: GOOGLE SIGN-IN */}
          {activeTab === 'google' && (
            <div className="space-y-4 max-w-md mx-auto text-center py-2">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Đăng nhập nhanh và bảo mật bằng tài khoản Google. Tài khoản mới sẽ tự động là <strong>Thành viên</strong> (xem và in lịch thi đấu). Super Admin ({SUPER_ADMIN_EMAIL}) được nhận diện tự động sau khi xác thực Google.
              </p>
              <button
                type="button"
                disabled={isLoading}
                onClick={handleGoogleSignIn}
                className="w-full py-3 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-sm font-bold flex items-center justify-center gap-2.5 shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                <GoogleIcon />
                <span>{isLoading ? 'Đang mở Google...' : 'Tiếp tục với Google'}</span>
              </button>
            </div>
          )}

          {/* TAB 4: LOCAL INTERNAL ACCOUNT */}
          {activeTab === 'local' && (
            <form onSubmit={handleLocalLogin} className="space-y-3.5 max-w-md mx-auto">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 flex items-start gap-2">
                <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <span>Dành cho tài khoản nội bộ (Admin, Trọng tài, Thư ký) do Ban Tổ Chức cấp sẵn tên đăng nhập và mật khẩu.</span>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Tên đăng nhập
                </label>
                <input
                  type="text"
                  required
                  value={localUsername}
                  onChange={(e) => setLocalUsername(e.target.value)}
                  placeholder="vd: admin hoặc trongtai1"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Mật khẩu
                </label>
                <input
                  type="password"
                  required
                  value={localPassword}
                  onChange={(e) => setLocalPassword(e.target.value)}
                  placeholder="Nhập mật khẩu nội bộ..."
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-sky-600 dark:hover:bg-sky-700 text-white text-sm font-bold transition shadow-xs cursor-pointer"
              >
                Đăng Nhập Nội Bộ
              </button>
            </form>
          )}

          {/* TAB 5: MANAGE PERMISSIONS (ADMIN / SUPER ADMIN) */}
          {activeTab === 'manage' && isAdmin && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-slate-500">
                  Cấp quyền chỉnh sửa lịch, nhập/sửa kết quả, hoặc đổi vai trò cho Thành viên / Trọng tài / Thư ký.
                </div>
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Tìm tên, email, vai trò..."
                  className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg outline-none w-52"
                />
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 dark:bg-slate-800 text-slate-500 uppercase text-[10px] font-bold">
                      <th className="p-2.5">Người dùng</th>
                      <th className="p-2.5">Vai trò</th>
                      <th className="p-2.5 text-center">Quyền hạn</th>
                      <th className="p-2.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredUsers.map((u) => {
                      const uIsSuper = isSuperAdminUser(u);
                      const uIsAdmin = u.role === 'admin' || uIsSuper;
                      const canEditSched = uIsAdmin || Boolean(u.canEditSchedule);
                      const canEditSc = uIsAdmin || Boolean(u.canEditScores);
                      const canSync = uIsSuper || Boolean(u.canSyncFirestore);

                      return (
                        <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="p-2.5">
                            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <span>{u.displayName}</span>
                              {uIsSuper && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black inline-flex items-center gap-0.5">
                                  <Crown className="w-2.5 h-2.5" />
                                  Super
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 flex items-center gap-1.5 flex-wrap">
                              <span>{u.email || u.username}</span>
                              {u.authProvider === 'email' && (
                                <span
                                  className={`px-1.5 rounded text-[9px] font-bold ${
                                    u.emailVerified
                                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                      : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                                  }`}
                                >
                                  {u.emailVerified ? 'Đã xác thực' : 'Chờ xác thực'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-2.5">
                            {uIsSuper ? (
                              <span className="text-[11px] font-extrabold text-amber-700 dark:text-amber-400">
                                Super Admin
                              </span>
                            ) : (
                              <select
                                value={u.role}
                                onChange={(e) => handleUpdateUserRole(u, e.target.value as UserRole)}
                                className="px-2 py-1 text-[11px] font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg outline-none cursor-pointer"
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
                          <td className="p-2.5">
                            <div className="flex flex-wrap items-center justify-center gap-1">
                              <button
                                type="button"
                                disabled={uIsAdmin}
                                onClick={() => {
                                  const next = !u.canEditSchedule;
                                  onSaveUser({ ...u, canEditSchedule: next });
                                  setSuccessMsg(
                                    `${next ? 'Đã cấp' : 'Đã thu hồi'} quyền sửa lịch cho "${u.displayName}".`
                                  );
                                }}
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 border transition ${
                                  canEditSched
                                    ? 'bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-700'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'
                                } ${uIsAdmin ? 'opacity-80 cursor-default' : 'cursor-pointer'}`}
                                title="Cho phép thêm, sửa, xóa, sắp xếp lịch thi đấu"
                              >
                                <CalendarClock className="w-3 h-3" />
                                <span>Sửa lịch</span>
                              </button>
                              <button
                                type="button"
                                disabled={uIsAdmin}
                                onClick={() => {
                                  const next = !u.canEditScores;
                                  onSaveUser({ ...u, canEditScores: next });
                                  setSuccessMsg(
                                    `${next ? 'Đã cấp' : 'Đã thu hồi'} quyền nhập/sửa tất cả kết quả cho "${u.displayName}".`
                                  );
                                }}
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 border transition ${
                                  canEditSc
                                    ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'
                                } ${uIsAdmin ? 'opacity-80 cursor-default' : 'cursor-pointer'}`}
                                title="Cho phép nhập/sửa kết quả mọi trận đấu (trọng tài/thư ký mặc định chỉ sửa được trận được phân công)"
                              >
                                <ClipboardCheck className="w-3 h-3" />
                                <span>Sửa điểm</span>
                              </button>
                              {isSuperAdmin && !uIsSuper && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = !u.canSyncFirestore;
                                    onSaveUser({ ...u, canSyncFirestore: next });
                                    setSuccessMsg(
                                      `${next ? 'Đã cấp' : 'Đã thu hồi'} quyền đồng bộ Firestore cho "${u.displayName}".`
                                    );
                                  }}
                                  className={`px-2 py-0.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 border transition cursor-pointer ${
                                    canSync
                                      ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'
                                  }`}
                                  title="Super Admin: Cấp/thu hồi quyền đồng bộ dữ liệu lên Cloud Firestore"
                                >
                                  <Flame className="w-3 h-3" />
                                  <span>Sync</span>
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="p-2.5 text-right">
                            {resetPassUserId === u.id ? (
                              <div className="flex items-center justify-end gap-1">
                                <input
                                  type="text"
                                  value={resetPassValue}
                                  onChange={(e) => setResetPassValue(e.target.value)}
                                  placeholder="MK mới..."
                                  className="w-20 px-1.5 py-0.5 text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!resetPassValue.trim()) return;
                                    onSaveUser({ ...u, password: resetPassValue.trim() });
                                    setResetPassUserId(null);
                                    setResetPassValue('');
                                    setSuccessMsg(`Đã cập nhật mật khẩu nội bộ cho "${u.displayName}".`);
                                  }}
                                  className="px-2 py-0.5 bg-emerald-600 text-white rounded text-[10px] font-bold cursor-pointer"
                                >
                                  Lưu
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setResetPassUserId(null)}
                                  className="text-slate-400 px-1 cursor-pointer"
                                >
                                  ✕
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-1">
                                {u.authProvider !== 'email' && u.authProvider !== 'google' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResetPassUserId(u.id);
                                      setResetPassValue('');
                                    }}
                                    className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-[10px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                                  >
                                    Đổi MK
                                  </button>
                                )}
                                {!uIsSuper && u.username !== 'admin' && (
                                  <button
                                    type="button"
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
              <p className="text-[11px] text-slate-400">
                Mẹo: Để phân công Trọng tài hoặc Thư ký cho từng trận đấu cụ thể, vào <strong>Lịch Đấu & Tỉ Số → Sửa Lịch</strong> của trận đó.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
