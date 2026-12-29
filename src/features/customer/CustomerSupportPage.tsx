import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, MessageSquare, Plus, RefreshCw, Send, ShieldCheck, Ticket } from "lucide-react";
import { api } from "../../lib/api";

type Row = Record<string, unknown>;
type TicketDetail = { ticket?: Row; messages?: Row[] };
type Draft = { subject: string; description: string; category: string; priority: "Low" | "Normal" | "High" };
const initialDraft: Draft = { subject: "", description: "", category: "Account", priority: "Normal" };

function rowsOf(value: unknown): Row[] {
  if (Array.isArray(value)) return value as Row[];
  if (value && typeof value === "object" && Array.isArray((value as { items?: unknown }).items)) {
    return (value as { items: Row[] }).items;
  }
  return [];
}
function value(row: Row | undefined, ...keys: string[]): string {
  if (!row) return "—";
  for (const key of keys) {
    const item = row[key];
    if (item !== undefined && item !== null && item !== "") return String(item);
  }
  return "—";
}
function errorText(error: unknown): string {
  if (error && typeof error === "object" && "response" in error) {
    const response = (error as { response?: { data?: { message?: string; title?: string } } }).response;
    return response?.data?.message ?? response?.data?.title ?? "The request could not be completed.";
  }
  return "The request could not be completed. Please retry.";
}

