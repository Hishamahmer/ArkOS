import { useState } from "react";
import {
  ArrowRight,
  Check,
  Crown,
  ExternalLink,
  KeyRound,
  Lock,
  Mail,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import type { ActivationSummary } from "../types";
import { api } from "../api";

interface ActivationGateProps {
  activation: ActivationSummary;
  onActivated: (next: ActivationSummary) => Promise<void>;
  onRefreshActivation: () => Promise<void>;
}

export function ActivationGate({
  activation,
  onActivated,
  onRefreshActivation,
}: ActivationGateProps) {
  const [step, setStep] = useState<"signup" | "enter-key">("signup");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [marketingOptIn, setMarketingOptIn] = useState(true);
  const [licenseKey, setLicenseKey] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentNotice, setSentNotice] = useState<string | null>(null);
  const [localPreviewKey, setLocalPreviewKey] = useState<string | null>(null);

  // Subtle collapsible Vault Worker URL setup for self-hosters / maintainer
  const [showVaultConfig, setShowVaultConfig] = useState(false);
  // Licence keys come by e-mail from a vault server. Without one there is nothing to wait for: a name and an address are enough, and stay on this PC.
  const [byKey, setByKey] = useState(false);
  const simple = !activation.vaultConfigured && !byKey;
  const [vaultDraft, setVaultDraft] = useState(activation.vaultUrl || "");
  const [savingVault, setSavingVault] = useState(false);

  const openExternal = (url: string) => {
    if (window.desktopBridge?.openExternal) void window.desktopBridge.openExternal(url);
    else window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleGoogleSignIn = () => {
    if (activation.googleAuthUrl) {
      openExternal(activation.googleAuthUrl);
      setSentNotice(
        "Complete Google Sign-In in your browser — ArkOS will receive your verified Gmail license key and unlock automatically."
      );
      setError(null);
      return;
    }
    setStep("signup");
    setError(
      "Google one-click login activates automatically once your Cloudflare Vault Worker has Google OAuth keys set. Enter your Gmail below to receive a license key right now."
    );
  };

  const handleRequestKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    setSentNotice(null);
    setLocalPreviewKey(null);
    try {
      const res = await api.post<{
        ok: boolean;
        mode: "email-sent" | "local-preview";
        email: string;
        message: string;
        previewKey?: string;
      }>("/api/activation/request-key", {
        email: email.trim(),
        name: name.trim(),
        marketingOptIn,
      });
      setSentNotice(res.message);
      if (res.previewKey) setLocalPreviewKey(res.previewKey);
      setStep("enter-key");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send license key.");
    } finally {
      setBusy(false);
    }
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseKey.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.post<{
        ok: boolean;
        activation: ActivationSummary;
      }>("/api/activation/activate", {
        licenseKey: licenseKey.trim(),
        email: email.trim() || undefined,
        name: name.trim() || undefined,
      });
      await onActivated(res.activation);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid license key.");
    } finally {
      setBusy(false);
    }
  };

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const who = { email: email.trim(), name: name.trim() };
      const { previewKey } = await api.post<{ previewKey?: string }>("/api/activation/request-key", { ...who, marketingOptIn: false });
      const res = await api.post<{ activation: ActivationSummary }>("/api/activation/activate", { ...who, licenseKey: previewKey });
      await onActivated(res.activation);
      // Announced on this card. By the time the AI is connected, most of it is there.
      void api.get<{ ready: boolean }>("/api/video-tools").then((t) => t.ready ? undefined : api.post("/api/video-tools/setup", {})).catch(() => {});
    } catch (err) {
      const text = err instanceof Error ? err.message : "";
      let plain = text;
      try { plain = String(JSON.parse(text).error || text); } catch { /* Not every answer is JSON. */ }
      setError(plain || "ArkOS could not open. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveVaultUrl = async () => {
    setSavingVault(true);
    setError(null);
    try {
      await api.patch("/api/pro/config", { vaultUrl: vaultDraft.trim() });
      await onRefreshActivation();
      setShowVaultConfig(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid Vault URL");
    } finally {
      setSavingVault(false);
    }
  };

  if (simple) return (
    <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto bg-[var(--canvas)] px-4 py-10">
      <form onSubmit={(e) => void start(e)} className="w-full max-w-[400px] space-y-6">
        <div className="flex flex-col items-center space-y-3 text-center">
          <img src="/arkos-logo.png" alt="" className="size-14 rounded-2xl border border-[var(--border)] bg-white object-contain p-1.5 shadow-sm" />
          <h1 className="text-[26px] font-semibold tracking-tight text-[var(--text)]">Welcome to ArkOS</h1>
          <p className="text-[14px] leading-relaxed text-[var(--text-muted)]">
            Give it a rough idea. It writes the film, makes the pictures and the sound, and checks its own work.
          </p>
        </div>
        <div className="space-y-3.5 text-[13px]">
          <label className="block space-y-1.5">
            <span className="font-medium text-[var(--text)]">Your name</span>
            <input type="text" autoFocus autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex" className="studio-input w-full" />
          </label>
          <label className="block space-y-1.5">
            <span className="font-medium text-[var(--text)]">Email</span>
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="studio-input w-full" />
          </label>
          <button type="submit" disabled={busy || !email.trim()} className="studio-btn studio-btn-primary w-full !py-2.5 !text-[14px]">
            {busy ? "Opening ArkOS" : "Start"}
          </button>
          {error && <p role="alert" className="text-[13px] leading-relaxed text-[var(--error)]">{error}</p>}
          <p className="text-center text-[12.5px] leading-relaxed text-[var(--text-muted)]">
            ArkOS is free. Your name and email stay on this PC. It then gets the video tools this PC doesn't have: up to 2 GB, once.
            <button type="button" onClick={() => { setError(null); setStep("enter-key"); setByKey(true); }} className="ml-1.5 underline underline-offset-2 hover:text-[var(--text)]">
              I have a licence key
            </button>
          </p>
        </div>
      </form>
    </div>
  );

  return (
    <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto bg-[var(--canvas)] px-4 py-10">
      <div className="w-full max-w-[448px] space-y-6">
        {/* Centered ArkOS Identity */}
        <div className="flex flex-col items-center text-center space-y-3">
          <img
            src="/arkos-logo.png"
            alt="ArkOS"
            className="size-14 rounded-2xl border border-[var(--border)] bg-white object-contain p-1.5 shadow-sm"
          />
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-raised)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
              <Lock className="size-3" /> Public Beta · License Activation Required
            </div>
            <h1 className="text-[26px] font-semibold tracking-tight text-[var(--text)]">
              Activate ArkOS
            </h1>
            <p className="text-[13px] leading-relaxed text-[var(--text-muted)]">
            Sign in to keep your projects and creative assets together on this device. A free community account gives you access.
            </p>
          </div>
        </div>

        {/* Main Activation Card */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[0_12px_40px_rgba(0,0,0,0.05)] space-y-5">
          {/* Google / Gmail One-Click Button */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-[13px] font-medium text-[var(--text)] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:bg-[var(--surface-raised)] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.29v3.09A12 12 0 0 0 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.57.38-2.29V6.62H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.99-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.99 3.09C6.23 6.88 8.88 4.77 12 4.77z"
              />
            </svg>
            <span>Continue with Google (Gmail)</span>
          </button>

          {/* Divider */}
          <div className="relative flex items-center justify-center">
            <div className="w-full border-t border-[var(--border)]" />
            <span className="absolute bg-[var(--surface)] px-3 text-[11px] text-[var(--text-muted)]">
              or activate with email &amp; license key
            </span>
          </div>

          {/* Step Switcher */}
          <div className="segmented-track w-full">
            <button
              type="button"
              onClick={() => {
                setStep("signup");
                setError(null);
              }}
              className={`segmented-item flex-1 ${step === "signup" ? "segmented-item-active" : ""}`}
            >
              1. Get Free Key
            </button>
            <button
              type="button"
              onClick={() => {
                setStep("enter-key");
                setError(null);
              }}
              className={`segmented-item flex-1 ${step === "enter-key" ? "segmented-item-active" : ""}`}
            >
              2. Enter License Key
            </button>
          </div>

          {/* Step 1: Request Free Open-Source Community Key via Email */}
          {step === "signup" && (
            <form onSubmit={(e) => void handleRequestKey(e)} className="space-y-3.5 text-xs">
              <label className="block space-y-1">
                <span className="font-medium text-[var(--text)]">Email address</span>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@gmail.com"
                    className="studio-input w-full !pl-9"
                  />
                </div>
              </label>

              <label className="block space-y-1">
                <span className="font-medium text-[var(--text)]">Your name (optional)</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex"
                  className="studio-input w-full"
                />
              </label>

              <label className="flex items-start gap-2.5 pt-0.5 text-[11.5px] leading-snug text-[var(--text-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={marketingOptIn}
                  onChange={(e) => setMarketingOptIn(e.target.checked)}
                  className="mt-0.5 size-3.5 accent-[#111113]"
                />
                <span>
                  Email me my free Community License Key and notify me when new ArkOS releases, free templates, and trending drops launch.
                </span>
              </label>

              <button
                type="submit"
                disabled={busy || !email.trim()}
                className="studio-btn studio-btn-primary w-full !py-2.5 !text-[13px]"
              >
                <span>{busy ? "Sending License Key…" : "Email My Free License Key"}</span>
                <ArrowRight className="size-3.5" />
              </button>
            </form>
          )}

          {/* Step 2: Enter activation key */}
          {step === "enter-key" && (
            <form onSubmit={(e) => void handleActivate(e)} className="space-y-3.5 text-xs">
              {sentNotice && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-emerald-900 space-y-2">
                  <div className="flex items-start gap-2">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-700" />
                    <span>{sentNotice}</span>
                  </div>
                  {localPreviewKey && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5">
                      <code className="truncate font-mono-code text-[11px] font-semibold text-[#111113]">
                        {localPreviewKey}
                      </code>
                      <button
                        type="button"
                        onClick={() => setLicenseKey(localPreviewKey)}
                        className="shrink-0 rounded-md bg-[#111113] px-2 py-0.5 text-[10.5px] font-medium text-white hover:opacity-90"
                      >
                        Use Key
                      </button>
                    </div>
                  )}
                </div>
              )}

              <label className="block space-y-1">
                <span className="font-medium text-[var(--text)]">
                License Key
                </span>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    required
                    value={licenseKey}
                    onChange={(e) => setLicenseKey(e.target.value)}
                    placeholder="ARKOS-FREE-XXXX-XXXX-XXXX-XXXX"
                    className="studio-input w-full !pl-9 font-mono-code"
                  />
                </div>
              </label>

              <button
                type="submit"
                disabled={busy || !licenseKey.trim()}
                className="studio-btn studio-btn-primary w-full !py-2.5 !text-[13px]"
              >
                <ShieldCheck className="size-4" />
                <span>{busy ? "Verifying License…" : "Unlock ArkOS"}</span>
              </button>
            </form>
          )}

          {error && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-amber-900">
              {error}
            </div>
          )}
        </div>

              {/* Account settings */}
        <div className="space-y-3 text-center text-[12px] text-[var(--text-muted)]">
          {byKey && !activation.vaultConfigured && <button type="button" onClick={() => { setError(null); setByKey(false); }} className="underline underline-offset-2 hover:text-[var(--text)]">
            Start without a key
          </button>}
          <div>
            <button
              type="button"
              onClick={() => setShowVaultConfig((s) => !s)}
              className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]/80 hover:text-[var(--text)]"
            >
              <Settings2 className="size-3" /> {showVaultConfig ? "Hide Vault Server URL" : "Vault Server Settings"}
            </button>
          </div>

          {showVaultConfig && (
            <div className="rounded-xl border bg-[var(--surface-raised)] p-3 text-left space-y-2 text-xs">
              <div className="font-medium text-[var(--text)]">Cloudflare Vault Worker URL</div>
              <div className="flex gap-2">
                <input
                  value={vaultDraft}
                  onChange={(e) => setVaultDraft(e.target.value)}
                  placeholder="https://arkos-drops-vault.your-name.workers.dev"
                  className="studio-input flex-1 font-mono-code !text-[11.5px]"
                />
                <button
                  type="button"
                  disabled={savingVault}
                  onClick={() => void handleSaveVaultUrl()}
                  className="studio-btn studio-btn-outline !py-1"
                >
                  {savingVault ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
