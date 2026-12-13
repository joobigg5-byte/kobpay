"use client";

import React, { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Send, AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import { useT } from "../lib/i18n";
import AppMenu from "../components/AppMenu";
import { useKpcBalance } from "../lib/useKpcBalance";

// Renamed so the default export can wrap it in Suspense. useSearchParams
// forces a client bailout without one, and Next fails the build rather than
// shipping a page that cannot prerender.
function SendForm() {
  const { t } = useT();
  const [currentUser, setCurrentUser] = useState<{ id: string; accessToken: string } | null>(null);
  // Filled in by a scanned QR: /send?to=233244123456&amount=50. The payer
  // still sees and confirms both before anything moves.
  const params = useSearchParams();
  const [recipientPhone, setRecipientPhone] = useState(params.get("to") ?? "");
  const [amount, setAmount] = useState(params.get("amount") ?? "");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const { balance } = useKpcBalance(currentUser?.id ?? null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        setCurrentUser({ id: data.session.user.id, accessToken: data.session.access_token });
      }
    });
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    setIsSending(true);
    setError(null);
    setSuccess(false);

    try {
      const res = await fetch("/api/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accessToken: currentUser.accessToken,
          recipientPhone,
          amount: Number(amount),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "That did not go through. Check the details and try again.");
      }

      setSuccess(true);
      setRecipientPhone("");
      setAmount("");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--page)] text-[color:var(--ink)] flex flex-col items-center justify-center p-5 lg:p-8 font-sans selection:bg-[var(--gold-ink)]/30 relative overflow-hidden">
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-gradient-to-tr from-[var(--good)]/5 via-transparent to-[var(--gold)]/5 rounded-full blur-[100px] pointer-events-none" />

      <div className="bg-[var(--card)]/80 backdrop-blur-xl border border-[var(--hairline)] p-8 lg:p-10 rounded-[2rem] shadow-[0_0_80px_rgba(0,0,0,0.8)] max-w-lg w-full relative z-10">
        <div className="flex justify-between items-center mb-10">
          <Link href="/" className="text-[color:var(--body)] hover:text-[color:var(--gold-ink)] transition-colors p-2 bg-[var(--raise)] rounded-lg border border-[var(--line)]">
            <ArrowLeft size={20} />
          </Link>
          <AppMenu />
        </div>

        <h1 className="font-display text-4xl font-light tracking-tight mb-2 text-[color:var(--ink)]">{t("send.title", "Send KPC")}</h1>
        <p className="text-[13px] text-[color:var(--body)] mb-4">
          Instant, $1-pegged transfer to any KobPay user, anywhere.
        </p>

        {currentUser && balance !== null && (
          <div className="bg-[var(--page)] border border-[var(--hairline)] p-4 rounded-xl flex justify-between items-center mb-6">
            <span className="text-[10px] font-mono text-[color:var(--body)] uppercase tracking-widest">{t("send.yourBalance", "Your Balance")}</span>
            <span className="text-lg font-black font-mono text-[color:var(--gold-ink)]">{balance.toLocaleString()} KPC</span>
          </div>
        )}

        {!currentUser ? (
          <div className="bg-[var(--card)] border border-[var(--hairline)] p-7 rounded-2xl mb-6 text-center">
            <p className="text-[13px] text-[color:var(--body)] leading-relaxed">
              Please <Link href="/auth" className="text-[color:var(--gold-ink)] underline">sign in</Link> to sending KPC.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSend} className="space-y-6">
            <div className="space-y-2">
              <label className="text-[13px] text-[color:var(--body)] ml-1">
                Recipient's Phone Number
              </label>
              <input
                type="tel"
                placeholder="+233..."
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(e.target.value)}
                disabled={isSending}
                className="w-full bg-[var(--page)] border border-[var(--line)] rounded-xl px-4 py-4 text-sm font-mono text-[color:var(--ink)] outline-none focus:border-[var(--gold)] transition-colors placeholder:text-[color:var(--muted)]"
                required
              />
            </div>

            <div className="space-y-2">
              <label className="text-[13px] text-[color:var(--body)] ml-1">
                Amount (KPC)
              </label>
              <div className="relative">
                <input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  disabled={isSending}
                  className="w-full bg-[var(--page)] border border-[var(--line)] rounded-xl pl-4 pr-16 py-4 text-xl font-black font-mono text-[color:var(--ink)] outline-none focus:border-[var(--gold)] transition-colors placeholder:text-[color:var(--muted)]"
                  required
                />
                <div className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-[color:var(--gold-ink)] tracking-widest">
                  KPC
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSending || !recipientPhone || !amount}
              className="w-full mt-4 flex items-center justify-center gap-3 py-4 bg-[var(--gold)] disabled:bg-[var(--sunken)] disabled:text-[color:var(--body)] text-[color:var(--ink)] hover:bg-[var(--warn)] transition-all rounded-xl font-mono text-xs uppercase font-black tracking-[0.2em] shadow-[var(--lift-2)] disabled:shadow-none"
            >
              {isSending ? (
                <>
                  <Loader2 size={18} className="animate-spin" /> Sending...
                </>
              ) : (
                <>
                  <Send size={18} /> Send KPC
                </>
              )}
            </button>

            {success && (
              <div className="bg-[var(--good)]/10 border border-[var(--good)]/30 p-4 rounded-xl flex items-center gap-3 text-[color:var(--good)]">
                <CheckCircle2 size={20} />
                <span className="text-[10px] font-mono uppercase tracking-widest">{t("send.success", "Transfer Successful!")}</span>
              </div>
            )}

            {error && (
              <div className="bg-[var(--bad)]/10 border border-[var(--bad)]/30 p-4 rounded-xl flex items-start gap-3 text-[color:var(--bad)]">
                <AlertCircle size={20} className="shrink-0 mt-0.5" />
                <span className="text-[10px] font-mono uppercase tracking-widest">{error}</span>
              </div>
            )}

            {/* The moment of hesitation is here, right above the button, not
                buried in a menu. A plain send stays plain; the people who need
                protection are the ones already pausing. */}
            <Link
              href="/safe"
              className="block text-center pt-2 text-[9px] font-mono uppercase tracking-[0.2em] text-[color:var(--muted)] hover:text-[color:var(--good)] transition-colors leading-relaxed"
            >
              Paying someone you don&apos;t know?
              <br />
              <span className="text-[color:var(--good)]">{t("send.holdIt", "Hold it until it arrives →")}</span>
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}

export default function SendPage() {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-[var(--page)]" />}>
      <SendForm />
    </Suspense>
  );
}
