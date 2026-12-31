"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Inbox,
  LifeBuoy,
  Plus,
  Search,
  ShoppingBag,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Btn } from "@/components/ui/Btn";
import { Field, TextareaField } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/States";
import { TableRowsSkeleton } from "@/components/ui/loading";
import { usePagePermissions } from "@/components/PermissionsProvider";
import { canEditPage } from "@/lib/page-access";
import { cn } from "@/lib/utils";
import { timeAgo } from "@/lib/format";
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  TICKET_PRIORITIES,
  ticketNeedsAttention,
  type SupportTicket,
  type TicketPriority,
  type TicketStatus,
} from "./shared";
import {
  createCustomerRequest,
  getSupportCategories,
  getSupportCounts,
  getSupportTickets,
} from "./actions";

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
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap",
        className
      )}
    >
      {children}
    </span>
  );
}

const TABS: Array<{ value: TicketStatus | "all"; label: string }> = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In Progress" },
  { value: "waiting", label: "Waiting" },
  { value: "resolved", label: "Resolved" },
  { value: "closed", label: "Closed" },
];

type Counts = Record<TicketStatus, number>;

function activeCount(counts: Counts | undefined): number {
  if (!counts) return 0;
  return counts.open + counts.in_progress + counts.waiting;
}

export default function SupportPage() {
  const router = useRouter();
  const permissions = usePagePermissions();
  const canEdit = canEditPage(permissions, "Help & Support");

  const [tab, setTab] = useState<TicketStatus | "all">("all");
  const [search, setSearch] = useState("");
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [orderCode, setOrderCode] = useState("");
  const [category, setCategory] = useState("General");
  const [priority, setPriority] = useState<TicketPriority>("high");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError("");
      try {
        const [rows, nextCounts] = await Promise.all([
          getSupportTickets({ status: tab, search: search || undefined }),
          getSupportCounts(),
        ]);
        setTickets(rows);
        setCounts(nextCounts);
      } catch (e) {
        if (!silent) setError(e instanceof Error ? e.message : "Could not load requests.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [tab, search]
  );

  useEffect(() => {
    const t = setTimeout(() => void load(), search ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  // Silent refresh so an app-side reply shows up without a page reload.
  useEffect(() => {
    const id = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void load(true);
      }
    }, 30_000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    void getSupportCategories().then((c) => {
      setCategories(c);
      if (c.length && !c.includes(category)) setCategory(c[0]);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetForm = () => {
    setCustomerName("");
    setPhone("");
    setOrderCode("");
    setPriority("high");
    setCategory(categories[0] ?? "General");
    setMessage("");
    setFormError("");
  };

  const submitCustomerRequest = async () => {
    if (saving) return;
    if (!/^[6-9]\d{9}$/.test(phone.replace(/\D/g, "").slice(-10))) {
      setFormError("Enter a valid 10-digit mobile number.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const { id } = await createCustomerRequest({
        customerName: customerName.trim() || undefined,
        phone,
        orderCode: orderCode.trim() || undefined,
        category: category || "General",
        priority,
        message,
      });
      setCreateOpen(false);
      resetForm();
      router.push(`/support/${id}`);
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Could not create the request.");
    } finally {
      setSaving(false);
    }
  };

  const active = useMemo(() => activeCount(counts ?? undefined), [counts]);

  return (
    <div>
      <PageHeader
        title="Help & Support"
        description="Customer requests raised from your app — read the order, reply and resolve."
        actions={
          <>
            <Pill className="tint-red">{active} active</Pill>
            {canEdit && (
              <Btn
                icon={Plus}
                onClick={() => {
                  resetForm();
                  setCreateOpen(true);
                }}
              >
                New request
              </Btn>
            )}
          </>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-full border border-line bg-surface p-1">
          {TABS.map((t) => (
            <button
              key={t.value}
              onClick={() => setTab(t.value)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold whitespace-nowrap transition-colors",
                tab === t.value ? "bg-brand text-white" : "text-ink2 hover:bg-surface3"
              )}
            >
              {t.label}
              {counts && t.value !== "all" && (
                <span
                  className={cn(
                    "tabular-nums",
                    tab === t.value ? "text-white/80" : "text-muted"
                  )}
                >
                  {counts[t.value]}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="relative ml-auto w-full sm:w-72">
          <Search
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search requests, codes, mobile…"
            className="neo-field h-10 w-full rounded-full border border-line bg-field pr-3.5 pl-9 text-sm text-ink outline-none transition-all placeholder:text-muted focus:border-brand focus:ring-4 focus:ring-brand/10"
          />
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="hidden grid-cols-[1.7fr_0.9fr_0.9fr_1fr_0.8fr] gap-3 border-b border-line bg-surface3 px-5 py-3 text-[11px] font-semibold tracking-wider text-muted uppercase sm:grid">
          <span>Ticket</span>
          <span>Order</span>
          <span>Priority</span>
          <span>Status</span>
          <span>Updated</span>
        </div>

        {loading ? (
          <TableRowsSkeleton rows={5} cols={5} />
        ) : error ? (
          <EmptyState icon={LifeBuoy} title="Could not load requests" description={error} />
        ) : tickets.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title="No customer requests yet"
            description="When a customer contacts you from the app, the request appears here with their order and the full conversation."
            action={
              canEdit ? (
                <Btn
                  icon={Plus}
                  onClick={() => {
                    resetForm();
                    setCreateOpen(true);
                  }}
                >
                  New request
                </Btn>
              ) : undefined
            }
          />
        ) : (
          <ul>
            {tickets.map((t) => {
              const attention = ticketNeedsAttention(t);
              return (
                <li key={t.id}>
                  <button
                    onClick={() => router.push(`/support/${t.id}`)}
                    className="grid w-full grid-cols-1 gap-3 border-b border-line px-5 py-4 text-left transition-colors last:border-b-0 hover:bg-surface3 sm:grid-cols-[1.7fr_0.9fr_0.9fr_1fr_0.8fr] sm:items-center"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl tint-blue">
                        <Users size={15} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[13.5px] font-bold text-ink">
                            {t.subject}
                          </span>
                          {attention && (
                            <span className="shrink-0 rounded-full tint-red px-2 py-0.5 text-[10px] font-semibold">
                              Needs reply
                            </span>
                          )}
                        </div>
                        <div className="truncate font-mono text-[11.5px] text-muted">
                          {t.code}
                          {(t.customer_name || t.customer_phone) && (
                            <span className="ml-2 font-sans">
                              {t.customer_name || t.customer_phone}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 sm:block">
                      <span className="text-[11px] font-semibold text-muted sm:hidden">
                        Order
                      </span>
                      {t.order_code ? (
                        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink2">
                          <ShoppingBag size={13} className="text-muted" />
                          {t.order_code}
                        </span>
                      ) : (
                        <span className="text-[12.5px] text-muted">—</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 sm:block">
                      <span className="text-[11px] font-semibold text-muted sm:hidden">
                        Priority
                      </span>
                      <Pill className={PRIORITY_TONE[t.priority]}>
                        {PRIORITY_LABELS[t.priority]}
                      </Pill>
                    </div>

                    <div className="flex items-center gap-2 sm:block">
                      <span className="text-[11px] font-semibold text-muted sm:hidden">
                        Status
                      </span>
                      <Pill className={STATUS_TONE[t.status]}>{STATUS_LABELS[t.status]}</Pill>
                    </div>

                    <span className="text-[12px] text-muted">{timeAgo(t.updated_at)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Modal
        open={createOpen}
        onClose={() => !saving && setCreateOpen(false)}
        title="New customer request"
        description="Raise a request on behalf of a customer (e.g. from a phone call). It appears in the same inbox as app-raised requests."
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Customer name (optional)"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="As written in the app"
            />
            <Field
              label="Mobile number"
              value={phone}
              onChange={(e) =>
                setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
              }
              placeholder="98765 43210"
              inputMode="numeric"
            />
          </div>
          <Field
            label="Order code (optional)"
            value={orderCode}
            onChange={(e) => setOrderCode(e.target.value)}
            placeholder="e.g. ORD-123456"
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-ink2">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="neo-field h-10 w-full rounded-xl border border-line bg-field px-3 text-sm text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
              >
                {(categories.length ? categories : ["General"]).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-ink2">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TicketPriority)}
                className="neo-field h-10 w-full rounded-xl border border-line bg-field px-3 text-sm text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
              >
                {TICKET_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <TextareaField
            label="What happened?"
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe the customer's issue and what they expect."
          />
          {formError && <p className="text-[13px] font-medium text-danger">{formError}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <Btn variant="soft" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </Btn>
            <Btn onClick={submitCustomerRequest} loading={saving} disabled={!message.trim()}>
              Create request
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}
