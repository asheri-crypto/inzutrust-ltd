"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  apiFetch,
  readSession,
  registerAccount,
  requestLoginOtp,
  verifyLoginOtp,
  writeSession,
  type RegisterInput,
  type Session,
} from "@/lib/auth";
import { executiveRole, userRole, type TrustScoreRow, type UserRow } from "@/lib/data";
import { DEFAULT_LANGUAGE, translate, type Language, type TranslationKey } from "@/lib/i18n";
import type { Role } from "@/lib/navigation";

type Theme = "light" | "dark";
type TextSize = "normal" | "large" | "extraLarge";
type DataSource = "supabase" | "error";

interface AppContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  textSize: TextSize;
  setTextSize: (size: TextSize) => void;
  dataSaver: boolean;
  setDataSaver: (enabled: boolean) => void;
  users: UserRow[];
  scores: TrustScoreRow[];
  activeUser: UserRow | null;
  activeScore: TrustScoreRow | null;
  session: Session | null;
  role: Role;
  requestOtp: (phone: string) => Promise<{ error: string | null; sandbox?: boolean; devCode?: string; message?: string; phone?: string }>;
  verifyOtp: (phone: string, code: string) => Promise<{ error: string | null; role?: Role; user?: UserRow | null }>;
  register: (input: RegisterInput) => Promise<{ error: string | null; needsOtp?: boolean; sandbox?: boolean; devCode?: string; message?: string; phone?: string }>;
  logout: () => void;
  refresh: () => void;
  dataSource: DataSource;
  error: string | null;
  isLoadingUsers: boolean;
  kycVerified: boolean;
  setKycVerified: (verified: boolean) => void;
}

const STORAGE = {
  language: "inzutrust:language",
  theme: "inzutrust:theme",
  textSize: "inzutrust:textSize",
  dataSaver: "inzutrust:dataSaver",
} as const;

const HTML_LANG: Record<Language, string> = {
  kiny: "rw",
  eng: "en",
  fre: "fr",
  kisw: "sw",
};

