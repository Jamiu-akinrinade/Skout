import { useCallback, useEffect, useState } from 'react';
import { CampaignsView } from './components/CampaignsView';
import { InboxView } from './components/InboxView';
import { Layout, type NavTab } from './components/Layout';
import { OverviewView } from './components/OverviewView';
import { ProspectsView } from './components/ProspectsView';
import { api } from './lib/api';
import type { Campaign, DashboardStats, InboundReply, Prospect } from './types/skout';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [selectedProspectId, setSelectedProspectId] = useState<number | null>(null);

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [replies, setReplies] = useState<InboundReply[]>([]);

  const [loading, setLoading] = useState(true);
  const [backendOnline, setBackendOnline] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [statsRes, campaignsRes, prospectsRes, repliesRes] = await Promise.all([
        api.getStats(),
        api.listCampaigns(),
        api.listProspects(),
        api.listReplies(),
      ]);
      setStats(statsRes);
      setCampaigns(campaignsRes);
      setProspects(prospectsRes);
      setReplies(repliesRes);
      setBackendOnline(true);
    } catch {
      setBackendOnline(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
    const interval = setInterval(refreshAll, 30_000);
    return () => clearInterval(interval);
  }, [refreshAll]);

  const handleNavigate = (tab: NavTab, prospectId?: number) => {
    if (typeof prospectId === 'number') {
      setSelectedProspectId(prospectId);
    }
    setActiveTab(tab);
  };

  return (
    <Layout
      activeTab={activeTab}
      onTabChange={(tab) => handleNavigate(tab)}
      stats={stats}
      backendOnline={backendOnline}
    >
      {toast && (
        <div className="fixed top-16 md:top-5 right-4 z-50 px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-medium text-xs sm:text-sm shadow-lg">
          {toast}
        </div>
      )}

      {activeTab === 'overview' && (
        <OverviewView
          stats={stats}
          campaigns={campaigns}
          replies={replies}
          loading={loading}
          onRefresh={refreshAll}
          onNavigate={handleNavigate}
        />
      )}

      {activeTab === 'inbox' && (
        <InboxView
          replies={replies}
          initialProspectId={selectedProspectId}
          onReplySent={refreshAll}
        />
      )}

      {activeTab === 'campaigns' && (
        <CampaignsView
          campaigns={campaigns}
          onChanged={(msg) => {
            refreshAll();
            if (msg) showToast(msg);
          }}
        />
      )}

      {activeTab === 'prospects' && (
        <ProspectsView
          campaigns={campaigns}
          prospects={prospects}
          onChanged={(msg) => {
            refreshAll();
            if (msg) showToast(msg);
          }}
        />
      )}
    </Layout>
  );
}

export default App;