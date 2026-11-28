import { NextRequest, NextResponse } from "next/server";
import {
  cheerCommunityStreakShare,
  deleteCommunityStreakShare,
  isValidCommunityMemberId,
  listCommunityStreakShares,
  sanitizeCommunityDisplayName,
  upsertCommunityStreakShare,
} from "@/lib/streak-cloud-repo";

export const runtime = "nodejs";

export async function GET() {
  const result = await listCommunityStreakShares(30);
  return NextResponse.json({
    ok: true,
    persistedCloud: result.persistedCloud,
    entries: result.entries,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = typeof body?.action === "string" ? body.action.trim() : "";
    const memberId = typeof body?.memberId === "string" ? body.memberId.trim() : "";

    if (!isValidCommunityMemberId(memberId)) {
      return NextResponse.json(
        { error: "Identifiant membre invalide." },
        { status: 400 }
      );
    }

    if (action === "share") {
      const displayName = sanitizeCommunityDisplayName(body.displayName);
      if (displayName.length < 2) {
        return NextResponse.json(
          { error: "Veuillez saisir un pseudo d'au moins 2 caractères." },
          { status: 400 }
        );
      }
      const res = await upsertCommunityStreakShare({
        memberId,
        displayName,
        avatarEmoji: typeof body.avatarEmoji === "string" ? body.avatarEmoji : undefined,
        currentStreak: Number(body.currentStreak ?? 0),
        bestStreak: Number(body.bestStreak ?? 0),
        milestoneLabel:
          typeof body.milestoneLabel === "string" ? body.milestoneLabel : undefined,
        motto: typeof body.motto === "string" ? body.motto : undefined,
      });
      return NextResponse.json({
        ok: true,
        persistedCloud: res.persistedCloud,
        entry: res.entry,
      });
    }

    if (action === "cheer") {
      const res = await cheerCommunityStreakShare(memberId);
      if (!res.ok) {
        return NextResponse.json(
          { error: "Membre introuvable sur le mur communautaire." },
          { status: 404 }
        );
      }
      return NextResponse.json({
        ok: true,
        persistedCloud: res.persistedCloud,
        memberId: res.memberId,
        cheersCount: res.cheersCount,
      });
    }

    if (action === "unshare") {
      const res = await deleteCommunityStreakShare(memberId);
      return NextResponse.json({
        ok: res.ok,
        persistedCloud: res.persistedCloud,
        deleted: res.deleted,
      });
    }

    return NextResponse.json(
      { error: "Action communautaire inconnue." },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { error: "Requête communautaire invalide." },
      { status: 400 }
    );
  }
}
