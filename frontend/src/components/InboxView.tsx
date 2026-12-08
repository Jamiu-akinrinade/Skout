import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  CheckCheck,
  Mail,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import { api } from '../lib/api';
import type { InboundReply, IntentLabel, ProspectThread } from '../types/skout';

interface InboxViewProps {
  replies: InboundReply[];
  initialProspectId?: number | null;
  onReplySent: () => void;
}

type IntentFilter = 'ALL' | IntentLabel;

const INTENT_FILTERS: IntentFilter[] = [
  'ALL',
  'INTERESTED',
  'QUESTION',
  'NOT_INTERESTED',
  'AUTO_REPLY',
];

const INTENT_BADGE: Record<string, string> = {
  INTERESTED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  QUESTION: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  NOT_INTERESTED: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  AUTO_REPLY: 'bg-slate-800 text-slate-300 border-slate-700',
};

export const InboxView: React.FC<InboxViewProps> = ({
  replies,
  initialProspectId,
  onReplySent,
}) => {
  const [filter, setFilter] = useState<IntentFilter>('ALL');
  const [selectedProspectId, setSelectedProspectId] = useState<number | null>(
    initialProspectId ?? null
  );
  const [thread, setThread] = useState<ProspectThread | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sentNotice, setSentNotice] = useState<string | null>(null);

  useEffect(() => {
    if (initialProspectId) {
      setSelectedProspectId(initialProspectId);
    }
  }, [initialProspectId]);

  const filteredReplies = replies.filter((r) =>
    filter === 'ALL' ? true : r.intent_label === filter
  );

  // Auto-select first matching reply on desktop if none selected
  useEffect(() => {
    if (!selectedProspectId && filteredReplies.length > 0 && window.innerWidth >= 768) {
      setSelectedProspectId(filteredReplies[0].prospect_id);
    }
  }, [filteredReplies, selectedProspectId]);

  useEffect(() => {
    if (!selectedProspectId) {
      setThread(null);
      return;
    }
    let cancelled = false;
    setLoadingThread(true);
    setErrorMsg(null);
    setSentNotice(null);

    api
      .getThread(selectedProspectId)
      .then((data) => {
        if (cancelled) return;
        setThread(data);
        const latestInboundWithSuggestion = [...data.messages]
          .reverse()
          .find((m) => m.direction === 'inbound' && m.suggested_reply);
        setDraft(latestInboundWithSuggestion?.suggested_reply || '');
        onReplySent(); // refresh unread badge count after backend marks thread read
      })
      .catch((err: Error) => {
        if (!cancelled) setErrorMsg(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingThread(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedProspectId]);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProspectId || !draft.trim()) return;

    setSending(true);
    setErrorMsg(null);
    setSentNotice(null);
    try {
      await api.sendManualReply(selectedProspectId, draft.trim());
      setDraft('');
      setSentNotice('Reply sent via Gmail thread.');
      const updated = await api.getThread(selectedProspectId);
      setThread(updated);
      onReplySent();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send reply');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">Reply Inbox</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            AI-classified threads with one-tap suggested responses.
          </p>
        </div>

        {/* Intent Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {INTENT_FILTERS.map((item) => {
            const active = filter === item;
            return (
              <button
                key={item}
                onClick={() => setFilter(item)}
                className={`shrink-0 font-mono text-xs px-3 py-1.5 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 font-semibold'
                    : 'bg-[#0d1320] text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>
      </div>

      {/* Master-Detail Split */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 min-h-[540px]">
        {/* Reply List (hidden on mobile when a thread is open) */}
        <div
          className={`md:col-span-5 bg-[#0d1320] border border-slate-800/80 rounded-2xl p-3 space-y-2 overflow-y-auto max-h-[72vh] ${
            selectedProspectId ? 'hidden md:block' : 'block'
          }`}
        >
          {filteredReplies.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center px-4">
              <Mail className="w-7 h-7 text-slate-600 mb-2" />
              <p className="text-sm text-slate-400">No replies match &ldquo;{filter}&rdquo;.</p>
            </div>
          ) : (
            filteredReplies.map((item) => {
              const selected = item.prospect_id === selectedProspectId;
              const isUnread = item.is_read === 0;
              return (
                <button
                  key={item.id}
                  onClick={() => setSelectedProspectId(item.prospect_id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    selected
                      ? 'bg-emerald-500/10 border-emerald-500/40'
                      : 'bg-[#090d16] border-slate-800/80 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex items-center gap-2">
                      {isUnread && (
                        <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                      )}
                      <span className="text-sm font-semibold text-white truncate">
                        {item.full_name || item.prospect_email}
                      </span>
                    </div>
                    {item.intent_label && (
                      <span
                        className={`shrink-0 font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          INTENT_BADGE[item.intent_label] || INTENT_BADGE.AUTO_REPLY
                        }`}
                      >
                        {item.intent_label}
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-slate-400 truncate mt-1">
                    {item.campaign_name} • {item.prospect_email}
                  </p>
                  <p className="text-xs text-slate-300 line-clamp-2 mt-2">{item.body}</p>
                </button>
              );
            })
          )}
        </div>

        {/* Thread & Composer Panel */}
        <div
          className={`md:col-span-7 bg-[#0d1320] border border-slate-800/80 rounded-2xl flex flex-col overflow-hidden max-h-[72vh] ${
            selectedProspectId ? 'flex' : 'hidden md:flex'
          }`}
        >
          {!selectedProspectId ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500 p-8 text-center">
              <CheckCheck className="w-8 h-8 mb-2 text-slate-600" />
              <p className="text-sm">Select a reply on the left to view the full conversation.</p>
            </div>
          ) : loadingThread ? (
            <div className="flex-1 flex items-center justify-center p-8 text-sm text-slate-400 font-mono">
              Loading thread...
            </div>
          ) : !thread ? (
            <div className="flex-1 flex items-center justify-center p-8 text-sm text-rose-400">
              {errorMsg || 'Unable to load thread.'}
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-4 py-3.5 border-b border-slate-800/80 bg-[#090d16]/70 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    onClick={() => setSelectedProspectId(null)}
                    className="md:hidden p-1.5 rounded-lg bg-slate-900 text-slate-300 hover:text-white cursor-pointer"
                    aria-label="Back to list"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-semibold text-white truncate">
                      {thread.prospect.full_name || thread.prospect.email}
                    </h2>
                    <p className="font-mono text-[11px] text-slate-400 truncate">
                      {thread.prospect.email}
                      {thread.prospect.company_or_brand
                        ? ` • ${thread.prospect.company_or_brand}`
                        : ''}
                    </p>
                  </div>
                </div>

                <span className="shrink-0 font-mono text-[11px] px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-emerald-300">
                  {thread.prospect.status}
                </span>
              </div>

              {/* Chronological Messages */}
              <div className="flex-1 p-4 space-y-3 overflow-y-auto">
                {thread.messages.map((msg) => {
                  const outbound = msg.direction === 'outbound';
                  return (
                    <div
                      key={msg.id}
                      className={`p-3.5 rounded-xl border text-sm ${
                        outbound
                          ? 'bg-emerald-500/10 border-emerald-500/25 ml-4 sm:ml-10'
                          : 'bg-[#090d16] border-slate-800 mr-4 sm:mr-10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-slate-300">
                          {outbound ? (
                            <>
                              <Bot className="w-3.5 h-3.5 text-emerald-400" />
                              {msg.stage === 'manual_reply' ? 'You (Manual)' : `Skout (${msg.stage})`}
                            </>
                          ) : (
                            <>
                              <User className="w-3.5 h-3.5 text-sky-400" />
                              Prospect
                            </>
                          )}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {new Date(msg.created_at).toLocaleString()}
                        </span>
                      </div>

                      {msg.subject && (
                        <p className="font-mono text-xs text-slate-400 mb-1.5">
                          Subject: {msg.subject}
                        </p>
                      )}
                      <p className="whitespace-pre-wrap text-slate-100 leading-relaxed text-[13px]">
                        {msg.body}
                      </p>

                      {!outbound && msg.suggested_reply && (
                        <div className="mt-3 pt-2.5 border-t border-slate-800/90 flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-emerald-400 inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3" /> AI draft available
                          </span>
                          <button
                            type="button"
                            onClick={() => setDraft(msg.suggested_reply || '')}
                            className="font-mono text-[11px] px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition-colors cursor-pointer"
                          >
                            Use AI Draft
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Manual Reply Composer */}
              <form
                onSubmit={handleSendReply}
                className="p-3.5 border-t border-slate-800/80 bg-[#090d16]/80 space-y-2.5"
              >
                {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}
                {sentNotice && <p className="text-xs text-emerald-400">{sentNotice}</p>}
                <textarea
                  rows={3}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a reply to send inside this Gmail thread..."
                  className="w-full rounded-xl bg-[#0d1320] border border-slate-800 focus:border-emerald-500/60 focus:outline-none p-3 text-sm text-white placeholder:text-slate-500 resize-none"
                />
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-slate-500">
                    Sends directly via Gmail API
                  </span>
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {sending ? 'Sending...' : 'Send Reply'}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};