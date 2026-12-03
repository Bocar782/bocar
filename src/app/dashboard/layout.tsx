import { AdminProvider } from "@/components/dashboard/admin-context";
import { isAdminUser } from "@/lib/referrals/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Seul rôle de ce layout : savoir si le compte connecté est administrateur,
// pour afficher l'entrée « Influenceurs » du menu. Chaque page garde sa
// propre vérification d'accès ; en cas d'erreur, l'entrée est simplement
// masquée (jamais de page cassée).
async function loadIsAdmin(): Promise<boolean> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return false;
    return await isAdminUser(createAdminClient(), user.id);
  } catch {
    return false;
  }
}

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const isAdmin = await loadIsAdmin();
  return <AdminProvider isAdmin={isAdmin}>{children}</AdminProvider>;
}
