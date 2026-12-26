"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { UssdPhoneIcon } from "@/components/Icons";
import { useAppContext } from "@/context/AppContext";
import { makeReceiptCode, type InviteRecord } from "@/lib/store";

interface UssdSimulatorProps {
  open: boolean;
  onClose: () => void;
  mode: "register" | "pay";
  invite?: InviteRecord;
  totalRwf?: number;
  latestReceiptCode?: string;
  onRegisterConfirmed?: () => void;
  onPaymentCompleted?: (detail: { paymentType: "full" | "partial" }) => Promise<string | void> | string | void;
}

type Screen =
  | "dial"
  | "welcome"
  | "registerMenu"
  | "updatePhone"
  | "registerSuccess"
  | "payMenu"
  | "pin"
  | "paySuccess"
  | "receiptScreen"
  | "exit";

const KEYPAD = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];
const VERIFICATION_FEE_MIN = 2000;

function fill(template: string, vars: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? "");
}

export function UssdSimulator({
  open,
  onClose,
  mode,
  invite,
  totalRwf = 467000,
  latestReceiptCode = "INZ-2026-104982",
  onRegisterConfirmed,
  onPaymentCompleted,
}: UssdSimulatorProps) {
  const { t } = useAppContext();
  const [screen, setScreen] = useState<Screen>(mode === "pay" ? "payMenu" : "registerMenu");
  const [menuMessage, setMenuMessage] = useState("");
  const [pin, setPin] = useState("");
  const [phoneEntry, setPhoneEntry] = useState("");
  const [paymentType, setPaymentType] = useState<"full" | "partial">("full");
  const [issuedCode, setIssuedCode] = useState("");
  const [payoutAmount, setPayoutAmount] = useState(totalRwf);

  if (!open) return null;

  const vars = {
    name: invite?.tenant_name ?? "Jean Claude Mugisha",
    unit: invite?.unit ?? "KG7-KACYIRU-A12",
    rent: Math.round(totalRwf).toLocaleString("en-US"),
    owner: invite?.owner_name ?? "Patrick Niyonzima",
    code: issuedCode || latestReceiptCode,
    phone: invite?.phone ?? "+250 788 312 440",
  };

  const message = (() => {
    switch (screen) {
      case "dial":
        return `${t("ussd.header")}\n\n${t("ussd.dial")}\n${t("ussd.noInternet")}`;
      case "welcome":
        return menuMessage || t("ussd.welcome");
      case "registerMenu":
        return menuMessage || fill(t("ussd.registerMenu"), vars);
      case "updatePhone":
        return `${t("owner.phone")}\n${phoneEntry || "+250 7__ ___ ___"}\n\n1. ${t("common.confirm")}\n0. ${t("ussd.back")}`;
      case "registerSuccess":
        return fill(t("ussd.registerSuccess"), { ...vars, code: invite?.token ?? "INV-909-CLAU" });
      case "payMenu":
        return menuMessage || fill(t("ussd.payMenu"), vars);
      case "pin":
        return `${fill(t("ussd.enterPin"), vars).split("\n")[0]}\n${"_ ".repeat(4).trim()}${pin ? ` (${pin.length}/4)` : ""}\n\n${t("ussd.pinHint")}`;
      case "paySuccess":
        return fill(t("ussd.paySuccess"), { ...vars, rent: Math.round(payoutAmount).toLocaleString("en-US") });
      case "receiptScreen":
        return fill(t("ussd.receiptScreen"), vars);
      case "exit":
        return t("ussd.exitMsg");
    }
  })();

  const press = (key: string) => {
    setMenuMessage("");

    if (screen === "dial") {
      setScreen("welcome");
      return;
    }

    if (screen === "welcome") {
      if (key === "1") {
        setScreen("registerMenu");
      } else if (key === "2") {
        setScreen("payMenu");
      } else if (key === "3") {
        setScreen("receiptScreen");
      } else if (key === "0") {
        setScreen("exit");
      } else {
        setMenuMessage(`${t("ussd.invalidChoice")}\n\n${t("ussd.welcome")}`);
      }
      return;
    }

    if (screen === "registerMenu") {
      if (key === "1") {
        onRegisterConfirmed?.();
        setScreen("registerSuccess");
      } else if (key === "2") {
        setPhoneEntry("");
        setScreen("updatePhone");
      } else if (key === "0") {
        setScreen("welcome");
      } else {
        setMenuMessage(`${t("ussd.invalidChoice")}\n\n${fill(t("ussd.registerMenu"), vars)}`);
      }
      return;
    }

    if (screen === "updatePhone") {
      if (key === "0") {
        setScreen("registerMenu");
      } else if (key === "1") {
        if (phoneEntry.replace(/\D/g, "").length >= 9) {
          onRegisterConfirmed?.();
          setScreen("registerSuccess");
        } else {
          setMenuMessage(`${t("pay.invalidPhone")}\n\n${t("owner.phone")}\n${phoneEntry}\n\n1. ${t("common.confirm")}\n0. ${t("ussd.back")}`);
        }
      } else if (key === "*") {
        setPhoneEntry((v) => v.slice(0, -1));
      } else if (/\d/.test(key)) {
        setPhoneEntry((v) => (v.length < 16 ? `${v}${key}` : v));
      }
      return;
    }

    if (screen === "payMenu") {
      if (key === "1" || key === "2") {
        setPaymentType(key === "1" ? "full" : "partial");
        setPayoutAmount(key === "1" ? totalRwf : Math.max(VERIFICATION_FEE_MIN, Math.round(totalRwf / 2)));
        setPin("");
        setScreen("pin");
      } else if (key === "0") {
        setScreen("welcome");
      } else {
        setMenuMessage(`${t("ussd.invalidChoice")}\n\n${fill(t("ussd.payMenu"), vars)}`);
      }
      return;
    }

    if (screen === "pin") {
      if (key === "0" && pin.length === 0) {
        setScreen("payMenu");
        return;
      }
      if (/\d/.test(key) && pin.length < 4) {
        const next = `${pin}${key}`;
        setPin(next);
        if (next.length === 4) {
          const fallbackCode = makeReceiptCode();
          setIssuedCode(fallbackCode);
          setScreen("paySuccess");
          void Promise.resolve(onPaymentCompleted?.({ paymentType })).then((code) => {
            if (typeof code === "string" && code) setIssuedCode(code);
          });
        }
      }
      return;
    }

    if (key === "0" || key === "#") {
      if (screen === "registerSuccess" || screen === "paySuccess" || screen === "exit") {
        onClose();
      } else {
        setScreen("welcome");
      }
    } else if (key === "1" && screen === "receiptScreen") {
      setScreen("welcome");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("ussd.title")}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-onyx/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="executive-card w-full max-w-md overflow-hidden p-0">
        <div className="flex items-start justify-between gap-3 border-b border-line bg-surface-muted/70 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-emerald-trust">
              <UssdPhoneIcon size={22} />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-ink">{t("ussd.title")}</h2>
              <p className="text-xs text-ink-muted">{t("ussd.subtitle")}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.close")}
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Feature phone body */}
        <div className="flex flex-col items-center bg-surface px-5 py-6">
          <div className="decorative w-[min(19rem,100%)] rounded-[2.2rem] border-[3px] border-obsidian bg-obsidian p-3 shadow-xl">
            <div className="rounded-t-[1.6rem] bg-[#111C2E] px-4 pt-3 pb-2 text-[#F8FAFC]">
              <div className="flex items-center justify-between font-mono text-[0.6rem] text-slate-400">
                <span>INZUTRUST · *801*909#</span>
                <span>▮▮▮ 4G ▰</span>
              </div>
              <div className="mt-2 h-0.5 w-full bg-emerald-trust/60" />
              <div className="mt-3 min-h-[9.5rem] whitespace-pre-line font-mono text-[0.72rem] leading-relaxed text-emerald-200">
                {message}
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 font-mono text-[0.6rem] text-slate-400">
                <span>{t("ussd.simulated")}</span>
                <span>{screen === "dial" ? "—" : "CONNECT"}</span>
              </div>
            </div>

            {/* Soft keys */}
            <div className="mt-3 flex items-center justify-between px-2 font-mono text-[0.62rem] text-slate-300">
              <button
                type="button"
                onClick={() => {
                  setMenuMessage("");
                  if (screen === "welcome" || screen === "registerSuccess" || screen === "paySuccess") {
                    onClose();
                  } else {
                    setScreen("welcome");
                  }
                }}
                className="rounded px-2 py-1 hover:bg-white/10"
              >
                {t("ussd.back")}
              </button>
              <button
                type="button"
                onClick={() => press(screen === "dial" ? "*" : "#")}
                className="rounded bg-emerald-trust/20 px-3 py-1 font-semibold text-emerald-300 hover:bg-emerald-trust/35"
              >
                {screen === "dial" ? t("ussd.dial") : t("ussd.send")}
              </button>
            </div>

            {/* Phone keypad */}
            <div className="mt-3 grid grid-cols-3 gap-2 px-2">
              {KEYPAD.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => press(key)}
                  className="flex h-10 items-center justify-center rounded-xl border border-white/15 bg-[#1C2940] font-display text-base font-bold text-white transition-colors hover:border-[#D97706] hover:bg-[#24334D] active:bg-[#0D9488]"
                >
                  {key}
                </button>
              ))}
            </div>
            <div className="mt-3 flex justify-center">
              <span className="h-1 w-16 rounded-full bg-white/25" />
            </div>
          </div>
          <p className="mt-3 text-center text-[0.68rem] text-ink-muted">
            {t("ussd.noInternet")}
          </p>
        </div>
      </div>
    </div>
  );
}
