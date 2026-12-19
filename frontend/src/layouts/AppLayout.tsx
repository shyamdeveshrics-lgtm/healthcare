import { useMemo, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  BedDouble,
  Bell,
  Building2,
  Calendar,
  ChevronRight,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Smartphone,
  Sparkles,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useCampus } from '@/contexts/CampusContext';
import { useHospitalData } from '@/hooks/useHospitalData';
import type { AppModule } from '@/lib/rbac';
import { cn, getInitials } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  section: string;
  module: AppModule;
  icon: ReactNode;
  badgeCount?: number;
}

const ROUTE_META: Record<string, { section: string; label: string }> = {
  '/': { section: 'Overview', label: 'Operations Dashboard' },
  '/beds': { section: 'Hospital Operations', label: 'Bed Management' },
  '/cleaning': { section: 'Hospital Operations', label: 'Cleaning & Turnaround' },
  '/housekeeping': { section: 'Hospital Operations', label: 'Housekeeping Mobile' },
  '/resources': { section: 'Hospital Operations', label: 'Resource Management' },
  '/staff': { section: 'Administration', label: 'Staff Management' },
  '/settings': { section: 'Administration', label: 'Settings' },
};

export function AppLayout() {
  const { userProfile, roleLabel, canAccessModule, logout } = useAuth();
  const {
    campusOptions,
    selectedCampus,
    setSelectedCampus,
    formattedClinicalClock,
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
  } = useCampus();
  const { cleaningRequests } = useHospitalData();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const activeCleaningCount = useMemo(
    () =>
      cleaningRequests.filter(
        (r) =>
          r.status === 'Pending' ||
          r.status === 'Awaiting Verification' ||
          r.status === 'In Progress'
      ).length,
    [cleaningRequests]
  );

  const navItems: NavItem[] = useMemo(
    () => [
      {
        to: '/',
        label: 'Dashboard',
        section: 'Overview',
        module: 'dashboard',
        icon: <LayoutDashboard className="w-5 h-5 shrink-0" aria-hidden="true" />,
      },
      {
        to: '/beds',
        label: 'Bed Management',
        section: 'Hospital Operations',
        module: 'beds',
        icon: <BedDouble className="w-5 h-5 shrink-0" aria-hidden="true" />,
      },
      {
        to: '/cleaning',
        label: 'Cleaning & Turnaround',
        section: 'Hospital Operations',
        module: 'cleaning',
        icon: <Sparkles className="w-5 h-5 shrink-0" aria-hidden="true" />,
        badgeCount: activeCleaningCount,
      },
      {
        to: '/housekeeping',
        label: 'Housekeeping Mobile',
        section: 'Hospital Operations',
        module: 'housekeeping',
        icon: <Smartphone className="w-5 h-5 shrink-0" aria-hidden="true" />,
      },
      {
        to: '/resources',
        label: 'Resource Management',
        section: 'Hospital Operations',
        module: 'resources',
        icon: <Stethoscope className="w-5 h-5 shrink-0" aria-hidden="true" />,
      },
      {
        to: '/staff',
        label: 'Staff Management',
        section: 'Administration',
        module: 'staff',
        icon: <Users className="w-5 h-5 shrink-0" aria-hidden="true" />,
      },
      {
        to: '/settings',
        label: 'Settings',
        section: 'Administration',
        module: 'settings',
        icon: <Settings className="w-5 h-5 shrink-0" aria-hidden="true" />,
      },
    ],
    [activeCleaningCount]
  );

  const visibleNavItems = useMemo(
    () => navItems.filter((item) => canAccessModule(item.module)),
    [navItems, canAccessModule]
  );

  const sections = useMemo(() => {
    const grouped = new Map<string, NavItem[]>();
    for (const item of visibleNavItems) {
      const list = grouped.get(item.section) ?? [];
      list.push(item);
      grouped.set(item.section, list);
    }
    return Array.from(grouped.entries());
  }, [visibleNavItems]);

  const currentRouteMeta = ROUTE_META[location.pathname] ?? {
    section: 'SmartCare OS',
    label: 'Workspace',
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-surface text-on-surface">
      {/* Persistent Left Sidebar */}
      <aside
        id="sidebar"
        className={cn(
          'shrink-0 bg-surface-container-lowest border-b lg:border-b-0 lg:border-r border-outline-variant flex flex-col justify-between transition-[width] duration-state-change',
          collapsed ? 'lg:w-[72px]' : 'lg:w-60',
          'w-full'
        )}
      >
        <div>
          {/* Brand Header */}
          <div className="h-16 px-gutter-md border-b border-outline-variant flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" aria-hidden="true" />
              </div>
              {!collapsed && (
                <div className="truncate">
                  <span className="font-title text-title-md text-on-surface block leading-none">
                    SmartCare OS
                  </span>
                  <span className="font-label text-label-sm text-outline">
                    Hospital Ops
                  </span>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded border border-outline-variant text-on-surface-variant hover:bg-surface-container-low cursor-pointer shrink-0"
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded border border-outline-variant text-on-surface-variant hover:bg-surface-container-low cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Primary Navigation */}
          <nav
            aria-label="Primary Navigation"
            className={cn(
              'p-gutter-sm flex-col gap-gutter-md',
              mobileMenuOpen ? 'flex' : 'hidden lg:flex'
            )}
          >
            {sections.map(([sectionTitle, items]) => (
              <div key={sectionTitle}>
                {!collapsed && (
                  <p className="px-gutter-sm mb-gutter-xs font-label text-label-sm text-outline uppercase">
                    {sectionTitle}
                  </p>
                )}
                <ul className="flex flex-col gap-gutter-xs">
                  {items.map((item) => (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.to === '/'}
                        onClick={() => setMobileMenuOpen(false)}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-sm rounded transition-colors duration-state-change',
                            isActive
                              ? 'bg-primary-container text-on-primary-container font-label text-label-lg'
                              : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface font-body text-body-md',
                            collapsed && 'lg:justify-center'
                          )
                        }
                      >
                        <span className="flex items-center gap-gutter-sm min-w-0">
                          {item.icon}
                          {!collapsed && <span className="truncate">{item.label}</span>}
                        </span>
                        {!collapsed &&
                          typeof item.badgeCount === 'number' &&
                          item.badgeCount > 0 && (
                            <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm tabular-nums">
                              {item.badgeCount}
                            </span>
                          )}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        {/* Sidebar Footer User Profile */}
        <div
          className={cn(
            'p-gutter-md border-t border-outline-variant hidden lg:flex items-center gap-gutter-sm',
            collapsed ? 'justify-center' : 'justify-between'
          )}
        >
          <div className="flex items-center gap-gutter-sm min-w-0">
            <div className="w-8 h-8 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-label text-label-md shrink-0">
              {getInitials(userProfile?.displayName)}
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="font-label text-label-md text-on-surface truncate">
                  {userProfile?.displayName || 'Hospital User'}
                </p>
                <p className="font-body text-body-sm text-outline truncate">
                  {roleLabel}
                </p>
              </div>
            )}
          </div>
          {!collapsed && (
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              title="Sign out"
              className="w-8 h-8 inline-flex items-center justify-center rounded border border-outline-variant text-on-surface-variant hover:bg-surface-container-low hover:text-error cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Utility Bar */}
        <header className="h-16 bg-surface-container-lowest border-b border-outline-variant px-gutter-lg flex items-center justify-between gap-gutter-md sticky top-0 z-20">
          <nav aria-label="Breadcrumb" className="flex items-center gap-gutter-xs text-body-sm min-w-0">
            <span className="font-body text-outline truncate hidden sm:inline">
              {currentRouteMeta.section}
            </span>
            <ChevronRight
              className="w-4 h-4 text-outline shrink-0 hidden sm:inline"
              aria-hidden="true"
            />
            <span className="font-label text-label-md text-on-surface truncate">
              {currentRouteMeta.label}
            </span>
          </nav>

          <div className="flex items-center gap-gutter-sm sm:gap-gutter-md shrink-0">
            <span className="hidden md:inline-flex items-center gap-gutter-xs font-mono text-mono-sm text-on-surface-variant tabular-nums">
              <Calendar className="w-4 h-4 text-outline" aria-hidden="true" />
              {formattedClinicalClock}
            </span>

            <label htmlFor="hospital-select" className="sr-only">
              Select hospital campus
            </label>
            <select
              id="hospital-select"
              value={selectedCampus}
              onChange={(e) => setSelectedCampus(e.target.value)}
              className="py-1.5 pl-3 pr-8 text-body-sm font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface focus:border-primary focus:ring-1 focus:ring-primary max-w-[200px] sm:max-w-none"
            >
              {campusOptions.map((campus) => (
                <option key={campus} value={campus}>
                  {campus}
                </option>
              ))}
            </select>

            {/* Notifications Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileMenuOpen(false);
                }}
                aria-label={`Notifications: ${unreadCount} active alerts`}
                className="relative inline-flex items-center justify-center w-9 h-9 rounded border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low cursor-pointer"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1.5 -right-1.5 inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-error text-on-error font-label text-label-sm tabular-nums"
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-surface-container-lowest border border-outline-variant rounded-md shadow-xl z-40 overflow-hidden">
                  <div className="px-gutter-md py-gutter-sm border-b border-outline-variant flex items-center justify-between">
                    <span className="font-label text-label-md text-on-surface">
                      Clinical Notifications ({unreadCount} unread)
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllAsRead()}
                        className="font-label text-label-sm text-primary hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-outline-variant">
                    {notifications.length === 0 ? (
                      <div className="p-gutter-md text-center font-body text-body-sm text-outline">
                        No active clinical alerts.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            void markAsRead(n.id);
                            setNotifOpen(false);
                            if (n.linkPath) navigate(n.linkPath);
                          }}
                          className="w-full text-left px-gutter-md py-gutter-sm hover:bg-surface-container-low transition-colors cursor-pointer flex items-start gap-gutter-sm"
                        >
                          <ClipboardCheck
                            className={cn(
                              'w-4 h-4 mt-0.5 shrink-0',
                              n.severity === 'error'
                                ? 'text-error'
                                : n.severity === 'warning'
                                ? 'text-warning'
                                : 'text-primary'
                            )}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="font-label text-label-md text-on-surface">
                              {n.title}
                            </p>
                            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                              {n.message}
                            </p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile + Sign Out */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((o) => !o);
                  setNotifOpen(false);
                }}
                aria-label="User account menu"
                className="inline-flex items-center gap-gutter-xs px-2 py-1 rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-label text-label-sm">
                  {getInitials(userProfile?.displayName)}
                </span>
                <span className="hidden xl:inline font-label text-label-md text-on-surface max-w-[140px] truncate">
                  {userProfile?.displayName || 'Account'}
                </span>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-surface-container-lowest border border-outline-variant rounded-md shadow-xl z-40 p-gutter-md">
                  <div className="flex items-center gap-gutter-sm pb-gutter-sm border-b border-outline-variant">
                    <BadgeCheck className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="font-label text-label-md text-on-surface truncate">
                        {userProfile?.displayName}
                      </p>
                      <p className="font-body text-body-sm text-outline truncate">
                        {userProfile?.email}
                      </p>
                      <p className="font-label text-label-sm text-primary mt-0.5">
                        {roleLabel}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-gutter-sm w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-sm py-gutter-sm rounded border border-outline-variant text-error hover:bg-error-container/40 font-label text-label-md cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-gutter-lg max-w-[1440px] w-full mx-auto flex flex-col gap-section">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
