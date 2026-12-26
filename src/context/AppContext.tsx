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
import { DemoControlBar } from "@/components/DemoControlBar";
import { DEFAULT_DEMO_USER_ID, DEMO_USERS, mergeRemoteUsers, type DemoUser, type Role } from "@/lib/demo-data";
import { getScoreOverride, getScoreOverrides, setScoreOverride } from "@/lib/store";
import {
  DEFAULT_LANGUAGE,
  translate,
  type Language,
  type TranslationKey,
} from "@/lib/i18n";
import {
  getSupabase,
  isSupabaseConfigured,
  isSupabaseDegraded,
  isSupabasePermissionError,
  markSupabaseDegraded,
  resetSupabaseDegraded,
} from "@/lib/supabase";

type Theme = "light" | "dark";
type TextSize = "normal" | "large" | "extraLarge";
type DataSource = "supabase" | "local";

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
  users: DemoUser[];
  activeUser: DemoUser;
  tenantUser: DemoUser;
  setActiveUserId: (id: string) => void;
  applyScoreDelta: (id: string, delta: number) => number;
  role: Role;
  dataSource: DataSource;
  supabaseDegraded: boolean;
  retrySupabase: () => void;
  isLoadingUsers: boolean;
  kycVerified: boolean;
  setKycVerified: (verified: boolean) => void;
  switcherOpen: boolean;
  setSwitcherOpen: (open: boolean) => void;
}

const STORAGE = {
  language: "inzutrust:language",
  theme: "inzutrust:theme",
  textSize: "inzutrust:textSize",
  dataSaver: "inzutrust:dataSaver",
  userId: "inzutrust:userId",
  kycVerified: "inzutrust:kycVerified",
} as const;

const HTML_LANG: Record<Language, string> = {
  kiny: "rw",
  eng: "en",
  fre: "fr",
  kisw: "sw",
};

const AppContext = createContext<AppContextValue | null>(null);

