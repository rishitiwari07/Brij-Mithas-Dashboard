"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Building2,
  Check,
  Play,
  Save,
  Settings2,
  ShieldCheck,
  Square,
  User,
  Volume2,
  VolumeX,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import {
  LiquidProgressButton,
  type LiquidProgressController,
} from "@/components/ui/LiquidProgressButton";
import { Field } from "@/components/ui/Field";
import { PageSkeleton } from "@/components/ui/loading";
import { usePagePermissions } from "@/components/PermissionsProvider";
import { useOrderAlertsStatus } from "@/components/OrderAlertsProvider";
import { canEditPage } from "@/lib/page-access";
import { getDemoPlayer, notifyOrderAlertsLanguageChanged, notifyOrderAlertsModeChanged } from "@/lib/order-alerts/singleton";
import type { DemoKind } from "@/lib/order-alerts/demo";
import { normalizeAnnouncementLang, type AnnouncementLanguage } from "@/lib/order-alerts/announcement";
import { getSpeechVoiceSupport, onSpeechVoicesChanged, type SpeechVoiceSupport } from "@/lib/order-alerts/speech";
import type { OrderNotificationMode } from "@/lib/order-alerts/types";
import { cn } from "@/lib/utils";
import {
  getMemberIdentity,
  getRestaurantSettings,
  saveSettingsSection,
} from "./actions";
import {
  DEFAULT_SETTINGS,
  type MemberIdentity,
  type NotificationSettings,
  type ProfileSettings,
  type RestaurantSettingsData,
  type WorkspaceSettings,
} from "./shared";

const PAGE = "Settings";

type Tab = "profile" | "workspace" | "notifications" | "account";

const TABS: Array<{ value: Tab; label: string; icon: typeof User }> = [
  { value: "profile", label: "Restaurant Profile", icon: Building2 },
  { value: "workspace", label: "Workspace", icon: Settings2 },
  { value: "notifications", label: "Notifications", icon: Bell },
  { value: "account", label: "Account & Security", icon: ShieldCheck },
];

/**
 * The exactly-two new-order notification modes. A third mode is deliberately
 * impossible — `OrderNotificationMode` only has these two values, and unknown
 * values read from the database fall back to "ring".
 */
const ORDER_NOTIFICATION_MODES: Array<{
  value: OrderNotificationMode;
  label: string;
  description: string;
  icon: typeof Volume2;
}> = [
  {
    value: "ring",
    label: "Only Ring",
    description: "Play a notification sound whenever a new order is received.",
    icon: VolumeX,
  },
  {
    value: "ring_voice",
    label: "Ring + Voice Announcement",
    description: "Play a notification sound and announce the order details aloud.",
    icon: Volume2,
  },
];

interface State {
  settings: RestaurantSettingsData;
  member: MemberIdentity | null;
}

async function fetchSettings(): Promise<State> {
  const [settings, member] = await Promise.all([getRestaurantSettings(), getMemberIdentity()]);
  return { settings, member };
}

