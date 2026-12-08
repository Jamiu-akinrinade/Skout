import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Search,
  Upload,
  UserPlus,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  Campaign,
  CsvUploadResult,
  Prospect,
  ProspectStatus,
} from '../types/skout';

interface ProspectsViewProps {
  campaigns: Campaign[];
  prospects: Prospect[];
  onChanged: (toast?: string) => void;
}

const STATUS_STYLES: Record<ProspectStatus, string> = {
  queued: 'bg-slate-800 text-slate-300 border-slate-700',
  sent: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  followed_up: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  replied: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  engaged: 'bg-emerald-400/20 text-emerald-200 border-emerald-400/40',
};

export const ProspectsView: React.FC<ProspectsViewProps> = ({
  campaigns,
  prospects,
  onChanged,
}) => {
  const defaultCampaignId = campaigns[0]?.id ?? 0;

  const [selectedCampaignFilter, setSelectedCampaignFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Manual prospect form state
  const [campaignId, setCampaignId] = useState<number>(defaultCampaignId);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [companyOrBrand, setCompanyOrBrand] = useState('');
  const [notes, setNotes] = useState('');
  const [adding, setAdding] = useState(false);

  // CSV upload state
  const [csvCampaignId, setCsvCampaignId] = useState<number>(defaultCampaignId);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [uploadingCsv, setUploadingCsv] = useState(false);
  const [csvResult, setCsvResult] = useState<CsvUploadResult | null>(null);

  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  React.useEffect(() => {
    if (campaigns.length > 0) {
      if (!campaignId) setCampaignId(campaigns[0].id);
      if (!csvCampaignId) setCsvCampaignId(campaigns[0].id);
    }
  }, [campaigns, campaignId, csvCampaignId]);

  const campaignMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const c of campaigns) map.set(c.id, c.name);
    return map;
  }, [campaigns]);

  const filteredProspects = useMemo(() => {
    return prospects.filter((p) => {
      if (
        selectedCampaignFilter !== 'ALL' &&
        String(p.campaign_id) !== selectedCampaignFilter
      ) {
        return false;
      }
      if (statusFilter !== 'ALL' && p.status !== statusFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${p.full_name || ''} ${p.email} ${p.company_or_brand || ''} ${p.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [prospects, selectedCampaignFilter, statusFilter, searchQuery]);

  const handleAddProspect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaignId || !email.trim()) {
      setFeedbackError('Select a campaign and enter a valid prospect email.');
      return;
    }
    setAdding(true);
    setFeedbackError(null);
    try {
      await api.addProspect({
        campaign_id: campaignId,
        full_name: fullName.trim() || null,
        email: email.trim(),
        company_or_brand: companyOrBrand.trim() || null,
        notes: notes.trim() || null,
      });
      setFullName('');
      setEmail('');
      setCompanyOrBrand('');
      setNotes('');
      onChanged('Prospect queued for outreach.');
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'Failed to add prospect');
    } finally {
      setAdding(false);
    }
  };

  const handleCsvUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvCampaignId || !csvFile) {
      setFeedbackError('Choose a campaign and a .csv file to upload.');
      return;
    }
    setUploadingCsv(true);
    setFeedbackError(null);
    setCsvResult(null);
    try {
      const result = await api.uploadProspectsCsv(csvCampaignId, csvFile);
      setCsvResult(result);
      setCsvFile(null);
      onChanged(`CSV imported: ${result.added} added, ${result.skipped} skipped.`);
    } catch (err) {
      setFeedbackError(err instanceof Error ? err.message : 'CSV upload failed');
    } finally {
      setUploadingCsv(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">Prospects</h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Add leads individually or bulk-import via CSV (`email`, `full_name`, `company_or_brand`, `notes`).
        </p>
      </div>

      {feedbackError && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          {feedbackError}
        </div>
      )}

      {/* Add Single & CSV Upload Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Manual Add */}
        <form
          onSubmit={handleAddProspect}
          className="p-5 rounded-2xl bg-[#0d1320] border border-slate-800/80 space-y-3.5"
        >
          <div className="flex items-center gap-2 text-white font-semibold text-sm">
            <UserPlus className="w-4 h-4 text-emerald-400" />
            <span>Add Single Prospect</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-mono text-slate-400 mb-1">Campaign</label>
              <select
                value={campaignId}
                onChange={(e) => setCampaignId(Number(e.target.value))}
                className="w-full rounded-xl bg-[#090d16] border border-slate-800 px-3 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
              >
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-mono text-slate-400 mb-1">Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="founder@company.com"
                className="w-full rounded-xl bg-[#090d16] border border-slate-800 px-3 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-mono text-slate-400 mb-1">Full Name</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Adaeze Okafor"
                className="w-full rounded-xl bg-[#090d16] border border-slate-800 px-3 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono text-slate-400 mb-1">
                Company / Brand
              </label>
              <input
                type="text"
                value={companyOrBrand}
                onChange={(e) => setCompanyOrBrand(e.target.value)}
                placeholder="Lagos Realty Co."
                className="w-full rounded-xl bg-[#090d16] border border-slate-800 px-3 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-mono text-slate-400 mb-1">
              Personalization Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Handles 40+ active rentals; slow manual inquiry replies"
              className="w-full rounded-xl bg-[#090d16] border border-slate-800 px-3 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={adding || campaigns.length === 0}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            {adding ? 'Adding...' : 'Queue Prospect'}
          </button>
        </form>

        {/* CSV Bulk Import */}
        <form
          onSubmit={handleCsvUpload}
          className="p-5 rounded-2xl bg-[#0d1320] border border-slate-800/80 space-y-3.5 flex flex-col justify-between"
        >
          <div className="space-y-3.5">
            <div className="flex items-center gap-2 text-white font-semibold text-sm">
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              <span>Bulk CSV Import</span>
            </div>

            <div>
              <label className="block text-[11px] font-mono text-slate-400 mb-1">
                Target Campaign
              </label>
              <select
                value={csvCampaignId}
                onChange={(e) => setCsvCampaignId(Number(e.target.value))}
                className="w-full rounded-xl bg-[#090d16] border border-slate-800 px-3 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
              >
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex flex-col items-center justify-center p-5 rounded-xl border border-dashed border-slate-700 hover:border-emerald-500/50 bg-[#090d16]/70 cursor-pointer transition-colors text-center">
              <Upload className="w-6 h-6 text-emerald-400 mb-1.5" />
              <span className="text-xs font-medium text-slate-200">
                {csvFile ? csvFile.name : 'Choose a UTF-8 .csv file'}
              </span>
              <span className="font-mono text-[11px] text-slate-500 mt-0.5">
                Required column: email
              </span>
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
              />
            </label>

            {csvResult && (
              <div className="p-3 rounded-xl bg-[#090d16] border border-slate-800 font-mono text-xs space-y-1">
                <div className="text-emerald-400">
                  Added: {csvResult.added} • Skipped: {csvResult.skipped}
                </div>
                {csvResult.errors.length > 0 && (
                  <ul className="text-rose-400 list-disc list-inside space-y-0.5">
                    {csvResult.errors.slice(0, 4).map((err, idx) => (
                      <li key={idx}>{err}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={uploadingCsv || !csvFile || campaigns.length === 0}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white border border-slate-700 transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            {uploadingCsv ? 'Uploading...' : 'Import CSV'}
          </button>
        </form>
      </div>

      {/* Filters & Prospect Table */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0d1320] border border-slate-800/80 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, company, or notes..."
              className="w-full rounded-xl bg-[#090d16] border border-slate-800 pl-9 pr-3.5 py-2 text-sm text-white focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <select
            value={selectedCampaignFilter}
            onChange={(e) => setSelectedCampaignFilter(e.target.value)}
            className="rounded-xl bg-[#090d16] border border-slate-800 px-3 py-2 text-sm text-slate-200 focus:border-emerald-500/60 focus:outline-none"
          >
            <option value="ALL">All Campaigns</option>
            {campaigns.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl bg-[#090d16] border border-slate-800 px-3 py-2 text-sm text-slate-200 focus:border-emerald-500/60 focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="queued">queued</option>
            <option value="sent">sent</option>
            <option value="followed_up">followed_up</option>
            <option value="replied">replied</option>
            <option value="engaged">engaged</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800/90 font-mono text-[11px] uppercase text-slate-400">
                <th className="py-2.5 pr-4">Prospect</th>
                <th className="py-2.5 px-3">Campaign</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Intent</th>
                <th className="py-2.5 pl-3 text-right">Follow-ups</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-sm">
              {filteredProspects.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500 text-sm">
                    No prospects match the current filters.
                  </td>
                </tr>
              ) : (
                filteredProspects.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-900/40">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-white">
                        {p.full_name || '—'}
                      </div>
                      <div className="font-mono text-xs text-slate-400">{p.email}</div>
                      {p.company_or_brand && (
                        <div className="text-xs text-slate-500">{p.company_or_brand}</div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-300">
                      {campaignMap.get(p.campaign_id) || `#${p.campaign_id}`}
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`font-mono text-[11px] px-2 py-0.5 rounded-full border ${
                          STATUS_STYLES[p.status] || STATUS_STYLES.queued
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-300">
                      {p.intent_label || '—'}
                    </td>
                    <td className="py-3 pl-3 text-right font-mono text-xs text-slate-400">
                      {p.follow_up_count}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};