import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, CheckCircle2, ClipboardCheck, RefreshCw, ShieldAlert, ShieldCheck, XCircle } from "lucide-react";
import { platformApi } from "../../lib/platformApi";

type Row = Record<string, unknown>;
type SecuritySummary = { total: number; denied: number; failures: number; critical: number; affectedTenants: number; byType: Array<{eventType:string;count:number}>; byOutcome: Array<{outcome:string;count:number}>; daily: Array<{date:string;count:number}> };
type Evidence = { id:string; tenantId:string; tenantName:string; code:string; controlTitle:string; fileName:string; contentType:string; sizeBytes:number; sha256:string; description:string; status:string; reviewedAt?:string|null; reviewNote?:string|null; createdAt:string };

function rowsOf(value: unknown): Row[] {
  if (Array.isArray(value)) return value as Row[];
  if (value && typeof value === "object" && Array.isArray((value as { items?: unknown }).items))
    return (value as { items: Row[] }).items;
  return [];
}
function text(row: Row, key: string): string {
  const value = row[key];
  return value === null || value === undefined || value === "" ? "—" : String(value);
}
function date(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleString();
}
function apiError(error: unknown): string {
  if (error && typeof error === "object" && "response" in error) {
    const response = (error as { response?: { data?: { message?: string; title?: string } } }).response;
    return response?.data?.message ?? response?.data?.title ?? "The request was rejected.";
  }
  return error instanceof Error ? error.message : "The request failed.";
}
function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function PlatformSecurityCompliancePage() {
  const client = useQueryClient();
  const [from, setFrom] = useState(() => new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [outcome, setOutcome] = useState("all");
  const [severity, setSeverity] = useState("all");
  const [activeTab, setActiveTab] = useState<"security"|"evidence">("security");
  const [reviewNotes, setReviewNotes] = useState<Record<string,string>>({});
  const [notice, setNotice] = useState("");

  const params = { from: new Date(from + "T00:00:00Z").toISOString(), to: new Date(to + "T23:59:59Z").toISOString() };
  const summary = useQuery({
    queryKey: ["platform-security-summary", from, to],
    queryFn: async () => (await platformApi.get("/platform/security/summary", { params })).data as SecuritySummary,
    enabled: activeTab === "security", retry: false,
  });
  const events = useQuery({
    queryKey: ["platform-security-events", from, to, outcome, severity],
    queryFn: async () => rowsOf((await platformApi.get("/platform/security/events", {
      params: { ...params, page: 1, pageSize: 100, ...(outcome === "all" ? {} : { outcome }), ...(severity === "all" ? {} : { severity }) },
    })).data),
    enabled: activeTab === "security", retry: false,
  });
  const evidence = useQuery({
    queryKey: ["platform-compliance-evidence"],
    queryFn: async () => rowsOf((await platformApi.get("/platform/compliance/evidence", { params: { page: 1, pageSize: 100 } })).data) as Evidence[],
    enabled: activeTab === "evidence", retry: false,
  });
  const controls = useQuery({
    queryKey: ["platform-compliance-controls"],
    queryFn: async () => rowsOf((await platformApi.get("/platform/compliance/controls")).data),
    enabled: activeTab === "evidence", retry: false,
  });
  const refresh = async () => Promise.all([
    client.invalidateQueries({ queryKey: ["platform-security-summary"] }),
    client.invalidateQueries({ queryKey: ["platform-security-events"] }),
    client.invalidateQueries({ queryKey: ["platform-compliance-evidence"] }),
    client.invalidateQueries({ queryKey: ["platform-compliance-controls"] }),
  ]);
  const review = useMutation({
    mutationFn: async ({ item, decision }: { item: Evidence; decision: "Accepted"|"Rejected" }) => {
      const note = (reviewNotes[item.id] ?? "").trim();
      if (!note) throw new Error("A review rationale is required.");
      return platformApi.post(`/platform/compliance/evidence/${encodeURIComponent(item.id)}/review`, { decision, note });
    },
    onSuccess: async (_response, variables) => {
      setReviewNotes(v => ({ ...v, [variables.item.id]: "" }));
      setNotice(`Evidence ${variables.decision.toLowerCase()} with a recorded review reason.`);
      await refresh();
    },
  });
  const download = useMutation({
    mutationFn: async (item: Evidence) => ({
      item,
      response: await platformApi.get<Blob>(`/platform/compliance/evidence/${encodeURIComponent(item.id)}/download`, { responseType: "blob" }),
    }),
    onSuccess: ({ item, response }) => saveBlob(response.data, item.fileName || `compliance-evidence-${item.id}`),
  });

  const errors = [summary.error, events.error, evidence.error, controls.error, review.error, download.error].filter(Boolean);
  const metric = summary.data;
  return <section className="module-workspace">
    <div className="module-heading">
      <div><div className="module-kicker"><ShieldCheck size={13}/> PLATFORM SECURITY & COMPLIANCE</div>
        <h1>Security & compliance<span>.</span></h1>
        <p>Review authentication security events and the tenant evidence submitted against internal controls.</p>
      </div>
      <button className="module-refresh" type="button" onClick={() => { void refresh(); }}><RefreshCw size={14}/> Refresh</button>
    </div>
    <div className="module-toolbar">
      <button className={activeTab === "security" ? "module-create" : "module-refresh"} type="button" onClick={() => setActiveTab("security")}><Activity size={14}/> Security events</button>
      <button className={activeTab === "evidence" ? "module-create" : "module-refresh"} type="button" onClick={() => setActiveTab("evidence")}><ClipboardCheck size={14}/> Compliance evidence</button>
    </div>

    {activeTab === "security" ? <>
      <div className="module-toolbar">
        <label>From <input type="date" value={from} max={to} onChange={e => setFrom(e.target.value)}/></label>
        <label>To <input type="date" value={to} min={from} max={new Date().toISOString().slice(0,10)} onChange={e => setTo(e.target.value)}/></label>
        <select value={outcome} onChange={e => setOutcome(e.target.value)}><option value="all">All outcomes</option><option>Success</option><option>Denied</option><option>Failure</option></select>
        <select value={severity} onChange={e => setSeverity(e.target.value)}><option value="all">All severity</option><option>Info</option><option>Warning</option><option>Critical</option></select>
      </div>
      {summary.isLoading ? <div className="module-skeleton"><i/><i/><i/></div> : summary.isError ? <div className="module-empty"><h2>Security summary unavailable</h2><p>Check platform-admin access and backend telemetry migration 040.</p></div> :
        <div className="platform-stats">
          {[
            { label: "Recorded events", value: metric?.total ?? 0 },
            { label: "Denied attempts", value: metric?.denied ?? 0 },
            { label: "Failures", value: metric?.failures ?? 0 },
            { label: "Critical events", value: metric?.critical ?? 0 },
            { label: "Affected tenants", value: metric?.affectedTenants ?? 0 },
          ].map(card => <div className="platform-stat" key={card.label}><div><ShieldAlert size={17}/></div><strong>{card.value}</strong><span>{card.label}</span></div>)}
        </div>
      }
      {events.isLoading ? <div className="module-skeleton"><i/><i/><i/></div> : events.isError ? <div className="module-empty"><h2>Security events unavailable</h2><p>Check platform access and the security event feed.</p></div> :
        <div className="module-table-wrap"><table className="module-table"><thead><tr><th>Event</th><th>Outcome</th><th>Severity</th><th>Identity</th><th>Correlation</th><th>Recorded</th></tr></thead>
          <tbody>{events.data?.map(row=><tr key={text(row,"id")}><td><strong>{text(row,"eventType")}</strong><small>{text(row,"source")}</small></td><td>{text(row,"outcome")}</td><td>{text(row,"severity")}</td><td><small>Tenant: {text(row,"tenantId")}</small><small>User: {text(row,"userId")}</small><small>Entra OID: {text(row,"entraObjectId")}</small></td><td><code>{text(row,"correlationId")}</code></td><td>{date(text(row,"createdAt"))}<small>{row.detailsJson ? String(row.detailsJson) : ""}</small></td></tr>)}</tbody>
        </table></div>
      }
      <p className="hr-policy-note">This feed covers the authentication/session events currently instrumented in the API. It is not a SIEM, does not yet provide real-time alert delivery, and intentionally excludes passwords, tokens, email addresses and raw IP addresses.</p>
    </> : <>
      <div className="module-kicker">INTERNAL CONTROL REGISTER · {controls.data?.length ?? 0} CONTROLS</div>
      {evidence.isLoading ? <div className="module-skeleton"><i/><i/><i/></div> : evidence.isError ? <div className="module-empty"><h2>Compliance queue unavailable</h2><p>Check platform-admin role and migration 040.</p></div> :
        <div className="module-table-wrap"><table className="module-table"><thead><tr><th>Tenant</th><th>Control</th><th>Evidence file</th><th>Integrity</th><th>Status</th><th>Review</th></tr></thead>
          <tbody>{evidence.data?.map(item=><tr key={item.id}>
            <td><strong>{item.tenantName}</strong><small>{item.tenantId}</small></td>
            <td><strong>{item.code}</strong><small>{item.controlTitle}</small></td>
            <td><strong>{item.fileName}</strong><small>{item.description}</small><button type="button" className="module-refresh" onClick={() => download.mutate(item)} disabled={download.isPending}>Download & verify</button></td>
            <td><code>{item.sha256?.slice(0,20)}…</code><small>{Math.round((item.sizeBytes ?? 0)/1024)} KB</small></td>
            <td><span className={`attendance-status ${item.status==="Accepted"?"approved":item.status==="Rejected"?"rejected":"pending"}`}>{item.status}</span></td>
            <td>{item.status==="Submitted" ? <><textarea aria-label="Compliance evidence review rationale" maxLength={2000} placeholder="Mandatory review rationale" value={reviewNotes[item.id]??""} onChange={e=>setReviewNotes(v=>({...v,[item.id]:e.target.value}))}/><div className="module-toolbar"><button type="button" className="module-create" disabled={review.isPending||!(reviewNotes[item.id]??"").trim()} onClick={()=>review.mutate({item,decision:"Accepted"})}><CheckCircle2 size={13}/> Accept</button><button type="button" className="module-refresh" disabled={review.isPending||!(reviewNotes[item.id]??"").trim()} onClick={()=>review.mutate({item,decision:"Rejected"})}><XCircle size={13}/> Reject</button></div></> : <small>{item.reviewNote ?? "Reviewed"} · {date(item.reviewedAt)}</small>}</td>
          </tr>)}</tbody>
        </table></div>
      }
      <p className="hr-policy-note">Platform review is an internal evidence workflow. It does not issue a regulatory certificate or replace independent audit. Accepted evidence remains linked to its stored SHA-256 digest.</p>
    </>}
    {notice && <p className="customer-action-success">{notice}</p>}
    {errors.length > 0 && <p className="customer-action-error">{apiError(errors[0])}</p>}
  </section>;
}
