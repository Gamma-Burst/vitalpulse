"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Check,
  Copy,
  Download,
  Flame,
  Gem,
  HeartHandshake,
  MessageCircle,
  RefreshCw,
  Share2,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  Wrench,
} from "lucide-react";
import type {
  CommunityStreakEntry,
  StreakState,
  UserProfile,
} from "@/types/vitalpulse";
import {
  activateFreezeForToday,
  buyStreakFreeze,
  formatCountdownToMidnightFr,
  recordManualStreakCheckIn,
  repairStreakWithDailyChallenge,
  repairStreakWithGems,
  STREAK_FREEZE_COST_GEMS,
  STREAK_FREEZE_MAX_STOCK,
  STREAK_REPAIR_COST_GEMS,
  STREAK_REPAIR_REQUIRED_ACTIONS,
  type StreakSnapshot,
} from "@/lib/streak-engine";
import {
  buildFacebookShareUrl,
  buildStreakShareText,
  buildTwitterShareUrl,
  buildWhatsAppShareUrl,
  renderStreakTrophyCardPng,
  shareTrophyCardNativeOrDownload,
} from "@/lib/streak-share";
import { DetailSheet } from "@/components/ui/DetailSheet";
import { AnimatedNumber, SPRING_SNAPPY } from "@/components/ui/MotionPrimitives";
import { ImeSafeTextInput } from "@/components/ui/ImeSafeInput";
import { triggerLightHaptic } from "@/lib/native-bridge";

const AVATAR_EMOJI_CHOICES = [
  "🔥",
  "💪",
  "🏃",
  "🥊",
  "🥗",
  "🧘",
  "⚡",
  "🦊",
  "🏆",
  "✨",
] as const;

type StreakSheetTab = "streak" | "community" | "share";

export interface StreakSheetProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  todayKey: string;
  streak: StreakState;
  snapshot: StreakSnapshot;
  onUpdateStreak: (next: StreakState) => void;
  onNotify?: (msgFr: string) => void;
}

