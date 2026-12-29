import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, AlertTriangle, CheckCircle2, Filter, RefreshCw, Shield, ShieldAlert } from "lucide-react";
import { platformApi } from "../../lib/platformApi";

type SecurityEvent = {
  id: string;
  tenantId?: string | null;
  userId?: string | null;
  eventType: string;
  outcome: string;
  clientType: "web" | "mobile" | "api" | "unknown";
  userAgent?: string | null;
  correlationId?: string | null;
  occurredAt: string;
};
type SecuritySummary = {
  total: number;
  successful: number;
  failures: number;
  eventTypes: Array<{ eventType: string; count: number }>;
  outcomes: Array<{ outcome: string; count: number }>;
  clients: Array<{ clientType: string; count: number }>;
};
type SecurityFilters = {
  from: string;
  to: string;
  eventType: string;
  outcome: string;
  clientType: string;
  tenantId: string;
};
function rowsOf(data: unknown): SecurityEvent[] {
  if (!data || typeof data !== "object") return [];
  const items = (data as { items?: unknown }).items;
  return Array.isArray(items) ? items as SecurityEvent[] : [];
}
function dateValue(value: Date): string {
  const yyyy = value.getUTCFullYear();
  const mm = String(value.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(value.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}
function initialFilters(): SecurityFilters {
  const now = new Date();
  const start = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
  return { from: dateValue(start), to: dateValue(now), eventType: "", outcome: "", clientType: "", tenantId: "" };
}
function queryDates(filters: SecurityFilters) {
  return {
    from: new Date(`${filters.from}T00:00:00.000Z`).toISOString(),
    to: new Date(`${filters.to}T23:59:59.999Z`).toISOString(),
  };
}
function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium", timeStyle: "medium", timeZone: "UTC",
  }).format(date) + " UTC";
}
function shortId(value?: string | null): string {
  return value ? `${value.slice(0, 8)}…${value.slice(-4)}` : "—";
}

