"use client";

import { createContext, useContext, type ReactNode } from "react";

// Indique au menu si le compte connecté est administrateur (entrée
// « Influenceurs »). Purement cosmétique : chaque page d'administration
// revérifie elle-même l'accès côté serveur.
const AdminContext = createContext(false);

export function AdminProvider({ isAdmin, children }: { isAdmin: boolean; children: ReactNode }) {
  return <AdminContext.Provider value={isAdmin}>{children}</AdminContext.Provider>;
}

export function useIsAdmin(): boolean {
  return useContext(AdminContext);
}
