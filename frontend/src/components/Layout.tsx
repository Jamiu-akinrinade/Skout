import React from 'react';
import {
  Flame,
  Inbox,
  LayoutDashboard,
  Megaphone,
  Radio,
  Users,
} from 'lucide-react';
import type { DashboardStats } from '../types/skout';

export type NavTab = 'overview' | 'inbox' | 'campaigns' | 'prospects';

interface LayoutProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  stats: DashboardStats | null;
  backendOnline: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
  { id: 'prospects', label: 'Prospects', icon: Users },
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onTabChange,
  stats,
  backendOnline,
  children,
}) => {
  const unreadCount = stats?.unread_replies ?? 0;
  const sentToday = stats?.sent_today ?? 0;
  const dailyLimit = stats?.daily_pitch_limit ?? 50;

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col md:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-[#0d1320] border-r border-slate-800/80 z-30">
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Flame className="w-4 h-4" />
            </div>
            <div>
              <span className="font-bold tracking-tight text-white text-base block leading-none">
                Skout
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-400/90 mt-1 block">
                Outreach Engine
              </span>
            </div>
          </div>
          <span
            title={backendOnline ? 'Backend engine online' : 'Backend unreachable'}
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-mono border ${
              backendOnline
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
                : 'bg-rose-500/10 text-rose-300 border-rose-500/25'
            }`}
          >
            <Radio className={`w-3 h-3 ${backendOnline ? 'animate-pulse text-emerald-400' : 'text-rose-400'}`} />
            {backendOnline ? 'LIVE' : 'OFF'}
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => onTabChange(id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shadow-sm shadow-emerald-950/50'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
                  {label}
                </span>
                {id === 'inbox' && unreadCount > 0 && (
                  <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-semibold">
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Daily Quota Footer */}
        <div className="p-4 m-3 rounded-xl bg-[#090d16] border border-slate-800/90">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="text-slate-400 font-medium">Daily Send Cap</span>
            <span className="font-mono text-emerald-400 font-semibold">
              {sentToday}/{dailyLimit}
            </span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-400 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, (sentToday / Math.max(1, dailyLimit)) * 100)}%` }}
            />
          </div>
          <p className="font-mono text-[11px] text-slate-500 mt-2">
            Paced 45–90s • 2d follow-up
          </p>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 h-14 px-4 bg-[#0d1320]/95 backdrop-blur border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Flame className="w-4 h-4" />
          </div>
          <span className="font-bold tracking-tight text-white">Skout</span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-300">
            <span className="text-emerald-400 font-semibold">{sentToday}</span>/{dailyLimit}
          </span>
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              backendOnline ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]' : 'bg-rose-500'
            }`}
            title={backendOnline ? 'Online' : 'Offline'}
          />
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 md:pl-64 pb-24 md:pb-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7">{children}</div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0d1320]/95 backdrop-blur border-t border-slate-800/90 px-2 py-1.5 safe-area-bottom">
        <div className="grid grid-cols-4 gap-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => onTabChange(id)}
                className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-emerald-400 bg-emerald-500/10' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {id === 'inbox' && unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-slate-950 font-mono text-[10px] font-bold flex items-center justify-center">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </div>
                <span className="mt-1">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};