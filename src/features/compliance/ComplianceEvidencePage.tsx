import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileCheck2, FileUp, RefreshCw, ShieldCheck } from "lucide-react";
import { api } from "../../lib/api";
import { validateComplianceEvidenceFile } from "./compliancePolicy";

type Row = Record<string, unknown>;
type Control = { id: string; code: string; framework: string; title: string; description: string; owner: string };
type Branch = { id: string; name: string; code?: string };
type Evidence = { id: string; controlId: string; code: string; title: string; branchId: string | null; fileName: string; contentType: string; sizeBytes: number; sha256: string; description: string; status: string; reviewedAt?: string | null; reviewNote?: string | null; createdAt: string };

function rowsOf(value: unknown): Row[] {
  if (Array.isArray(value)) return value as Row[];
  if (value && typeof value === "object" && Array.isArray((value as { items?: unknown }).items))
    return (value as { items: Row[] }).items;
  return [];
}
function date(value?: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleString();
}
function errorMessage(error: unknown): string {
  if (error && typeof error === "object" && "response" in error) {
    const response = (error as { response?: { data?: { message?: string; title?: string } } }).response;
    return response?.data?.message ?? response?.data?.title ?? "The compliance request was rejected.";
  }
  return error instanceof Error ? error.message : "The compliance request failed.";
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

export default function ComplianceEvidencePage() {
  const client = useQueryClient();
  const [controlId, setControlId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState("all");
  const [notice, setNotice] = useState("");

  const controls = useQuery({
    queryKey: ["compliance-controls"],
    queryFn: async () => rowsOf((await api.get("/compliance/controls")).data) as Control[],
    retry: false,
  });
  const branches = useQuery({
    queryKey: ["compliance-branches"],
    queryFn: async () => rowsOf((await api.get("/compliance/branches")).data) as Branch[],
    retry: false,
  });
  const evidence = useQuery({
    queryKey: ["compliance-evidence", status],
    queryFn: async () => rowsOf((await api.get("/compliance/evidence", {
      params: status === "all" ? { page: 1, pageSize: 100 } : { page: 1, pageSize: 100, status },
    })).data) as Evidence[],
    retry: false,
  });
  const refresh = async () => Promise.all([
    client.invalidateQueries({ queryKey: ["compliance-controls"] }),
    client.invalidateQueries({ queryKey: ["compliance-evidence"] }),
  ]);

  const upload = useMutation({
    mutationFn: async () => {
      if (!controlId) throw new Error("Choose an internal control.");
      const selectedFile = file;
      if (!selectedFile) throw new Error("Choose a PDF, PNG or JPEG evidence file.");
      const fileError = validateComplianceEvidenceFile(selectedFile);
      if (fileError) throw new Error(fileError);
      if (description.trim().length === 0 || description.trim().length > 2000)
        throw new Error("Enter an evidence description of up to 2,000 characters.");
      const data = new FormData();
      data.append("file", selectedFile);
      data.append("controlId", controlId);
      if (branchId.trim()) data.append("branchId", branchId.trim());
      if (description.trim()) data.append("description", description.trim());
      return api.post("/compliance/evidence", data);
    },
    onSuccess: async () => {
      setFile(null);
      setDescription("");
      setBranchId("");
      setNotice("Evidence submitted for platform review. Submission is not a certification.");
      await refresh();
    },
  });
  const download = useMutation({
    mutationFn: async (item: Evidence) => {
      const response = await api.get(`/compliance/evidence/${encodeURIComponent(item.id)}/download`, { responseType: "blob" });
      return { item, response };
    },
    onSuccess: ({ item, response }) => saveBlob(response.data, item.fileName || `compliance-evidence-${item.id}`),
  });

  const controlsList = controls.data ?? [];
  const items = evidence.data ?? [];
  const errors = [controls.error, evidence.error, upload.error, download.error].filter(Boolean);

  return <section className="module-workspace">
    <div className="module-heading">
      <div>
        <div className="module-kicker"><ShieldCheck size={13}/> INTERNAL CONTROL EVIDENCE</div>
        <h1>Privacy & compliance<span>.</span></h1>
        <p>Submit branch or tenant evidence against the internal control register, then track platform review status.</p>
      </div>
      <button className="module-refresh" type="button" onClick={() => { void refresh(); }}><RefreshCw size={14}/> Refresh</button>
    </div>

    <div className="module-card">
      <div className="module-card-heading"><div><h2>Submit control evidence</h2><p>Only PDF, PNG and JPEG up to 25 MB are accepted. Files are scanned and SHA-256 hashed before storage.</p></div><FileUp size={19}/></div>
      <form className="investigation-note-form" onSubmit={event => { event.preventDefault(); upload.mutate(); }}>
        <label>Internal control
          <select required value={controlId} onChange={event => setControlId(event.target.value)}>
            <option value="">Select a control</option>
            {controlsList.map(item => <option key={item.id} value={item.id}>{item.code} · {item.title}</option>)}
          </select>
        </label>
        <label>Branch scope (optional for tenant-wide evidence)
          <select value={branchId} onChange={event => setBranchId(event.target.value)}>
            <option value="">Tenant-wide evidence</option>
            {(branches.data ?? []).map(branch => <option key={branch.id} value={branch.id}>{branch.name}{branch.code ? ` · ${branch.code}` : ""}</option>)}
          </select>
        </label>
        <label>Evidence description
          <textarea required maxLength={2000} value={description} onChange={event => setDescription(event.target.value)} placeholder="Describe the control period, process and what the file supports."/>
        </label>
        <label>Evidence file
          <input required type="file" accept="application/pdf,image/png,image/jpeg" onChange={event => setFile(event.target.files?.[0] ?? null)}/>
        </label>
        <button className="module-create" disabled={upload.isPending || !file || !controlId || !description.trim()}>
          <FileCheck2 size={14}/> {upload.isPending ? "Scanning and submitting…" : "Submit evidence"}
        </button>
      </form>
      <p className="hr-policy-note">This is an internal control evidence register. A submission or platform acceptance does not issue an ISO, SOC or other regulatory certificate, and does not replace independent assessment.</p>
    </div>

    <div className="module-toolbar">
      <div className="module-kicker">SUBMITTED EVIDENCE</div>
      <select value={status} onChange={event => setStatus(event.target.value)}>
        <option value="all">All statuses</option><option value="Submitted">Submitted</option><option value="Accepted">Accepted</option><option value="Rejected">Rejected</option>
      </select>
    </div>
    {controls.isLoading || branches.isLoading || evidence.isLoading ? <div className="module-skeleton"><i/><i/><i/></div> : controls.isError || evidence.isError ?
      <div className="module-empty"><h2>Compliance evidence unavailable</h2><p>Check your documents.read permission and backend deployment.</p><button className="module-refresh" onClick={() => { void refresh(); }}>Retry</button></div> :
      items.length === 0 ? <div className="module-empty"><FileCheck2 size={24}/><h2>No evidence submitted</h2><p>Submit a control document to begin the review trail.</p></div> :
      <div className="module-table-wrap"><table className="module-table">
        <thead><tr><th>Control</th><th>Evidence</th><th>Status</th><th>Submitted</th><th>Integrity</th><th/></tr></thead>
        <tbody>{items.map(item => <tr key={item.id}>
          <td><strong>{item.code}</strong><small>{item.title}</small></td>
          <td><strong>{item.fileName}</strong><small>{item.description}</small></td>
          <td><span className={`attendance-status ${item.status === "Accepted" ? "approved" : item.status === "Rejected" ? "rejected" : "pending"}`}>{item.status}</span>
            {item.reviewNote && <small>{item.reviewNote}</small>}</td>
          <td>{date(item.createdAt)}</td>
          <td><code>{item.sha256?.slice(0, 16) ?? "—"}…</code><small>{Math.round((item.sizeBytes ?? 0) / 1024)} KB</small></td>
          <td><button className="module-refresh" type="button" disabled={download.isPending} onClick={() => download.mutate(item)}>Download</button></td>
        </tr>)}</tbody>
      </table></div>
    }
    {notice && <p className="customer-action-success">{notice}</p>}
    {errors.length > 0 && <p className="customer-action-error">{errorMessage(errors[0])}</p>}
  </section>;
}
