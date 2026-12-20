import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  Heart,
  ShieldAlert,
  MapPin,
  FileText,
  User,
  Bell,
  LogOut,
  Menu,
  Settings,
  ChevronDown,
  HeartHandshake,
  Home,
} from 'lucide-react';

interface NavbarProps {
  currentView: string;
  onNavigate: (view: string, param?: string) => void;
  onOpenAuth: () => void;
  onOpenVolunteerRegister?: () => void;
  onOpenNotifications: () => void;
  onOpenProfile?: () => void;
  onOpenAccountSettings?: () => void;
  onOpenSqlModal?: () => void;
  onOpenMobileDrawer?: () => void;
  unreadNotificationsCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onNavigate,
  onOpenAuth,
  onOpenVolunteerRegister,
  onOpenNotifications,
  onOpenProfile,
  onOpenAccountSettings,
  onOpenMobileDrawer,
  unreadNotificationsCount,
}) => {
  const {
    user,
    responderProfile,
    isAuthenticated,
    isAdmin,
    isVolunteer,
    isApprovedAssociation,
    isPendingAssociation,
    canAccessOperationsRoom,
    logout,
  } = useAuth();
  const { t } = useLanguage();
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const isExpertOrResponder = isApprovedAssociation;
  const isVolunteerAccount = isVolunteer || user?.role === 'volunteer';
  const isCitizenOnly =
    user?.role === 'citizen' && !isVolunteerAccount && !isApprovedAssociation && !isPendingAssociation && !isAdmin;

  const displayName =
    (isExpertOrResponder && responderProfile?.name) ||
    user?.fullName ||
    'الحساب';

  const avatarUrl =
    (isExpertOrResponder && responderProfile?.logoUrl) || user?.avatarUrl;

  const avatarInitial = displayName.trim().charAt(0) || 'ح';

  // Close dropdown on outside click or Escape
  useEffect(() => {
    if (!profileDropdownOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setProfileDropdownOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileDropdownOpen]);

  const handleDropdownNav = (view: string) => {
    setProfileDropdownOpen(false);
    onNavigate(view);
  };

  // =========================================================================
  // AUTHENTICATED HEADER — STRICTLY 3 ELEMENTS (Brand Right, Bell Center, Account Left)
  // =========================================================================
  if (isAuthenticated) {
    return (
      <header className="sticky top-0 z-40 h-16 shrink-0 bg-white border-b border-[#E5E1D8]">
        <div
          dir="ltr"
          className="h-full w-full px-3 sm:px-5 lg:px-6 grid grid-cols-[1fr_auto_1fr] items-center gap-2"
        >
          {/* LEFT — USER ACCOUNT & DROPDOWN NAVIGATION */}
          <div className="justify-self-start flex items-center" ref={dropdownRef}>
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileDropdownOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={profileDropdownOpen}
                aria-label="قائمة الحساب والتنقل"
                className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[#5B4D3F] hover:bg-[#F5F2ED] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A373] max-w-[180px] sm:max-w-[260px]"
              >
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#7A7167] shrink-0 transition-transform duration-150 ${
                    profileDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
                <span className="hidden sm:inline text-xs font-bold text-[#5B4D3F] truncate">
                  {displayName}
                </span>
                <div className="w-8 h-8 rounded-full bg-[#F5F2ED] border border-[#E5E1D8] overflow-hidden flex items-center justify-center font-bold text-xs text-[#5B4D3F] shrink-0">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span>{avatarInitial}</span>
                  )}
                </div>
              </button>

              {profileDropdownOpen && (
                <div
                  dir="rtl"
                  role="menu"
                  aria-label="خيارات الحساب"
                  className="absolute left-0 top-full mt-2 w-60 bg-white rounded-xl border border-[#E5E1D8] shadow-lg py-1.5 z-50 text-right"
                >
                  {/* Account summary */}
                  <div className="px-3.5 py-2.5 border-b border-[#F5F2ED]">
                    <p className="text-xs font-bold text-[#5B4D3F] truncate">{displayName}</p>
                    <p className="text-[11px] text-[#7A7167] truncate mt-0.5">
                      {isAdmin
                        ? 'إدارة المنصة'
                        : isVolunteerAccount
                          ? 'متطوع'
                          : isApprovedAssociation
                            ? 'جمعية معتمدة'
                            : isPendingAssociation
                              ? 'جمعية قيد المراجعة الإدارية'
                              : 'مواطن'}
                    </p>
                  </div>

                  {/* Primary Navigation Options (strictly role-authorized) */}
                  <div className="py-1">
                    {isAdmin && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleDropdownNav('admin_dashboard')}
                        className={`w-full text-right px-3.5 py-2 text-xs flex items-center gap-2.5 transition-colors ${
                          currentView === 'admin_dashboard'
                            ? 'bg-[#F7F3EC] text-[#5B4D3F] font-bold'
                            : 'text-[#2D2D2D] hover:bg-[#F5F2ED]'
                        }`}
                      >
                        <ShieldAlert className="w-4 h-4 text-[#5B4D3F] shrink-0" />
                        <span>لوحة الإدارة</span>
                      </button>
                    )}

                    {onOpenProfile && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileDropdownOpen(false);
                          onOpenProfile();
                        }}
                        className="w-full text-right px-3.5 py-2 text-xs text-[#2D2D2D] hover:bg-[#F5F2ED] flex items-center gap-2.5 transition-colors"
                      >
                        <User className="w-4 h-4 text-[#7A7167] shrink-0" />
                        <span>الملف الشخصي</span>
                      </button>
                    )}

                    {canAccessOperationsRoom && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleDropdownNav('operational_workspace')}
                        className={`w-full text-right px-3.5 py-2 text-xs flex items-center gap-2.5 transition-colors ${
                          currentView === 'operational_workspace'
                            ? 'bg-[#F7F3EC] text-[#5B4D3F] font-bold'
                            : 'text-[#2D2D2D] hover:bg-[#F5F2ED]'
                        }`}
                      >
                        <MapPin className="w-4 h-4 text-[#D4A373] shrink-0" />
                        <span>غرفة العمليات</span>
                      </button>
                    )}

                    {isVolunteerAccount && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleDropdownNav('volunteer_dashboard')}
                        className={`w-full text-right px-3.5 py-2 text-xs flex items-center gap-2.5 transition-colors ${
                          currentView === 'volunteer_dashboard'
                            ? 'bg-[#F7F3EC] text-[#5B4D3F] font-bold'
                            : 'text-[#2D2D2D] hover:bg-[#F5F2ED]'
                        }`}
                      >
                        <HeartHandshake className="w-4 h-4 text-[#5B4D3F] shrink-0" />
                        <span>مهامي التطوعية</span>
                      </button>
                    )}

                    {(isCitizenOnly || isVolunteerAccount) && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleDropdownNav('citizen_dashboard')}
                        className={`w-full text-right px-3.5 py-2 text-xs flex items-center gap-2.5 transition-colors ${
                          currentView === 'citizen_dashboard'
                            ? 'bg-[#F7F3EC] text-[#5B4D3F] font-bold'
                            : 'text-[#2D2D2D] hover:bg-[#F5F2ED]'
                        }`}
                      >
                        <FileText className="w-4 h-4 text-[#7A7167] shrink-0" />
                        <span>لوحتي (بلاغاتي والتبني)</span>
                      </button>
                    )}

                    {isApprovedAssociation && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleDropdownNav('surrender_inbox')}
                        className={`w-full text-right px-3.5 py-2 text-xs flex items-center gap-2.5 transition-colors ${
                          currentView === 'surrender_inbox'
                            ? 'bg-[#F7F3EC] text-[#5B4D3F] font-bold'
                            : 'text-[#2D2D2D] hover:bg-[#F5F2ED]'
                        }`}
                      >
                        <FileText className="w-4 h-4 text-[#7A7167] shrink-0" />
                        <span>طلبات التخلي الواردة</span>
                      </button>
                    )}

                    {isPendingAssociation && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleDropdownNav('responder_pending')}
                        className="w-full text-right px-3.5 py-2 text-xs text-amber-800 hover:bg-amber-50 flex items-center gap-2.5 transition-colors"
                      >
                        <FileText className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>حالة طلب الاعتماد</span>
                      </button>
                    )}

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleDropdownNav('adoptions')}
                      className={`w-full text-right px-3.5 py-2 text-xs flex items-center gap-2.5 transition-colors ${
                        currentView === 'adoptions'
                          ? 'bg-[#F7F3EC] text-[#5B4D3F] font-bold'
                          : 'text-[#2D2D2D] hover:bg-[#F5F2ED]'
                      }`}
                    >
                      <Heart className="w-4 h-4 text-[#7A7167] shrink-0" />
                      <span>فرص التبني</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleDropdownNav('my_adoptions')}
                      className={`w-full text-right px-3.5 py-2 text-xs flex items-center gap-2.5 transition-colors ${
                        currentView === 'my_adoptions'
                          ? 'bg-[#F7F3EC] text-[#5B4D3F] font-bold'
                          : 'text-[#2D2D2D] hover:bg-[#F5F2ED]'
                      }`}
                    >
                      <Home className="w-4 h-4 text-[#7A7167] shrink-0" />
                      <span>{isApprovedAssociation ? 'حيوانات المأوى' : t.navMyAdoptions}</span>
                    </button>

                    {onOpenAccountSettings && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileDropdownOpen(false);
                          onOpenAccountSettings();
                        }}
                        className="w-full text-right px-3.5 py-2 text-xs text-[#2D2D2D] hover:bg-[#F5F2ED] flex items-center gap-2.5 transition-colors"
                      >
                        <Settings className="w-4 h-4 text-[#7A7167] shrink-0" />
                        <span>إعدادات الحساب</span>
                      </button>
                    )}
                  </div>

                  <div className="border-t border-[#F5F2ED] my-1" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileDropdownOpen(false);
                      logout();
                    }}
                    className="w-full text-right px-3.5 py-2 text-xs text-red-700 hover:bg-red-50 flex items-center gap-2.5 font-semibold transition-colors"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span>تسجيل الخروج</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* CENTER — NOTIFICATIONS */}
          <div className="justify-self-center flex items-center">
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label={
                unreadNotificationsCount > 0
                  ? `الإشعارات (${unreadNotificationsCount} غير مقروءة)`
                  : 'الإشعارات'
              }
              title="الإشعارات"
              className="relative w-10 h-10 rounded-lg text-[#5B4D3F] hover:bg-[#F5F2ED] flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A373]"
            >
              <Bell className="w-5 h-5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold tabular-nums flex items-center justify-center leading-none">
                  {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                </span>
              )}
            </button>
          </div>

          {/* RIGHT — BRAND IDENTITY */}
          <button
            type="button"
            dir="rtl"
            onClick={() => onNavigate('home')}
            className="justify-self-end flex items-center gap-2.5 py-1 text-right rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A373] shrink-0"
          >
            <div className="w-9 h-9 bg-[#D4A373] rounded-lg flex items-center justify-center text-white font-bold text-base shrink-0">
              H
            </div>
            <div className="flex flex-col justify-center leading-tight">
              <span className="text-sm sm:text-base font-bold text-[#5B4D3F] whitespace-nowrap">
                حِمى
              </span>
              <span className="text-[10px] sm:text-[11px] text-[#7A7167] font-medium whitespace-nowrap hidden sm:block">
                المنصة الوطنية للتبليغ
              </span>
            </div>
          </button>
        </div>
      </header>
    );
  }

  // =========================================================================
  // PUBLIC (UNAUTHENTICATED) HEADER — NO LANGUAGE SWITCHER
  // =========================================================================
  return (
    <header className="sticky top-0 z-40 h-16 shrink-0 bg-white border-b border-[#E5E1D8]">
      <div className="h-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        {/* Brand Identity */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 py-1 text-right rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A373] shrink-0"
        >
          <div className="w-9 h-9 bg-[#D4A373] rounded-lg flex items-center justify-center text-white font-bold text-base shrink-0">
            H
          </div>
          <div className="flex flex-col justify-center leading-tight">
            <span className="text-sm sm:text-base font-bold text-[#5B4D3F] whitespace-nowrap">
              حِمى
            </span>
            <span className="text-[11px] text-[#7A7167] font-medium whitespace-nowrap hidden sm:block">
              المنصة الوطنية للتبليغ
            </span>
          </div>
        </button>

        {/* Desktop Public Links */}
        <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-[#7A7167]">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`transition-colors py-1 whitespace-nowrap ${
              currentView === 'home'
                ? 'text-[#5B4D3F] border-b-2 border-[#D4A373] font-bold'
                : 'hover:text-[#5B4D3F]'
            }`}
          >
            {t.navHome}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('adoptions')}
            className={`transition-colors py-1 whitespace-nowrap ${
              currentView === 'adoptions'
                ? 'text-[#5B4D3F] border-b-2 border-[#D4A373] font-bold'
                : 'hover:text-[#5B4D3F]'
            }`}
          >
            {t.navAdoptions}
          </button>

          {onOpenVolunteerRegister && (
            <button
              type="button"
              onClick={onOpenVolunteerRegister}
              className="transition-colors py-1 whitespace-nowrap hover:text-[#5B4D3F]"
            >
              انضم كمتطوع
            </button>
          )}
        </nav>

        {/* Desktop Public Actions */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('report_wizard')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition-colors whitespace-nowrap"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>{t.btnReportEmergency}</span>
          </button>

          <button
            type="button"
            onClick={onOpenAuth}
            className="px-3.5 py-2 rounded-lg bg-[#5B4D3F] hover:bg-[#473C31] text-white font-bold text-xs transition-colors whitespace-nowrap"
          >
            {t.navSignIn}
          </button>
        </div>

        {/* Mobile Public Actions */}
        <div className="flex md:hidden items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('report_wizard')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-xs transition-colors"
            aria-label="إسعاف طارئ"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>إسعاف</span>
          </button>

          <button
            type="button"
            onClick={onOpenMobileDrawer}
            className="p-2 rounded-lg text-[#5B4D3F] bg-[#F5F2ED] hover:bg-[#E5E1D8] border border-[#E5E1D8] transition-colors flex items-center justify-center min-w-[40px] min-h-[40px]"
            aria-label="فتح القائمة الرئيسية"
            title="القائمة الرئيسية"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </div>
    </header>
  );
};
