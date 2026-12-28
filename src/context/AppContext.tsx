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
  describeSupabaseError,
  isSupabaseConfigured,
} from "@/lib/supabase";
import { fetchRows, userRole, type TrustScoreRow, type UserRow } from "@/lib/data";
import {
  loginByPhone,
  readSession,
  registerAccount,
  writeSession,
  type RegisterInput,
  type Session,
} from "@/lib/auth";
import { DEFAULT_LANGUAGE, translate, type Language, type TranslationKey } from "@/lib/i18n";

type Theme = "light" | "dark";
type TextSize = "normal" | "large" | "extraLarge";
type DataSource = "supabase" | "error";

interface AppContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: TranslationKey) => string;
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
  role: "tenant" | "owner" | "bank";
  login: (phone: string) => Promise<string | null>;
  register: (input: RegisterInput) => Promise<string | null>;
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
  kycVerified: "inzutrust:kycVerified",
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
  const [users, setUsers] = useState<UserRow[]>([]);
  const [scores, setScores] = useState<TrustScoreRow[]>([]);
  const [dataSource, setDataSource] = useState<DataSource>("supabase");
  const [error, setError] = useState<string | null>(null);
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);
  const [kycVerified, setKycVerifiedState] = useState(false);
  const [refreshEpoch, setRefreshEpoch] = useState(0);

  // Restore preferences and session after hydration without SSR mismatch.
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
      if (readStored(STORAGE.kycVerified) === "true") setKycVerifiedState(true);
      setSession(readSession());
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

  // Load exclusively from live Supabase tables. No local mock fallback.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!isSupabaseConfigured) {
        if (!cancelled) {
          setError(describeSupabaseError(null));
          setDataSource("error");
          setIsLoadingUsers(false);
        }
        return;
      }
      setIsLoadingUsers(true);
      const [userResult, scoreResult] = await Promise.all([
        fetchRows<UserRow>("users", { limit: 500 }),
        fetchRows<TrustScoreRow>("trust_scores", { limit: 500 }),
      ]);
      if (cancelled) return;
      const firstError = userResult.error ?? scoreResult.error;
      setUsers(userResult.rows);
      setScores(scoreResult.rows);
      setError(firstError);
      setDataSource(firstError ? "error" : "supabase");
      setIsLoadingUsers(false);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [refreshEpoch]);

  const refresh = useCallback(() => setRefreshEpoch((n) => n + 1), []);

  const login = useCallback(async (phone: string) => {
    const result = await loginByPhone(phone);
    if (result.error) return result.error;
    setSession(result.session);
    setRefreshEpoch((n) => n + 1);
    setKycVerifiedState(true);
    return null;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const result = await registerAccount(input);
    if (result.error) return result.error;
    setSession(result.session);
    setRefreshEpoch((n) => n + 1);
    setKycVerifiedState(true);
    return null;
  }, []);

  const logout = useCallback(() => {
    writeSession(null);
    setSession(null);
    setKycVerifiedState(false);
    try {
      window.localStorage.removeItem(STORAGE.kycVerified);
    } catch {
      // ignore
    }
  }, []);

  const activeUser = useMemo(
    () => (session ? users.find((u) => u.id === session.userId) ?? null : null),
    [session, users],
  );
  const activeScore = useMemo(
    () => (activeUser ? scores.find((s) => s.user_id === activeUser.id) ?? null : null),
    [activeUser, scores],
  );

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
    writeStored(STORAGE.kycVerified, verified ? "true" : "false");
  }, []);

  const role = activeUser ? userRole(activeUser) : session?.role ?? "tenant";
  const t = useCallback((key: TranslationKey) => translate(language, key), [language]);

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
      login,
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
      login, register, logout, refresh, dataSource, error, isLoadingUsers, kycVerified, setKycVerified,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error("useAppContext must be used within AppProvider");
  return context;
}
