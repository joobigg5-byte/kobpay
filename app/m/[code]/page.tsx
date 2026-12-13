"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Store, ShieldCheck, Check, AlertCircle, Loader2 } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import { useKpcBalance } from "../../lib/useKpcBalance";
import { formatKpcAsUsd } from "../../lib/kpcPeg";
import toast, { Toaster } from "react-hot-toast";

// Everything here is readable signed out, because somebody opening this from
// WhatsApp has to see what they are being asked to pay BEFORE deciding whether
// to make an account. payment_link_info is granted to anon for exactly that.
type Info = {
  ok: boolean;
  reason: string | null;
  message: string | null;
  reference: string;
  title: string;
  description: string | null;
  amount: number | null;
  currency: string;
  open_amount: boolean;
  business_name: string;
  slug: string;
};

const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0));

export default function PayLinkPage() {
  const params = useParams<{ code: string }>();
  const code = String(params?.code ?? "");

  const [info, setInfo] = useState<Info | null>(null);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [paying, setPaying] = useState(false);
  const [done, setDone] = useState(false);

  const { balance } = useKpcBalance(userId);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("payment_link_info", { p_reference: code });
    if (error) toast.error(error.message);
    setInfo((data as Info) ?? null);
    setLoading(false);
  }, [code]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user.id ?? null));
    load();
  }, [load]);

  const pay = async () => {
    setPaying(true);
    const { error } = await supabase.rpc("pay_link", {
      p_reference: code,
      p_amount: info?.open_amount ? Number(amount) || 0 : null,
      p_note: note.trim() || null,
    });
    setPaying(false);
    if (error) {
      toast.error(error.message.replace(/^.*?:\s*/, ""));
      return;
    }
    setDone(true);
  };

  const payable = info?.open_amount ? Number(amount) || 0 : num(info?.amount);
  const short = userId !== null && payable > num(balance);

  return (
    <div className="min-h-[100dvh] bg-[var(--page)] text-[color:var(--ink)] font-sans selection:bg-[var(--gold-ink)]/30 relative overflow-hidden flex items-center justify-center p-5">
      <Toaster position="top-center" reverseOrder={false} />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[900px] bg-gradient-to-br from-[var(--gold)]/5 to-transparent rounded-full blur-[120px] pointer-events-none" />

      <div className="relative z-10 w-full max-w-md">
        {loading ? (
          <p className="text-[13px] text-[color:var(--muted)] py-10 text-center">
            Loading...
          </p>
        ) : !info || info.reason === "not_found" ? (
          <Panel>
            <AlertCircle size={28} className="text-[color:var(--bad)] mx-auto mb-3" />
            <p className="text-[13px] text-[color:var(--bad)] text-center">
              That payment link does not exist
            </p>
          </Panel>
        ) : done ? (
          <Panel>
            <div className="w-14 h-14 rounded-full bg-[var(--good)]/10 border border-[var(--good)]/30 flex items-center justify-center mx-auto mb-4">
              <Check size={26} className="text-[color:var(--good)]" />
            </div>
            <p className="font-display text-xl font-light tracking-tight text-center mb-1">Paid</p>
            <p className="text-[13px] text-[color:var(--body)] text-center leading-relaxed">
              {payable.toLocaleString()} KPC to {info.business_name}
              <br />
              for {info.title}
            </p>
            <Link
              href="/activity"
              className="mt-6 block w-full text-center bg-[var(--raise)] hover:bg-[var(--sunken)] text-[color:var(--ink)] font-black uppercase tracking-widest text-xs py-3.5 rounded-xl transition-colors"
            >
              See it in your activity
            </Link>
          </Panel>
        ) : (
          <Panel>
            <div className="flex items-center justify-center gap-2 mb-5">
              <Store size={13} className="text-[color:var(--gold-ink)]" />
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[color:var(--gold-ink)]">
                {info.business_name}
              </span>
            </div>

            <p className="text-center text-sm font-bold mb-1">{info.title}</p>
            {info.description && (
              <p className="text-center text-[13px] text-[color:var(--body)] mb-4 leading-relaxed">
                {info.description}
              </p>
            )}

            {!info.open_amount && (
              <p className="text-center text-4xl font-black text-[color:var(--gold-ink)] my-6">
                {num(info.amount).toLocaleString()}
                <span className="text-sm text-[color:var(--ink)] ml-2">KPC</span>
                <span className="block text-[10px] font-mono text-[color:var(--body)] mt-1 tracking-widest">
                  {formatKpcAsUsd(num(info.amount))}
                </span>
              </p>
            )}

            {!info.ok ? (
              <div className="bg-[var(--raise)] border border-[var(--line)] rounded-lg p-4 mt-4">
                <p className="text-[13px] text-[color:var(--body)] text-center leading-relaxed">
                  {info.message}
                </p>
              </div>
            ) : !userId ? (
              <>
                <Link
                  href="/auth"
                  className="mt-6 block w-full text-center bg-[var(--gold)] hover:bg-[var(--gold-ink)] text-[color:var(--ink)] font-black uppercase tracking-widest text-xs py-4 rounded-xl transition-colors"
                >
                  Sign in to pay
                </Link>
                <p className="text-[9px] font-mono text-[color:var(--muted)] uppercase tracking-[0.15em] text-center mt-3 leading-relaxed">
                  1 KPC = $1.00, always
                </p>
              </>
            ) : (
              <>
                {info.open_amount && (
                  <div className="mt-4">
                    <span className="block text-[9px] font-mono text-[color:var(--body)] uppercase tracking-[0.2em] mb-1.5">
                      How much
                    </span>
                    <input
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      inputMode="decimal"
                      placeholder="0.00"
                      autoFocus
                      className="w-full bg-[var(--page)] border border-[var(--hairline)] rounded-lg px-3 py-3 text-xl font-black text-[color:var(--ink)] placeholder-[color:var(--faint)] focus:border-[var(--gold)] outline-none text-center"
                    />
                  </div>
                )}

                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Add a note (optional)"
                  className="w-full mt-3 bg-[var(--page)] border border-[var(--hairline)] rounded-lg px-3 py-2.5 text-sm text-[color:var(--ink)] placeholder-[color:var(--faint)] focus:border-[var(--gold)] outline-none"
                />

                {short && (
                  <p className="text-[10px] font-mono text-[color:var(--bad)] uppercase tracking-[0.15em] text-center mt-3">
                    You have {num(balance).toLocaleString()} KPC
                  </p>
                )}

                <button
                  disabled={paying || payable <= 0 || short}
                  onClick={pay}
                  className="mt-4 w-full flex items-center justify-center gap-2 bg-[var(--gold)] hover:bg-[var(--gold-ink)] disabled:opacity-40 text-[color:var(--ink)] font-black uppercase tracking-widest text-xs py-4 rounded-xl transition-colors"
                >
                  {paying ? (
                    <>
                      <Loader2 size={14} className="animate-spin" /> Paying...
                    </>
                  ) : (
                    <>Pay {payable > 0 ? payable.toLocaleString() : ""} KPC</>
                  )}
                </button>

                {/* The thing a stranger most wants to know before paying
                    somebody they found on Instagram. */}
                <Link
                  href="/safe"
                  className="mt-3 flex items-center justify-center gap-1.5 text-[9px] font-mono uppercase tracking-[0.15em] text-[color:var(--muted)] hover:text-[color:var(--good)] transition-colors"
                >
                  <ShieldCheck size={11} />
                  Buying something? Hold it until it arrives
                </Link>
              </>
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-[var(--card)]/80 backdrop-blur-xl border border-[var(--hairline)] rounded-2xl p-6">
      {children}
    </div>
  );
}