export default function SettingsPage() {
  const permissions = usePagePermissions();
  const canEdit = canEditPage(permissions, PAGE);
  // Voice-support and audio-readiness come from the app-level alert provider,
  // so hints are accurate for THIS browser rather than generic claims.
  const { speechSupported, audioReady, ensureAudio } = useOrderAlertsStatus();

  const [tab, setTab] = useState<Tab>("profile");
  const [state, setState] = useState<State>({ settings: DEFAULT_SETTINGS, member: null });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // Demo preview state — purely local; a demo NEVER writes settings.
  const [demoPlaying, setDemoPlaying] = useState<DemoKind | null>(null);
  const [demoHint, setDemoHint] = useState<string | null>(null);
  // Demo language (English / Hindi) — preview-only, never persisted. It starts
  // as the saved workspace language so the preview matches real announcements.
  const [demoLang, setDemoLang] = useState<AnnouncementLanguage>("english");
  // Which voices this device really has, refreshed when the browser finishes
  // loading the (asynchronous) voice list.
  const [voiceSupport, setVoiceSupport] = useState<SpeechVoiceSupport | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchSettings()
      .then((s) => {
        if (cancelled) return;
        setState(s);
        setDemoLang(normalizeAnnouncementLang(s.settings.workspace.language));
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load settings.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (ctrl: LiquidProgressController) => {
    if (saving) {
      ctrl.indeterminate();
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (tab === "profile") await saveSettingsSection("profile", state.settings.profile);
      else if (tab === "workspace") {
        await saveSettingsSection("workspace", state.settings.workspace);
        // Real announcements follow the saved workspace language immediately.
        notifyOrderAlertsLanguageChanged(state.settings.workspace.language);
      } else if (tab === "notifications") {
        await saveSettingsSection("notifications", state.settings.notifications);
        // Saved mode reaches the running alert engine immediately — no reload.
        notifyOrderAlertsModeChanged(state.settings.notifications.order_notification_mode);
      }
      // Only after the server action resolved without error.
      ctrl.complete();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save settings.");
      ctrl.fail();
    } finally {
      setSaving(false);
    }
  };

  const setProfile = (patch: Partial<ProfileSettings>) =>
    setState((s) => ({ ...s, settings: { ...s.settings, profile: { ...s.settings.profile, ...patch } } }));
  const setWorkspace = (patch: Partial<WorkspaceSettings>) =>
    setState((s) => ({ ...s, settings: { ...s.settings, workspace: { ...s.settings.workspace, ...patch } } }));
  const setNotifications = (patch: Partial<NotificationSettings>) => {
    // Switching the radio while a demo plays cancels the demo safely, and —
    // importantly — a demo click must never end up here (see the demo row's
    // preventDefault guard below).
    getDemoPlayer().stop();
    setState((s) => ({
      ...s,
      settings: { ...s.settings, notifications: { ...s.settings.notifications, ...patch } },
    }));
  };

  // Demo playback: the SAME chime asset and language-aware announcement
  // formatter the real alerts use, through a player that never touches the real
  // queue, seen-set or settings. One demo at a time; Stop/mode-switch/unmount
  // cancel safely.
  useEffect(() => {
    const demo = getDemoPlayer();
    const unsubscribe = demo.subscribe((playing) => setDemoPlaying(playing));
    const unsubscribeNotice = demo.subscribeNotice((notice) => {
      if (notice) setDemoHint(notice);
    });
    return () => {
      unsubscribe();
      unsubscribeNotice();
      demo.stop(); // unmount cleanup: no sound or speech outlives the page
    };
  }, []);

  // Voices load asynchronously in most browsers; re-check when they arrive so
  // the Hindi hint is accurate (and not a guess made before the list loaded).
  useEffect(() => {
    const update = () => setVoiceSupport(getSpeechVoiceSupport());
    update();
    return onSpeechVoicesChanged(update);
  }, []);

  const selectDemoLang = useCallback((next: AnnouncementLanguage) => {
    setDemoLang(next);
    setDemoHint(null);
    if (next === "hindi") {
      const support = getSpeechVoiceSupport();
      setVoiceSupport(support);
      if (support.supported && support.ready && !support.hindi) {
        setDemoHint(
          "Hindi voice is not installed on this device. The demo will play the chime, but it will not read Hindi with an English voice — install a Hindi (हिन्दी) system voice and try again."
        );
      }
    }
  }, []);

  const startDemo = useCallback(
    async (kind: DemoKind) => {
      const demo = getDemoPlayer();
      if (demo.playingKind() === kind) {
        demo.stop(); // the button doubles as Stop Demo
        return;
      }
      setDemoHint(null);
      if (!audioReady) {
        // This click IS the user gesture browsers require; unlock honestly and
        // only play when it really worked.
        const ok = await ensureAudio();
        if (!ok) {
          setDemoHint(
            "This browser blocked audio. Click anywhere on the page once, then try the demo again."
          );
          return;
        }
      }
      if (kind === "ring_voice" && !speechSupported) {
        setDemoHint("Voice announcements are not supported in this browser — you'll hear only the chime.");
      }
      // Explanations, never a silent wrong-language voice: the demo player also
      // reports this through subscribeNotice if the check races the voice load.
      if (kind === "ring_voice" && demoLang === "hindi" && voiceSupport?.ready && !voiceSupport.hindi) {
        setDemoHint(
          "Hindi voice is not installed on this device. The demo will play the chime, but it will not read Hindi with an English voice — install a Hindi (हिन्दी) system voice and try again."
        );
      }
      // The currently configured restaurant currency; the player falls back to
      // INR when unavailable. The demo language (English / Hindi) is a
      // preview-only choice — it is never saved as a setting.
      demo.play(kind, {
        currency: state.settings.workspace.currency,
        lang: kind === "ring_voice" ? demoLang : undefined,
      });
    },
    [
      audioReady,
      ensureAudio,
      speechSupported,
      state.settings.workspace.currency,
      demoLang,
      voiceSupport,
    ]
  );

  if (loading) {
    return (
      <Card className="p-6">
        <PageSkeleton variant="form" />
      </Card>
    );
  }

  const p = state.settings.profile;
  const w = state.settings.workspace;
  const n = state.settings.notifications;
  const showSave = canEdit && tab !== "account";

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Your restaurant's profile, workspace and notifications."
        actions={
          showSave ? (
            <LiquidProgressButton
              icon={Save}
              successLabel="Saved"
              errorLabel="Try again"
              onPress={save}
            >
              Save changes
            </LiquidProgressButton>
          ) : undefined
        }
      />

      {error && (
        <div className="notice mb-4 rounded-2xl tint-red px-4 py-3 text-[13px] font-medium">{error}</div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-1 rounded-full border border-line bg-surface p-1">
        {TABS.map((t) => (
          <button
            key={t.value}
            onClick={() => setTab(t.value)}
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold whitespace-nowrap transition-colors",
              tab === t.value ? "bg-brand text-white" : "text-ink2 hover:bg-surface3"
            )}
          >
            <t.icon size={15} />
            {t.label}
          </button>
        ))}
      </div>

      {tab === "profile" && (
        <Card className="p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label="Restaurant name"
              value={p.name}
              disabled={!canEdit}
              onChange={(e) => setProfile({ name: e.target.value })}
              placeholder="Brij Mithas"
            />
            <Field
              label="Contact email"
              type="email"
              value={p.contact_email}
              disabled={!canEdit}
              onChange={(e) => setProfile({ contact_email: e.target.value })}
              placeholder="hello@restaurant.com"
            />
            <Field
              label="Contact phone"
              value={p.contact_phone}
              disabled={!canEdit}
              onChange={(e) => setProfile({ contact_phone: e.target.value })}
              placeholder="+91…"
            />
            <Field
              label="Website"
              value={p.website}
              disabled={!canEdit}
              onChange={(e) => setProfile({ website: e.target.value })}
              placeholder="https://…"
            />
            <Field
              label="Address"
              className="sm:col-span-2"
              value={p.address}
              disabled={!canEdit}
              onChange={(e) => setProfile({ address: e.target.value })}
              placeholder="Street, city, state"
            />
          </div>
        </Card>
      )}

      {tab === "workspace" && (
        <Card className="p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-ink2">Timezone</label>
              <select
                value={w.timezone}
                disabled={!canEdit}
                onChange={(e) => setWorkspace({ timezone: e.target.value })}
                className="neo-field h-10 w-full rounded-xl border border-line bg-field px-3 text-sm text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/10 disabled:opacity-60"
              >
                {["Asia/Kolkata", "Asia/Dubai", "UTC"].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-ink2">Currency</label>
              <select
                value={w.currency}
                disabled={!canEdit}
                onChange={(e) => setWorkspace({ currency: e.target.value })}
                className="neo-field h-10 w-full rounded-xl border border-line bg-field px-3 text-sm text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/10 disabled:opacity-60"
              >
                {["INR", "USD", "AED"].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <Field
              label="Order prefix"
              value={w.order_prefix}
              disabled={!canEdit}
              onChange={(e) => setWorkspace({ order_prefix: e.target.value })}
              placeholder="ORD"
            />
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-ink2">Language</label>
              <select
                value={w.language}
                disabled={!canEdit}
                onChange={(e) => setWorkspace({ language: e.target.value })}
                className="neo-field h-10 w-full rounded-xl border border-line bg-field px-3 text-sm text-ink outline-none focus:border-brand focus:ring-4 focus:ring-brand/10 disabled:opacity-60"
              >
                {[
                  ["en", "English"],
                  ["hi", "हिन्दी"],
                ].map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Card>
      )}

      {tab === "notifications" && (
        <Card className="p-5">
          <div className="mb-4">
            <h3 className="flex items-center gap-2 text-[15px] font-bold text-ink">
              <Volume2 size={16} /> Order Notifications
            </h3>
            <p className="mt-0.5 text-[12.5px] text-muted">
              Choose how you want to be notified when a new order arrives.
            </p>
          </div>
          <div
            role="radiogroup"
            aria-label="Order Notifications"
            className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            {ORDER_NOTIFICATION_MODES.map((option) => {
              const selected = n.order_notification_mode === option.value;
              return (
                <label
                  key={option.value}
                  className={cn(
                    "relative flex cursor-pointer flex-col gap-1.5 rounded-2xl border p-4 transition-colors",
                    selected
                      ? "border-brand bg-brandsoft ring-2 ring-brand/20"
                      : "border-line hover:bg-surface3",
                    !canEdit && "cursor-not-allowed opacity-60"
                  )}
                >
                  <input
                    type="radio"
                    name="order_notification_mode"
                    value={option.value}
                    className="sr-only"
                    checked={selected}
                    disabled={!canEdit}
                    onChange={() => setNotifications({ order_notification_mode: option.value })}
                  />
                  <span className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
                    <option.icon size={15} className={selected ? "text-brand" : "text-muted"} />
                    {option.label}
                    <span
                      aria-hidden
                      className={cn(
                        "ml-auto inline-flex h-[16px] w-[16px] items-center justify-center rounded-full border transition-colors",
                        selected ? "border-brand bg-brand" : "border-line2 bg-surface"
                      )}
                    >
                      {selected && <Check size={11} className="text-white" strokeWidth={3} />}
                    </span>
                  </span>
                  <span className="text-[12px] text-muted">{option.description}</span>
                  {/* Demo row — separated from the radio selection: clicks here
                      never select the option (preventDefault stops the label's
                      default forwarding to the input). */}
                  <div
                    className="mt-1.5 flex flex-wrap items-center gap-2 border-t border-line pt-2.5"
                    onClick={(e) => e.preventDefault()}
                  >
                    <button
                      type="button"
                      disabled={demoPlaying !== null && demoPlaying !== option.value}
                      aria-label={
                        demoPlaying === option.value
                          ? `Stop ${option.label} demo`
                          : `Play ${option.label} demo`
                      }
                      onClick={() => startDemo(option.value)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-50",
                        demoPlaying === option.value
                          ? "border-brand bg-brand text-white"
                          : "border-line bg-surface text-ink2 hover:bg-surface3"
                      )}
                    >
                      {demoPlaying === option.value ? (
                        <>
                          <Square size={10} strokeWidth={3} /> Stop Demo
                        </>
                      ) : (
                        <>
                          <Play size={11} /> Play Demo
                        </>
                      )}
                    </button>
                    {/* Voice demo language — preview-only (English / Hindi),
                        never saved as a setting; disabled while its demo plays. */}
                    {option.value === "ring_voice" && (
                      <span
                        role="radiogroup"
                        aria-label="Demo voice language"
                        className="inline-flex items-center gap-0.5 rounded-full border border-line bg-surface p-0.5"
                      >
                        {(
                          [
                            ["english", "English"],
                            ["hindi", "हिन्दी"],
                          ] as const
                        ).map(([value, label]) => (
                          <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={demoLang === value}
                            disabled={demoPlaying === "ring_voice"}
                            aria-label={`Play voice demo in ${value === "hindi" ? "Hindi" : "English"}`}
                            onClick={() => selectDemoLang(value)}
                            className={cn(
                              "rounded-full px-2.5 py-0.5 text-[11px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed disabled:opacity-60",
                              demoLang === value
                                ? "bg-brand text-white"
                                : "text-ink2 hover:bg-surface3"
                            )}
                          >
                            {label}
                          </button>
                        ))}
                      </span>
                    )}
                    {/* Announces Playing Demo / Playing Voice Demo politely. */}
                    <span className="text-[11.5px] font-semibold text-brand" aria-live="polite">
                      {demoPlaying === "ring" && option.value === "ring" && "Playing Demo…"}
                      {demoPlaying === "ring_voice" &&
                        option.value === "ring_voice" &&
                        "Playing Voice Demo…"}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>
          {demoHint && (
            <div role="status" className="mb-4 rounded-2xl tint-amber px-4 py-3 text-[12.5px] font-medium">
              {demoHint}
            </div>
          )}
          {n.order_notification_mode === "ring_voice" && !speechSupported && (
            <div className="mb-4 rounded-2xl tint-amber px-4 py-3 text-[12.5px] font-medium">
              Voice announcements are not supported by this browser — new orders will still ring.
            </div>
          )}
          <div className="space-y-3">
            {(
              [
                ["new_orders", "New orders", "Alert when a new order arrives."],
                ["low_stock", "Low stock", "Alert when an item runs low."],
                ["support_replies", "Support replies", "Alert when our team replies to a ticket."],
                ["weekly_report", "Weekly report", "A weekly summary of your restaurant."],
              ] as const
            ).map(([key, label, desc]) => (
              <div
                key={key}
                className="flex items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-ink">{label}</div>
                  <div className="text-[12px] text-muted">{desc}</div>
                </div>
                <button
                  role="switch"
                  aria-checked={n[key]}
                  aria-label={label}
                  disabled={!canEdit}
                  onClick={() => setNotifications({ [key]: !n[key] })}
                  className={cn(
                    "relative inline-flex h-[22px] w-[40px] shrink-0 items-center rounded-full transition-colors duration-300 disabled:opacity-60",
                    n[key] ? "bg-brand" : "bg-line2"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-[16px] w-[16px] rounded-full bg-white shadow-sm transition-transform duration-300",
                      n[key] ? "translate-x-[22px]" : "translate-x-[3px]"
                    )}
                  />
                </button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === "account" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <h3 className="mb-4 flex items-center gap-2 text-[15px] font-bold text-ink">
              <User size={16} /> Account
            </h3>
            <div className="space-y-2.5 rounded-2xl bg-surface2/70 p-4 text-[13px]">
              {[
                ["Name", state.member?.full_name || "—"],
                ["Email", state.member?.email || "—"],
                ["Mobile", state.member?.mobile || "—"],
                ["Role", state.member?.role || "—"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <span className="text-muted">{k}</span>
                  <span className="text-right font-semibold text-ink">{v}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="mb-4 flex items-center gap-2 text-[15px] font-bold text-ink">
              <ShieldCheck size={16} /> Security
            </h3>
            <p className="text-[13px] text-ink2">
              You sign in with a one-time code sent to your registered mobile. Your session and
              identity are isolated to this restaurant; platform-level security settings are managed
              by Brij Mithas and are not editable here.
            </p>
            <div className="mt-4 rounded-2xl border border-line bg-surface2/70 px-4 py-3 text-[12.5px] text-muted">
              Two-factor sign-in is enforced by the platform for every restaurant admin.
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
