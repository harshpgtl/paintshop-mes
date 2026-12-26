"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Smartphone,
  Mail,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Loader2,
} from "lucide-react";
import LiveLinePreviewCard from "@/components/LiveLinePreviewCard";
import {
  ROOT_ADMIN_EMAIL,
  findAuthorizedUser,
  loadManagedUsers,
} from "@/lib/accessControl";

export const AUTH_STORAGE_KEY = "paintshop_mes_auth_v1";

export interface AuthSessionUser {
  method: "phone" | "email";
  identifier: string;
  signedInAt: string;
}

export interface PersistedAuthState {
  bootId: string;
  user: AuthSessionUser;
}

interface LoginPageProps {
  onLogin: (user: AuthSessionUser) => void;
}

const HIGHLIGHTS: readonly string[] = [
  "Counting parts 24x7 on Paint Line",
  "Zero manual tallying across shifts",
  "Instant SAP-mapped XLSX reports",
];

interface PlantLineEntry {
  group: "PGTL" | "NGM";
  branch: string;
}

const PLANT_LINES: readonly PlantLineEntry[] = [
  { group: "PGTL", branch: "Supa" },
  { group: "PGTL", branch: "Bhiwadi" },
  { group: "PGTL", branch: "Pune" },
  { group: "PGTL", branch: "Noida" },
  { group: "NGM", branch: "Supa" },
  { group: "NGM", branch: "Bhiwadi" },
  { group: "NGM", branch: "Pune" },
  { group: "NGM", branch: "Noida" },
];

function useFadeCycle(
  itemCount: number,
  holdMs: number,
  fadeMs: number
): { index: number; visible: boolean } {
  const [index, setIndex] = useState<number>(0);
  const [visible, setVisible] = useState<boolean>(true);

  useEffect(() => {
    let fadeOutTimer = 0;
    let nextTimer = 0;

    const scheduleCycle = (): void => {
      fadeOutTimer = window.setTimeout(() => {
        setVisible(false);
        nextTimer = window.setTimeout(() => {
          setIndex((prev) => (prev + 1) % itemCount);
          setVisible(true);
          scheduleCycle();
        }, fadeMs);
      }, holdMs);
    };

    scheduleCycle();
    return () => {
      window.clearTimeout(fadeOutTimer);
      window.clearTimeout(nextTimer);
    };
  }, [itemCount, holdMs, fadeMs]);

  return { index, visible };
}

function isValidPhone(rawPhone: string): boolean {
  const digits = rawPhone.replace(/\D/g, "");
  return digits.length === 10;
}

interface PgelEmailResult {
  valid: boolean;
  normalized: string;
  error: string;
}

function parsePgelEmail(rawEmail: string): PgelEmailResult {
  const trimmed = rawEmail.trim();
  if (!trimmed) {
    return { valid: false, normalized: "", error: "" };
  }
  if (trimmed.includes("@")) {
    if (/^[a-zA-Z0-9._+-]+@pgel\.in$/i.test(trimmed)) {
      return { valid: true, normalized: trimmed.toLowerCase(), error: "" };
    }
    return {
      valid: false,
      normalized: "",
      error: "Only @pgel.in work emails are allowed.",
    };
  }
  if (/^[a-zA-Z0-9._+-]+$/.test(trimmed)) {
    return {
      valid: true,
      normalized: `${trimmed.toLowerCase()}@pgel.in`,
      error: "",
    };
  }
  return {
    valid: false,
    normalized: "",
    error: "Enter a valid @pgel.in work email.",
  };
}

/**
 * Full-screen authentication gate for PaintShopMES supporting +91 phone number or work email sign-in.
 */
