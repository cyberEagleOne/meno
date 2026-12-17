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
import * as Linking from "expo-linking";

import {
  parseAuthCallbackUrl,
  type AccountUser,
  type AuthCallbackPayload,
  type LoginInput,
  type SignUpInput,
} from "../domain/account";
import { logger } from "../services/logger";
import {
  completeAuthCallback,
  loadCurrentAccount,
  loginAccount,
  logoutAccount,
  requestPasswordReset as requestPasswordResetApi,
  resendConfirmationEmail as resendConfirmationEmailApi,
  signUpAccount,
  updateRecoveredPassword,
} from "./accountRepository";

export type AccountStatus = "loading" | "ready" | "error";

export interface AccountValue {
  status: AccountStatus;
  user: AccountUser | null;
  busy: boolean;
  pendingRecovery: boolean;
  signUp: (input: SignUpInput) => Promise<AccountUser>;
  login: (input: LoginInput) => Promise<AccountUser>;
  logout: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  resendConfirmation: (email: string) => Promise<void>;
  completePasswordRecovery: (password: string, confirmPassword: string) => Promise<AccountUser>;
  cancelPasswordRecovery: () => void;
  retry: () => void;
}

const AccountContext = createContext<AccountValue | null>(null);

export function AccountProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AccountStatus>("loading");
  const [user, setUser] = useState<AccountUser | null>(null);
  const [busy, setBusy] = useState(false);
  const [recoveryPayload, setRecoveryPayload] = useState<AuthCallbackPayload | null>(null);
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(true);

  const handleAuthUrl = useCallback(async (url: string | null) => {
    if (!url) return;
    const payload = parseAuthCallbackUrl(url);
    if (!payload) return;

    if (payload.type === "recovery") {
      if (mounted.current) {
        setRecoveryPayload(payload);
      }
      return;
    }

    if (mounted.current) setBusy(true);
    try {
      const verifiedUser = await completeAuthCallback(payload);
      if (mounted.current) {
        setUser(verifiedUser);
        setStatus("ready");
      }
    } catch (err: unknown) {
      logger.warn("SECURITY_AUTH", "account_callback_failed", {
        reason: err instanceof Error ? err.message : String(err),
      });
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, []);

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

    Linking.getInitialURL()
      .then((url) => {
        if (!cancelled) void handleAuthUrl(url);
      })
      .catch(() => {});

    const subscription = Linking.addEventListener("url", (event) => {
      void handleAuthUrl(event.url);
    });

    return () => {
      cancelled = true;
      mounted.current = false;
      subscription.remove();
    };
  }, [attempt, handleAuthUrl]);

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

  const requestPasswordReset = useCallback(async (email: string) => {
    setBusy(true);
    try {
      await requestPasswordResetApi(email);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, []);

  const resendConfirmation = useCallback(async (email: string) => {
    setBusy(true);
    try {
      await resendConfirmationEmailApi(email);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, []);

  const completePasswordRecovery = useCallback(
    async (password: string, confirmPassword: string) => {
      if (!recoveryPayload) {
        throw new Error("Tautan atur ulang kata sandi tidak ditemukan atau sudah kedaluwarsa.");
      }
      setBusy(true);
      try {
        const updatedUser = await updateRecoveredPassword(
          recoveryPayload,
          password,
          confirmPassword,
        );
        if (mounted.current) {
          setRecoveryPayload(null);
          setUser(updatedUser);
          setStatus("ready");
        }
        return updatedUser;
      } finally {
        if (mounted.current) setBusy(false);
      }
    },
    [recoveryPayload],
  );

  const cancelPasswordRecovery = useCallback(() => {
    setRecoveryPayload(null);
  }, []);

  const retry = useCallback(() => {
    setStatus("loading");
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo<AccountValue>(
    () => ({
      status,
      user,
      busy,
      pendingRecovery: recoveryPayload !== null,
      signUp,
      login,
      logout,
      requestPasswordReset,
      resendConfirmation,
      completePasswordRecovery,
      cancelPasswordRecovery,
      retry,
    }),
    [
      status,
      user,
      busy,
      recoveryPayload,
      signUp,
      login,
      logout,
      requestPasswordReset,
      resendConfirmation,
      completePasswordRecovery,
      cancelPasswordRecovery,
      retry,
    ],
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
