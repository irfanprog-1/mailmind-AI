import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Bot,
  CheckSquare,
  Command,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import type { NotificationItem } from '../types';
import { BrandLogo } from './BrandLogo';
import CommandPalette from './CommandPalette';

const NAV_ITEMS = [
  { to: '/', label: 'Briefing', icon: LayoutDashboard },
  { to: '/inbox', label: 'Smart Inbox', icon: Inbox },
  { to: '/assistant', label: 'AI Assistant', icon: Bot },
  { to: '/tasks', label: 'Tasks & Deadlines', icon: CheckSquare },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Layout() {
  const { user, gmailStatus, logout } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    api
      .getNotifications()
      .then(setNotifications)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/inbox?q=${encodeURIComponent(searchTerm.trim())}`);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#F5F4F0] border-r border-stone-200/80">
      <div className="h-16 flex items-center justify-between px-4 border-b border-stone-200/70">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <BrandLogo size={34} />
          {!collapsed && (
            <div className="truncate flex items-baseline gap-1.5">
              <span className="font-display font-bold text-[17px] tracking-tight text-stone-900">
                MailMind
              </span>
              <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-stone-200/70 text-stone-600">
                v1.0
              </span>
            </div>
          )}
        </div>
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:flex p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 transition"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-stone-500 hover:text-stone-800"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} onClick={() => setMobileOpen(false)}>
            {({ isActive }) => (
              <div
                className={`relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-colors ${
                  isActive
                    ? 'text-stone-950 font-semibold'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/45'
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="sidebar-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 bg-white rounded-xl border border-stone-200/90 shadow-sm"
                  />
                )}
                <Icon className={`relative z-10 w-[18px] h-[18px] shrink-0 ${isActive ? 'text-[#1E3A8A]' : ''}`} />
                {!collapsed && <span className="relative z-10 truncate">{label}</span>}
              </div>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="p-3 border-t border-stone-200/70 space-y-2">
        {!collapsed && (
          <button
            onClick={() => setCmdOpen(true)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/80 hover:bg-white border border-stone-200/80 text-xs text-stone-600 transition shadow-2xs"
          >
            <span className="flex items-center gap-2 font-medium">
              <Command className="w-3.5 h-3.5 text-stone-400" />
              Quick Command
            </span>
            <span className="kbd-chip">Ctrl K</span>
          </button>
        )}

        {!collapsed && (
          <div className="p-3 rounded-xl bg-white border border-stone-200/80">
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  gmailStatus?.connected ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <p className="text-xs font-semibold text-stone-800">
                {gmailStatus?.connected ? 'Live Gmail Sync' : 'Demo Workspace'}
              </p>
            </div>
            <p className="text-[11px] text-stone-500 mt-1 truncate">
              {gmailStatus?.connected
                ? gmailStatus.email
                : 'Connect Gmail in Settings for live mail'}
            </p>
          </div>
        )}

        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-medium text-stone-600 hover:bg-rose-50 hover:text-rose-700 transition"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {!collapsed && <span>Sign out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAF9F6]">
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />

      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[74px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-stone-950/35 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="relative w-64 h-full z-10"
            >
              {sidebarContent}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-[#FAF9F6]/85 backdrop-blur-md border-b border-stone-200/80 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl text-stone-600 hover:bg-stone-200/60"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <form onSubmit={handleSearch} className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search senders, subjects, or ask later..."
                className="w-full pl-10 pr-16 py-2 text-sm bg-white border border-stone-200/90 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600/50 transition shadow-2xs"
              />
              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                className="hidden sm:inline-flex items-center gap-1 absolute right-2.5 top-1/2 -translate-y-1/2 kbd-chip hover:bg-stone-200 transition"
                title="Open Command Palette"
              >
                ⌘K
              </button>
            </form>
          </div>

          <div className="flex items-center gap-3">
            {/* Gmail Status */}
            <button
              onClick={() => navigate('/settings')}
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition active:scale-[0.98] ${
                gmailStatus?.connected
                  ? 'bg-emerald-50/80 text-emerald-800 border-emerald-200 hover:bg-emerald-100/80'
                  : 'bg-amber-50/80 text-amber-800 border-amber-200 hover:bg-amber-100/80'
              }`}
            >
              {gmailStatus?.connected ? (
                <>
                  <Wifi className="w-3.5 h-3.5" />
                  <span>Gmail Connected</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>{user?.is_demo_user ? 'Demo Mode' : 'Connect Gmail'}</span>
                </>
              )}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="relative p-2 rounded-xl text-stone-600 hover:bg-stone-200/60 transition active:scale-95"
                aria-label="Notifications"
              >
                <Bell className="w-[18px] h-[18px]" />
                {notifications.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-[#FAF9F6]" />
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.97 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-stone-200 shadow-elevated p-3 z-50"
                  >
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-stone-100">
                      <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                        Priority Alerts & Deadlines
                      </span>
                      <button
                        onClick={() => setNotifOpen(false)}
                        className="text-xs text-stone-400 hover:text-stone-700"
                      >
                        Close
                      </button>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="text-xs text-stone-500 py-5 text-center">
                        All caught up — no urgent alerts.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-72 overflow-y-auto">
                        {notifications.map((n) => (
                          <button
                            key={n.id}
                            onClick={() => {
                              setNotifOpen(false);
                              if (n.email_id) navigate(`/inbox?email=${n.email_id}`);
                            }}
                            className="w-full text-left p-2.5 rounded-xl hover:bg-stone-50 border border-stone-100 transition"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  n.level === 'high' ? 'bg-rose-500' : 'bg-amber-500'
                                }`}
                              />
                              <p className="text-xs font-semibold text-stone-900 truncate">
                                {n.title}
                              </p>
                            </div>
                            <p className="text-[11px] text-stone-500 mt-1 line-clamp-2">
                              {n.message}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* User Profile */}
            <div className="flex items-center gap-2.5 pl-2 border-l border-stone-200">
              {user?.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={user.full_name}
                  className="w-8 h-8 rounded-full object-cover border border-stone-200"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-stone-900 text-white flex items-center justify-center text-xs font-bold">
                  {(user?.full_name || user?.email || 'U')[0].toUpperCase()}
                </div>
              )}
              <div className="hidden md:block leading-tight">
                <p className="text-xs font-semibold text-stone-900 truncate max-w-[140px]">
                  {user?.full_name || 'User'}
                </p>
                <p className="text-[11px] text-stone-500 truncate max-w-[140px]">{user?.email}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
