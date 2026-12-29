import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Download, FileCheck2, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { useState } from "react";
import { api } from "../../lib/api";

type Evidence = {
  entryId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  sha256: string;
  integrityStatus: string;
  createdAt: string;
};
type PendingDecision = {
  id: string;
  investigationId: string;
  title: string;
  branchId: string;
  employeeId: string;
  employeeName: string;
  findingEntryId: string;
  findingBody: string;
  recommendation: string;
  rationale: string;
  recommendedByUserId: string;
  createdAt: string;
  evidence: Evidence[];
};
type QueueResponse = { items: PendingDecision[]; total: number; page: number; pageSize: number };

function dateLabel(value?: string): string {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleString();
}
function errorMessage(error: unknown): string {
  if (error && typeof error === "object" && "response" in error) {
    const response = (error as { response?: { data?: { message?: string; title?: string } } }).response;
    return response?.data?.message ?? response?.data?.title ?? "The request was rejected.";
  }
  return error instanceof Error ? error.message : "The request failed.";
}
function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function InvestigationDecisionReviewsPage() {
  const client = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const queue = useQuery({
    queryKey: ["hr-investigation-decision-reviews"],
    queryFn: async () => (await api.get<QueueResponse>("/support/investigation-decisions/pending", {
      params: { page: 1, pageSize: 100 },
    })).data,
    retry: false,
  });
  const refresh = () => client.invalidateQueries({ queryKey: ["hr-investigation-decision-reviews"] });
  const review = useMutation({
    mutationFn: async ({ item, decision }: { item: PendingDecision; decision: "Accepted" | "Rejected" }) => {
      const note = (notes[item.id] ?? "").trim();
      if (!note) throw new Error("A reasoned HR review rationale is required.");
      return api.post(`/support/investigation-decisions/${encodeURIComponent(item.id)}/review`, { decision, note });
    },
    onSuccess: async (_response, variables) => {
      setNotes(current => ({ ...current, [variables.item.id]: "" }));
      setNotice(`Recommendation ${variables.decision.toLowerCase()} and recorded in the immutable HR review trail.`);
      await refresh();
    },
  });
  const download = useMutation({
    mutationFn: async ({ item, evidence }: { item: PendingDecision; evidence: Evidence }) => ({
      evidence,
      response: await api.get<Blob>(
        `/support/investigation-decisions/${encodeURIComponent(item.id)}/evidence/${encodeURIComponent(evidence.entryId)}`,
        { responseType: "blob" },
      ),
    }),
    onSuccess: ({ evidence, response }) => {
      saveBlob(response.data, evidence.fileName || `investigation-evidence-${evidence.entryId}`);
      setNotice(`Downloaded ${evidence.fileName}; the backend verified its integrity and appended a custody event.`);
    },
  });

  const items = queue.data?.items ?? [];
  const activeError = queue.error ?? review.error ?? download.error;
  return <section className="module-workspace">
    <div className="module-heading">
      <div>
        <div className="module-kicker"><ShieldCheck size={13}/> INDEPENDENT HR GOVERNANCE</div>
        <h1>Investigation decision reviews<span>.</span></h1>
        <p>Review employee-linked findings and evidence separately from the investigator who made the recommendation.</p>
      </div>
      <button className="module-refresh" type="button" onClick={() => { void refresh(); }} disabled={queue.isFetching}>
        <RefreshCw size={14}/> Refresh
      </button>
    </div>

    <div className="hr-policy-note">
      HR review is limited to pending recommendations in your authorized branch scope. You can inspect case evidence through a controlled, integrity-verified download; this does not grant access to the full investigation workspace.
    </div>

    {queue.isLoading ? <div className="module-skeleton"><i/><i/><i/></div> : queue.isError ? (
      <div className="module-empty">
        <h2>HR review queue unavailable</h2>
        <p>Confirm that your account has investigation.decisions.review and an authorized branch scope.</p>
        <button className="module-refresh" type="button" onClick={() => { void queue.refetch(); }}>Retry</button>
      </div>
    ) : items.length === 0 ? (
      <div className="module-empty">
        <FileCheck2 size={24}/>
        <h2>No independent reviews pending</h2>
        <p>New recommendations from another authorized user will appear here.</p>
      </div>
    ) : (
      <div className="investigation-queue">
        {items.map(item => (
          <article className="investigation-panel" key={item.id}>
            <div className="module-heading">
              <div>
                <div className="module-kicker">PENDING RECOMMENDATION · {dateLabel(item.createdAt)}</div>
                <h2>{item.title}</h2>
                <p>{item.employeeName} · Employee {item.employeeId}</p>
              </div>
              <span className="attendance-status pending">{item.recommendation}</span>
            </div>
            <div className="investigation-subject">
              <strong>Finding</strong>
              <span>{item.findingBody}</span>
              <small>Finding reference: {item.findingEntryId}</small>
              <strong>Investigator recommendation</strong>
              <span>{item.rationale}</span>
              <small>Submitted by user {item.recommendedByUserId} · Branch {item.branchId}</small>
            </div>

            <div className="investigation-evidence">
              <strong><FileCheck2 size={14}/> Supporting evidence ({item.evidence?.length ?? 0})</strong>
              {!item.evidence?.length ? <small>No uploaded binary evidence is attached to this investigation.</small> :
                item.evidence.map(file => (
                  <div className="module-toolbar" key={file.entryId}>
                    <div>
                      <strong>{file.fileName}</strong>
                      <small>{file.contentType} · {Math.round(file.sizeBytes / 1024)} KB · {file.integrityStatus}</small>
                      <small>SHA-256: <code>{file.sha256}</code></small>
                    </div>
                    <button className="module-refresh" type="button" disabled={download.isPending}
                      onClick={() => download.mutate({ item, evidence: file })}>
                      <Download size={13}/> Download & verify
                    </button>
                  </div>
                ))
              }
            </div>

            <form className="investigation-note-form" onSubmit={event => { event.preventDefault(); }}>
              <label>Independent HR review rationale
                <textarea required maxLength={2000} value={notes[item.id] ?? ""}
                  onChange={event => setNotes(current => ({ ...current, [item.id]: event.target.value }))}
                  placeholder="Explain the policy, evidence and proportionality basis for your independent review."/>
              </label>
              <div className="module-toolbar">
                <button className="module-create" type="button" disabled={review.isPending || !(notes[item.id] ?? "").trim()}
                  onClick={() => review.mutate({ item, decision: "Accepted" })}>
                  <CheckCircle2 size={14}/> Accept recommendation
                </button>
                <button className="module-refresh" type="button" disabled={review.isPending || !(notes[item.id] ?? "").trim()}
                  onClick={() => review.mutate({ item, decision: "Rejected" })}>
                  <XCircle size={14}/> Reject recommendation
                </button>
              </div>
            </form>
          </article>
        ))}
      </div>
    )}
    {notice && <p className="customer-action-success">{notice}</p>}
    {activeError && <p className="customer-action-error">{errorMessage(activeError)}</p>}
  </section>;
}
