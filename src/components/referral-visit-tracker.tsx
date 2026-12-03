"use client";

import { useEffect } from "react";
import { normalizeReferralCode, REFERRAL_PARAM } from "@/lib/referrals/code";

// Compte une visite arrivée par un lien d'influenceur (« ?ref=lea »).
// Le rattachement (cookie 30 jours) est posé côté serveur par proxy.ts ;
// cette balise ne sert qu'aux statistiques de visites de la page
// Influenceurs. Jamais bloquante, silencieuse en cas d'échec.

const VISITOR_KEY = "tavyra_vid";

function randomVisitorId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function getVisitorId(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const created = randomVisitorId();
    window.localStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    return randomVisitorId();
  }
}

export function ReferralVisitTracker() {
  useEffect(() => {
    const code = normalizeReferralCode(new URLSearchParams(window.location.search).get(REFERRAL_PARAM));
    if (!code) return;

    // Une seule visite par onglet et par lien (rechargements ignorés).
    const sentKey = `tavyra_ref_sent_${code}`;
    try {
      if (window.sessionStorage.getItem(sentKey)) return;
      window.sessionStorage.setItem(sentKey, "1");
    } catch {
      // Stockage indisponible (navigation privée stricte) : on envoie quand même.
    }

    try {
      void fetch("/api/ref/visit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, visitorId: getVisitorId() }),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Navigateur sans fetch/crypto : la visite n'est simplement pas comptée.
    }
  }, []);

  return null;
}
