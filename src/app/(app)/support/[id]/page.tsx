"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  ImagePlus,
  Lock,
  MessageSquare,
  Phone,
  Send,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { SupportPhoto } from "@/components/support/SupportPhoto";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Btn } from "@/components/ui/Btn";
import { TextareaField } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/States";
import { PageSkeleton } from "@/components/ui/loading";
import { usePagePermissions } from "@/components/PermissionsProvider";
import { canEditPage, isPageManager } from "@/lib/page-access";
import { cn } from "@/lib/utils";
import { fmtDateTime, timeAgo } from "@/lib/format";
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type SupportEvent,
  type SupportMessage,
  type SupportTicket,
  type TicketPriority,
  type TicketStatus,
} from "../shared";
import {
  addSupportMessage,
  getSupportEvents,
  getSupportMessages,
  getSupportTicket,
  setSupportTicketStatus,
  updateSupportTicketPriority,
  uploadSupportImageAction,
} from "../actions";

/** One bundle fetch: ticket + conversation + history. Pure (no React state). */
async function fetchTicketBundle(id: string): Promise<{
  ticket: SupportTicket | null;
  messages: SupportMessage[];
  events: SupportEvent[];
}> {
  const ticket = await getSupportTicket(id);
  if (!ticket) return { ticket: null, messages: [], events: [] };
  const [messages, events] = await Promise.all([
    getSupportMessages(ticket.id),
    getSupportEvents(ticket.id),
  ]);
  return { ticket, messages, events };
}

const STATUS_TONE: Record<TicketStatus, string> = {
  open: "tint-blue",
  in_progress: "tint-amber",
  waiting: "tint-orange",
  resolved: "tint-green",
  closed: "bg-surface3 text-muted",
};

const PRIORITY_TONE: Record<TicketPriority, string> = {
  critical: "tint-red",
  high: "tint-orange",
  medium: "tint-blue",
  low: "bg-surface3 text-muted",
};

function Pill({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-[11.5px] font-semibold whitespace-nowrap",
        className
      )}
    >
      {children}
    </span>
  );
}

/** +91 98765 43210 — the number as the customer typed it, neatly grouped. */
function formatPhone(value?: string | null): string {
  const digits = (value || "").replace(/\D/g, "");
  const ten = digits.slice(-10);
  if (ten.length !== 10) return value || "—";
  return `+91 ${ten.slice(0, 5)} ${ten.slice(5)}`;
}