export default function PlatformSecurityCentrePage() {
  const [draft, setDraft] = useState<SecurityFilters>(initialFilters);
  const [filters, setFilters] = useState<SecurityFilters>(initialFilters);
  const [filterError, setFilterError] = useState("");
  const dateParams = useMemo(() => queryDates(filters), [filters.from, filters.to]);
  const baseParams = useMemo(() => ({
    ...dateParams,
    ...(filters.eventType ? { eventType: filters.eventType } : {}),
    ...(filters.outcome ? { outcome: filters.outcome } : {}),
    ...(filters.clientType ? { clientType: filters.clientType } : {}),
    ...(filters.tenantId ? { tenantId: filters.tenantId } : {}),
    page: 1,
    pageSize: 100,
  }), [dateParams, filters.eventType, filters.outcome, filters.clientType, filters.tenantId]);

  const summaryQuery = useQuery({
    queryKey: ["platform-security-summary", dateParams],
    queryFn: async () => (await platformApi.get("/platform/security/summary", { params: dateParams })).data as SecuritySummary,
    retry: false,
  });
  const eventsQuery = useQuery({
    queryKey: ["platform-security-events", baseParams],
    queryFn: async () => rowsOf((await platformApi.get("/platform/security/events", { params: baseParams })).data),
    retry: false,
  });

  const applyFilters = () => {
    const from = new Date(`${draft.from}T00:00:00.000Z`);
    const to = new Date(`${draft.to}T23:59:59.999Z`);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to ||
        to.getTime() - from.getTime() > 90 * 24 * 60 * 60 * 1000 ||
        new Date(draft.to) > new Date(Date.now() + 5 * 60 * 1000)) {
      setFilterError("Choose a valid date range of no more than 90 days ending today or earlier.");
      return;
    }
    setFilterError("");
    setFilters({ ...draft, tenantId: draft.tenantId.trim() });
  };
  const clearFilters = () => {
    const empty = initialFilters();
    setDraft(empty);
    setFilters(empty);
    setFilterError("");
  };
  const refresh = () => {
    void summaryQuery.refetch();
    void eventsQuery.refetch();
  };
  const summary = summaryQuery.data;

  return <section className="platform-admin-page">
    <header className="platform-admin-heading">
      <div>
        <div className="platform-kicker"><Shield size={13}/> IDENTITY & SECURITY TELEMETRY</div>
        <h1>Security centre<em>.</em></h1>
        <p>Review redacted authentication and session-security events across the platform. Credentials, refresh tokens, MFA codes and request bodies are never displayed.</p>
      </div>
      <div className="platform-admin-actions">
        <button className="platform-admin-secondary" onClick={refresh} disabled={summaryQuery.isFetching || eventsQuery.isFetching}><RefreshCw size={14}/> Refresh</button>
      </div>
    </header>

    <div className="platform-admin-summary">
      <div><Activity size={18}/><strong>{summaryQuery.isLoading ? "…" : summary?.total ?? 0}</strong><span>Security events</span></div>
      <div><CheckCircle2 size={18}/><strong>{summaryQuery.isLoading ? "…" : summary?.successful ?? 0}</strong><span>Successful events</span></div>
      <div><ShieldAlert size={18}/><strong>{summaryQuery.isLoading ? "…" : summary?.failures ?? 0}</strong><span>Non-success outcomes</span></div>
    </div>

    {summaryQuery.isError && <div className="platform-admin-error"><AlertTriangle size={15}/> Security summary is unavailable. Verify the platform service and administrator access.</div>}

    <section className="platform-admin-panel">
      <div className="platform-admin-panel-heading"><div><h2><Filter size={16}/> Event filters</h2><p>Up to 90 days of retained platform security telemetry.</p></div></div>
      {filterError && <div className="platform-admin-error" role="alert"><AlertTriangle size={14}/>{filterError}</div>}
      <div className="platform-admin-filter-grid">
        <label>From<input type="date" value={draft.from} onChange={(event) => setDraft((value) => ({ ...value, from: event.target.value }))}/></label>
        <label>To<input type="date" value={draft.to} onChange={(event) => setDraft((value) => ({ ...value, to: event.target.value }))}/></label>
        <label>Event type<select value={draft.eventType} onChange={(event) => setDraft((value) => ({ ...value, eventType: event.target.value }))}>
          <option value="">All event types</option>
          <option value="identity.login.succeeded">Password login succeeded</option>
          <option value="identity.login.failed">Password login failed</option>
          <option value="identity.entra_login.succeeded">Entra login succeeded</option>
          <option value="identity.entra_login.failed">Entra login failed</option>
          <option value="identity.refresh.succeeded">Session refresh succeeded</option>
          <option value="identity.refresh.failed">Session refresh failed</option>
          <option value="identity.logout.succeeded">Logout</option>
          <option value="identity.customer_logout.succeeded">Customer logout</option>
        </select></label>
        <label>Outcome<select value={draft.outcome} onChange={(event) => setDraft((value) => ({ ...value, outcome: event.target.value }))}>
          <option value="">All outcomes</option>
          <option value="succeeded">Succeeded</option>
          <option value="bad_password">Bad password</option>
          <option value="mfa_failed">MFA failed</option>
          <option value="locked">Account locked</option>
          <option value="rotation_rejected">Refresh rejected</option>
          <option value="identity_unavailable">Identity unavailable</option>
        </select></label>
        <label>Client<select value={draft.clientType} onChange={(event) => setDraft((value) => ({ ...value, clientType: event.target.value }))}>
          <option value="">All clients</option><option value="web">Web</option><option value="mobile">Mobile</option><option value="api">API</option><option value="unknown">Unknown</option>
        </select></label>
        <label>Tenant ID<input value={draft.tenantId} onChange={(event) => setDraft((value) => ({ ...value, tenantId: event.target.value }))} placeholder="Optional tenant UUID"/></label>
      </div>
      <div className="platform-admin-modal-actions">
        <button className="platform-admin-secondary" onClick={clearFilters}>Clear filters</button>
        <button className="platform-admin-primary" onClick={applyFilters}>Apply filters</button>
      </div>
    </section>

    <section className="platform-admin-panel">
      <div className="platform-admin-panel-heading"><div><h2>Authentication activity</h2><p>{eventsQuery.data?.length ?? 0} events in the selected page. Newest events appear first.</p></div></div>
      {eventsQuery.isLoading ? <div className="platform-admin-empty">Loading security events…</div>
        : eventsQuery.isError ? <div className="platform-admin-empty platform-admin-failed"><AlertTriangle size={22}/><strong>Security event feed unavailable</strong><span>No local or demo security events are shown.</span><button className="platform-admin-secondary" onClick={() => eventsQuery.refetch()}>Retry</button></div>
        : (eventsQuery.data ?? []).length === 0 ? <div className="platform-admin-empty"><Shield size={22}/><strong>No security events found</strong><span>Adjust the filters or date range. New authentication activity appears after security events are recorded.</span></div>
        : <div className="platform-admin-table-wrap"><table><thead><tr><th>Time (UTC)</th><th>Event</th><th>Outcome</th><th>Client</th><th>Tenant</th><th>User</th><th>User agent</th></tr></thead>
          <tbody>{(eventsQuery.data ?? []).map((event) => <tr key={event.id}>
            <td>{formatDate(event.occurredAt)}</td><td><strong>{event.eventType}</strong><small>Trace: {event.correlationId ?? "—"}</small></td>
            <td><span className={event.outcome === "succeeded" ? "platform-security-success" : "platform-security-failure"}>{event.outcome}</span></td>
            <td>{event.clientType}</td><td>{shortId(event.tenantId)}</td><td>{shortId(event.userId)}</td><td><small>{event.userAgent ?? "—"}</small></td>
          </tr>)}</tbody></table></div>}
    </section>

    <div className="platform-admin-footnote"><Shield size={13}/> Access is restricted to the Entra platform-administrator allowlist. Events are append-only in the platform database. This feed records identity/authentication outcomes and is not a SIEM replacement or a full network intrusion detection system.</div>
  </section>;
}
