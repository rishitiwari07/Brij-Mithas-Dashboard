"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  AlertCircle,
  Check,
  ChevronRight,
  GripHorizontal,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  Megaphone,
  Pencil,
  Save,
  SlidersHorizontal,
  Truck,
  Percent,
} from "lucide-react";
import { Btn } from "@/components/ui/Btn";
import { ConfirmDialog } from "@/components/ui/Modal";
import { usePageAccess } from "@/components/PermissionsProvider";
import {
  USER_APP_CARD_TITLES,
  isValidUserAppCardOrder,
  type UserAppCardId,
} from "@/lib/user-app-cards";
import { saveUserAppCardOrder } from "@/app/(app)/apps/user/card-order-actions";
import { cn } from "@/lib/utils";

const PAGE = "User App";

interface ConfigCard {
  title: string;
  description: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CONFIG_CARDS: Record<UserAppCardId, ConfigCard> = {
  home_banners: {
    title: "Hero Section",
    description: "Manage promotional banners displayed on the customer home screen.",
    href: "/apps/user/home-banners",
    icon: LayoutDashboard,
  },
  promotional_banner: {
    title: "Section 3",
    description:
      "Upload and manage promotional banners displayed below product cards in the customer app.",
    href: "/apps/user/promotional-banners",
    icon: Megaphone,
  },
  section_1: {
    title: "Section 1",
    description:
      "Configure the category rail: how many cards show in line 1 and line 2, and their sequence.",
    href: "/apps/user/section-1",
    icon: LayoutGrid,
  },
  section_2: {
    title: "Section 2",
    description:
      "Configure the Section 2 product section — headings, layout, displayed items, badges, and card appearance. No auto mode, no defaults.",
    href: "/apps/user/section-2",
    icon: Layers,
  },
  section_4: {
    title: "Section 4",
    description:
      "Configure the four promotional cards at the end of the home feed — title and image per card.",
    href: "/apps/user/section-4",
    icon: LayoutGrid,
  },
  section_5: {
    title: "Section 5",
    description:
      "Configure the single full-width promotional banner below the four-card strip — one image only.",
    href: "/apps/user/section-5",
    icon: LayoutGrid,
  },
  section_6: {
    title: "Section 6",
    description:
      "Manage the product sections below Section 5 - drag to set their order, choose how many products each menu shows, hide any menu with a toggle, and set per-product badges like Best Seller.",
    href: "/apps/user/section-6",
    icon: LayoutGrid,
  },
  section_7: {
    title: "Section 7",
    description:
      "Upload end-of-feed banners: each banner is assigned to exactly one tab and shows at the very end of that tab's home feed.",
    href: "/apps/user/section-7",
    icon: LayoutGrid,
  },
  delivery_charges: {
    title: "Delivery Charges",
    description:
      "Configure how delivery charges are applied to customer orders — free delivery, a fixed charge, or free above an order value.",
    href: "/apps/user/delivery-charges",
    icon: Truck,
  },
  taxes: {
    title: "Taxes",
    description:
      "Configure the tax percentage applied to customer orders, or turn taxes off entirely.",
    href: "/apps/user/taxes",
    icon: Percent,
  },
  limits: {
    title: "Limits",
    description:
      "Maximum quantity per product, Cash-on-Delivery threshold and which online payment methods appear at checkout.",
    href: "/apps/user/limits",
    icon: SlidersHorizontal,
  },
};

/**
 * One reorderable configuration card.
 *
 * The card itself (link, icon, chevron, copy, padding) is unchanged: the wrapper
 * is only the grid cell the sortable transform is applied to, and the grab
 * handle appears above the card's top edge in edit mode. The link is made inert
 * while editing so a drag cannot open a sub-screen by accident.
 */
function SortableCard({
  id,
  editing,
  busy,
  isOver,
  children,
}: {
  id: UserAppCardId;
  editing: boolean;
  busy: boolean;
  isOver: boolean;
  children: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: !editing || busy,
  });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition: transition ?? undefined }}
      className={cn(
        "relative min-w-0",
        isDragging && "z-10 opacity-70",
        isOver && !isDragging && "rounded-2xl outline outline-2 -outline-offset-2 outline-primary/30"
      )}
    >
      {editing && (
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${USER_APP_CARD_TITLES[id]}`}
          className="absolute -top-2.5 left-1/2 z-20 flex h-6 w-10 -translate-x-1/2 cursor-grab touch-none items-center justify-center rounded-full border border-line bg-white text-text-secondary outline-none transition-colors hover:text-primary focus-visible:ring-4 focus-visible:ring-primary/20 active:cursor-grabbing"
        >
          <GripHorizontal size={14} />
        </button>
      )}
      <div className={cn("h-full", editing && "pointer-events-none select-none")}>{children}</div>
    </div>
  );
}

/**
 * The User App hub's cards.
 *
 * They render in the order this restaurant saved (`app_settings` key
 * `user_app_card_order`), read on the server so the first paint already has it.
 * A member with `edit` on the User App page can drag them into a new sequence
 * and save; outside edit mode the screen is exactly the hub it has always been.
 */
export default function UserAppCards({ initialOrder }: { initialOrder: UserAppCardId[] }) {
  const { canEdit } = usePageAccess(PAGE);

  const [order, setOrder] = useState<UserAppCardId[]>(initialOrder);
  const [baseline, setBaseline] = useState<UserAppCardId[]>(initialOrder);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [overId, setOverId] = useState<UserAppCardId | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const dirty = useMemo(() => order.join(",") !== baseline.join(","), [order, baseline]);

  const startEditing = () => {
    setBaseline(order);
    setError("");
    setEditing(true);
  };

  const exitEditing = () => {
    setOrder(baseline);
    setEditing(false);
    setError("");
    setConfirmCancel(false);
  };

  const requestCancel = () => {
    if (saving) return;
    if (dirty) {
      setConfirmCancel(true);
      return;
    }
    setEditing(false);
    setError("");
  };

  const saveOrder = async () => {
    if (saving) return;

    if (!isValidUserAppCardOrder(order)) {
      setError("That card order is not valid. Reload the page and try again.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const result = await saveUserAppCardOrder(order);
      if (!result.ok) {
        // Stay in edit mode with the proposed order so a retry needs no redo.
        setError(result.error ?? "Could not save the User App layout.");
        return;
      }
      const next = result.order ?? order;
      setOrder(next);
      setBaseline(next);
      setEditing(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch {
      setError("Could not save the User App layout. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleDragOver = (event: DragOverEvent) =>
    setOverId((event.over?.id as UserAppCardId) ?? null);
  const handleDragEnd = (event: DragEndEvent) => {
    setOverId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setOrder((prev) => {
      const from = prev.indexOf(active.id as UserAppCardId);
      const to = prev.indexOf(over.id as UserAppCardId);
      if (from === -1 || to === -1) return prev;
      return arrayMove(prev, from, to);
    });
  };

  return (
    <>
      <div className="flex flex-col gap-4 mb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-text-primary tracking-tight leading-tight">
            USER APP
          </h1>
          <p className="text-sm text-text-secondary mt-1.5">
            Configure settings for the customer-facing mobile app.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canEdit && !editing && (
            <Btn variant="soft" size="sm" icon={Pencil} onClick={startEditing}>
              Edit
            </Btn>
          )}

          {editing && (
            <>
              <Btn variant="ghost" size="sm" onClick={requestCancel} disabled={saving}>
                Cancel
              </Btn>
              <Btn
                variant="primary"
                size="sm"
                icon={Save}
                onClick={saveOrder}
                loading={saving}
              >
                Save Changes
              </Btn>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="notice mb-4 flex items-center gap-2 rounded-2xl tint-red px-4 py-3 text-[13px] font-medium">
          <AlertCircle size={16} className="shrink-0" />
          {error}
        </div>
      )}

      <div className="max-w-[1260px]">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setOverId(null)}
        >
          <SortableContext items={order} strategy={rectSortingStrategy}>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {order.map((id) => {
                const card = CONFIG_CARDS[id];
                const Icon = card.icon;
                return (
                  <SortableCard
                    key={id}
                    id={id}
                    editing={editing}
                    busy={saving}
                    isOver={overId === id}
                  >
                    <Link
                      href={card.href}
                      className="group block h-full bg-white rounded-2xl border border-line p-5 hover:shadow-md hover:border-primary/30 transition-all duration-200"
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className="p-2 bg-primary/5 rounded-lg group-hover:bg-primary/10 transition-colors">
                          <Icon className="w-5 h-5 text-primary" />
                        </div>
                        <ChevronRight className="w-5 h-5 text-text-secondary group-hover:text-primary group-hover:translate-x-1 transition-all" />
                      </div>
                      <h3 className="text-[15px] font-semibold text-text-primary mb-1.5">
                        {card.title}
                      </h3>
                      <p className="text-sm text-text-secondary leading-relaxed">
                        {card.description}
                      </p>
                    </Link>
                  </SortableCard>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={exitEditing}
        title="Discard this order?"
        message="Your new card order has not been saved. Discarding it restores the layout you had when you started editing."
        confirmLabel="Discard changes"
        danger
      />

      {saved && (
        <div className="fixed bottom-5 right-5 z-[80] flex items-center gap-2.5 rounded-2xl bg-success px-4 py-3 text-[13px] font-semibold text-white animate-in">
          <Check size={16} />
          User App layout saved
        </div>
      )}
    </>
  );
}