export default function CustomerSupportPage() {
  const client = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(initialDraft);
  const [reply, setReply] = useState("");
  const queue = useQuery({
    queryKey: ["customer-support-tickets"],
    queryFn: async () => rowsOf((await api.get("/support/tickets/me")).data),
  });
  const detail = useQuery<TicketDetail>({
    queryKey: ["customer-support-ticket", selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => (await api.get(`/support/tickets/${encodeURIComponent(selectedId!)}`)).data as TicketDetail,
  });
  const create = useMutation({
    mutationFn: async () => {
      if (draft.subject.trim().length < 3 || draft.description.trim().length < 3) {
        throw new Error("Enter a subject and description with at least three characters.");
      }
      return api.post("/support/tickets", {
        subject: draft.subject.trim(),
        description: draft.description.trim(),
        category: draft.category,
        priority: draft.priority,
      });
    },
    onSuccess: async response => {
      setDraft(initialDraft);
      await client.invalidateQueries({ queryKey: ["customer-support-tickets"] });
      const id = (response.data as { id?: string }).id;
      if (id) setSelectedId(id);
    },
  });
  const sendReply = useMutation({
    mutationFn: async () => {
      if (!selectedId || reply.trim().length < 3) throw new Error("Enter a reply with at least three characters.");
      return api.post(`/support/tickets/${encodeURIComponent(selectedId)}/messages`, {
        body: reply.trim(),
        isInternal: false,
      });
    },
    onSuccess: async () => {
      setReply("");
      await Promise.all([
        client.invalidateQueries({ queryKey: ["customer-support-ticket", selectedId] }),
        client.invalidateQueries({ queryKey: ["customer-support-tickets"] }),
      ]);
    },
  });
  const ticket = detail.data?.ticket;
  const messages = detail.data?.messages ?? [];
  const status = value(ticket, "status", "state");
  const closed = status.toLowerCase() === "closed";

  return (
    <section className="module-workspace">
      <div className="module-heading">
        <div>
          <div className="module-kicker"><ShieldCheck size={13}/> CUSTOMER SUPPORT</div>
          <h1>My support requests<span>.</span></h1>
          <p>Send a request to your service team and follow the replies in your own customer account.</p>
        </div>
        <button className="module-refresh" onClick={() => queue.refetch()} disabled={queue.isFetching}>
          <RefreshCw size={14}/> Refresh
        </button>
      </div>

      <form className="module-empty" style={{ textAlign: "left" }} onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); create.mutate(); }}>
        <div className="module-kicker"><Plus size={13}/> NEW REQUEST</div>
        <div className="module-form-grid">
          <label>Subject<input required minLength={3} maxLength={180} value={draft.subject} onChange={event => setDraft(current => ({ ...current, subject: event.target.value }))} placeholder="What do you need help with?"/></label>
          <label>Category<select value={draft.category} onChange={event => setDraft(current => ({ ...current, category: event.target.value }))}><option>Account</option><option>Visit</option><option>Billing</option><option>Access</option><option>Other</option></select></label>
          <label>Priority<select value={draft.priority} onChange={event => setDraft(current => ({ ...current, priority: event.target.value as Draft["priority"] }))}><option value="Low">Low</option><option value="Normal">Normal</option><option value="High">High</option></select></label>
          <label>Description<textarea required minLength={3} maxLength={5000} value={draft.description} onChange={event => setDraft(current => ({ ...current, description: event.target.value }))} placeholder="Describe what happened and what help you need."/></label>
        </div>
        {create.isError && <p className="module-form-error" role="alert">{create.error instanceof Error ? create.error.message : errorText(create.error)}</p>}
        <button className="module-create" type="submit" disabled={create.isPending}>{create.isPending ? "Submitting…" : "Submit support request"}</button>
      </form>

      {selectedId ? (
        <div className="module-empty" style={{ textAlign: "left" }}>
          <div className="module-modal-head">
            <div><span>REQUEST DETAILS</span><h2>{value(ticket, "subject")}</h2></div>
            <button className="module-refresh" onClick={() => setSelectedId(null)}><ArrowLeft size={14}/> Back to requests</button>
          </div>
          {detail.isLoading ? <div className="module-skeleton"><i/><i/></div>
            : detail.isError || !ticket ? <div role="alert" className="module-form-error">This support request could not be loaded. It may no longer be available to this account.</div>
            : <>
              <p>{value(ticket, "description")}</p>
              <p><strong>Status:</strong> {status} · <strong>Priority:</strong> {value(ticket, "priority")} · <strong>Category:</strong> {value(ticket, "category")}</p>
              <div className="schedule-list">
                {messages.map((message, index) => <article className="schedule-row" key={String(message.id ?? index)}>
                  <div className="schedule-icon"><MessageSquare size={17}/></div>
                  <div className="schedule-main"><strong>{String(message.isInternal ?? false) ? "Support team" : value(message, "authorUserId")}</strong><span>{value(message, "body")}</span><small>{value(message, "createdAt")}</small></div>
                </article>)}
                {messages.length === 0 && <p>No replies yet. Your service team will respond here.</p>}
              </div>
              {closed ? <p>This request is closed. You can open a new request if you need more help.</p>
                : <form onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); sendReply.mutate(); }}>
                  <label>Your reply<textarea required minLength={3} maxLength={5000} value={reply} onChange={event => setReply(event.target.value)} placeholder="Write a message to the support team."/></label>
                  {sendReply.isError && <p className="module-form-error" role="alert">{errorText(sendReply.error)}</p>}
                  <button className="module-create" disabled={sendReply.isPending}><Send size={14}/> {sendReply.isPending ? "Sending…" : "Send reply"}</button>
                </form>}
            </>}
        </div>
      ) : (
        <div className="module-workspace">
          {queue.isLoading ? <div className="module-skeleton"><i/><i/><i/></div>
            : queue.isError ? <div className="module-empty"><Ticket size={22}/><h2>Support requests unavailable</h2><p>{errorText(queue.error)}</p><button className="module-refresh" onClick={() => queue.refetch()}>Retry</button></div>
            : (queue.data ?? []).length === 0 ? <div className="module-empty"><Ticket size={22}/><h2>No support requests yet</h2><p>Your submitted requests and replies will appear here.</p></div>
            : <div className="schedule-list">{(queue.data ?? []).map((item, index) => <button className="investigation-case-row" key={String(item.id ?? index)} onClick={() => setSelectedId(String(item.id))}>
              <div className="investigation-case-icon"><Ticket size={17}/></div>
              <div><strong>{value(item, "subject")}</strong><span>{value(item, "category")} · {value(item, "priority")}</span><small>{value(item, "updatedAt", "createdAt")}</small></div>
              <span className="attendance-status pending">{value(item, "status")}</span>
            </button>)}</div>}
        </div>
      )}
    </section>
  );
}
