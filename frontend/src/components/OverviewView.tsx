import React from 'react';
import {
  ArrowUpRight,
  Clock,
  Inbox,
  Megaphone,
  MessageSquareCheck,
  Plus,
  RefreshCw,
  Send,
  Users,
} from 'lucide-react';
import type { Campaign, DashboardStats, InboundReply } from '../types/skout';
import type { NavTab } from './Layout';

interface OverviewViewProps {
  stats: DashboardStats | null;
  campaigns: Campaign[];
  replies: InboundReply[];
  loading: boolean;
  onRefresh: () => void;
  onNavigate: (tab: NavTab, selectProspectId?: number) => void;
}

const INTENT_STYLES: Record<string, string> = {
  INTERESTED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  QUESTION: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  NOT_INTERESTED: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  AUTO_REPLY: 'bg-slate-700/50 text-slate-300 border-slate-600/50',
};

export const OverviewView: React.FC<OverviewViewProps> = ({
  stats,
  campaigns,
  replies,
  loading,
  onRefresh,
  onNavigate,
}) => {
  const sentToday = stats?.sent_today ?? 0;
  const dailyLimit = stats?.daily_pitch_limit ?? 50;
  const quotaPct = Math.min(100, Math.round((sentToday / Math.max(1, dailyLimit)) * 100));
  const activeCampaigns = campaigns.filter((c) => c.is_active === 1);
  const recentHighIntent = replies
    .filter((r) => r.intent_label === 'INTERESTED' || r.intent_label === 'QUESTION')
    .slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            Outreach Command
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Autonomous Gemini pitching, paced Gmail delivery, and live reply triage.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={onRefresh}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-400' : ''}`} />
            Sync
          </button>
          <button
            onClick={() => onNavigate('prospects')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Prospects
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-[#0d1320] border border-slate-800/80">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Queued Prospects</span>
            <Clock className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-2xl sm:text-3xl font-bold text-white">
              {stats?.queued ?? 0}
            </span>
            <button
              onClick={() => onNavigate('prospects')}
              className="text-xs text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-0.5 cursor-pointer"
            >
              Queue <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-[#0d1320] border border-slate-800/80">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Awaiting Reply</span>
            <Send className="w-4 h-4 text-sky-400" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-2xl sm:text-3xl font-bold text-white">
              {stats?.awaiting_reply ?? 0}
            </span>
            <span className="font-mono text-xs text-slate-500">sent + f/u</span>
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-[#0d1320] border border-slate-800/80">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Replied / Engaged</span>
            <MessageSquareCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-2xl sm:text-3xl font-bold text-emerald-400">
              {stats?.replied ?? 0}
            </span>
            <span className="font-mono text-xs text-slate-400">
              {stats?.unread_replies ?? 0} unread
            </span>
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-[#0d1320] border border-slate-800/80">
          <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
            <span>Active Campaigns</span>
            <Megaphone className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-mono text-2xl sm:text-3xl font-bold text-white">
              {activeCampaigns.length}
              <span className="text-sm font-normal text-slate-500">/{stats?.campaigns ?? 0}</span>
            </span>
            <button
              onClick={() => onNavigate('campaigns')}
              className="text-xs text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-0.5 cursor-pointer"
            >
              Manage <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Daily Quota Meter */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0d1320] border border-slate-800/80">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div>
            <h2 className="text-sm font-semibold text-white">Today&apos;s Outbound Quota</h2>
            <p className="text-xs text-slate-400">
              Capped at {dailyLimit} outbound messages/day to protect sender reputation.
            </p>
          </div>
          <div className="font-mono text-sm font-semibold text-emerald-400">
            {sentToday} / {dailyLimit} ({quotaPct}%)
          </div>
        </div>
        <div className="w-full h-2.5 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-500"
            style={{ width: `${quotaPct}%` }}
          />
        </div>
      </div>

      {/* Two-Column Lower Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* High-Intent Replies */}
        <div className="p-5 rounded-2xl bg-[#0d1320] border border-slate-800/80 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Inbox className="w-4 h-4 text-emerald-400" />
              <h2 className="text-base font-semibold text-white">High-Intent Replies</h2>
            </div>
            <button
              onClick={() => onNavigate('inbox')}
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
            >
              Open Inbox <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentHighIntent.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <p className="text-sm text-slate-400">No INTERESTED or QUESTION replies yet.</p>
              <p className="text-xs text-slate-500 mt-1">
                Replies classified with high intent also trigger Telegram alerts.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentHighIntent.map((reply) => (
                <button
                  key={reply.id}
                  onClick={() => onNavigate('inbox', reply.prospect_id)}
                  className="w-full text-left p-3.5 rounded-xl bg-[#090d16] hover:bg-slate-900/90 border border-slate-800/90 hover:border-emerald-500/30 transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-sm font-semibold text-white truncate block">
                        {reply.full_name || reply.prospect_email}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 truncate block">
                        {reply.campaign_name} • {reply.prospect_email}
                      </span>
                    </div>
                    {reply.intent_label && (
                      <span
                        className={`shrink-0 font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          INTENT_STYLES[reply.intent_label] || INTENT_STYLES.QUESTION
                        }`}
                      >
                        {reply.intent_label}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 line-clamp-2 mt-2">{reply.body}</p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Active Campaigns */}
        <div className="p-5 rounded-2xl bg-[#0d1320] border border-slate-800/80 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-400" />
              <h2 className="text-base font-semibold text-white">Campaigns</h2>
            </div>
            <button
              onClick={() => onNavigate('campaigns')}
              className="text-xs font-medium text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
            >
              All Campaigns <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {campaigns.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <p className="text-sm text-slate-400">No campaigns created yet.</p>
              <button
                onClick={() => onNavigate('campaigns')}
                className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Create Campaign
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {campaigns.slice(0, 4).map((camp) => (
                <div
                  key={camp.id}
                  className="p-3.5 rounded-xl bg-[#090d16] border border-slate-800/90 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white truncate">{camp.name}</span>
                      <span
                        className={`font-mono text-[10px] px-2 py-0.5 rounded-full border ${
                          camp.is_active === 1
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400 border-slate-700'
                        }`}
                      >
                        {camp.is_active === 1 ? 'ACTIVE' : 'PAUSED'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 line-clamp-1 mt-1">
                      {camp.value_proposition}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-slate-400 bg-slate-900 px-2 py-1 rounded-lg border border-slate-800">
                    {camp.follow_up_days}d f/u
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};