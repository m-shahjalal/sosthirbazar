"use client";

import * as React from "react";
import { accountApi, type AccountCustomer } from "@/lib/account-api";
import { useStoreSettings } from "@/lib/store-settings";

interface AccountState {
  /** undefined while the first check runs, null when nobody is signed in. */
  customer: AccountCustomer | null | undefined;
  setCustomer: (customer: AccountCustomer | null) => void;
  signOut: () => Promise<void>;
}

const AccountContext = React.createContext<AccountState>({
  customer: null,
  setCustomer: () => {},
  signOut: async () => {},
});

/** Who is signed in (storefront customer session), asked once when customer login is switched on. */
export function AccountProvider({ children }: { children: React.ReactNode }) {
  const { customerLogin } = useStoreSettings();
  const [customer, setCustomer] = React.useState<AccountCustomer | null | undefined>(customerLogin ? undefined : null);

  React.useEffect(() => {
    if (!customerLogin) return;
    let live = true;
    accountApi
      .me()
      .then((me) => live && setCustomer(me))
      .catch(() => live && setCustomer(null));
    return () => {
      live = false;
    };
  }, [customerLogin]);

  const signOut = React.useCallback(async () => {
    try {
      await accountApi.logout();
    } finally {
      setCustomer(null);
    }
  }, []);

  const value = React.useMemo(() => ({ customer, setCustomer, signOut }), [customer, signOut]);
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export const useAccount = () => React.useContext(AccountContext);
