import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Bell, Megaphone, Plus, RefreshCw, ShieldCheck, X } from "lucide-react";
import { platformApi } from "../../lib/platformApi";

type AnnouncementStatus = "Draft" | "Published" | "Archived";
type Severity = "Info" | "Warning" | "Critical";
type Announcement = {
  id: string;
  targetTenantId?: string | null;
  title: string;
  body: string;
  severity: Severity;
  status: AnnouncementStatus;
  createdAt: string;
  publishedAt?: string | null;
  expiresAt?: string | null;
};
type AnnouncementDraft = {
  title: string;
  body: string;
  severity: Severity;
  targetTenantId: string;
  expiresAt: string;
};

function rowsOf(data: unknown): Announcement[] {
  if (!data || typeof data !== "object") return [];
  const items = (data as { items?: unknown }).items;
  return Array.isArray(items) ? items as Announcement[] : [];
}
function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium", timeStyle: "short",
  }).format(date);
}

const emptyDraft: AnnouncementDraft = {
  title: "", body: "", severity: "Info", targetTenantId: "", expiresAt: "",
};

export default function PlatformAnnouncementsPage() {
  const client = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<"All" | AnnouncementStatus>("All");
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<AnnouncementDraft>(emptyDraft);
  const [formError, setFormError] = useState("");
  const [feedback, setFeedback] = useState("");

  const queryKey = ["platform-announcements"];
  const query = useQuery({
    queryKey,
    queryFn: async () => rowsOf((await platformApi.get("/platform/announcements", {
      params: { page: 1, pageSize: 100 },
    })).data),
    retry: false,
  });
  const refresh = () => client.invalidateQueries({ queryKey });
  const create = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => platformApi.post("/platform/announcements", payload),
    onSuccess: async () => {
      setFormOpen(false);
      setDraft(emptyDraft);
      setFormError("");
      setFeedback("Draft announcement saved. It is not visible to tenants until published.");
      await refresh();
    },
    onError: () => setFormError("The draft could not be saved. Check the fields and platform service status."),
  });
  const publish = useMutation({
    mutationFn: (id: string) => platformApi.post(`/platform/announcements/${encodeURIComponent(id)}/publish`),
    onSuccess: async () => { setFeedback("Announcement published to its selected audience."); await refresh(); },
  });
  const archive = useMutation({
    mutationFn: (id: string) => platformApi.post(`/platform/announcements/${encodeURIComponent(id)}/archive`),
    onSuccess: async () => { setFeedback("Announcement archived. It is no longer visible to tenants."); await refresh(); },
  });
  const filtered = useMemo(() => (query.data ?? []).filter((item) => {
    const matchesStatus = statusFilter === "All" || item.status === statusFilter;
    const matchesSearch = `${item.title} ${item.body} ${item.targetTenantId ?? "all tenants"}`.toLowerCase().includes(search.toLowerCase());
    return matchesStatus && matchesSearch;
  }), [query.data, statusFilter, search]);

  const openCreate = () => {
    setDraft(emptyDraft);
    setFormError("");
    setFeedback("");
    create.reset();
    setFormOpen(true);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = draft.title.trim();
    const body = draft.body.trim();
    if (!title || title.length > 160) { setFormError("Enter a title between 1 and 160 characters."); return; }
    if (!body || body.length > 5000) { setFormError("Enter announcement text between 1 and 5000 characters."); return; }
    const tenantId = draft.targetTenantId.trim();
    if (tenantId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tenantId)) {
      setFormError("Enter a valid tenant ID, or leave it blank to send to all tenants.");
      return;
    }
    const expiresAt = draft.expiresAt ? new Date(draft.expiresAt) : null;
    if (expiresAt && (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now())) {
      setFormError("Expiry must be a future date and time.");
      return;
    }
    setFormError("");
    create.mutate({
      targetTenantId: tenantId || null,
      title,
      body,
      severity: draft.severity,
      expiresAt: expiresAt?.toISOString() ?? null,
    });
  };

  const pending = create.isPending || publish.isPending || archive.isPending;
  const counts = {
    all: query.data?.length ?? 0,
    draft: query.data?.filter((item) => item.status === "Draft").length ?? 0,
    published: query.data?.filter((item) => item.status === "Published").length ?? 0,
  };

  return <section className="platform-admin-page">
    <header className="platform-admin-heading">
      <div>
        <div className="platform-kicker"><Megaphone size={13}/> PLATFORM COMMUNICATIONS</div>
        <h1>Platform announcements<em>.</em></h1>
        <p>Publish operational notices to every tenant or target a single tenant. Drafts remain private until explicitly published.</p>
      </div>
      <div className="platform-admin-actions">
        <button className="platform-admin-primary" onClick={openCreate}><Plus size={15}/> New announcement</button>
        <button className="platform-admin-secondary" onClick={() => void query.refetch()} disabled={query.isFetching}><RefreshCw size={14}/> Refresh</button>
      </div>
    </header>

    <div className="platform-admin-summary">
      <div><Bell size={18}/><strong>{query.isLoading ? "…" : counts.all}</strong><span>Total announcements</span></div>
      <div><AlertCircle size={18}/><strong>{query.isLoading ? "…" : counts.draft}</strong><span>Drafts</span></div>
      <div><ShieldCheck size={18}/><strong>{query.isLoading ? "…" : counts.published}</strong><span>Published</span></div>
    </div>

    {feedback && <div className="platform-admin-feedback" role="status">{feedback}</div>}
    {publish.isError && <div className="platform-admin-error"><AlertCircle size={15}/> Publish failed. Check expiry and try again.</div>}
    {archive.isError && <div className="platform-admin-error"><AlertCircle size={15}/> Archive failed. Refresh the list and retry.</div>}

    <div className="platform-admin-toolbar">
      <label><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search announcements"/></label>
      <span><ShieldCheck size={13}/> Platform administrator only</span>
    </div>
    <div className="report-filter-tabs">
      {(["All", "Draft", "Published", "Archived"] as const).map((value) =>
        <button key={value} className={statusFilter === value ? "selected" : ""} onClick={() => setStatusFilter(value)}>{value}</button>)}
    </div>

    {query.isLoading ? <div className="platform-admin-empty">Loading announcements…</div>
      : query.isError ? <div className="platform-admin-empty platform-admin-failed"><AlertCircle size={22}/><strong>Announcement service unavailable</strong><span>No local or demo announcements are substituted.</span><button className="platform-admin-secondary" onClick={() => query.refetch()}>Retry</button></div>
      : filtered.length === 0 ? <div className="platform-admin-empty"><Megaphone size={22}/><strong>No announcements found</strong><span>Create a draft, then publish it when it is ready for the selected audience.</span><button className="platform-admin-primary" onClick={openCreate}><Plus size={14}/> New announcement</button></div>
      : <div className="platform-admin-table-wrap"><table><thead><tr><th>Announcement</th><th>Audience</th><th>Severity</th><th>Status</th><th>Published</th><th>Expires</th><th>Actions</th></tr></thead>
        <tbody>{filtered.map((item) => <tr key={item.id}>
          <td><strong>{item.title}</strong><small>{item.body.length > 96 ? `${item.body.slice(0, 96)}…` : item.body}</small></td>
          <td>{item.targetTenantId ? item.targetTenantId : "All tenants"}</td>
          <td>{item.severity}</td><td>{item.status}</td><td>{formatDate(item.publishedAt)}</td><td>{formatDate(item.expiresAt)}</td>
          <td className="platform-admin-row-actions">
            {item.status === "Draft" && <button className="platform-admin-row-action" disabled={pending} onClick={() => publish.mutate(item.id)}>Publish</button>}
            {item.status === "Published" && <button className="platform-admin-row-action" disabled={pending} onClick={() => archive.mutate(item.id)}>Archive</button>}
          </td>
        </tr>)}</tbody></table></div>}

    <footer className="platform-admin-footnote"><ShieldCheck size={13}/> Platform actions are protected by the Entra platform-admin policy and written to the platform audit log. Tenant users can only read eligible published announcements.</footer>

    {formOpen && <div className="platform-admin-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setFormOpen(false); }}>
      <section className="platform-admin-modal" role="dialog" aria-modal="true" aria-labelledby="announcement-form-title">
        <header><div><span>PLATFORM COMMUNICATIONS</span><h2 id="announcement-form-title">Create announcement draft</h2></div><button onClick={() => setFormOpen(false)} aria-label="Close"><X size={17}/></button></header>
        <form onSubmit={submit}>
          <div className="platform-admin-form-grid">
            <label>Title<input required maxLength={160} value={draft.title} onChange={(event) => setDraft((value) => ({ ...value, title: event.target.value }))}/></label>
            <label>Severity<select value={draft.severity} onChange={(event) => setDraft((value) => ({ ...value, severity: event.target.value as Severity }))}><option value="Info">Information</option><option value="Warning">Warning</option><option value="Critical">Critical</option></select></label>
            <label>Target tenant ID <small>Leave blank to publish to all tenants.</small><input value={draft.targetTenantId} onChange={(event) => setDraft((value) => ({ ...value, targetTenantId: event.target.value }))} placeholder="Optional tenant UUID"/></label>
            <label>Expiry <small>Optional. The notice is hidden after this time.</small><input type="datetime-local" value={draft.expiresAt} onChange={(event) => setDraft((value) => ({ ...value, expiresAt: event.target.value }))}/></label>
            <label className="platform-announcement-body">Announcement text<textarea required maxLength={5000} rows={6} value={draft.body} onChange={(event) => setDraft((value) => ({ ...value, body: event.target.value }))}/></label>
          </div>
          {formError && <div className="platform-admin-error"><AlertCircle size={14}/>{formError}</div>}
          <div className="platform-admin-modal-actions"><button type="button" className="platform-admin-secondary" onClick={() => setFormOpen(false)}>Cancel</button><button type="submit" className="platform-admin-primary" disabled={create.isPending}>{create.isPending ? "Saving…" : "Save draft"}</button></div>
        </form>
      </section>
    </div>}
  </section>;
}