export function StreakSheet({
  open,
  onClose,
  profile,
  todayKey,
  streak,
  snapshot,
  onUpdateStreak,
  onNotify,
}: StreakSheetProps) {
  const [activeTab, setActiveTab] = useState<StreakSheetTab>("streak");
  const [feedbackFr, setFeedbackFr] = useState<string | null>(null);
  const [countdownFr, setCountdownFr] = useState<string>(() =>
    formatCountdownToMidnightFr()
  );

  // Communauté
  const [communityEntries, setCommunityEntries] = useState<CommunityStreakEntry[]>([]);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityError, setCommunityError] = useState<string | null>(null);
  const [communityActionPending, setCommunityActionPending] = useState(false);
  const [displayNameDraft, setDisplayNameDraft] = useState<string>(
    streak.communityDisplayName || profile.name.replace(/\s*\(Démo.*\)$/i, "").trim() || ""
  );
  const [avatarEmojiDraft, setAvatarEmojiDraft] = useState<string>(
    streak.communityAvatarEmoji || "🔥"
  );
  const [mottoDraft, setMottoDraft] = useState<string>(streak.communityMotto || "");

  // Partage externe & carte PNG
  const [cardPreviewUrl, setCardPreviewUrl] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);

  const showInlineFeedback = useCallback(
    (msg: string) => {
      setFeedbackFr(msg);
      onNotify?.(msg);
    },
    [onNotify]
  );

  useEffect(() => {
    if (!open) return;
    setFeedbackFr(null);
    setCountdownFr(formatCountdownToMidnightFr());
    const timer = window.setInterval(() => {
      setCountdownFr(formatCountdownToMidnightFr());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (!displayNameDraft && streak.communityDisplayName) {
      setDisplayNameDraft(streak.communityDisplayName);
    }
    if (streak.communityMotto !== undefined && mottoDraft === "" && streak.communityMotto) {
      setMottoDraft(streak.communityMotto);
    }
  }, [open, streak.communityDisplayName, streak.communityMotto, displayNameDraft, mottoDraft]);

  const fetchCommunityLeaderboard = useCallback(async () => {
    setCommunityLoading(true);
    setCommunityError(null);
    try {
      const res = await fetch("/api/streaks/community", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        ok?: boolean;
        entries?: CommunityStreakEntry[];
      };
      if (Array.isArray(json.entries)) {
        setCommunityEntries(json.entries);
      }
    } catch {
      setCommunityError("Impossible de charger le mur communautaire pour le moment.");
    } finally {
      setCommunityLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open && activeTab === "community") {
      void fetchCommunityLeaderboard();
    }
  }, [open, activeTab, fetchCommunityLeaderboard]);

  const sharePayload = useMemo(
    () => ({
      displayName: displayNameDraft.trim() || streak.communityDisplayName || undefined,
      currentStreak: snapshot.currentStreak,
      bestStreak: snapshot.bestStreak,
      milestoneLabel: snapshot.currentMilestone.labelFr,
      motto: mottoDraft.trim() || streak.communityMotto || undefined,
      last7Days: snapshot.last7Days,
    }),
    [
      displayNameDraft,
      streak.communityDisplayName,
      streak.communityMotto,
      snapshot.currentStreak,
      snapshot.bestStreak,
      snapshot.currentMilestone.labelFr,
      snapshot.last7Days,
      mottoDraft,
    ]
  );

  useEffect(() => {
    if (!open || activeTab !== "share") return;
    let cancelled = false;
    void renderStreakTrophyCardPng(sharePayload).then((url) => {
      if (!cancelled && url) setCardPreviewUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [open, activeTab, sharePayload]);

  const shareText = useMemo(() => buildStreakShareText(sharePayload), [sharePayload]);
  const waShareUrl = useMemo(() => buildWhatsAppShareUrl(shareText), [shareText]);
  const twitterShareUrl = useMemo(() => buildTwitterShareUrl(shareText), [shareText]);
  const facebookShareUrl = useMemo(() => buildFacebookShareUrl(shareText), [shareText]);

  const cheeredTodaySet = useMemo(() => {
    return new Set(streak.cheeredMemberKeys || []);
  }, [streak.cheeredMemberKeys]);

  async function handlePublishCommunity(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = displayNameDraft.trim();
    if (cleanName.length < 2) {
      setCommunityError("Choisis un pseudo d'au moins 2 caractères.");
      return;
    }
    const memberId = streak.communityMemberId || `fw_${Date.now().toString(36)}`;
    setCommunityActionPending(true);
    setCommunityError(null);
    try {
      const res = await fetch("/api/streaks/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "share",
          memberId,
          displayName: cleanName,
          avatarEmoji: avatarEmojiDraft,
          currentStreak: snapshot.currentStreak,
          bestStreak: snapshot.bestStreak,
          milestoneLabel: snapshot.currentMilestone.labelFr,
          motto: mottoDraft.trim(),
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        entry?: CommunityStreakEntry;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Publication impossible.");
      }
      onUpdateStreak({
        ...streak,
        communityMemberId: memberId,
        communityShared: true,
        communityDisplayName: cleanName,
        communityAvatarEmoji: avatarEmojiDraft,
        communityMotto: mottoDraft.trim(),
      });
      showInlineFeedback("Ta flamme est maintenant partagée avec la communauté FolloWeight 🔥 !");
      await fetchCommunityLeaderboard();
    } catch (err) {
      setCommunityError(
        err instanceof Error ? err.message : "Erreur lors du partage communautaire."
      );
    } finally {
      setCommunityActionPending(false);
    }
  }

  async function handleUnshareCommunity() {
    if (!streak.communityMemberId) return;
    setCommunityActionPending(true);
    setCommunityError(null);
    try {
      await fetch("/api/streaks/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "unshare",
          memberId: streak.communityMemberId,
        }),
      });
      onUpdateStreak({
        ...streak,
        communityShared: false,
      });
      showInlineFeedback("Ta série a été retirée du mur communautaire.");
      await fetchCommunityLeaderboard();
    } catch {
      setCommunityError("Impossible de retirer ta carte pour le moment.");
    } finally {
      setCommunityActionPending(false);
    }
  }

  async function handleCheerMember(memberId: string) {
    const cheerKey = `${memberId}:${todayKey}`;
    if (cheeredTodaySet.has(cheerKey)) return;

    triggerLightHaptic();
    // Optimistic update
    setCommunityEntries((prev) =>
      prev.map((item) =>
        item.memberId === memberId
          ? { ...item, cheersCount: item.cheersCount + 1 }
          : item
      )
    );
    onUpdateStreak({
      ...streak,
      cheeredMemberKeys: [...(streak.cheeredMemberKeys || []), cheerKey].slice(-120),
    });

    try {
      const res = await fetch("/api/streaks/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "cheer",
          memberId,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; cheersCount?: number };
      if (res.ok && json.ok && typeof json.cheersCount === "number") {
        setCommunityEntries((prev) =>
          prev.map((item) =>
            item.memberId === memberId
              ? { ...item, cheersCount: json.cheersCount! }
              : item
          )
        );
      }
    } catch {
      // ignore network error; optimistic cheer remains visible in current view
    }
  }

  async function handleCopyShareText() {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedText(true);
      triggerLightHaptic();
      setTimeout(() => setCopiedText(false), 2500);
    } catch {
      showInlineFeedback("Copie automatique bloquée par le navigateur.");
    }
  }

  async function handleShareOrDownloadCard() {
    setShareBusy(true);
    triggerLightHaptic();
    try {
      const outcome = await shareTrophyCardNativeOrDownload(sharePayload);
      if (outcome === "shared") {
        showInlineFeedback("Carte Trophée partagée 🔥 !");
      } else if (outcome === "downloaded") {
        showInlineFeedback("Carte PNG téléchargée — prête pour WhatsApp ou Instagram !");
      }
    } finally {
      setShareBusy(false);
    }
  }

  const isFlameLit = snapshot.status === "active_today";
  const isFlameFrozen = snapshot.status === "frozen_today";
  const isFlameAtRisk = snapshot.status === "at_risk";

  const statusBadge = isFlameLit
    ? {
        label: "Flamme allumée aujourd'hui",
        cls: "border-orange-400/45 bg-orange-500/15 text-orange-200",
      }
    : isFlameFrozen
      ? {
          label: "Journée protégée par Gel ❄️",
          cls: "border-sky-400/45 bg-sky-500/15 text-sky-200",
        }
      : isFlameAtRisk
        ? {
            label: `À valider avant minuit · ${countdownFr}`,
            cls: "border-amber-400/50 bg-amber-500/15 text-amber-200",
          }
        : snapshot.status === "broken_repairable"
          ? {
              label: "Série en pause — Réparation disponible !",
              cls: "border-rose-400/50 bg-rose-500/15 text-rose-200",
            }
          : {
              label: "1 action aujourd'hui allume ta flamme",
              cls: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
            };

  return (
    <DetailSheet
      open={open}
      onClose={onClose}
      title="Ma Série Quotidienne (Streak)"
      subtitle="Régularité inspirée de Duolingo : 1 petite action / jour, Gel de série & partage"
      badge={`${snapshot.currentStreak} j · ${snapshot.gems} 💎`}
      icon={
        <Flame
          className={`h-5 w-5 ${
            isFlameLit || snapshot.currentStreak > 0
              ? "text-orange-400"
              : "text-slate-400"
          }`}
        />
      }
      size="xl"
    >
      <div className="space-y-4">
        {/* Navigation par onglets */}
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-500/20 bg-slate-500/10 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab("streak")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 px-2 transition ${
              activeTab === "streak"
                ? "bg-orange-500 text-slate-950 shadow-sm"
                : "text-slate-300 hover:bg-white/5"
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            <span>Ma Série</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("community")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 px-2 transition ${
              activeTab === "community"
                ? "bg-emerald-500 text-slate-950 shadow-sm"
                : "text-slate-300 hover:bg-white/5"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Membres</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("share")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 px-2 transition ${
              activeTab === "share"
                ? "bg-cyan-400 text-slate-950 shadow-sm"
                : "text-slate-300 hover:bg-white/5"
            }`}
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Partager</span>
          </button>
        </div>

        {feedbackFr && (
          <div
            role="status"
            className="rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-semibold text-emerald-100"
          >
            ✓ {feedbackFr}
          </div>
        )}

        {/* TAB 1 : MA SÉRIE */}
        {activeTab === "streak" && (
          <div className="space-y-4">
            {/* Hero Flamme */}
            <div className="relative overflow-hidden rounded-3xl border border-orange-400/30 bg-gradient-to-br from-orange-500/15 via-amber-500/10 to-slate-900/80 p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <motion.div
                    animate={
                      isFlameLit || isFlameAtRisk
                        ? { scale: [1, 1.08, 1], rotate: [-2, 2, -2] }
                        : { scale: 1 }
                    }
                    transition={{
                      duration: 2.2,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border shadow-lg ${
                      isFlameFrozen
                        ? "border-sky-400/50 bg-sky-500/20 text-sky-300 shadow-sky-500/20"
                        : snapshot.currentStreak > 0
                          ? "border-orange-400/55 bg-gradient-to-br from-amber-400/30 to-orange-600/30 text-orange-300 shadow-orange-500/25"
                          : "border-slate-500/35 bg-slate-800/70 text-slate-400"
                    }`}
                  >
                    {isFlameFrozen ? (
                      <Snowflake className="h-9 w-9" />
                    ) : (
                      <Flame className="h-9 w-9 fill-current" />
                    )}
                  </motion.div>

                  <div>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusBadge.cls}`}
                    >
                      {statusBadge.label}
                    </span>
                    <div className="mt-1.5 flex items-baseline gap-2">
                      <span className="text-4xl font-black tracking-tight text-white">
                        <AnimatedNumber value={snapshot.currentStreak} />
                      </span>
                      <span className="text-sm font-bold text-orange-200">
                        {snapshot.currentStreak <= 1 ? "jour d'affilée" : "jours d'affilée"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-300">
                      Palier : <strong className="text-white">{snapshot.currentMilestone.labelFr}</strong> · Record :{" "}
                      <strong className="text-amber-300">{snapshot.bestStreak} j</strong>
                    </p>
                  </div>
                </div>

                {/* Gemmes & Gels */}
                <div className="flex items-center gap-2">
                  <div className="rounded-2xl border border-cyan-400/35 bg-cyan-500/10 px-3 py-2 text-center">
                    <div className="flex items-center justify-center gap-1 text-sm font-extrabold text-cyan-200">
                      <Gem className="h-4 w-4 text-cyan-300" />
                      <span>{snapshot.gems}</span>
                    </div>
                    <div className="text-[10px] font-semibold text-cyan-300/80">Gemmes</div>
                  </div>
                  <div className="rounded-2xl border border-sky-400/35 bg-sky-500/10 px-3 py-2 text-center">
                    <div className="flex items-center justify-center gap-1 text-sm font-extrabold text-sky-200">
                      <Snowflake className="h-4 w-4 text-sky-300" />
                      <span>
                        {snapshot.freezeInventory}/{STREAK_FREEZE_MAX_STOCK}
                      </span>
                    </div>
                    <div className="text-[10px] font-semibold text-sky-300/80">Gels</div>
                  </div>
                </div>
              </div>

              {/* Prochain palier */}
              {snapshot.nextMilestone && (
                <div className="mt-4 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300">
                      Prochain palier :{" "}
                      <strong className="text-white">
                        {snapshot.nextMilestone.days} j · {snapshot.nextMilestone.labelFr}
                      </strong>
                    </span>
                    <span className="font-bold text-cyan-300">
                      +{snapshot.nextMilestone.bonusGems > 0 ? `${snapshot.nextMilestone.bonusGems} 💎` : "Allumage 🔥"}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-900/80">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${snapshot.progressToNextPct}%` }}
                      transition={SPRING_SNAPPY}
                      className="h-full rounded-full bg-gradient-to-r from-orange-500 via-amber-400 to-emerald-400"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Notification Gel auto appliqué hier */}
            {snapshot.autoFreezeAppliedYesterday && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-sky-400/45 bg-sky-500/15 p-3.5 text-xs text-sky-100">
                <Snowflake className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                <div>
                  <strong>Gel de série déclenché automatiquement !</strong> Tu as manqué la journée du{" "}
                  {snapshot.autoFreezeAppliedYesterday}, mais ton Gel a protégé ta flamme intacte sans perte.
                </div>
              </div>
            )}

            {/* Bannière Réparation de série (Streak Repair) */}
            {snapshot.brokenStreakSnapshot && (
              <div className="rounded-2xl border border-rose-400/45 bg-gradient-to-r from-rose-500/15 to-amber-500/15 p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <Wrench className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" />
                  <div className="text-xs space-y-1">
                    <p className="font-extrabold text-white text-sm">
                      Réparer ta série de {snapshot.brokenStreakSnapshot.previousStreak} jours 🔥
                    </p>
                    <p className="text-slate-200 leading-relaxed">
                      Tu as manqué{" "}
                      {snapshot.brokenStreakSnapshot.missedDateKeys.length === 1
                        ? "la journée d'hier"
                        : `${snapshot.brokenStreakSnapshot.missedDateKeys.length} journées`}{" "}
                      sans Gel actif. Tu peux restaurer ta série en entier maintenant :
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      triggerLightHaptic();
                      const res = repairStreakWithGems(streak);
                      if (res.ok) onUpdateStreak(res.nextStreak);
                      showInlineFeedback(res.messageFr);
                    }}
                    disabled={snapshot.gems < STREAK_REPAIR_COST_GEMS}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                      snapshot.gems >= STREAK_REPAIR_COST_GEMS
                        ? "bg-amber-400 text-slate-950 hover:bg-amber-300"
                        : "border border-slate-600/40 bg-slate-800/60 text-slate-400 cursor-not-allowed"
                    }`}
                  >
                    <Gem className="h-3.5 w-3.5" />
                    Réparer ({STREAK_REPAIR_COST_GEMS} 💎)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerLightHaptic();
                      const res = repairStreakWithDailyChallenge(
                        streak,
                        snapshot.freeRepairActionsDone
                      );
                      if (res.ok) onUpdateStreak(res.nextStreak);
                      showInlineFeedback(res.messageFr);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition ${
                      snapshot.canFreeRepairToday
                        ? "border-emerald-400 bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                        : "border-emerald-400/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {snapshot.canFreeRepairToday
                      ? "Réparer gratuitement maintenant !"
                      : `Défi gratuit (${snapshot.freeRepairActionsDone}/${STREAK_REPAIR_REQUIRED_ACTIONS} actions aujourd'hui)`}
                  </button>
                </div>
              </div>
            )}

            {/* Calendrier 7 derniers jours */}
            <div className="rounded-2xl border border-slate-500/20 bg-slate-500/10 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-extrabold text-white">7 derniers jours</span>
                <span className="text-[11px] text-slate-400">
                  +15 💎 chaque jour validé
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {snapshot.last7Days.map((day) => {
                  const isToday = day.dateKey === todayKey;
                  const circleCls =
                    day.visualStatus === "active"
                      ? "border-orange-400 bg-orange-500 text-slate-950 shadow-sm shadow-orange-500/30"
                      : day.visualStatus === "repaired"
                        ? "border-amber-300 bg-amber-400 text-slate-950"
                        : day.visualStatus === "frozen"
                          ? "border-sky-400 bg-sky-500/25 text-sky-200"
                          : day.visualStatus === "pending_today"
                            ? "border-dashed border-orange-400/70 bg-orange-500/10 text-orange-300 animate-pulse"
                            : "border-slate-600/40 bg-slate-800/60 text-slate-500";
                  return (
                    <div
                      key={day.dateKey}
                      className="flex flex-col items-center gap-1 text-center"
                    >
                      <span
                        className={`text-[10px] font-bold ${
                          isToday ? "text-orange-300" : "text-slate-400"
                        }`}
                      >
                        {day.weekdayShortFr}
                      </span>
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-full border text-xs font-extrabold ${circleCls}`}
                      >
                        {day.visualStatus === "active" ? (
                          <Flame className="h-4 w-4 fill-current" />
                        ) : day.visualStatus === "repaired" ? (
                          <Wrench className="h-3.5 w-3.5" />
                        ) : day.visualStatus === "frozen" ? (
                          <Snowflake className="h-4 w-4" />
                        ) : day.visualStatus === "pending_today" ? (
                          "⏳"
                        ) : (
                          day.dayNumber
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Actions du jour & Bouton check-in rapide */}
            <div className="rounded-2xl border border-slate-500/20 bg-slate-500/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-extrabold text-white">
                    Validation du jour (1 seule action suffit avant minuit)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Repas, ≥ 250 mL d&apos;eau, ≥ 1 000 pas, sport, pesée, jeûne ou pilulier maintiennent ta flamme.
                  </p>
                </div>
                {!snapshot.isTodayProtected && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerLightHaptic();
                      onUpdateStreak(recordManualStreakCheckIn(streak, todayKey));
                      showInlineFeedback("Flamme allumée pour aujourd'hui ! +15 gemmes 🔥");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-orange-400 shadow-sm shadow-orange-500/30"
                  >
                    <Flame className="h-4 w-4 fill-current" />
                    Valider mon check-in du jour
                  </button>
                )}
              </div>

              {snapshot.todayActionLabels.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {snapshot.todayActionLabels.map((lbl) => (
                    <span
                      key={lbl}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-200"
                    >
                      <Check className="h-3 w-3" />
                      {lbl}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-amber-200/90 font-medium">
                  Aucune action enregistrée aujourd&apos;hui — il reste {countdownFr} avant minuit.
                </p>
              )}
            </div>

            {/* Boutique de protection : Gel de série */}
            <div className="rounded-2xl border border-sky-400/25 bg-sky-500/10 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Snowflake className="mt-0.5 h-5 w-5 shrink-0 text-sky-300" />
                  <div>
                    <h3 className="text-xs font-extrabold text-white">
                      Gel de série (Streak Freeze) · Stock : {snapshot.freezeInventory}/{STREAK_FREEZE_MAX_STOCK}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-300 leading-relaxed">
                      Protège automatiquement ta flamme si tu oublies une journée complète (sans retomber à 0). Tu gagnes +15 💎 chaque jour validé !
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    triggerLightHaptic();
                    const res = buyStreakFreeze(streak);
                    if (res.ok) onUpdateStreak(res.nextStreak);
                    showInlineFeedback(res.messageFr);
                  }}
                  disabled={
                    snapshot.freezeInventory >= STREAK_FREEZE_MAX_STOCK ||
                    snapshot.gems < STREAK_FREEZE_COST_GEMS
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                    snapshot.freezeInventory < STREAK_FREEZE_MAX_STOCK &&
                    snapshot.gems >= STREAK_FREEZE_COST_GEMS
                      ? "bg-sky-400 text-slate-950 hover:bg-sky-300"
                      : "border border-slate-600/40 bg-slate-800/60 text-slate-400 cursor-not-allowed"
                  }`}
                >
                  <Snowflake className="h-3.5 w-3.5" />
                  Équiper un Gel ({STREAK_FREEZE_COST_GEMS} 💎)
                </button>

                {!snapshot.isTodayProtected && snapshot.freezeInventory > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerLightHaptic();
                      const res = activateFreezeForToday(streak, todayKey);
                      if (res.ok) onUpdateStreak(res.nextStreak);
                      showInlineFeedback(res.messageFr);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/20 px-3.5 py-2 text-xs font-bold text-sky-100 hover:bg-sky-500/30"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Utiliser 1 Gel pour aujourd&apos;hui
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2 : MEMBRES (COMMUNAUTÉ FOLLWEIGHT) */}
        {activeTab === "community" && (
          <div className="space-y-4">
            <form
              onSubmit={handlePublishCommunity}
              className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-xs font-extrabold text-white flex items-center gap-1.5">
                    <Trophy className="h-4 w-4 text-emerald-300" />
                    Partager ma flamme avec les membres FolloWeight
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-300">
                    Confidentiel : aucun poids, repas ou bilan médical n&apos;est publié — uniquement ton pseudo, ta flamme ({snapshot.currentStreak} j) et ta devise.
                  </p>
                </div>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Pseudo public
                  </label>
                  <ImeSafeTextInput
                    value={displayNameDraft}
                    onValueChange={setDisplayNameDraft}
                    maxLength={32}
                    placeholder="Ex : Christophe, Yassine..."
                    className="w-full rounded-xl border border-slate-500/30 bg-slate-950/60 px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Devise motivante (optionnel)
                  </label>
                  <ImeSafeTextInput
                    value={mottoDraft}
                    onValueChange={setMottoDraft}
                    maxLength={80}
                    placeholder="Ex : 10 000 pas chaque jour !"
                    className="w-full rounded-xl border border-slate-500/30 bg-slate-950/60 px-3 py-2 text-xs text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-bold text-slate-300 mb-1.5">
                  Icône
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {AVATAR_EMOJI_CHOICES.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setAvatarEmojiDraft(em)}
                      className={`flex h-8 w-8 items-center justify-center rounded-xl border text-base transition ${
                        avatarEmojiDraft === em
                          ? "border-emerald-400 bg-emerald-500/25 scale-105"
                          : "border-slate-600/40 bg-slate-900/60 hover:border-slate-400"
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              {communityError && (
                <p className="text-xs font-semibold text-rose-300">{communityError}</p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={communityActionPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                >
                  <Flame className="h-3.5 w-3.5 fill-current" />
                  {streak.communityShared
                    ? "Mettre à jour ma série sur le mur"
                    : "Publier ma série avec les membres"}
                </button>
                {streak.communityShared && (
                  <button
                    type="button"
                    disabled={communityActionPending}
                    onClick={() => void handleUnshareCommunity()}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Retirer du mur
                  </button>
                )}
              </div>
            </form>

            {/* Liste communauté */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-white">
                  Mur des séries FolloWeight ({communityEntries.length})
                </h3>
                <button
                  type="button"
                  onClick={() => void fetchCommunityLeaderboard()}
                  disabled={communityLoading}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-500/30 bg-slate-500/10 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:text-white"
                >
                  <RefreshCw className={`h-3 w-3 ${communityLoading ? "animate-spin" : ""}`} />
                  Actualiser
                </button>
              </div>

              {communityLoading && communityEntries.length === 0 ? (
                <div className="rounded-2xl border border-slate-500/20 bg-slate-500/10 p-6 text-center text-xs text-slate-400">
                  Chargement des séries communautaires...
                </div>
              ) : (
                <div className="space-y-2">
                  {communityEntries.map((member, index) => {
                    const isSelf = member.memberId === streak.communityMemberId;
                    const cheerKey = `${member.memberId}:${todayKey}`;
                    const cheeredToday = cheeredTodaySet.has(cheerKey);
                    const rankBadge =
                      index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : `#${index + 1}`;
                    return (
                      <div
                        key={member.memberId}
                        className={`flex items-center justify-between gap-3 rounded-2xl border p-3 transition ${
                          isSelf
                            ? "border-emerald-400/45 bg-emerald-500/10"
                            : "border-slate-500/20 bg-slate-500/10"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="w-6 text-center text-sm font-black text-slate-300">
                            {rankBadge}
                          </span>
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-500/30 bg-slate-900/70 text-xl">
                            {member.avatarEmoji}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate text-xs font-extrabold text-white">
                                {member.displayName}
                              </p>
                              {isSelf && (
                                <span className="rounded-full bg-emerald-500/25 px-1.5 py-0.5 text-[9px] font-bold text-emerald-200">
                                  Toi
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400 truncate">
                              {member.milestoneLabel} · Record {member.bestStreak} j
                            </p>
                            {member.motto && (
                              <p className="mt-0.5 truncate text-[11px] italic text-slate-300">
                                « {member.motto} »
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-xl border border-orange-400/40 bg-orange-500/15 px-2.5 py-1 text-xs font-extrabold text-orange-200">
                            <Flame className="h-3.5 w-3.5 fill-current text-orange-400" />
                            {member.currentStreak} j
                          </span>
                          <button
                            type="button"
                            disabled={cheeredToday}
                            onClick={() => void handleCheerMember(member.memberId)}
                            title={
                              cheeredToday
                                ? "Déjà encouragé aujourd'hui"
                                : "Envoyer des félicitations"
                            }
                            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold transition ${
                              cheeredToday
                                ? "border-emerald-400/45 bg-emerald-500/20 text-emerald-200"
                                : "border-slate-500/30 bg-slate-800/70 text-slate-200 hover:border-amber-400/50 hover:text-amber-200"
                            }`}
                          >
                            <HeartHandshake className="h-3.5 w-3.5" />
                            <span>{member.cheersCount}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3 : PARTAGER (WHATSAPP & RÉSEAUX SOCIAUX) */}
        {activeTab === "share" && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-[200px_1fr] items-start">
              {/* Aperçu Carte Trophée PNG */}
              <div className="mx-auto w-[180px] sm:w-full overflow-hidden rounded-2xl border border-emerald-400/35 bg-slate-950 shadow-xl">
                {cardPreviewUrl ? (
                  <img
                    src={cardPreviewUrl}
                    alt={`Carte série ${snapshot.currentStreak} jours FolloWeight`}
                    className="w-full h-auto block"
                  />
                ) : (
                  <div className="aspect-[4/5] flex items-center justify-center text-xs text-slate-400">
                    Génération de ta carte...
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-extrabold text-white">
                    Partage ta série sur WhatsApp &amp; les réseaux
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-300">
                    Partager ses progrès renforce l&apos;engagement au quotidien. Choisis un canal ou télécharge ta carte Trophée HD.
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Message personnel sur la carte (optionnel)
                  </label>
                  <ImeSafeTextInput
                    value={mottoDraft}
                    onValueChange={setMottoDraft}
                    maxLength={80}
                    placeholder="Ex : Objectif 30 jours sans relâche !"
                    className="w-full rounded-xl border border-slate-500/30 bg-slate-950/60 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  />
                </div>

                {/* Boutons sociaux */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <a
                    href={waShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="share-whatsapp-link"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-3.5 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-105 shadow-sm"
                  >
                    <MessageCircle className="h-4 w-4" />
                    Partager sur WhatsApp
                  </a>

                  <button
                    type="button"
                    disabled={shareBusy}
                    onClick={() => void handleShareOrDownloadCard()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-400 px-3.5 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-105"
                  >
                    <Share2 className="h-4 w-4" />
                    Instagram / Partage rapide
                  </button>

                  <a
                    href={twitterShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-500/35 bg-slate-800/80 px-3.5 py-2.5 text-xs font-bold text-white hover:border-cyan-400/50"
                  >
                    <span>𝕏</span>
                    Publier sur X (Twitter)
                  </a>

                  <a
                    href={facebookShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-400/35 bg-blue-500/15 px-3.5 py-2.5 text-xs font-bold text-blue-200 hover:bg-blue-500/25"
                  >
                    <span>f</span>
                    Partager sur Facebook
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      if (!cardPreviewUrl) return;
                      const a = document.createElement("a");
                      a.href = cardPreviewUrl;
                      a.download = `followeight-serie-${snapshot.currentStreak}j.png`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      showInlineFeedback("Carte Trophée PNG téléchargée !");
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Télécharger PNG
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyShareText()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-500/35 bg-slate-500/10 px-3.5 py-2 text-xs font-bold text-slate-200 hover:border-slate-300/50"
                  >
                    {copiedText ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedText ? "Message copié ✓" : "Copier le message"}
                  </button>
                </div>

                <div className="rounded-xl border border-slate-500/20 bg-slate-950/60 p-3 text-[11px] text-slate-300 whitespace-pre-line">
                  {shareText}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </DetailSheet>
  );
}