function withScoreOverrides(list: DemoUser[]): DemoUser[] {
  const overrides = getScoreOverrides();
  return list.map((user) => {
    const score = overrides[user.id];
    return typeof score === "number" ? { ...user, score } : user;
  });
}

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
    // Storage may be unavailable in private or restricted browsing modes.
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(DEFAULT_LANGUAGE);
  const [theme, setThemeState] = useState<Theme>("light");
  const [textSize, setTextSizeState] = useState<TextSize>("normal");
  const [dataSaver, setDataSaverState] = useState(false);
  const [users, setUsers] = useState<DemoUser[]>(DEMO_USERS);
  const [activeUserId, setActiveUserIdState] = useState<string>(DEFAULT_DEMO_USER_ID);
  const [dataSource, setDataSource] = useState<DataSource>("local");
  const [remoteEpoch, setRemoteEpoch] = useState(0);
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);
  const [kycVerified, setKycVerifiedState] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);

  // Restore preferences after hydration to avoid SSR/client markup mismatch.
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
      const storedUserId = readStored(STORAGE.userId);
      if (storedUserId && DEMO_USERS.some((u) => u.id === storedUserId)) {
        setActiveUserIdState(storedUserId);
      }
      if (readStored(STORAGE.kycVerified) === "true") setKycVerifiedState(true);
      setUsers((prev) => withScoreOverrides(prev));
    });
    return () => {
      active = false;
    };
  }, []);

  // Apply theme, text size and data-saver attributes to the root element.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.dataset.textSize = textSize;
    root.dataset.dataSaver = dataSaver ? "on" : "off";
    root.lang = HTML_LANG[language];
  }, [theme, textSize, dataSaver, language]);

  // Fetch seeded profiles from Supabase users + trust_scores, with local fallback.
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      await Promise.resolve();
      if (cancelled) return;
      const client = getSupabase();
      if (!client) {
        setDataSource("local");
        setIsLoadingUsers(false);
        return;
      }

      setIsLoadingUsers(true);

      const [usersResult, scoresResult] = await Promise.allSettled([
        client.from("users").select("*").limit(50),
        client.from("trust_scores").select("*").limit(50),
      ]);
      if (cancelled) return;

      const usersError = usersResult.status === "fulfilled" ? usersResult.value.error : usersResult.reason;
      const scoresError = scoresResult.status === "fulfilled" ? scoresResult.value.error : scoresResult.reason;
      if (isSupabasePermissionError(usersError) || isSupabasePermissionError(scoresError)) {
        markSupabaseDegraded();
        setDataSource("local");
        setIsLoadingUsers(false);
        return;
      }

      const userRows =
        usersResult.status === "fulfilled" && !usersResult.value.error
          ? (usersResult.value.data as Record<string, unknown>[] | null) ?? []
          : [];
      const scoreRows =
        scoresResult.status === "fulfilled" && !scoresResult.value.error
          ? (scoresResult.value.data as Record<string, unknown>[] | null) ?? []
          : [];

      if (userRows.length > 0 || scoreRows.length > 0) {
        setUsers(withScoreOverrides(mergeRemoteUsers(userRows, scoreRows)));
        setDataSource("supabase");
      } else {
        setUsers(withScoreOverrides(DEMO_USERS));
        setDataSource("local");
      }
      setIsLoadingUsers(false);
    };

    void load().catch(() => {
      if (!cancelled) {
        setUsers(withScoreOverrides(DEMO_USERS));
        setDataSource("local");
        setIsLoadingUsers(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [remoteEpoch]);

  const retrySupabase = useCallback(() => {
    resetSupabaseDegraded();
    setRemoteEpoch((n) => n + 1);
  }, []);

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

  const setActiveUserId = useCallback((id: string) => {
    if (!DEMO_USERS.some((u) => u.id === id)) return;
    setActiveUserIdState(id);
    writeStored(STORAGE.userId, id);
  }, []);

  const applyScoreDelta = useCallback(
    (id: string, delta: number): number => {
      const base = getScoreOverride(id) ?? users.find((u) => u.id === id)?.score ?? 0;
      const next = Math.max(0, Math.min(1000, base + delta));
      setScoreOverride(id, next);
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, score: next } : u)));
      const client = getSupabase();
      if (client && !isSupabaseDegraded()) {
        void Promise.resolve(
          client
            .from("trust_scores")
            .update({ score: next, updated_at: new Date().toISOString() })
            .eq("user_id", id),
        ).catch(() => undefined);
      }
      return next;
    },
    [users],
  );

  const setKycVerified = useCallback((verified: boolean) => {
    setKycVerifiedState(verified);
    writeStored(STORAGE.kycVerified, verified ? "true" : "false");
  }, []);

  const activeUser = useMemo(
    () => users.find((u) => u.id === activeUserId) ?? users[0] ?? DEMO_USERS[0],
    [users, activeUserId],
  );

  const tenantUser = useMemo(
    () =>
      activeUser.role === "tenant"
        ? activeUser
        : users.find((u) => u.role === "tenant") ?? DEMO_USERS[0],
    [activeUser, users],
  );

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
      activeUser,
      tenantUser,
      setActiveUserId,
      applyScoreDelta,
      role: activeUser.role,
      dataSource,
      supabaseDegraded: isSupabaseConfigured && (dataSource === "local" || isSupabaseDegraded()),
      retrySupabase,
      isLoadingUsers,
      kycVerified,
      setKycVerified,
      switcherOpen,
      setSwitcherOpen,
    }),
    [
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
      activeUser,
      tenantUser,
      setActiveUserId,
      applyScoreDelta,
      dataSource,
      retrySupabase,
      isLoadingUsers,
      kycVerified,
      setKycVerified,
      switcherOpen,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      <DemoControlBar />
    </AppContext.Provider>
  );
}

export function useAppContext(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useAppContext must be used within AppProvider");
  }
  return context;
}
