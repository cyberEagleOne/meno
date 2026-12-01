import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { AccountUser, LoginInput, SignUpInput } from "../domain/account";
import { logger } from "../services/logger";
import {
  loadCurrentAccount,
  loginAccount,
  logoutAccount,
  signUpAccount,
} from "./accountRepository";

export type AccountStatus = "loading" | "ready" | "error";

export interface AccountValue {
  status: AccountStatus;
  user: AccountUser | null;
  busy: boolean;
  signUp: (input: SignUpInput) => Promise<AccountUser>;
  login: (input: LoginInput) => Promise<AccountUser>;
  logout: () => Promise<void>;
  retry: () => void;
}

const AccountContext = createContext<AccountValue | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AccountStatus>("loading");
  const [user, setUser] = useState<AccountUser | null>(null);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    let cancelled = false;

    loadCurrentAccount()
      .then((loaded) => {
        if (cancelled || !mounted.current) return;
        setUser(loaded);
        setStatus("ready");
      })
      .catch((err: unknown) => {
        logger.error("SECURITY_AUTH", "account_bootstrap_failed", err);
        if (cancelled || !mounted.current) return;
        setStatus("error");
      });

    return () => {
      cancelled = true;
      mounted.current = false;
    };
  }, [attempt]);

  const signUp = useCallback(async (input: SignUpInput) => {
    setBusy(true);
    try {
      const created = await signUpAccount(input);
      if (mounted.current) setUser(created);
      return created;
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, []);

  const login = useCallback(async (input: LoginInput) => {
    setBusy(true);
    try {
      const loggedIn = await loginAccount(input);
      if (mounted.current) setUser(loggedIn);
      return loggedIn;
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setBusy(true);
    try {
      await logoutAccount();
      if (mounted.current) setUser(null);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, []);

  const retry = useCallback(() => {
    setStatus("loading");
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo<AccountValue>(
    () => ({ status, user, busy, signUp, login, logout, retry }),
    [status, user, busy, signUp, login, logout, retry],
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): AccountValue {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error("useAccount must be used inside AccountProvider");
  return ctx;
}

export function useOptionalAccount(): AccountValue | null {
  return useContext(AccountContext);
}
