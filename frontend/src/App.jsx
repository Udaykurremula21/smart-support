import { useEffect, useState } from 'react';
import { Bot, CheckCircle2, FileText, PlusCircle, RefreshCw, Send, Ticket } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

const PRIORITY_STYLES = {
  Critical: 'bg-red-100 text-red-800 border-red-200',
  High: 'bg-orange-100 text-orange-800 border-orange-200',
  Medium: 'bg-amber-100 text-amber-800 border-amber-200',
  Low: 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

export default function App() {
  const [tab, setTab] = useState('agent');
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');

  const [ticketForm, setTicketForm] = useState({
    user_email: '',
    subject: '',
    description: '',
  });

  const [kbForm, setKbForm] = useState({
    title: '',
    department: 'Technical',
    content: '',
  });

  const [drafts, setDrafts] = useState({});

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3500);
  };

  const fetchTickets = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/tickets`);
      const data = await res.json();
      setTickets(data);
      const initialDrafts = {};
      data.forEach((t) => {
        initialDrafts[t.id] = t.ai_suggested_reply || '';
      });
      setDrafts(initialDrafts);
    } catch {
      flash('Failed to connect to backend API.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, []);

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ticketForm),
      });
      if (!res.ok) throw new Error();
      setTicketForm({ user_email: '', subject: '', description: '' });
      await fetchTickets();
      setTab('agent');
      flash('Ticket submitted, classified by AI, and matched against Qdrant KB.');
    } catch {
      flash('Error submitting ticket.');
    } finally {
      setLoading(false);
    }
  };

  const handleResolveTicket = async (id, status) => {
    try {
      await fetch(`${API_URL}/tickets/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          ai_suggested_reply: drafts[id],
        }),
      });
      await fetchTickets();
      flash(`Ticket #${id} updated to ${status}.`);
    } catch {
      flash('Failed to update ticket.');
    }
  };

  const handleAddKB = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/kb`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(kbForm),
      });
      if (!res.ok) throw new Error();
      setKbForm({ title: '', department: 'Technical', content: '' });
      flash('Knowledge Base article embedded and stored in Qdrant.');
    } catch {
      flash('Error indexing Knowledge Base article.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-slate-900 text-white shadow-sm">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Bot className="w-7 h-7 text-indigo-400" />
            <div>
              <h1 className="text-lg font-bold tracking-tight">Smart Support Desk</h1>
              <p className="text-xs text-slate-400">PostgreSQL 17 + Qdrant RAG + OpenAI</p>
            </div>
          </div>

          <nav className="flex gap-2">
            <button
              onClick={() => setTab('agent')}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 transition ${
                tab === 'agent' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Ticket className="w-4 h-4" /> Agent Queue ({tickets.length})
            </button>
            <button
              onClick={() => setTab('submit')}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 transition ${
                tab === 'submit' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <PlusCircle className="w-4 h-4" /> New Ticket
            </button>
            <button
              onClick={() => setTab('kb')}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 transition ${
                tab === 'kb' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <FileText className="w-4 h-4" /> Knowledge Base
            </button>
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8">
        {notice && (
          <div className="mb-6 rounded-lg bg-indigo-50 border border-indigo-200 px-4 py-3 text-sm text-indigo-900">
            {notice}
          </div>
        )}

        {tab === 'agent' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Incoming Support Tickets</h2>
              <button
                onClick={fetchTickets}
                className="inline-flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>

            {tickets.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-500">
                No tickets yet. Switch to <strong>New Ticket</strong> to test AI classification and RAG drafting.
              </div>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-mono text-slate-500">#{t.id}</span>
                        <h3 className="font-semibold text-base">{t.subject}</h3>
                        <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
                          {t.category}
                        </span>
                        <span
                          className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${
                            PRIORITY_STYLES[t.priority] || PRIORITY_STYLES.Medium
                          }`}
                        >
                          {t.priority}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">From: {t.user_email}</p>
                    </div>

                    <span
                      className={`text-xs font-semibold px-3 py-1 rounded-full ${
                        t.status === 'Resolved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>

                  <p className="text-sm text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-100">
                    {t.description}
                  </p>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-indigo-700 mb-1.5">
                      AI RAG Draft Response (Editable)
                    </label>
                    <textarea
                      rows={3}
                      value={drafts[t.id] ?? ''}
                      onChange={(e) => setDrafts({ ...drafts, [t.id]: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    {t.status !== 'Resolved' && (
                      <button
                        onClick={() => handleResolveTicket(t.id, 'Resolved')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="w-4 h-4" /> Send & Mark Resolved
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'submit' && (
          <form
            onSubmit={handleCreateTicket}
            className="max-w-xl mx-auto bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4"
          >
            <h2 className="text-xl font-semibold">Submit a Support Request</h2>
            <div>
              <label className="block text-sm font-medium mb-1">Your Email</label>
              <input
                type="email"
                required
                placeholder="user@company.com"
                value={ticketForm.user_email}
                onChange={(e) => setTicketForm({ ...ticketForm, user_email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Subject</label>
              <input
                type="text"
                required
                placeholder="e.g., VPN connection drops after 10 minutes"
                value={ticketForm.subject}
                onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Description</label>
              <textarea
                rows={4}
                required
                placeholder="Describe the issue in detail..."
                value={ticketForm.description}
                onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex justify-center items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Send className="w-4 h-4" /> {loading ? 'Analyzing with AI...' : 'Submit Ticket'}
            </button>
          </form>
        )}

        {tab === 'kb' && (
          <form
            onSubmit={handleAddKB}
            className="max-w-xl mx-auto bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-4"
          >
            <h2 className="text-xl font-semibold">Index Knowledge Base Article (Qdrant)</h2>
            <p className="text-xs text-slate-500">
              Articles added here are embedded via OpenAI and retrieved automatically when matching tickets arrive.
            </p>
            <div>
              <label className="block text-sm font-medium mb-1">Article Title</label>
              <input
                type="text"
                required
                placeholder="e.g., Resetting Corporate VPN Split-Tunnel"
                value={kbForm.title}
                onChange={(e) => setKbForm({ ...kbForm, title: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Department</label>
              <select
                value={kbForm.department}
                onChange={(e) => setKbForm({ ...kbForm, department: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option>Technical</option>
                <option>Billing</option>
                <option>Account</option>
                <option>General</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Resolution Steps / Content</label>
              <textarea
                rows={5}
                required
                placeholder="Provide step-by-step troubleshooting instructions..."
                value={kbForm.content}
                onChange={(e) => setKbForm({ ...kbForm, content: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex justify-center items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <PlusCircle className="w-4 h-4" /> {loading ? 'Embedding...' : 'Add to Vector Store'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}