import type {
  Campaign,
  CampaignPayload,
  CsvUploadResult,
  DashboardStats,
  InboundReply,
  Prospect,
  ProspectPayload,
  ProspectThread,
} from '../types/skout';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, init);
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err?.detail) detail = typeof err.detail === 'string' ? err.detail : JSON.stringify(err.detail);
    } catch {
      // ignore non-JSON body
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getHealth: () => request<{ status: string; app: string }>('/health'),
  getStats: () => request<DashboardStats>('/api/stats'),

  // Campaigns
  listCampaigns: () => request<Campaign[]>('/api/campaigns'),
  createCampaign: (payload: CampaignPayload) =>
    request<Campaign>('/api/campaigns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateCampaign: (id: number, payload: Partial<CampaignPayload> & { is_active?: number }) =>
    request<Campaign>(`/api/campaigns/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  // Prospects
  listProspects: (campaignId?: number) => {
    const query = campaignId ? `?campaign_id=${campaignId}` : '';
    return request<Prospect[]>(`/api/prospects${query}`);
  },
  addProspect: (payload: ProspectPayload) =>
    request<Prospect>('/api/prospects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  uploadProspectsCsv: (campaignId: number, file: File) => {
    const formData = new FormData();
    formData.append('campaign_id', String(campaignId));
    formData.append('file', file);
    return request<CsvUploadResult>('/api/prospects/upload-csv', {
      method: 'POST',
      body: formData,
    });
  },

  // Replies & Threads
  listReplies: () => request<InboundReply[]>('/api/replies'),
  getThread: (prospectId: number) =>
    request<ProspectThread>(`/api/replies/${prospectId}/thread`),
  sendManualReply: (prospectId: number, replyBody: string) =>
    request<{
      message_id: number;
      gmail_message_id: string;
      thread_id: string;
      status: string;
    }>(`/api/replies/${prospectId}/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reply_body: replyBody }),
    }),
};