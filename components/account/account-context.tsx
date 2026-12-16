"use client";

import { createContext, useContext } from "react";
import type { OwnerAccount } from "@/lib/account";

const AccountContext = createContext<OwnerAccount | null>(null);

export function AccountProvider({ value, children }: { value: OwnerAccount | null; children: React.ReactNode }) {
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

/** The shop's plan, limits and setup progress. Null for staff and outside the owner dashboard. */
export function useAccount() {
  return useContext(AccountContext);
}
