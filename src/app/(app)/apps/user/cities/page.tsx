"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import {
  getCitiesAction,
  createCityAction,
  renameCityAction,
  setCityActiveAction,
  deleteCityAction,
  type City,
} from "../cities-actions";
import {
  ArrowLeft,
  Plus,
  Trash2,
  AlertCircle,
  Check,
  MapPin,
  Pencil,
} from "lucide-react";

export default function CitiesPage() {
  const [cities, setCities] = useState<City[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const showMessage = (msg: string, isError = false) => {
    if (isError) setError(msg);
    else setSuccess(msg);
    setTimeout(() => {
      setError(null);
      setSuccess(null);
    }, 3000);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await getCitiesAction();
      if (!cancelled && result.ok && result.cities) setCities(result.cities);
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCreate = useCallback(async () => {
    if (!newName.trim() || creating) return;
    setCreating(true);
    setError(null);
    const result = await createCityAction(newName);
    setCreating(false);
    if (result.ok && result.city) {
      setCities((prev) => [...prev, result.city!]);
      setNewName("");
      showMessage(`"${result.city.name}" added.`);
    } else {
      showMessage(result.error || "Failed to add city.", true);
    }
  }, [newName, creating]);

  const handleRename = useCallback(async () => {
    if (!editingId || !editName.trim()) return;
    setSavingId(editingId);
    setError(null);
    const result = await renameCityAction(editingId, editName);
    setSavingId(null);
    if (result.ok && result.city) {
      const saved = result.city;
      setCities((prev) =>
        prev.map((c) => (c.id === saved.id ? saved : c))
      );
      setEditingId(null);
      showMessage("City updated.");
    } else {
      showMessage(result.error || "Failed to rename city.", true);
    }
  }, [editingId, editName]);

  const handleToggle = useCallback(async (city: City) => {
    setError(null);
    const result = await setCityActiveAction(city.id, !city.is_active);
    if (result.ok && result.city) {
      const saved = result.city;
      setCities((prev) => prev.map((c) => (c.id === saved.id ? saved : c)));
    } else {
      showMessage(result.error || "Failed to update city.", true);
    }
  }, []);

  const handleDelete = useCallback(async () => {
    if (!deleteId) return;
    setSavingId(deleteId);
    const result = await deleteCityAction(deleteId);
    setSavingId(null);
    setDeleteId(null);
    if (result.ok) {
      setCities((prev) => prev.filter((c) => c.id !== deleteId));
      showMessage("City deleted.");
    } else {
      showMessage(result.error || "Failed to delete city.", true);
    }
  }, [deleteId]);

  return (
    <DashboardLayout fullWidth>
      <div className="flex flex-col gap-4 mb-6">
        <div>
          <Link
            href="/apps/user"
            className="inline-flex items-center gap-1.5 text-sm text-text-secondary hover:text-primary transition-colors mb-2"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to User App
          </Link>
          <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight leading-tight">
            Cities
          </h1>
          <p className="text-sm text-text-secondary mt-1.5">
            Service cities used to target tabs, categories, and products on the
            customer app. A customer sees content allowed for their saved
            address city; items with no cities selected show everywhere.
          </p>
        </div>

        {error && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-red-50 text-red-600 text-sm max-w-[720px]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}
        {success && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-green-50 text-green-700 text-sm max-w-[720px]">
            <Check className="w-4 h-4 shrink-0" />
            {success}
          </div>
        )}
      </div>

      <div className="max-w-[720px] flex flex-col gap-4">
        <div className="bg-white rounded-2xl border border-line p-5">
          <div className="flex items-center gap-2 mb-3">
            <MapPin className="w-4 h-4 text-primary" />
            <h2 className="text-[15px] font-semibold text-text-primary">
              Add a city
            </h2>
          </div>
          <div className="flex gap-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreate();
              }}
              placeholder='e.g. "Shikohabad"'
              className="flex-1 h-[40px] px-3.5 text-[13px] font-medium bg-white border border-line rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/15 focus:border-primary/50 transition-all"
            />
            <button
              onClick={handleCreate}
              disabled={creating || !newName.trim()}
              className="inline-flex items-center gap-1.5 h-[40px] px-4 text-[13px] font-bold text-white bg-primary rounded-xl hover:bg-primary-dark transition-all active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" />
              {creating ? "Adding…" : "Add"}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl border border-line p-6 animate-pulse">
            <div className="h-4 w-32 bg-surface rounded mb-4" />
            <div className="h-10 w-full bg-surface rounded-lg" />
          </div>
        ) : cities.length === 0 ? (
          <div className="bg-white rounded-2xl border border-line p-6 text-sm text-text-secondary">
            No cities yet. Add one to start targeting content by location.
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-line overflow-hidden">
            <ul className="divide-y divide-divider">
              {cities.map((city) => {
                const isEditing = editingId === city.id;
                const isDeleting = deleteId === city.id;
                return (
                  <li
                    key={city.id}
                    className="flex flex-wrap items-center gap-3 px-5 py-3"
                  >
                    {isEditing ? (
                      <>
                        <input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleRename();
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          autoFocus
                          className="flex-1 min-w-[160px] h-[36px] px-3 text-[13px] font-medium bg-white border border-primary/50 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/15"
                        />
                        <button
                          onClick={handleRename}
                          disabled={savingId === city.id || !editName.trim()}
                          className="text-[12px] font-bold text-white bg-primary px-3 h-[32px] rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-40"
                        >
                          Save
                        </button>
                        <button
                          onClick={() => setEditingId(null)}
                          className="text-[12px] font-semibold text-text-secondary hover:text-text-primary transition-colors"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => {
                            setEditingId(city.id);
                            setEditName(city.name);
                          }}
                          className="flex-1 min-w-[160px] text-left text-[14px] font-semibold text-text-primary hover:text-primary transition-colors truncate"
                          title="Rename city"
                        >
                          {city.name}
                          <Pencil className="w-3 h-3 inline ml-1.5 text-text-secondary" />
                        </button>

                        <button
                          onClick={() => handleToggle(city)}
                          className={`relative w-[40px] h-[22px] rounded-full transition-colors ${
                            city.is_active
                              ? "bg-primary"
                              : "bg-line2"
                          }`}
                          title={
                            city.is_active
                              ? "Active — customers in this city get targeted content"
                              : "Inactive — never matches a customer"
                          }
                        >
                          <span
                            className={`absolute top-[2px] w-[18px] h-[18px] bg-white rounded-full shadow transition-all ${
                              city.is_active ? "left-[20px]" : "left-[2px]"
                            }`}
                          />
                        </button>

                        {isDeleting ? (
                          <>
                            <button
                              onClick={handleDelete}
                              disabled={savingId === city.id}
                              className="text-[12px] font-bold text-white bg-red-600 px-3 h-[32px] rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
                            >
                              {savingId === city.id ? "Deleting…" : "Confirm"}
                            </button>
                            <button
                              onClick={() => setDeleteId(null)}
                              className="text-[12px] font-semibold text-text-secondary hover:text-text-primary transition-colors"
                            >
                              Keep
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => setDeleteId(city.id)}
                            className="p-2 rounded-lg text-text-secondary hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="Delete city"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {cities.length > 0 && (
          <p className="text-[12px] text-text-secondary">
            {cities.length} cit{cities.length === 1 ? "y" : "ies"} ·{" "}
            {cities.filter((c) => c.is_active).length} active
          </p>
        )}
      </div>
    </DashboardLayout>
  );
}
