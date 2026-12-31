"use client";

import {
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  getHomeTabsAction,
  getHomeTabsVisibilityAction,
  setHomeTabsVisibilityAction,
  setHomeTabVisibilityAction,
  saveHomeTabsAction,
} from "@/app/(app)/apps/user/tabs-actions";
import {
  HOME_TAB_NAME_MAX_LENGTH,
  draftFromRows,
  homeTabsDirty,
  newTabDraft,
  type HomeTabDraft,
} from "@/lib/home-tabs";
import { getCitiesAction, type City } from "@/app/(app)/apps/user/cities-actions";
import CityChips from "@/components/cities/CityChips";
import { TabIcon } from "@/components/apps/TabIcon";
import { getDefaultEmoji } from "@/lib/tab-emojis";
import {
  validatePastedIcon,
  validateSvgFile,
  isLikelyIconValue,
} from "@/lib/tab-icon";
import {
  Plus,
  GripVertical,
  AlertCircle,
  Check,
  LayoutGrid,
  Pencil,
  Trash2,
  X,
  ExternalLink,
  Upload,
  Eye,
  EyeOff,
  Save,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";

function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-5 w-9 shrink-0 rounded-full transition-colors outline-none focus-visible:ring-4 focus-visible:ring-coral/25 disabled:opacity-50",
        checked ? "bg-brand" : "bg-line"
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all",
          checked ? "left-[18px]" : "left-0.5"
        )}
      />
    </button>
  );
}

type IconDraft = {
  value: string;
  label: string;
} | null;

function ChangeIconModal({
  open,
  value,
  onSelect,
  onClose,
}: {
  open: boolean;
  value: string;
  onSelect: (name: string) => void;
  onClose: () => void;
}) {
  const [paste, setPaste] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<IconDraft>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const previewValue = draft?.value ?? value;
  const canApply = draft != null;

  const handlePaste = (raw: string) => {
    setPaste(raw);
    setDraft(null);
    if (!raw.trim()) {
      setError(null);
      return;
    }
    const result = validatePastedIcon(raw);
    if (result.ok) {
      setError(null);
      setDraft({
        value: result.value,
        label:
          result.kind === "lucide-url"
            ? "Lucide URL"
            : result.kind === "svg-data-url"
              ? "SVG data URL"
              : "URL",
      });
    } else {
      setError(result.error);
    }
  };

  const handleFile = async (file: File | null | undefined) => {
    if (!file) return;
    setDraft(null);
    setError(null);
    const result = await validateSvgFile(file);
    if (result.ok) {
      setDraft({ value: result.value, label: `SVG · ${file.name}` });
      setPaste("");
    } else {
      setError(result.error);
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-[8px] p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="bg-white rounded-2xl shadow-pop w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Change Icon"
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 shrink-0">
          <div>
            <h3 className="text-lg font-bold text-text-primary">Change Icon</h3>
            <p className="text-xs text-text-secondary mt-0.5">
              Paste a Lucide URL or SVG data URL, or upload an SVG file
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-text-secondary hover:text-text-primary rounded-lg hover:bg-surface transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pb-4 overflow-y-auto min-h-0 flex-1 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-text-secondary mb-1.5">
              Paste URL / SVG Data
            </label>
            <input
              type="text"
              value={paste}
              onChange={(e) => handlePaste(e.target.value)}
              placeholder="https://lucide.dev/icons/coffee or data:image/svg+xml;base64,..."
              autoFocus
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-line bg-white text-text-primary focus:outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all font-mono break-all"
            />
            {error && (
              <p className="text-xs text-red-600 mt-1.5">{error}</p>
            )}
            {draft && (
              <p className="text-xs text-green-600 mt-1.5">
                Ready: {draft.label}
              </p>
            )}
          </div>

          <div className="flex items-center gap-3" aria-hidden="true">
            <div className="h-px flex-1 bg-line" />
            <span className="text-[11px] font-semibold text-text-secondary uppercase tracking-wide">
              or
            </span>
            <div className="h-px flex-1 bg-line" />
          </div>

          <div>
            <span className="block text-xs font-semibold text-text-secondary mb-1.5">
              Upload SVG
            </span>
            <input
              ref={fileRef}
              type="file"
              accept=".svg,image/svg+xml"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-text-primary border border-line rounded-xl hover:bg-surface transition-colors"
            >
              <Upload className="w-4 h-4" />
              Upload SVG
            </button>
            <p className="text-[11px] text-text-secondary mt-1.5">
              .svg only · max 100 KB
            </p>
          </div>

          <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-line bg-surface">
            <span className="w-10 h-10 flex items-center justify-center text-text-primary shrink-0 bg-white rounded-lg border border-line">
              <TabIcon value={previewValue} className="w-6 h-6" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] text-text-secondary">Live Preview</p>
              <p className="text-xs font-semibold text-text-primary truncate">
                {draft ? draft.label : isLikelyIconValue(value) ? "Current icon" : value || "No icon"}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 justify-end px-5 py-4 border-t border-line shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canApply}
            onClick={() => {
              if (draft) onSelect(draft.value);
            }}
            className="px-5 py-2.5 text-[13px] font-bold text-white bg-brand rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all duration-200 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
}