export default function LoginPage({ onLogin }: LoginPageProps): React.ReactElement {
  const [phone, setPhone] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [step, setStep] = useState<"credentials" | "otp">("credentials");
  const [pendingUser, setPendingUser] = useState<{
    method: "phone" | "email";
    identifier: string;
  } | null>(null);
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const workEmailInputRef = useRef<HTMLInputElement | null>(null);
  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const { index: featureIndex, visible: featureVisible } = useFadeCycle(
    HIGHLIGHTS.length,
    2600,
    420
  );
  const [lineIndex, setLineIndex] = useState<number>(0);
  const [branchVisible, setBranchVisible] = useState<boolean>(true);
  const [groupVisible, setGroupVisible] = useState<boolean>(true);

  useEffect(() => {
    let holdTimer = 0;
    let fadeTimer = 0;

    const scheduleLineCycle = (currentIdx: number): void => {
      holdTimer = window.setTimeout(() => {
        const nextIdx = (currentIdx + 1) % PLANT_LINES.length;
        const groupChanged = PLANT_LINES[nextIdx].group !== PLANT_LINES[currentIdx].group;
        setBranchVisible(false);
        if (groupChanged) {
          setGroupVisible(false);
        }

        fadeTimer = window.setTimeout(() => {
          setLineIndex(nextIdx);
          setBranchVisible(true);
          if (groupChanged) {
            setGroupVisible(true);
          }
          scheduleLineCycle(nextIdx);
        }, 380);
      }, 2100);
    };

    scheduleLineCycle(0);
    return () => {
      window.clearTimeout(holdTimer);
      window.clearTimeout(fadeTimer);
    };
  }, []);

  useEffect(() => {
    if (step === "credentials") {
      workEmailInputRef.current?.focus();
    } else {
      otpInputRefs.current[0]?.focus();
    }
  }, [step]);

  const phoneTrimmed = phone.replace(/\D/g, "");
  const emailTrimmed = email.trim();
  const phoneReady = isValidPhone(phoneTrimmed);
  const parsedEmail = parsePgelEmail(emailTrimmed);
  const emailReady = parsedEmail.valid;
  const canContinue = (phoneReady || emailReady) && !isSubmitting;

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
    setPhone(digits);
    if (digits.length > 0 && email.length > 0) {
      setEmail("");
    }
    if (errorMsg) setErrorMsg("");
  };

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const nextVal = e.target.value;
    setEmail(nextVal);
    if (nextVal.length > 0 && phone.length > 0) {
      setPhone("");
    }
    if (errorMsg) setErrorMsg("");
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (isSubmitting) return;

    if (phoneTrimmed.length > 0) {
      if (!phoneReady) {
        setErrorMsg("Enter a valid 10-digit phone number.");
        return;
      }
      const formattedPhone = `+91 ${phoneTrimmed.slice(0, 5)} ${phoneTrimmed.slice(5)}`;
      const allowedUsers = loadManagedUsers();
      if (!findAuthorizedUser(formattedPhone, allowedUsers)) {
        setErrorMsg(`Access denied. Ask admin (${ROOT_ADMIN_EMAIL}) to allow this number.`);
        return;
      }
      setErrorMsg("");
      setPendingUser({
        method: "phone",
        identifier: formattedPhone,
      });
      setOtpDigits(["", "", "", "", "", ""]);
      setStep("otp");
      return;
    }

    if (emailTrimmed.length > 0) {
      if (!parsedEmail.valid) {
        setErrorMsg(parsedEmail.error || "Only @pgel.in work emails are allowed.");
        return;
      }
      const allowedUsers = loadManagedUsers();
      if (!findAuthorizedUser(parsedEmail.normalized, allowedUsers)) {
        setErrorMsg(`Access denied. Ask admin (${ROOT_ADMIN_EMAIL}) to allow this email.`);
        return;
      }
      setErrorMsg("");
      setPendingUser({
        method: "email",
        identifier: parsedEmail.normalized,
      });
      setOtpDigits(["", "", "", "", "", ""]);
      setStep("otp");
      return;
    }

    setErrorMsg("Enter your phone number or work email to continue.");
  };

  const otpValue = otpDigits.join("");
  const otpReady = otpValue.length === 6 && !isSubmitting;

  const completeOtpLogin = (user: {
    method: "phone" | "email";
    identifier: string;
  }): void => {
    if (isSubmitting) return;
    setErrorMsg("");
    setIsSubmitting(true);
    window.setTimeout(() => {
      onLogin({
        method: user.method,
        identifier: user.identifier,
        signedInAt: new Date().toISOString(),
      });
    }, 220);
  };

  const handleOtpChange = (index: number, raw: string): void => {
    const digit = raw.replace(/\D/g, "").slice(-1);
    const next = [...otpDigits];
    next[index] = digit;
    setOtpDigits(next);
    if (errorMsg) setErrorMsg("");
    if (digit && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
    if (next.join("").length === 6 && pendingUser) {
      completeOtpLogin(pendingUser);
    }
  };

  const handleOtpKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ): void => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>): void => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ["", "", "", "", "", ""];
    for (let i = 0; i < pasted.length; i += 1) {
      next[i] = pasted[i];
    }
    setOtpDigits(next);
    if (errorMsg) setErrorMsg("");
    const focusIdx = Math.min(pasted.length, 5);
    otpInputRefs.current[focusIdx]?.focus();
    if (pasted.length === 6 && pendingUser) {
      completeOtpLogin(pendingUser);
    }
  };

  const handleVerifyOtp = (e: React.FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (isSubmitting || !pendingUser) return;
    if (otpValue.length < 6) {
      setErrorMsg("Enter the 6-digit OTP to continue.");
      return;
    }
    completeOtpLogin(pendingUser);
  };

  return (
    <div className="h-screen w-screen overflow-y-auto lg:overflow-hidden flex flex-col lg:flex-row bg-white select-none">
      <section className="relative lg:w-1/2 w-full bg-[#ff5e14] text-white px-6 py-7 sm:px-8 sm:py-8 lg:px-10 lg:py-9 flex flex-col justify-between gap-6 shrink-0 lg:h-full overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_14%,rgba(255,255,255,0.16),transparent_52%)]"
        />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-3 bg-white px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-[8px] shadow-[0_6px_20px_rgba(0,0,0,0.12)]">
            <img
              src="/logo.png"
              alt="PG Logo"
              className="h-7 sm:h-8 w-auto object-contain shrink-0"
            />
            <span className="h-5 w-px bg-neutral-200 shrink-0" />
            <span className="font-bold text-[16px] sm:text-[18px] tracking-tight text-neutral-900 leading-none uppercase font-sans">
              PaintShop<span className="font-black text-[#ff5e14]">MES</span>
            </span>
          </div>

          <span className="font-mono text-[11px] sm:text-xs font-medium uppercase tracking-wider text-white/90 text-right inline-flex items-center gap-1.5">
            <span>Line</span>
            <span
              className={`inline-block transition-all duration-[380ms] ease-out ${
                groupVisible ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-1"
              }`}
            >
              {PLANT_LINES[lineIndex].group}
            </span>
            <span
              className={`inline-block transition-all duration-[380ms] ease-out ${
                branchVisible ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-1"
              }`}
            >
              · {PLANT_LINES[lineIndex].branch}
            </span>
          </span>
        </div>

        <div className="relative z-10 -mx-6 sm:-mx-8 lg:-mx-10 my-1">
          <LiveLinePreviewCard />
        </div>

        <div className="relative z-10 max-w-[440px] mx-auto w-full space-y-3 text-center">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white leading-snug">
            Live production counts, ready for SAP.
          </h2>

          <div className="min-h-[44px] flex items-center justify-center">
            <div
              className={`inline-flex items-center justify-center gap-2 text-[13px] sm:text-[13.5px] text-white/95 transition-all duration-[420ms] ease-out ${
                featureVisible ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-1"
              }`}
            >
              <CheckCircle2 className="w-4 h-4 text-white/90 shrink-0" />
              <span className="leading-snug">{HIGHLIGHTS[featureIndex]}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="lg:w-1/2 w-full flex-1 bg-white flex flex-col items-center justify-center px-6 py-10 sm:px-10 lg:h-full">
        <div className="w-full max-w-[360px]">
          {step === "credentials" ? (
            <>
              <div className="text-center mb-7">
                <h1 className="font-mono text-2xl font-bold tracking-tight text-neutral-950">
                  Sign In
                </h1>
                <p className="text-[13px] text-neutral-600 mt-1.5">
                  Access{" "}
                  <span className="font-semibold text-[#ff5e14]">Paint Shop</span>{" "}
                  Inspection Portal
                </p>
              </div>

              <form onSubmit={handleSubmit} noValidate className="space-y-3">
                <label className="block">
                  <span className="sr-only">Phone number</span>
                  <div
                    className={`flex items-center h-11 rounded-[8px] bg-[#f3f4f6] border px-3.5 transition-colors ${
                      phone.length > 0
                        ? "bg-white border-neutral-300 focus-within:border-[#ff5e14] focus-within:ring-2 focus-within:ring-[#ff5e14]/15"
                        : "border-transparent hover:border-neutral-200 focus-within:bg-white focus-within:border-[#ff5e14] focus-within:ring-2 focus-within:ring-[#ff5e14]/15"
                    }`}
                  >
                    <Smartphone className="w-4 h-4 text-neutral-400 shrink-0 mr-2.5" />
                    <span className="text-[13.5px] font-medium text-neutral-600 select-none shrink-0">
                      +91
                    </span>
                    <span className="h-4.5 w-px bg-neutral-300 mx-2.5 shrink-0" />
                    <input
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      value={phone}
                      onChange={handlePhoneChange}
                      placeholder="Phone..."
                      className="w-full bg-transparent text-[13.5px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none tabular-nums"
                    />
                  </div>
                </label>

                <div className="flex items-center gap-3 py-1">
                  <div className="flex-1 h-px bg-neutral-200" />
                  <span className="text-xs font-medium text-neutral-400">or</span>
                  <div className="flex-1 h-px bg-neutral-200" />
                </div>

                <label className="block">
                  <span className="sr-only">Work email</span>
                  <div
                    className={`flex items-center h-11 rounded-[8px] bg-[#f3f4f6] border px-3.5 transition-colors ${
                      email.length > 0
                        ? "bg-white border-neutral-300 focus-within:border-[#ff5e14] focus-within:ring-2 focus-within:ring-[#ff5e14]/15"
                        : "border-transparent hover:border-neutral-200 focus-within:bg-white focus-within:border-[#ff5e14] focus-within:ring-2 focus-within:ring-[#ff5e14]/15"
                    }`}
                  >
                    <Mail className="w-4 h-4 text-neutral-400 shrink-0 mr-2.5" />
                    <input
                      ref={workEmailInputRef}
                      type="text"
                      inputMode="email"
                      autoComplete="username"
                      autoFocus
                      value={email}
                      onChange={handleEmailChange}
                      placeholder="Work Email..."
                      className="w-full min-w-0 bg-transparent text-[13.5px] text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
                    />
                    <span className="h-4.5 w-px bg-neutral-300 mx-2.5 shrink-0" />
                    <span className="text-[13.5px] font-medium text-neutral-600 select-none shrink-0">
                      @pgel.in
                    </span>
                  </div>
                </label>

                {errorMsg ? (
                  <p className="text-[12px] font-medium text-red-600 pt-0.5" role="alert">
                    {errorMsg}
                  </p>
                ) : null}

                <button
                  type="submit"
                  className={`w-full h-11 rounded-[8px] text-[13.5px] font-semibold transition-all mt-2 flex items-center justify-center gap-2 ${
                    canContinue
                      ? "bg-[#ff5e14] hover:bg-[#e84e05] text-white shadow-xs cursor-pointer"
                      : "bg-[#ff5e14]/15 text-[#c7460a] cursor-not-allowed"
                  }`}
                >
                  <span>Continue</span>
                  {canContinue ? <ArrowRight className="w-4 h-4" /> : null}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="text-center mb-7">
                <h1 className="font-mono text-2xl font-bold tracking-tight text-neutral-950">
                  Verify OTP
                </h1>
                <p className="text-[13px] text-neutral-600 mt-1.5">
                  Enter the 6-digit code sent to{" "}
                  <span className="font-medium text-neutral-900">
                    {pendingUser?.identifier}
                  </span>
                </p>
              </div>

              <form onSubmit={handleVerifyOtp} noValidate className="space-y-4">
                <div className="grid grid-cols-6 gap-2">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        otpInputRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      onPaste={handleOtpPaste}
                      aria-label={`OTP digit ${idx + 1}`}
                      className="h-12 w-full rounded-[8px] bg-[#f3f4f6] border border-transparent text-center font-mono text-base font-bold text-neutral-950 focus:bg-white focus:border-[#ff5e14] focus:ring-2 focus:ring-[#ff5e14]/15 focus:outline-none transition-colors tabular-nums"
                    />
                  ))}
                </div>

                {errorMsg ? (
                  <p className="text-[12px] font-medium text-red-600" role="alert">
                    {errorMsg}
                  </p>
                ) : null}

                <button
                  type="submit"
                  className={`w-full h-11 rounded-[8px] text-[13.5px] font-semibold transition-all flex items-center justify-center gap-2 ${
                    otpReady
                      ? "bg-[#ff5e14] hover:bg-[#e84e05] text-white shadow-xs cursor-pointer"
                      : "bg-[#ff5e14]/15 text-[#c7460a] cursor-not-allowed"
                  }`}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <span>Verify</span>
                      {otpReady ? <ArrowRight className="w-4 h-4" /> : null}
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between pt-1 text-[12px]">
                  <button
                    type="button"
                    onClick={() => {
                      setStep("credentials");
                      setErrorMsg("");
                      setOtpDigits(["", "", "", "", "", ""]);
                    }}
                    className="inline-flex items-center gap-1 font-medium text-neutral-600 hover:text-neutral-950 transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Change</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpDigits(["", "", "", "", "", ""]);
                      setErrorMsg("");
                      otpInputRefs.current[0]?.focus();
                    }}
                    className="font-medium text-[#ff5e14] hover:text-[#e84e05] transition-colors cursor-pointer"
                  >
                    Resend OTP
                  </button>
                </div>
              </form>
            </>
          )}

          <p className="text-[11px] text-neutral-500 text-center mt-6 leading-relaxed">
            Authorized plant operators & engineers only. By signing in, your access is recorded for traceability.
          </p>
        </div>
      </section>
    </div>
  );
}
