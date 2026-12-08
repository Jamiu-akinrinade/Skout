import React, { useState } from 'react';
import {
  Check,
  Edit3,
  ExternalLink,
  Pause,
  Play,
  Plus,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { Campaign, CampaignPayload } from '../types/skout';

interface CampaignsViewProps {
  campaigns: Campaign[];
  onChanged: (toast?: string) => void;
}

const EMPTY_FORM: CampaignPayload = {
  name: '',
  project_summary: '',
  value_proposition: '',
  demo_link: '',
  follow_up_days: 2,
};

export const CampaignsView: React.FC<CampaignsViewProps> = ({ campaigns, onChanged }) => {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<CampaignPayload>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setErrorMsg(null);
    setFormOpen(true);
  };

  const openEdit = (camp: Campaign) => {
    setEditingId(camp.id);
    setForm({
      name: camp.name,
      project_summary: camp.project_summary,
      value_proposition: camp.value_proposition,
      demo_link: camp.demo_link || '',
      follow_up_days: camp.follow_up_days,
    });
    setErrorMsg(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.project_summary.trim() || !form.value_proposition.trim()) {
      setErrorMsg('Name, project summary, and value proposition are required.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const payload: CampaignPayload = {
        name: form.name.trim(),
        project_summary: form.project_summary.trim(),
        value_proposition: form.value_proposition.trim(),
        demo_link: form.demo_link?.trim() ? form.demo_link.trim() : null,
        follow_up_days: Number(form.follow_up_days) || 2,
      };

      if (editingId !== null) {
        await api.updateCampaign(editingId, payload);
        onChanged('Campaign updated.');
      } else {
        await api.createCampaign(payload);
        onChanged('Campaign created.');
      }
      setFormOpen(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save campaign');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (camp: Campaign) => {
    const nextActive = camp.is_active === 1 ? 0 : 1;
    try {
      await api.updateCampaign(camp.id, { is_active: nextActive });
      onChanged(nextActive === 1 ? `"${camp.name}" resumed.` : `"${camp.name}" paused.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to toggle campaign status');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">Campaigns</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Define project context, value propositions, demo links, and follow-up cadence.
          </p>
        </div>

        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          New Campaign
        </button>
      </div>

      {/* Create / Edit Modal or Drawer Card */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="p-5 rounded-2xl bg-[#0d1320] border border-emerald-500/30 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">
              {editingId !== null ? 'Edit Campaign' : 'Create Campaign'}
            </h2>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {errorMsg && <p className="text-xs text-rose-400">{errorMsg}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Campaign / Project Name *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g., BetaHomes — Property Listing Agent"
                className="w-full rounded-xl bg-[#090d16] border border-slate-800 focus:border-emerald-500/60 focus:outline-none px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Follow-up Delay (days)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={form.follow_up_days}
                onChange={(e) => setForm({ ...form, follow_up_days: Number(e.target.value) })}
                className="w-full rounded-xl bg-[#090d16] border border-slate-800 focus:border-emerald-500/60 focus:outline-none px-3.5 py-2.5 text-sm font-mono text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Project Summary *
            </label>
            <textarea
              rows={2}
              required
              value={form.project_summary}
              onChange={(e) => setForm({ ...form, project_summary: e.target.value })}
              placeholder="What the software does and who it is built for..."
              className="w-full rounded-xl bg-[#090d16] border border-slate-800 focus:border-emerald-500/60 focus:outline-none p-3 text-sm text-white resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Core Value Proposition *
              </label>
              <textarea
                rows={2}
                required
                value={form.value_proposition}
                onChange={(e) => setForm({ ...form, value_proposition: e.target.value })}
                placeholder="Concrete outcome or time/revenue win for the prospect..."
                className="w-full rounded-xl bg-[#090d16] border border-slate-800 focus:border-emerald-500/60 focus:outline-none p-3 text-sm text-white resize-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Demo / Live Link (optional)
              </label>
              <input
                type="url"
                value={form.demo_link || ''}
                onChange={(e) => setForm({ ...form, demo_link: e.target.value })}
                placeholder="https://betahomes.example.com"
                className="w-full rounded-xl bg-[#090d16] border border-slate-800 focus:border-emerald-500/60 focus:outline-none px-3.5 py-2.5 text-sm font-mono text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              {submitting ? 'Saving...' : editingId !== null ? 'Save Changes' : 'Create Campaign'}
            </button>
          </div>
        </form>
      )}

      {/* Campaigns List */}
      {campaigns.length === 0 ? (
        <div className="p-10 rounded-2xl bg-[#0d1320] border border-slate-800/80 text-center">
          <p className="text-slate-300 font-medium">No outreach campaigns yet.</p>
          <p className="text-sm text-slate-500 mt-1">
            Create your first campaign (e.g., BetaHomes) to start queuing prospects.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {campaigns.map((camp) => {
            const active = camp.is_active === 1;
            return (
              <div
                key={camp.id}
                className="p-5 rounded-2xl bg-[#0d1320] border border-slate-800/80 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-white">{camp.name}</h3>
                        <span
                          className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                            active
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : 'bg-slate-800 text-slate-400 border-slate-700'
                          }`}
                        >
                          {active ? 'ACTIVE' : 'PAUSED'}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-500">
                        Follow-up after {camp.follow_up_days} day{camp.follow_up_days === 1 ? '' : 's'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => toggleActive(camp)}
                        title={active ? 'Pause campaign' : 'Activate campaign'}
                        className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 transition-colors cursor-pointer"
                      >
                        {active ? <Pause className="w-4 h-4 text-amber-400" /> : <Play className="w-4 h-4 text-emerald-400" />}
                      </button>
                      <button
                        onClick={() => openEdit(camp)}
                        title="Edit campaign"
                        className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-400 mt-3 leading-relaxed">
                    {camp.project_summary}
                  </p>
                  <div className="mt-3 p-3 rounded-xl bg-[#090d16] border border-slate-800/90">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-400 block mb-1">
                      Value Proposition
                    </span>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      {camp.value_proposition}
                    </p>
                  </div>
                </div>

                {camp.demo_link && (
                  <a
                    href={camp.demo_link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 font-mono text-xs text-emerald-400 hover:text-emerald-300 truncate"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{camp.demo_link}</span>
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};