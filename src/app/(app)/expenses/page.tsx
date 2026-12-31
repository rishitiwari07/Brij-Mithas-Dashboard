"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Pencil, Plus, Tags, Trash2, Wallet, Receipt, CheckCircle2, AlertCircle } from "lucide-react";
import { usePageAccess } from "@/components/PermissionsProvider";
import {
  createExpense, createExpenseCategory, deleteExpense, deleteExpenseCategory,
  getExpenseCategories, getExpenses, updateExpense, updateExpenseCategory,
  type Expense, type ExpenseCategory,
} from "./actions";

const METHODS = ["UPI", "Cash", "Card", "Bank Transfer", "Other"] as const;

type FormState = { id?: string; date: string; category_id: string; vendor: string; amount: string; method: string; status: "paid" | "pending"; notes: string };

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function monthStartIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}
function inr(n: number) {
  return `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export default function ExpensesPage() {
  const { canEdit } = usePageAccess("Expenses");
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [rows, setRows] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [from, setFrom] = useState(monthStartIso());
  const [to, setTo] = useState(todayIso());
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [form, setForm] = useState<FormState | null>(null);
  const [catForm, setCatForm] = useState<{ id?: string; name: string } | null>(null);
  const [busy, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [cats, exps] = await Promise.all([
        getExpenseCategories(),
        getExpenses({ from, to, categoryId: categoryFilter || undefined, status: statusFilter || undefined }),
      ]);
      setCategories(cats);
      setRows(exps);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to load expenses.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []); // eslint-disable-line

  const filtered = rows; // server-filtered
  const total = useMemo(() => filtered.reduce((s, r) => s + r.amount, 0), [filtered]);
  const paid = useMemo(() => filtered.filter(r => r.status === "paid").reduce((s, r) => s + r.amount, 0), [filtered]);
  const pending = total - paid;

  function openNew() {
    setMsg(null);
    setForm({ date: todayIso(), category_id: categories[0]?.id ?? "", vendor: "", amount: "", method: "UPI", status: "paid", notes: "" });
  }
  function openEdit(r: Expense) {
    setMsg(null);
    setForm({ id: r.id, date: r.date, category_id: r.category_id, vendor: r.vendor, amount: String(r.amount), method: r.method, status: r.status, notes: r.notes });
  }

  function saveExpense() {
    if (!form) return;
    startTransition(async () => {
      const payload = { category_id: form.category_id, vendor: form.vendor, amount: Number(form.amount), date: form.date, method: form.method, status: form.status, notes: form.notes };
      const res = form.id ? await updateExpense(form.id, payload) : await createExpense(payload);
      if ("error" in res && res.error) { setMsg(res.error); return; }
      setForm(null); setMsg(null); await load();
    });
  }

  function removeExpense(id: string) {
    if (!confirm("Delete this expense?")) return;
    startTransition(async () => {
      const res = await deleteExpense(id);
      if ("error" in res && res.error) { setMsg(res.error); return; }
      await load();
    });
  }

  function saveCategory() {
    if (!catForm) return;
    startTransition(async () => {
      const res = catForm.id ? await updateExpenseCategory(catForm.id, catForm.name) : await createExpenseCategory(catForm.name);
      if ("error" in res && res.error) { setMsg(res.error); return; }
      setCatForm(null); await load();
    });
  }

  function removeCategory(id: string) {
    if (!confirm("Delete this category?")) return;
    startTransition(async () => {
      const res = await deleteExpenseCategory(id);
      if ("error" in res && res.error) { setMsg(res.error); return; }
      await load();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Expenses</h1>
          <p className="mt-1 text-sm text-text-secondary">Track restaurant operating expenses by category, vendor and month.</p>
        </div>
        {canEdit && (
          <div className="flex gap-2">
            <button onClick={() => { setMsg(null); setCatForm({ name: "" }); }} className="inline-flex items-center gap-2 rounded-lg border border-divider bg-white px-3 py-2 text-sm font-medium text-text-primary hover:bg-surface-hover">
              <Tags className="h-4 w-4" /> Categories
            </button>
            <button onClick={openNew} className="inline-flex items-center gap-2 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white hover:opacity-95">
              <Plus className="h-4 w-4" /> Add expense
            </button>
          </div>
        )}
      </div>

      {msg && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{msg}</div>}
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Total spent" value={inr(total)} icon={<Wallet className="h-5 w-5 text-brand" />} />
        <StatCard title="Paid" value={inr(paid)} icon={<CheckCircle2 className="h-5 w-5 text-green-600" />} />
        <StatCard title="Pending" value={inr(pending)} icon={<AlertCircle className="h-5 w-5 text-orange-500" />} />
        <StatCard title="Entries" value={String(filtered.length)} icon={<Receipt className="h-5 w-5 text-blue-600" />} />
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-divider bg-white p-4">
        <label className="text-sm">
          <div className="mb-1 font-medium text-text-secondary">From</div>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-lg border border-divider px-3 py-2 text-sm" />
        </label>
        <label className="text-sm">
          <div className="mb-1 font-medium text-text-secondary">To</div>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-lg border border-divider px-3 py-2 text-sm" />
        </label>
        <label className="text-sm">
          <div className="mb-1 font-medium text-text-secondary">Category</div>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="rounded-lg border border-divider px-3 py-2 text-sm min-w-[180px]">
            <option value="">All categories</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="text-sm">
          <div className="mb-1 font-medium text-text-secondary">Status</div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-divider px-3 py-2 text-sm">
            <option value="">All</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
          </select>
        </label>
        <button onClick={() => void load()} disabled={busy} className="rounded-lg border border-divider bg-white px-3 py-2 text-sm font-medium hover:bg-surface-hover disabled:opacity-60">Apply</button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-divider bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-surface-hover text-left text-text-secondary">
            <tr>
              <th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">Category</th>
              <th className="px-4 py-3 font-semibold">Vendor</th>
              <th className="px-4 py-3 font-semibold">Amount</th>
              <th className="px-4 py-3 font-semibold">Method</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Notes</th>
              {canEdit && <th className="px-4 py-3 font-semibold">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td className="px-4 py-8 text-center text-text-muted" colSpan={canEdit ? 8 : 7}>Loading expenses...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td className="px-4 py-8 text-center text-text-muted" colSpan={canEdit ? 8 : 7}>No expenses found for this filter.</td></tr>
            ) : filtered.map((r) => (
              <tr key={r.id} className="border-t border-divider">
                <td className="px-4 py-3 text-text-secondary">{r.date}</td>
                <td className="px-4 py-3 font-medium text-text-primary">{r.category_name}</td>
                <td className="px-4 py-3 text-text-secondary">{r.vendor || "—"}</td>
                <td className="px-4 py-3 font-semibold text-text-primary">{inr(r.amount)}</td>
                <td className="px-4 py-3 text-text-secondary">{r.method}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${r.status === "paid" ? "bg-green-50 text-green-700" : "bg-orange-50 text-orange-700"}`}>
                    {r.status === "paid" ? "Paid" : "Pending"}
                  </span>
                </td>
                <td className="px-4 py-3 text-text-secondary max-w-[240px] truncate" title={r.notes}>{r.notes || "—"}</td>
                {canEdit && (
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button onClick={() => openEdit(r)} className="rounded-md p-1.5 text-text-secondary hover:bg-surface-hover hover:text-text-primary" aria-label="Edit"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => removeExpense(r.id)} className="rounded-md p-1.5 text-red-500 hover:bg-red-50" aria-label="Delete"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {form && (
        <Modal title={form.id ? "Edit expense" : "Add expense"} onClose={() => setForm(null)}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm"><div className="mb-1 font-medium">Date</div><input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} className="w-full rounded-lg border border-divider px-3 py-2" /></label>
            <label className="text-sm"><div className="mb-1 font-medium">Category</div>
              <select value={form.category_id} onChange={e => setForm({ ...form, category_id: e.target.value })} className="w-full rounded-lg border border-divider px-3 py-2">
                <option value="">Select category</option>
                {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="text-sm"><div className="mb-1 font-medium">Vendor / platform</div><input value={form.vendor} onChange={e => setForm({ ...form, vendor: e.target.value })} className="w-full rounded-lg border border-divider px-3 py-2" placeholder="e.g. Hostinger" /></label>
            <label className="text-sm"><div className="mb-1 font-medium">Amount (₹)</div><input type="number" min="0" step="1" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} className="w-full rounded-lg border border-divider px-3 py-2" /></label>
            <label className="text-sm"><div className="mb-1 font-medium">Payment method</div>
              <select value={form.method} onChange={e => setForm({ ...form, method: e.target.value })} className="w-full rounded-lg border border-divider px-3 py-2">
                {METHODS.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
            <label className="text-sm"><div className="mb-1 font-medium">Status</div>
              <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value as "paid" | "pending" })} className="w-full rounded-lg border border-divider px-3 py-2">
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
              </select>
            </label>
            <label className="text-sm sm:col-span-2"><div className="mb-1 font-medium">Notes</div><textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} className="w-full rounded-lg border border-divider px-3 py-2" rows={3} placeholder="Invoice ref, renewal date, etc." /></label>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => setForm(null)} className="rounded-lg border border-divider px-4 py-2 text-sm font-medium">Cancel</button>
            <button onClick={saveExpense} disabled={busy} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60">{busy ? "Saving..." : (form.id ? "Save changes" : "Add expense")}</button>
          </div>
        </Modal>
      )}

      {catForm && (
        <Modal title={catForm.id ? "Edit category" : "Add category"} onClose={() => setCatForm(null)}>
          <label className="text-sm block"><div className="mb-1 font-medium">Name</div><input value={catForm.name} onChange={e => setCatForm({ ...catForm, name: e.target.value })} className="w-full rounded-lg border border-divider px-3 py-2" placeholder="e.g. Salaries" /></label>
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => setCatForm(null)} className="rounded-lg border border-divider px-4 py-2 text-sm font-medium">Cancel</button>
            <button onClick={saveCategory} disabled={busy} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60">{busy ? "Saving..." : "Save"}</button>
          </div>
          {!catForm.id && categories.length > 0 && (
            <div className="mt-6 border-t border-divider pt-4">
              <div className="mb-2 text-sm font-semibold text-text-primary">Existing categories</div>
              <div className="space-y-2">
                {categories.map(c => (
                  <div key={c.id} className="flex items-center justify-between rounded-lg border border-divider px-3 py-2 text-sm">
                    <span>{c.name}</span>
                    <div className="flex gap-2">
                      <button onClick={() => setCatForm({ id: c.id, name: c.name })} className="text-text-secondary hover:text-text-primary"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => removeCategory(c.id)} className="text-red-500 hover:text-red-700"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

function StatCard({ title, value, icon }: { title: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-divider bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm font-medium text-text-secondary">{title}</div>
        {icon}
      </div>
      <div className="mt-2 text-2xl font-bold text-text-primary">{value}</div>
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-text-primary">{title}</h2>
          <button onClick={onClose} className="rounded-md px-2 py-1 text-sm text-text-secondary hover:bg-surface-hover">Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}