export default function TicketPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const permissions = usePagePermissions();
  const canEdit = canEditPage(permissions, "Help & Support");
  // Ticket ownership / category / lifecycle (status, priority) moves are
  // manager-only per Role & Access.
  const canManage = isPageManager(permissions, "Help & Support");

  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [events, setEvents] = useState<SupportEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [reply, setReply] = useState("");
  const [replyImage, setReplyImage] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [sending, setSending] = useState(false);
  const [moving, setMoving] = useState(false);
  const [updatingPriority, setUpdatingPriority] = useState(false);
  const [error, setError] = useState("");
  const imageInput = useRef<HTMLInputElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    try {
      const { ticket: t, messages: m, events: e } = await fetchTicketBundle(params.id);
      setTicket(t);
      setMessages(m);
      setEvents(e);
    } catch {
      /* keep the current view — the next poll retries */
    }
  }, [params.id]);

  useEffect(() => {
    let cancelled = false;
    fetchTicketBundle(params.id)
      .then(({ ticket: t, messages: m, events: e }) => {
        if (cancelled) return;
        setTicket(t);
        setMessages(m);
        setEvents(e);
        setError("");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Could not load the ticket.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  // Keep the conversation live: a customer reply lands here without a refresh.
  useEffect(() => {
    const id = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void refresh();
      }
    }, 15_000);
    return () => clearInterval(id);
  }, [refresh]);

  // Chat behaviour: start on the newest message and follow new ones. Keyed on
  // the count only, so a poll that returns the same thread never moves a reader
  // who scrolled up to read history.
  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const attachImage = async (file: File | undefined) => {
    if (!file || uploadingImage) return;
    setUploadingImage(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const result = await uploadSupportImageAction(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setReplyImage(result.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload the photo.");
    } finally {
      setUploadingImage(false);
    }
  };

  const send = async () => {
    const body = reply.trim();
    if (sending || uploadingImage || (!body && !replyImage)) return;
    setSending(true);
    setError("");
    try {
      await addSupportMessage({
        ticketId: params.id,
        body,
        imageUrl: replyImage,
      });
      await refresh();
      setReply("");
      setReplyImage(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the reply.");
    } finally {
      setSending(false);
    }
  };

  const moveStatus = async (status: TicketStatus) => {
    if (moving) return;
    setMoving(true);
    setError("");
    try {
      await setSupportTicketStatus({ ticketId: params.id, status });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the request.");
    } finally {
      setMoving(false);
    }
  };

  const movePriority = async (priority: TicketPriority) => {
    if (updatingPriority || priority === ticket?.priority) return;
    setUpdatingPriority(true);
    setError("");
    try {
      await updateSupportTicketPriority({ ticketId: params.id, priority });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the priority.");
    } finally {
      setUpdatingPriority(false);
    }
  };

  if (loading) {
    return (
      <Card className="py-6">
        <PageSkeleton variant="detail" />
      </Card>
    );
  }

  if (!ticket) {
    return (
      <Card>
        <EmptyState
          icon={MessageSquare}
          title="Ticket not found"
          description="It may have been removed, or it belongs to another restaurant."
          action={
            <Btn variant="soft" icon={ArrowLeft} onClick={() => router.push("/support")}>
              Back to Support
            </Btn>
          }
        />
      </Card>
    );
  }

  const closed = ticket.status === "closed";
  const backHref = "/support";

  // Which side of the conversation is "us": the restaurant writes as `agent`,
  // the customer as `customer`.
  const isOurs = (m: SupportMessage) => m.role === "agent";

  const details: Array<[string, string]> = [
    ["Code", ticket.code],
    ["Source", "Customer app"],
    ["Status", STATUS_LABELS[ticket.status]],
    ["Priority", PRIORITY_LABELS[ticket.priority]],
    ["Category", ticket.category],
    ["Customer", ticket.customer_name || "App customer"],
    ["Mobile", formatPhone(ticket.customer_phone)],
    ["Order", ticket.order_code || "Not linked"],
    ["Created", fmtDateTime(ticket.created_at)],
    ["Updated", fmtDateTime(ticket.updated_at)],
  ];

  return (
    <div>
      <PageHeader
        title={ticket.subject}
        description={`${ticket.code} · opened ${timeAgo(ticket.created_at)}`}
        actions={
          <>
            <Pill className={PRIORITY_TONE[ticket.priority]}>
              {PRIORITY_LABELS[ticket.priority]}
            </Pill>
            <Pill className={STATUS_TONE[ticket.status]}>{STATUS_LABELS[ticket.status]}</Pill>
            <Btn variant="soft" icon={ArrowLeft} onClick={() => router.push(backHref)}>
              Back
            </Btn>
          </>
        }
      />

      {error && (
        <div className="notice mb-4 rounded-2xl tint-red px-4 py-3 text-[13px] font-medium">{error}</div>
      )}

      {(
        <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl border border-line bg-surface2 px-4 py-3 text-[13px] text-ink2">
          <span className="flex items-center gap-2">
            <User size={14} className="text-muted" />
            {ticket.customer_name || "App customer"}
          </span>
          <span className="flex items-center gap-2">
            <Phone size={14} className="text-muted" />
            {formatPhone(ticket.customer_phone)}
          </span>
          {ticket.order_code && (
            <span className="flex items-center gap-2">
              <ShoppingBag size={14} className="text-muted" />
              {ticket.order_code}
            </span>
          )}
        </div>
      )}

      {closed && (
        <div className="mb-5 flex items-center gap-3 rounded-2xl border border-line bg-surface2 px-4 py-3 text-[13px] text-ink2">
          <Lock size={16} className="shrink-0 text-muted" />
          <span>
            This request is <b className="text-ink">Closed</b>. The customer can
            reopen it from the app at any time.
          </span>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <Card className="flex h-[calc(100dvh-17rem)] max-h-[860px] min-h-[460px] flex-col p-5">
            <div className="mb-4 flex shrink-0 items-center justify-between">
              <h3 className="flex items-center gap-2 text-[15px] font-bold text-ink">
                <MessageSquare size={16} /> Conversation
              </h3>
              <span className="text-[12.5px] text-muted">{messages.length} messages</span>
            </div>

            <div ref={threadRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
              {messages.map((m) => {
                const mine = isOurs(m);
                const fallbackName = mine ? "Your team" : "Customer";
                // A photo-only reply carries a placeholder body; the image says it all.
                const photoOnly =
                  !!m.image_url && m.body.trim() === "Photo attached";
                return (
                  <div
                    key={m.id}
                    className={cn("flex", mine && "justify-end")}
                  >
                    <div
                      className={cn(
                        "max-w-[78%] rounded-2xl px-4 py-3",
                        mine ? "bg-surface2/70" : "tint-orange"
                      )}
                    >
                      <div className="mb-1 flex flex-wrap items-center gap-2 text-[12px]">
                        <span className="font-bold text-ink">{m.from_name || fallbackName}</span>
                        <span className="text-muted">{timeAgo(m.created_at)}</span>
                        {!mine && (
                          <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[10.5px] font-semibold text-brand">
                            Customer
                          </span>
                        )}
                      </div>
                      {!photoOnly && (
                        <p className="text-[13.5px] leading-relaxed whitespace-pre-wrap text-ink2">
                          {m.body}
                        </p>
                      )}
                      {m.image_url && <SupportPhoto src={m.image_url} />}
                    </div>
                  </div>
                );
              })}
              {messages.length === 0 && <p className="text-[13px] text-muted">No messages yet.</p>}
            </div>

            <div className="mt-4 shrink-0 border-t border-line pt-4">
              {closed ? (
                <p className="text-[13px] text-muted">
                  This request is closed. You can reopen it above if the customer replies.
                </p>
              ) : !canEdit ? (
                <p className="text-[13px] text-muted">You have view-only access to Support.</p>
              ) : (
                <>
                  <TextareaField
                    label="Reply"
                    rows={3}
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="Reply to the customer…"
                  />

                  {replyImage && (
                    <div className="mt-3 flex items-center gap-3">
                      <div className="relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={replyImage}
                          alt="Attached photo"
                          className="h-16 w-16 rounded-xl border border-line object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setReplyImage(null)}
                          aria-label="Remove photo"
                          className="absolute -right-2 -top-2 grid h-5 w-5 place-items-center rounded-full bg-ink text-white shadow transition hover:opacity-90"
                        >
                          <X size={11} strokeWidth={3} />
                        </button>
                      </div>
                      <span className="text-[12.5px] text-muted">Photo attached</span>
                    </div>
                  )}

                  <input
                    ref={imageInput}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void attachImage(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />

                  <div className="mt-3 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => imageInput.current?.click()}
                      disabled={uploadingImage || sending}
                      aria-label="Attach a photo"
                      title="Attach a photo"
                      className="neo-control inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-glass text-ink2 transition-all duration-150 outline-none hover:border-line2 hover:bg-surface3 hover:text-ink focus-visible:ring-4 focus-visible:ring-coral/25 disabled:pointer-events-none disabled:opacity-50"
                    >
                      {uploadingImage ? (
                        <span aria-hidden="true" className="block h-4 w-6 rounded-full skeleton sk-shimmer" />
                      ) : (
                        <ImagePlus size={17} />
                      )}
                    </button>
                    <Btn
                      icon={Send}
                      onClick={send}
                      loading={sending}
                      disabled={uploadingImage || (!reply.trim() && !replyImage)}
                    >
                      Send reply
                    </Btn>
                  </div>
                </>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-5 xl:h-[calc(100dvh-17rem)] xl:max-h-[860px] xl:min-h-[460px] xl:overflow-y-auto xl:pr-1">
          <Card className="p-5">
            <h3 className="mb-4 text-[15px] font-bold text-ink">Ticket details</h3>
            <div className="space-y-2.5 rounded-2xl bg-surface2/70 p-4 text-[13px]">
              {details.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <span className="text-muted">{k}</span>
                  <span className="text-right font-semibold text-ink">{v}</span>
                </div>
              ))}
            </div>
            {canEdit && !canManage && (
              <div className="mt-4 rounded-2xl bg-surface2/70 px-4 py-3 text-[12.5px] text-muted">
                Only managers can change ticket status or priority.
              </div>
            )}
            {canManage && (
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4">
                <div>
                  <label className="mb-1.5 block text-[13px] font-semibold text-ink2">
                    Status
                  </label>
                  <select
                    value={ticket.status}
                    onChange={(e) => void moveStatus(e.target.value as TicketStatus)}
                    disabled={moving}
                    className="neo-field h-10 w-full rounded-xl border border-line bg-field px-3 text-sm text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/10 disabled:opacity-50"
                  >
                    {TICKET_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-semibold text-ink2">
                    Priority
                  </label>
                  <select
                    value={ticket.priority}
                    onChange={(e) => void movePriority(e.target.value as TicketPriority)}
                    disabled={updatingPriority}
                    className="neo-field h-10 w-full rounded-xl border border-line bg-field px-3 text-sm text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/10 disabled:opacity-50"
                  >
                    {TICKET_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY_LABELS[p]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h3 className="mb-4 flex items-center gap-2 text-[15px] font-bold text-ink">
              <Clock size={15} /> History
            </h3>
            <ol className="relative space-y-4 border-l border-line pl-4">
              {events.map((h) => (
                <li key={h.id} className="relative">
                  <span className="absolute top-1 -left-[22px] h-2.5 w-2.5 rounded-full bg-brand ring-4 ring-brand/15" />
                  <div className="text-[13px] font-semibold text-ink">{h.text}</div>
                  <div className="text-[11.5px] text-muted">{fmtDateTime(h.created_at)}</div>
                </li>
              ))}
              {events.length === 0 && <p className="text-[13px] text-muted">No history yet.</p>}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
