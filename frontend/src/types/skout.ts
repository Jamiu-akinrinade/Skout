export type ProspectStatus =
  | 'queued'
  | 'sent'
  | 'followed_up'
  | 'replied'
  | 'engaged';

export type IntentLabel =
  | 'INTERESTED'
  | 'QUESTION'
  | 'NOT_INTERESTED'
  | 'AUTO_REPLY';

export interface DashboardStats {
  campaigns: number;
  queued: number;
  awaiting_reply: number;
  replied: number;
  unread_replies: number;
  sent_today: number;
  daily_pitch_limit: number;
}

export interface Campaign {
  id: number;
  name: string;
  project_summary: string;
  value_proposition: string;
  demo_link: string | null;
  follow_up_days: number;
  is_active: number; // 1 | 0
  created_at: string;
}

export interface CampaignPayload {
  name: string;
  project_summary: string;
  value_proposition: string;
  demo_link?: string | null;
  follow_up_days: number;
}

export interface Prospect {
  id: number;
  campaign_id: number;
  full_name: string | null;
  email: string;
  company_or_brand: string | null;
  notes: string | null;
  status: ProspectStatus;
  gmail_thread_id: string | null;
  gmail_message_id: string | null;
  sent_at: string | null;
  follow_up_sent_at: string | null;
  follow_up_count: number;
  last_reply_at: string | null;
  intent_label: IntentLabel | null;
  created_at: string;
  campaign_name?: string;
}

export interface ProspectPayload {
  campaign_id: number;
  full_name?: string | null;
  email: string;
  company_or_brand?: string | null;
  notes?: string | null;
}

export interface CsvUploadResult {
  added: number;
  skipped: number;
  errors: string[];
}

export interface Message {
  id: number;
  prospect_id: number;
  direction: 'inbound' | 'outbound';
  stage: 'initial_pitch' | 'follow_up' | 'reply' | 'manual_reply';
  subject: string | null;
  body: string;
  intent_label: IntentLabel | null;
  suggested_reply: string | null;
  is_read: number; // 1 | 0
  created_at: string;
}

export interface InboundReply extends Message {
  full_name: string | null;
  prospect_email: string;
  company_or_brand: string | null;
  campaign_id: number;
  prospect_status: ProspectStatus;
  campaign_name: string;
}

export interface ProspectThread {
  prospect: Prospect;
  messages: Message[];
}