function SortableTabRow({
  tab,
  index,
  onEdit,
  onDelete,
  onToggleVisible,
  toggling,
}: {
  tab: HomeTabDraft;
  index: number;
  onEdit: (tab: HomeTabDraft) => void;
  onDelete: (tab: HomeTabDraft) => void;
  onToggleVisible: (tab: HomeTabDraft) => void;
  toggling: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: tab.clientId });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: transition || "transform 200ms ease",
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group flex items-center gap-3 px-4 py-3 bg-white rounded-xl border border-line ${
        isDragging ? "opacity-50 shadow-lg z-10 relative" : "hover:shadow-sm"
      } transition-shadow`}
    >
      <div
        {...attributes}
        {...listeners}
        className="p-1.5 -ml-1.5 cursor-grab active:cursor-grabbing touch-none text-text-secondary hover:text-text-primary transition-colors"
      >
        <GripVertical className="w-4 h-4" />
      </div>
      <span className="text-xs font-bold text-text-secondary tabular-nums w-5 text-center">
        {index + 1}
      </span>
      <span className="w-8 h-8 flex items-center justify-center text-text-primary">
        <TabIcon value={tab.emoji} className="w-5 h-5" />
      </span>
      {tab.color && (
        <span
          title={`Tab color ${tab.color}`}
          className="w-3 h-3 rounded-full border border-black/10 shrink-0"
          style={{ background: tab.color }}
        />
      )}
      <span className="flex-1 text-sm font-semibold text-text-primary truncate">
        {tab.name}
      </span>
      {tab.id === null && (
        <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700">
          New
        </span>
      )}
      {!tab.visible && (
        <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-gray-500">
          Hidden
        </span>
      )}
      <Switch
        checked={tab.visible}
        disabled={toggling}
        onChange={() => onToggleVisible(tab)}
        label={`${tab.visible ? "Hide" : "Show"} ${tab.name} in the customer app`}
      />
      <button
        onClick={() => onEdit(tab)}
        className="p-2 text-text-secondary hover:text-primary hover:bg-primary/5 rounded-lg transition-colors"
        title="Edit"
      >
        <Pencil className="w-4 h-4" />
      </button>
      <button
        onClick={() => onDelete(tab)}
        className="p-2 text-text-secondary hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
        title="Delete"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );
}

function TabFormModal({
  open,
  initial,
  cities,
  citiesLoading,
  onClose,
  onSubmit,
}: {
  open: boolean;
  initial: HomeTabDraft | null;
  cities: City[];
  citiesLoading: boolean;
  onClose: () => void;
  onSubmit: (
    name: string,
    emoji: string,
    cityIds: string[] | null,
    color: string | null
  ) => void;
}) {
  const startName = initial?.name ?? "";
  const startEmoji =
    initial?.emoji ??
    (startName ? getDefaultEmoji(startName) : "UtensilsCrossed");
  const [name, setName] = useState(startName);
  const [emoji, setEmoji] = useState(startEmoji);
  const [cityIds, setCityIds] = useState<string[] | null>(
    initial?.cityIds ?? null
  );
  const [color, setColor] = useState<string | null>(initial?.color ?? null);
  const [hexDraft, setHexDraft] = useState<string>(initial?.color ?? "");
  const [pickerOpen, setPickerOpen] = useState(false);

  const commitHex = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      setColor(null);
      return;
    }
    const match = trimmed.match(/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
    if (!match) return;
    let hex = match[1];
    if (hex.length === 3) {
      hex = hex
        .split("")
        .map((c) => c + c)
        .join("");
    }
    setColor(`#${hex.toUpperCase()}`);
  };

  const hexInvalid =
    hexDraft.trim() !== "" &&
    !/^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hexDraft.trim());

  const handleNameChange = (value: string) => {
    setName(value);
    if (!initial) {
      const suggestion = getDefaultEmoji(value);
      if (suggestion) setEmoji(suggestion);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[8px]">
      <div className="bg-white rounded-2xl p-6 max-w-md w-full mx-4 shadow-pop">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-bold text-text-primary">
            {initial ? "Edit Tab" : "Create Tab"}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 text-text-secondary hover:text-text-primary rounded-lg hover:bg-surface transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="block mb-4">
          <span className="block text-xs font-semibold text-text-secondary mb-1.5">
            Tab Name
          </span>
          <input
            type="text"
            value={name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="e.g. Pizza"
            autoFocus
            maxLength={HOME_TAB_NAME_MAX_LENGTH}
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-line bg-white text-text-primary focus:outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all"
          />
        </label>

        <label className="block mb-4">
          <span className="block text-xs font-semibold text-text-secondary mb-1.5">
            Icon
          </span>
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-3 px-3.5 py-2.5 rounded-xl border border-line bg-surface min-w-0">
              <span className="w-8 h-8 flex items-center justify-center text-text-primary shrink-0">
                <TabIcon value={emoji} className="w-6 h-6" />
              </span>
              <span className="text-xs text-text-secondary truncate">
                {name || "Tab name"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="px-3.5 py-2.5 text-xs font-bold text-text-primary border border-line rounded-xl hover:bg-surface transition-colors shrink-0"
            >
              Change
            </button>
          </div>
        </label>

        <label className="block mb-4">
          <span className="block text-xs font-semibold text-text-secondary mb-1.5">
            Tab Color
          </span>
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-3 px-3.5 py-2.5 rounded-xl border border-line bg-surface min-w-0">
              <span
                className="w-8 h-8 rounded-lg border border-black/10 shrink-0"
                style={{
                  background: color ?? "linear-gradient(135deg, #7A1240, #6B0A33)",
                }}
              />
              <span className="text-xs text-text-secondary truncate">
                {color ? (
                  <span className="font-mono font-semibold text-text-primary">
                    {color}
                  </span>
                ) : (
                  "Default maroon (no custom color)"
                )}
              </span>
            </div>
            <label
              title="Pick a color for this tab"
              className="relative px-3.5 py-2.5 text-xs font-bold text-text-primary border border-line rounded-xl hover:bg-surface transition-colors shrink-0 cursor-pointer"
            >
              Choose
              <input
                type="color"
                value={color ?? "#7A1240"}
                onChange={(e) => {
                  const next = e.target.value.toUpperCase();
                  setColor(next);
                  setHexDraft(next);
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                aria-label="Pick a tab color"
              />
            </label>
            {color && (
              <button
                type="button"
                onClick={() => {
                  setColor(null);
                  setHexDraft("");
                }}
                title="Use the default palette color"
                className="px-3 py-2 text-xs font-bold text-text-secondary border border-line rounded-xl hover:bg-surface transition-colors shrink-0"
              >
                Reset
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 mt-2">
            <span className="text-xs text-text-secondary shrink-0">Hex:</span>
            <input
              type="text"
              value={hexDraft}
              onChange={(e) => {
                setHexDraft(e.target.value);
                commitHex(e.target.value);
              }}
              placeholder="#RRGGBB"
              spellCheck={false}
              className={`w-32 px-2.5 py-1.5 text-xs font-mono rounded-lg border bg-white text-text-primary focus:outline-none focus:ring-2 transition-all ${
                hexInvalid
                  ? "border-red-300 focus:border-red-400 focus:ring-red-100"
                  : "border-line focus:border-primary/50 focus:ring-primary/10"
              }`}
            />
            {hexInvalid && (
              <span className="text-[11px] font-medium text-red-500">
                Use #RRGGBB or #RGB
              </span>
            )}
          </div>
          <p className="text-[11px] text-text-secondary mt-1.5">
            Each tab can have its own color — pick it or paste a hex value. Leave
            default for the maroon look.
          </p>
        </label>

        <div className="mb-6">
          <CityChips
            value={cityIds}
            onChange={setCityIds}
            cities={cities}
            loading={citiesLoading}
          />
        </div>

        <div className="flex items-center gap-3 justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => onSubmit(name.trim(), emoji, cityIds, color)}
            disabled={!name.trim()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-bold text-white bg-brand rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all duration-200 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-none"
          >
            {initial ? "Update tab" : "Add tab"}
          </button>
        </div>
      </div>

      <ChangeIconModal
        key={pickerOpen ? "open" : "closed"}
        open={pickerOpen}
        value={emoji}
        onSelect={(next) => {
          setEmoji(next);
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}

/**
 * The complete "Home Screen Tabs" manager: visibility switch, create/edit,
 * icon picker, drag-to-reorder and save. Rendered on both the standalone tabs
 * page and the Hero Section page.
 */
export default function HomeTabsManager({
  onChange,
}: {
  /** Reports the live draft (unsaved edits included) to a preview. */
  onChange?: (state: { tabs: HomeTabDraft[]; enabled: boolean }) => void;
} = {}) {
  const [tabs, setTabs] = useState<HomeTabDraft[]>([]);
  const [savedTabs, setSavedTabs] = useState<HomeTabDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [cities, setCities] = useState<City[]>([]);
  const [citiesLoading, setCitiesLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<HomeTabDraft | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState<HomeTabDraft | null>(null);

  const [tabsEnabled, setTabsEnabled] = useState(true);
  const [tabsEnabledLoading, setTabsEnabledLoading] = useState(true);
  const [togglingTabs, setTogglingTabs] = useState(false);
  const [togglingTabId, setTogglingTabId] = useState<string | null>(null);

  // Report the draft (including unsaved edits) so the Hero Section's Live
  // Preview always matches what is on screen here.
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  useEffect(() => {
    onChangeRef.current?.({ tabs, enabled: tabsEnabled });
  }, [tabs, tabsEnabled]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await getHomeTabsAction();
      if (!cancelled && result.ok && result.tabs) {
        const rows = draftFromRows(result.tabs);
        setTabs(rows);
        setSavedTabs(rows);
      }
      if (!cancelled) setLoading(false);
      const citiesResult = await getCitiesAction();
      if (!cancelled && citiesResult.ok && citiesResult.cities) {
        setCities(citiesResult.cities);
      }
      if (!cancelled) setCitiesLoading(false);
      const visibility = await getHomeTabsVisibilityAction();
      if (!cancelled && visibility.ok && typeof visibility.enabled === "boolean") {
        setTabsEnabled(visibility.enabled);
      }
      if (!cancelled) setTabsEnabledLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } })
  );

  const showMessage = (msg: string, isError: boolean) => {
    if (isError) setError(msg);
    else setSuccess(msg);
    setTimeout(() => {
      setError(null);
      setSuccess(null);
    }, 3000);
  };

  const handleToggleTabs = useCallback(
    async (next: boolean) => {
      if (togglingTabs) return;
      setTogglingTabs(true);
      const result = await setHomeTabsVisibilityAction(next);
      setTogglingTabs(false);

      if (!result.ok) {
        showMessage(result.error || "Could not change the tab bar setting.", true);
        return;
      }

      const enabled = result.enabled ?? next;
      setTabsEnabled(enabled);
      showMessage(
        enabled
          ? "Tab bar is ON — the home screen shows it again."
          : "Tab bar is OFF — the whole bar is hidden on the home screen.",
        false
      );
    },
    [togglingTabs]
  );

  /// Toggles one tab's own visibility and saves it immediately (a new,
  /// unsaved tab only updates the draft — there is nothing to persist yet).
  const handleToggleTabVisible = useCallback(
    async (tab: HomeTabDraft) => {
      if (togglingTabId) return;
      const next = !tab.visible;
      const targetId = tab.id;
      setTogglingTabId(tab.clientId);

      // Optimistic update; revert on failure.
      setTabs((prev) =>
        prev.map((row) =>
          row.clientId === tab.clientId ? { ...row, visible: next } : row
        )
      );

      if (!targetId) {
        setTogglingTabId(null);
        return;
      }

      const result = await setHomeTabVisibilityAction({
        id: targetId,
        visible: next,
      });
      setTogglingTabId(null);

      if (!result.ok) {
        setTabs((prev) =>
          prev.map((row) =>
            row.clientId === tab.clientId ? { ...row, visible: tab.visible } : row
          )
        );
        showMessage(result.error || "Could not save the tab visibility.", true);
        return;
      }

      if (result.tab) {
        setSavedTabs((prev) =>
          prev.map((row) =>
            row.id === result.tab!.id
              ? { ...row, visible: result.tab!.is_visible }
              : row
          )
        );
      }
      showMessage(
        next
          ? `"${tab.name}" is now visible in the customer app.`
          : `"${tab.name}" is now hidden in the customer app.`,
        false
      );
    },
    [togglingTabId]
  );

  const dirty = homeTabsDirty(savedTabs, tabs);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const openCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (tab: HomeTabDraft) => {
    setEditing(tab);
    setModalOpen(true);
  };

  const handleSubmit = useCallback(
    (
      name: string,
      emoji: string,
      cityIds: string[] | null,
      color: string | null
    ) => {
      if (!name) return;
      setTabs((prev) =>
        editing
          ? prev.map((tab) =>
              tab.clientId === editing.clientId
                ? { ...tab, name, emoji, cityIds, color }
                : tab
            )
          : [...prev, newTabDraft(name, emoji, cityIds, undefined, color)]
      );
      setModalOpen(false);
      setEditing(null);
    },
    [editing]
  );

  const handleDelete = useCallback(() => {
    if (!deleteConfirm) return;
    setTabs((prev) =>
      prev.filter((tab) => tab.clientId !== deleteConfirm.clientId)
    );
    setDeleteConfirm(null);
  }, [deleteConfirm]);

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setTabs((prev) => {
      const oldIndex = prev.findIndex((tab) => tab.clientId === active.id);
      const newIndex = prev.findIndex((tab) => tab.clientId === over.id);
      if (oldIndex === -1 || newIndex === -1) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
  }, []);

  const handleSave = useCallback(async () => {
    if (saving || !dirty) return;
    setSaving(true);
    setError(null);

    const result = await saveHomeTabsAction(tabs);
    setSaving(false);

    if (!result.ok) {
      showMessage(result.error || "Save failed", true);
      return;
    }

    const rows = draftFromRows(result.tabs ?? []);
    setSavedTabs(rows);
    setTabs(rows);
    showMessage(
      "Changes saved — the customer app picks them up on its next load.",
      false
    );
  }, [saving, dirty, tabs]);

  const handleDiscard = useCallback(() => {
    setTabs(savedTabs);
    setModalOpen(false);
    setDeleteConfirm(null);
    showMessage("Unsaved changes discarded.", false);
  }, [savedTabs]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
        <button
          onClick={handleSave}
          disabled={!dirty || saving}
          title={dirty ? "Save your tab changes" : "No unsaved changes"}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-bold rounded-full border border-line bg-white text-text-primary transition-all duration-200 active:scale-[0.98] hover:bg-surface disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100"
        >
          {saving ? (
            <span aria-hidden="true" className="block h-3.5 w-10 rounded-full skeleton sk-shimmer" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          {saving ? "Saving..." : "Save changes"}
          {dirty && !saving && (
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          )}
        </button>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-bold text-white bg-brand rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all duration-200 active:scale-[0.98]"
        >
          <Plus className="w-4 h-4" />
          Create Tab
        </button>
      </div>

      {error && (
        <div className="notice flex items-center gap-2 px-4 py-3 rounded-xl bg-red-50 text-red-600 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}
      {success && (
        <div className="notice flex items-center gap-2 px-4 py-3 rounded-xl bg-green-50 text-green-600 text-sm">
          <Check className="w-4 h-4 shrink-0" />
          {success}
        </div>
      )}

      <div className="max-w-[560px] flex flex-col gap-4">
        <div className="bg-white rounded-2xl border border-line p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h3 className="flex items-center gap-2 text-[15px] font-semibold text-text-primary">
                {tabsEnabled ? (
                  <Eye className="w-4 h-4 text-brand" />
                ) : (
                  <EyeOff className="w-4 h-4 text-text-secondary" />
                )}
                Show tab bar on home screen
              </h3>
              <p className="text-sm text-text-secondary mt-1">
                The customer app shows these tabs below the location bar. Turn
                this off to remove the whole bar — the search bar moves up under
                the location bar. This switch saves on its own.
              </p>
            </div>
            {tabsEnabledLoading ? (
              <span className="h-5 w-9 shrink-0 animate-pulse rounded-full bg-surface" />
            ) : (
              <Switch
                checked={tabsEnabled}
                onChange={handleToggleTabs}
                disabled={togglingTabs}
                label="Show tab bar on home screen"
              />
            )}
          </div>

          {!tabsEnabledLoading && !tabsEnabled && (
            <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[12px] font-medium leading-relaxed text-amber-700">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                The tab bar is hidden on the customer home screen. Your tabs,
                names and icons are kept — turn this back on to show the exact
                same bar again.
              </span>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-line p-6">
          <div className="mb-4">
            <h3 className="text-[15px] font-semibold text-text-primary">
              Tab Order
            </h3>
            <p className="text-sm text-text-secondary mt-1">
              Drag tabs to reorder. The customer app shows them in this order —
              press <span className="font-semibold">Save changes</span> to apply
              your edits.
            </p>
          </div>

          {loading ? (
            <div className="flex flex-col gap-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="h-12 bg-surface rounded-xl animate-pulse"
                />
              ))}
            </div>
          ) : tabs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <div className="w-14 h-14 mb-4 bg-surface rounded-full flex items-center justify-center">
                <LayoutGrid className="w-7 h-7 text-text-secondary" />
              </div>
              <p className="text-sm text-text-secondary mb-4">
                No tabs yet. Create one to get started.
              </p>
              <button
                onClick={openCreate}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-[13px] font-bold text-white bg-brand rounded-full hover:shadow-lg hover:shadow-primary/25 transition-all duration-200"
              >
                <Plus className="w-4 h-4" />
                Create Tab
              </button>
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={tabs.map((t) => t.clientId)}
                strategy={verticalListSortingStrategy}
              >
                <div className="flex flex-col gap-2.5">
                  {tabs.map((tab, index) => (
                    <SortableTabRow
                      key={tab.clientId}
                      tab={tab}
                      index={index}
                      onEdit={openEdit}
                      onDelete={(t) => setDeleteConfirm(t)}
                      onToggleVisible={handleToggleTabVisible}
                      toggling={togglingTabId === tab.clientId}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}

          {dirty && (
            <div className="mt-5 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-start gap-2 text-[12px] font-semibold leading-relaxed text-amber-800">
                <AlertCircle className="mt-0.5 w-4 h-4 shrink-0" />
                Unsaved changes — the customer app still shows the saved tabs.
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  onClick={handleDiscard}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-white px-3.5 py-2 text-[12px] font-bold text-amber-800 transition-colors hover:bg-amber-100 disabled:opacity-50"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Discard
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-[12px] font-bold text-white transition-all hover:shadow-lg hover:shadow-primary/25 active:scale-[0.98] disabled:opacity-50"
                >
                  {saving ? (
                    <span aria-hidden="true" className="block h-3.5 w-9 rounded-full skeleton sk-shimmer" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  {saving ? "Saving..." : "Save changes"}
                </button>
              </div>
            </div>
          )}

          {tabs.length > 0 && (
            <p className="text-[11px] text-text-secondary mt-4">
              Browse{" "}
              <a
                href="https://lucide.dev/icons"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 font-semibold hover:underline"
                style={{ color: "#F12D35" }}
              >
                Lucide Icons
                <ExternalLink className="w-3 h-3" />
              </a>
            </p>
          )}

          {tabs.length > 0 && (
            <p className="text-xs text-text-secondary mt-2">
              {tabs.length} tab{tabs.length === 1 ? "" : "s"} · Home screen
              scrolls horizontally when there are more than 3.
            </p>
          )}
        </div>
      </div>

      <TabFormModal
        key={modalOpen ? (editing?.clientId ?? "new") : "closed"}
        open={modalOpen}
        initial={editing}
        cities={cities}
        citiesLoading={citiesLoading}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onSubmit={handleSubmit}
      />

      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[8px]">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full mx-4 shadow-pop">
            <h3 className="text-lg font-bold text-text-primary">
              Remove this tab?
            </h3>
            <p className="text-sm text-text-secondary mt-2">
              <span className="font-semibold text-text-primary">
                {deleteConfirm.name}
              </span>{" "}
              will be removed from the home screen once you press{" "}
              <span className="font-semibold">Save changes</span>. The customer
              app keeps showing it until then.
            </p>
            <div className="flex items-center gap-3 mt-6 justify-end">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                className="px-4 py-2 text-sm font-bold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