const AppContext = createContext<AppContextValue | null>(null);

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage may be unavailable in restricted browsing modes.
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(DEFAULT_LANGUAGE);
  const [theme, setThemeState] = useState<Theme>("light");
  const [textSize, setTextSizeState] = useState<TextSize>("normal");
  const [dataSaver, setDataSaverState] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [activeUser, setActiveUser] = useState<UserRow | null>(null);
  const [activeScore, setActiveScore] = useState<TrustScoreRow | null>(null);
  const [dataSource, setDataSource] = useState<DataSource>("supabase");
  const [error, setError] = useState<string | null>(null);
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);
  const [kycVerified, setKycVerifiedState] = useState(false);
  const [refreshEpoch, setRefreshEpoch] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      const storedLang = readStored(STORAGE.language);
      if (storedLang === "kiny" || storedLang === "eng" || storedLang === "fre" || storedLang === "kisw") {
        setLanguageState(storedLang);
      }
      if (readStored(STORAGE.theme) === "dark") setThemeState("dark");
      const storedTextSize = readStored(STORAGE.textSize);
      if (storedTextSize === "large" || storedTextSize === "extraLarge") {
        setTextSizeState(storedTextSize);
      }
      if (readStored(STORAGE.dataSaver) === "on") setDataSaverState(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.dataset.textSize = textSize;
    root.dataset.dataSaver = dataSaver ? "on" : "off";
    root.lang = HTML_LANG[language];
  }, [theme, textSize, dataSaver, language]);

  // Restore & revalidate the HMAC session against the server (never trusts unsigned localStorage).
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const stored = readSession();
      if (!stored) {
        if (!cancelled) {
          setSession(null);
          setActiveUser(null);
          setActiveScore(null);
          setIsLoadingUsers(false);
        }
        return;
      }
      setIsLoadingUsers(true);
      try {
        const res = await apiFetch<{ user: UserRow; score: TrustScoreRow | null; role: Role }>("/api/auth/me");
        if (cancelled) return;
        setActiveUser(res.user);
        setActiveScore(res.score);
        setSession(stored);
        setKycVerifiedState(true);
        setDataSource("supabase");
        setError(null);
      } catch (e) {
        if (cancelled) return;
        const status = (e as { status?: number })?.status;
        if (status === 401 || status === 403) {
          writeSession(null);
          setSession(null);
          setActiveUser(null);
          setActiveScore(null);
        } else {
          // Network hiccup: keep active token session so refresh can retry.
          setSession(stored);
          setError(e instanceof Error ? e.message : "Session refresh failed");
        }
      } finally {
        if (!cancelled) setIsLoadingUsers(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [refreshEpoch]);

  const refresh = useCallback(() => setRefreshEpoch((n) => n + 1), []);

  const requestOtp = useCallback(async (phone: string) => {
    const res = await requestLoginOtp(phone, "login");
    if (res.error) return { error: res.error };
    return { error: null, sandbox: res.sandbox, devCode: res.devCode, message: res.message, phone: res.phone };
  }, []);

  const verifyOtp = useCallback(async (phone: string, code: string) => {
    const res = await verifyLoginOtp(phone, code);
    if (res.error || !res.session) return { error: res.error ?? translate(language, "ui.err.verifyFailed") };
    setSession(res.session);
    setActiveUser(res.user ?? null);
    setActiveScore(res.score ?? null);
    setKycVerifiedState(true);
    setRefreshEpoch((n) => n + 1);
    return { error: null, role: res.session.role, user: res.user ?? null };
  }, [language]);

  const register = useCallback(async (input: RegisterInput) => {
    const result = await registerAccount(input);
    if (result.error) return { error: result.error };
    return {
      error: null,
      needsOtp: result.needsOtp,
      sandbox: result.sandbox,
      devCode: result.devCode,
      message: result.message,
      phone: result.phone,
    };
  }, []);

  const logout = useCallback(() => {
    writeSession(null);
    setSession(null);
    setActiveUser(null);
    setActiveScore(null);
    setKycVerifiedState(false);
  }, []);

  // Scoped self-only arrays retained for backwards compatibility; pages must never treat these as all users.
  const users = useMemo(() => (activeUser ? [activeUser] : []), [activeUser]);
  const scores = useMemo(() => (activeScore ? [activeScore] : []), [activeScore]);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    writeStored(STORAGE.language, next);
  }, []);
  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    writeStored(STORAGE.theme, next);
  }, []);
  const toggleTheme = useCallback(() => {
    setThemeState((current) => {
      const next = current === "dark" ? "light" : "dark";
      writeStored(STORAGE.theme, next);
      return next;
    });
  }, []);
  const setTextSize = useCallback((next: TextSize) => {
    setTextSizeState(next);
    writeStored(STORAGE.textSize, next);
  }, []);
  const setDataSaver = useCallback((next: boolean) => {
    setDataSaverState(next);
    writeStored(STORAGE.dataSaver, next ? "on" : "off");
  }, []);
  const setKycVerified = useCallback((verified: boolean) => {
    setKycVerifiedState(verified);
  }, []);

  const role: Role = activeUser
    ? (executiveRole(activeUser) ?? userRole(activeUser))
    : session?.role ?? "tenant";
  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => translate(language, key, vars),
    [language],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      language,
      setLanguage,
      t,
      theme,
      setTheme,
      toggleTheme,
      textSize,
      setTextSize,
      dataSaver,
      setDataSaver,
      users,
      scores,
      activeUser,
      activeScore,
      session,
      role,
      requestOtp,
      verifyOtp,
      register,
      logout,
      refresh,
      dataSource,
      error,
      isLoadingUsers,
      kycVerified,
      setKycVerified,
    }),
    [
      language, setLanguage, t, theme, setTheme, toggleTheme, textSize, setTextSize,
      dataSaver, setDataSaver, users, scores, activeUser, activeScore, session, role,
      requestOtp, verifyOtp, register, logout, refresh, dataSource, error, isLoadingUsers, kycVerified, setKycVerified,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error("useAppContext must be used within AppProvider");
  return context;
}
