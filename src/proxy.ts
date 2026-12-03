import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  normalizeReferralCode,
  REFERRAL_COOKIE,
  REFERRAL_COOKIE_MAX_AGE_SECONDS,
  REFERRAL_PARAM,
} from "@/lib/referrals/code";
import { getSupabaseCookieOptions } from "@/lib/supabase/cookie-options";
import { getSupabasePublishableKey, getSupabaseUrl } from "@/lib/supabase/env";

// Rafraîchit la session Supabase à chaque requête et garde les cookies
// d'auth synchronisés entre le navigateur et le serveur (App Router).
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    getSupabaseUrl(),
    getSupabasePublishableKey(),
    {
      cookieOptions: getSupabaseCookieOptions(),
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Ne pas retirer : cet appel rafraîchit le token et écrit le cookie mis à
  // jour via setAll ci-dessus.
  await supabase.auth.getUser();

  // Lien d'influenceur (« tavyra.app/?ref=lea ») : retient le dernier lien
  // cliqué pendant 30 jours, pour rattacher l'inscription ou le paiement
  // qui suit. Posé sur la réponse FINALE (setAll ci-dessus peut la recréer).
  const referralCode = normalizeReferralCode(request.nextUrl.searchParams.get(REFERRAL_PARAM));
  if (referralCode) {
    response.cookies.set(REFERRAL_COOKIE, referralCode, {
      maxAge: REFERRAL_COOKIE_MAX_AGE_SECONDS,
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      secure: getSupabaseCookieOptions().secure,
    });
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
