import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Bell,
  Clock,
  Headphones,
  LayoutGrid,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useCoriapay } from '../../context/CoriapayContext';
import type { AppRoute } from '../../types/coriapay';
import { BrandLogo } from './BrandLogo';

interface AppShellProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function AppShell({ title, subtitle, children }: AppShellProps) {
  const {
    route,
    navigate,
    profile,
    firebaseUser,
    unreadNotificationsCount,
    logout,
    t,
  } = useCoriapay();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');

  const navItems: Array<{ route: AppRoute; label: string; icon: React.ReactNode; badge?: number }> = [
    { route: 'dashboard', label: t('sidebar.dashboard'), icon: <LayoutGrid className="w-4 h-4" /> },
    { route: 'new-transfer', label: t('sidebar.newTransfer'), icon: <ArrowLeftRight className="w-4 h-4" /> },
    { route: 'transactions', label: t('sidebar.transactions'), icon: <ArrowLeftRight className="w-4 h-4 rotate-90" /> },
    { route: 'history', label: t('sidebar.history'), icon: <Clock className="w-4 h-4" /> },
    {
      route: 'notifications',
      label: t('sidebar.notifications'),
      icon: <Bell className="w-4 h-4" />,
      badge: unreadNotificationsCount > 0 ? unreadNotificationsCount : undefined,
    },
    { route: 'profile', label: t('sidebar.profile'), icon: <User className="w-4 h-4" /> },
    { route: 'kyc', label: t('sidebar.kyc'), icon: <ShieldCheck className="w-4 h-4" /> },
    { route: 'support', label: t('sidebar.support'), icon: <Headphones className="w-4 h-4" /> },
    { route: 'settings', label: t('sidebar.settings'), icon: <Settings className="w-4 h-4" /> },
  ];

  const displayName =
    [profile?.firstName, profile?.lastName].filter(Boolean).join(' ') ||
    firebaseUser?.displayName ||
    firebaseUser?.email?.split('@')[0] ||
    'Utilisateur';

  const initials = displayName
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleNav = (r: AppRoute) => {
    navigate(r);
    setMobileOpen(false);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchValue.trim()) {
      navigate('transactions');
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#123D2B] text-white w-64 shrink-0">
      <div className="p-4 border-b border-white/10">
        <BrandLogo variant="sidebar" onClick={() => handleNav('dashboard')} />
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const isActive =
            route === item.route ||
            (item.route === 'new-transfer' && (route === 'confirm-transfer' || route === 'payment'));
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => handleNav(item.route)}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#27AE60] text-white shadow-sm'
                  : 'text-[#CFE3D7] hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                {item.icon}
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-[#F28C28] text-white tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}

      </nav>

      <div className="p-3 border-t border-white/10 space-y-2.5">
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#FFB899] hover:bg-white/10 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>{t('sidebar.logout')}</span>
        </button>

        <div className="rounded-xl bg-[#0C2B1E] p-3 border border-white/10">
          <div className="text-xs font-semibold text-white">Besoin d’aide ?</div>
          <p className="text-[11px] text-[#B7D0C2] mt-0.5 leading-snug">
            Équipe disponible du lundi au samedi, 8h à 20h.
          </p>
          <button
            type="button"
            onClick={() => handleNav('support')}
            className="mt-2.5 w-full py-1.5 rounded-lg border border-white/25 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            Nous contacter
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F9F7] dark:bg-[#0B1611] text-[#202B25] dark:text-[#EDF4F0]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="relative z-10 h-full">{sidebarContent}</div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="flex-1 bg-black/50 backdrop-blur-[1px]"
            aria-label="Fermer le menu"
          />
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="fixed top-4 right-4 z-20 p-2 rounded-lg bg-white text-[#123D2B] shadow"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 bg-white/95 dark:bg-[#102019]/95 backdrop-blur border-b border-[#DCE5DF] dark:border-[#1E362B]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#DCE5DF] dark:border-[#1E362B] text-[#123D2B] dark:text-white cursor-pointer"
              aria-label="Ouvrir le menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display font-bold text-lg sm:text-xl text-[#123D2B] dark:text-white truncate">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs text-[#607368] dark:text-[#9CB3A6] truncate hidden sm:block">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <form onSubmit={handleSearchSubmit} className="hidden md:flex items-center relative">
              <Search className="w-4 h-4 text-[#607368] absolute left-3 pointer-events-none" />
              <input
                type="text"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder={t('common.search')}
                className="w-48 lg:w-60 pl-9 pr-3 py-1.5 rounded-xl bg-[#F4F7F5] dark:bg-[#162B22] border border-[#DCE5DF] dark:border-[#244134] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
              />
            </form>

            <button
              type="button"
              onClick={() => navigate('notifications')}
              className="relative p-2 rounded-xl border border-[#DCE5DF] dark:border-[#244134] bg-white dark:bg-[#162B22] text-[#123D2B] dark:text-white hover:bg-[#ECF6F0] dark:hover:bg-[#1E3A2D] transition-colors cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F28C28] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('profile')}
              className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-xl border border-[#DCE5DF] dark:border-[#244134] bg-white dark:bg-[#162B22] hover:bg-[#ECF6F0] dark:hover:bg-[#1E3A2D] transition-colors cursor-pointer"
            >
              <span className="w-8 h-8 rounded-lg bg-[#16834B] text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
                {initials}
              </span>
              <span className="hidden sm:flex flex-col items-start leading-tight text-left">
                <span className="text-xs font-semibold text-[#123D2B] dark:text-white max-w-[120px] truncate">
                  {displayName}
                </span>
                <span className="text-[10px] text-[#607368] dark:text-[#9CB3A6]">
                  {profile?.kycStatus === 'VERIFIE'
                    ? 'Compte vérifié'
                    : 'Compte utilisateur'}
                </span>
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
