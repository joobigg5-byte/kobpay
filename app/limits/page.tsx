"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, Clock, Loader2, Check } from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import AppMenu from "../components/AppMenu";
import PasskeyCard from "../components/PasskeyCard";
import toast, { Toaster } from "react-hot-toast";

// The badge beside "Your account" read:
//
//   {limits.jurisdiction === "GH" ? "Ghana" : "International"}
//
// So everyone who was not Ghanaian was told they were the exception. On a
// product used from New York and Berlin that is the wrong way round, and it
// is also less information than the code itself carries.
//
// Intl.DisplayNames turns the code into the country's name in the reader's
// own language — "GH" is Ghana, "DE" is Germany, and in a German browser it
// is Deutschland. No lookup table and no request. An unknown code shows as
// itself, which at least says something true.
function countryName(code: string | null | undefined): string | null {
  if (!code) return null;
  const upper = code.toUpperCase();
  try {
    const names = new Intl.DisplayNames(
      [typeof navigator !== "undefined" ? navigator.language : "en"],
      { type: "region" },
    );
    return names.of(upper) ?? upper;
  } catch {
    return upper;
  }
}

type NextTier = {
  id: string;
  name: string;
  requirements: string;
  needs_id: boolean;
  needs_address: boolean;
  needs_business: boolean;
  daily: number;
  max_balance: number;
};

type Limits = {
  tier: string;
  tier_name: string;
  rank: number;
  jurisdiction: string;
  requirements: string;
  single_txn: number;
  daily: number;
  monthly: number;
  max_balance: number;
  spent_today: number;
  spent_month: number;
  balance: number;
  daily_left: number;
  monthly_left: number;
  balance_room: number;
  next_tier: NextTier | null;
  pending_review: boolean;
};

const n = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0));
const kpc = (v: unknown) =>
  `${n(v).toLocaleString(undefined, { maximumFractionDigits: 2 })} KPC`;

// Passport first, and the default, because it is the one document that
// exists in every country. The Ghana Card was the default here, so somebody
// in Oslo or São Paulo opening this form was asked for a Ghanaian ID before
// they had touched anything.
//
// 'national_id' rather than 'ghana_card': a Norwegian's national ID card
// stored under a Ghanaian code reads wrong to whoever reviews it. 095 widened
// the kyc_submissions CHECK to allow this code, and left 'ghana_card'
// allowed — submissions already recorded under it are true, those people did
// present a Ghana Card.
//
// Residence permit is here because remittance senders are migrant workers,
// and asking them for a national ID of the country they are sending from is
// asking for a document many of them do not have.
const ID_TYPES = [
  ["passport", "Passport"],
  ["national_id", "National ID card"],
  ["drivers_licence", "Driver's licence"],
  ["residence_permit", "Residence permit"],
  ["voter_id", "Voter ID"],
  ["other", "Something else"],
] as const;

export default function LimitsPage() {
  const [limits, setLimits] = useState<Limits | null>(null);
  const [checking, setChecking] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [form, setForm] = useState(false);
  const [busy, setBusy] = useState(false);

  const [fullName, setFullName] = useState("");
  const [idType, setIdType] = useState<string>("passport");
  const [idRef, setIdRef] = useState("");
  const [address, setAddress] = useState("");
  const [source, setSource] = useState("");
  // Optional here, and sent through its own function. The column has existed
  // with nothing ever writing to it, so every age check has been reading
  // null. Optional rather than required because somebody who has already
  // saved one should not have to retype it to raise a limit.
  const [dob, setDob] = useState("");

  const load = useCallback(async () => {
    const { data } = await supabase.rpc("my_limits");
    setLimits((data as Limits) ?? null);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSignedIn(Boolean(data.session));
      setChecking(false);
      if (data.session) load();
    });
  }, [load]);

  const submit = async () => {
    if (!limits?.next_tier) return;
    setBusy(true);

    // Before the KYC submission, so a reviewer sees the date alongside the
    // ID rather than after it. A date already on file is not an error here:
    // the same date replays, and a different one is refused by design — the
    // person is told, and the KYC submission still goes through.
    if (dob) {
      const { error: dobError } = await supabase.rpc("set_date_of_birth", {
        p_dob: dob,
      });
      if (dobError) {
        const m = dobError.message.replace(/^.*?:\s*/, "");
        if (/already saved/i.test(m)) {
          toast("Your date of birth is already on file — leaving it as it is.");
        } else {
          // A future date, or a typo caught by the sanity check. Worth
          // stopping for: the rest of the form is still on screen.
          toast.error(m);
          setBusy(false);
          return;
        }
      }
    }

    const { error } = await supabase.rpc("submit_kyc", {
      p_tier: limits.next_tier.id,
      p_full_name: fullName,
      p_id_type: idType,
      p_id_reference: idRef,
      p_id_expires: null,
      p_address: address.trim() || null,
      p_source: source.trim() || null,
    });
    setBusy(false);
    if (error) {
      toast.error(error.message.replace(/^.*?:\s*/, ""));
      return;
    }
    toast.success("Sent for review");
    setForm(false);
    load();
  };

  const next = limits?.next_tier ?? null;

  return (
    <div className="min-h-[100dvh] bg-[var(--page)] text-white font-sans p-5 selection:bg-[var(--gold-ink)]/30">
      <Toaster position="top-center" />
      <div className="max-w-xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <Link
            href="/wallet"
            className="text-[color:var(--body)] hover:text-[color:var(--gold-ink)] p-2 bg-[var(--raise)] rounded-lg border border-[var(--line)]"
          >
            <ArrowLeft size={18} />
          </Link>
          <AppMenu />
          <h1 className="font-display text-xl font-light tracking-tight">Your limits</h1>
        </div>

        {checking ? (
          <p className="text-[13px] text-[color:var(--muted)] py-20 text-center">
            Loading...
          </p>
        ) : !signedIn ? (
          <Panel>
            <p className="text-[13px] text-[color:var(--body)] text-center">
              Please{" "}
              <Link href="/auth" className="text-[color:var(--gold-ink)] underline">
                sign in
              </Link>
              .
            </p>
          </Panel>
        ) : !limits ? (
          <Panel>
            <p className="text-[13px] text-[color:var(--body)] text-center">
              Could not load your limits.
            </p>
          </Panel>
        ) : (
          <>
            <div className="bg-[var(--card)] border border-[var(--hairline)] rounded-2xl p-5 mb-5">
              <div className="flex items-center justify-between mb-1">
                <p className="text-[9px] font-mono text-[color:var(--body)] uppercase tracking-[0.2em]">
                  Your account
                </p>
                <span className="text-[9px] font-mono text-[color:var(--muted)] uppercase tracking-[0.15em]">
                  {countryName(limits.jurisdiction) ?? ""}
                </span>
              </div>
              <p className="text-2xl font-black text-[color:var(--gold-ink)]">{limits.tier_name}</p>
              <p className="text-[13px] text-[color:var(--body)] mt-1 leading-relaxed">
                {limits.requirements}
              </p>
            </div>

            {/* Usage first. Somebody opening this page is usually here because
                something was refused, and the answer is in these three bars. */}
            <Panel title="Right now">
              <Bar
                label="Today"
                used={n(limits.spent_today)}
                total={n(limits.daily)}
                left={n(limits.daily_left)}
              />
              <Bar
                label="This month"
                used={n(limits.spent_month)}
                total={n(limits.monthly)}
                left={n(limits.monthly_left)}
              />
              <Bar
                label="Wallet"
                used={n(limits.balance)}
                total={n(limits.max_balance)}
                left={n(limits.balance_room)}
              />
              <div className="pt-2 mt-1 border-t border-[var(--hairline)]">
                <KV k="Most in one payment" v={kpc(limits.single_txn)} />
              </div>
            </Panel>

            {limits.pending_review ? (
              <div className="mt-5 bg-[var(--gold)]/5 border border-[var(--gold)]/30 rounded-2xl p-5 flex gap-3">
                <Clock size={16} className="text-[color:var(--gold-ink)] shrink-0 mt-0.5" />
                <div>
                  <p className="text-[11px] font-bold mb-1">We are checking your details</p>
                  <p className="text-[13px] text-[color:var(--body)] leading-relaxed">
                    You will get a message when it is done. Your current limits still apply
                    until then.
                  </p>
                </div>
              </div>
            ) : next ? (
              <div className="mt-5 bg-[var(--card)] border border-[var(--hairline)] rounded-2xl p-5">
                <div className="flex items-center gap-2 mb-2">
                  <ShieldCheck size={15} className="text-[color:var(--good)]" />
                  <p className="text-[11px] font-bold">Move up to {next.name}</p>
                </div>
                <div className="grid grid-cols-2 gap-3 my-4">
                  <Step from={kpc(limits.daily)} to={kpc(next.daily)} label="a day" />
                  <Step
                    from={kpc(limits.max_balance)}
                    to={kpc(next.max_balance)}
                    label="in your wallet"
                  />
                </div>
                <p className="text-[13px] text-[color:var(--body)] leading-relaxed">
                  {next.requirements}
                </p>

                {!form ? (
                  <button
                    onClick={() => setForm(true)}
                    className="w-full mt-4 py-3.5 bg-[var(--gold)] hover:bg-[var(--gold-ink)] text-[color:var(--ink)] font-black font-mono text-[10px] uppercase tracking-[0.2em] rounded-xl"
                  >
                    {next.needs_business ? "Apply as a business" : "Verify my account"}
                  </button>
                ) : (
                  <div className="mt-4 space-y-3">
                    <Field
                      label="Full name, exactly as on your ID"
                      value={fullName}
                      onChange={setFullName}
                      autoFocus
                    />

                    {next.needs_id && (
                      <>
                        <div>
                          <label className="block text-[9px] font-mono text-[color:var(--body)] uppercase tracking-[0.2em] mb-2">
                            Type of ID
                          </label>
                          <select
                            value={idType}
                            onChange={(e) => setIdType(e.target.value)}
                            className="w-full bg-[var(--page)] border border-[var(--hairline)] rounded-lg px-3 py-3 text-sm font-mono text-white focus:border-[var(--gold)] outline-none appearance-none"
                          >
                            {ID_TYPES.map(([v, l]) => (
                              <option key={v} value={v}>
                                {l}
                              </option>
                            ))}
                          </select>
                        </div>
                        <Field label="ID number" value={idRef} onChange={setIdRef} />
                      </>
                    )}

                    <div>
                      <label className="block text-[9px] font-mono text-[color:var(--body)] uppercase tracking-[0.2em] mb-2">
                        Date of birth
                      </label>
                      <input
                        type="date"
                        value={dob}
                        max={new Date().toISOString().slice(0, 10)}
                        onChange={(e) => setDob(e.target.value)}
                        className="w-full bg-[var(--page)] border border-[var(--hairline)] rounded-lg px-3 py-3 text-sm font-mono text-white focus:border-[var(--gold)] outline-none"
                      />
                      <p className="text-[11px] text-[color:var(--muted)] leading-relaxed mt-1.5">
                        Saved once, so it is worth checking the year. Some
                        purchases are age restricted and this is what they
                        check.
                      </p>
                    </div>

                    {next.needs_address && (
                      <Field label="Your address" value={address} onChange={setAddress} />
                    )}

                    {/* Optional on purpose. Asked properly by a reviewer when
                        the amounts warrant it, rather than as a wall here. */}
                    <Field
                      label="Where your money comes from (optional)"
                      value={source}
                      onChange={setSource}
                      placeholder="Salary, business, savings…"
                    />

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        onClick={() => setForm(false)}
                        className="py-3 bg-[var(--raise)] border border-[var(--line)] text-[color:var(--body)] rounded-lg text-[9px] font-mono uppercase tracking-[0.15em]"
                      >
                        Cancel
                      </button>
                      <button
                        disabled={busy || !fullName.trim()}
                        onClick={submit}
                        className="py-3 bg-[var(--gold)] hover:bg-[var(--gold-ink)] disabled:opacity-40 text-[color:var(--ink)] rounded-lg text-[9px] font-mono font-black uppercase tracking-[0.15em] flex items-center justify-center gap-1.5"
                      >
                        {busy && <Loader2 size={11} className="animate-spin" />}
                        Send
                      </button>
                    </div>

                    <p className="text-[12px] text-[color:var(--muted)] leading-relaxed pt-1">
                      We record your ID number, not a copy of the document.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-5 flex items-center justify-center gap-2 py-6 text-[10px] font-mono uppercase tracking-[0.15em] text-[color:var(--good)]">
                <Check size={14} /> You are on the highest tier
              </div>
            )}

            {/* Verification and security belong on the same screen: both
                answer "what stands between somebody and my money". */}
            <div className="mt-5">
              <PasskeyCard />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Bar({
  label,
  used,
  total,
  left,
}: {
  label: string;
  used: number;
  total: number;
  left: number;
}) {
  const pct = total > 0 ? Math.min((used / total) * 100, 100) : 0;
  const tight = pct >= 85;
  return (
    <div className="mb-3 last:mb-1">
      <div className="flex justify-between items-baseline mb-1.5">
        <span className="text-[13px] text-[color:var(--body)]">
          {label}
        </span>
        <span
          className={`text-[10px] font-mono font-bold ${tight ? "text-[color:var(--bad)]" : "text-[color:var(--ink)]"}`}
        >
          {kpc(left)} left
        </span>
      </div>
      <div className="h-1.5 bg-[var(--page)] rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${tight ? "bg-[var(--bad)]" : "bg-[var(--gold)]"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-[9px] font-mono text-[color:var(--muted)] uppercase tracking-[0.1em] mt-1">
        {kpc(used)} of {kpc(total)}
      </p>
    </div>
  );
}

function Step({ from, to, label }: { from: string; to: string; label: string }) {
  return (
    <div className="bg-[var(--page)] border border-[var(--hairline)] rounded-xl p-3">
      <p className="text-[9px] font-mono text-[color:var(--muted)] uppercase tracking-[0.15em] line-through">
        {from}
      </p>
      <p className="text-sm font-black text-[color:var(--good)]">{to}</p>
      <p className="text-[9px] font-mono text-[color:var(--body)] uppercase tracking-[0.12em]">{label}</p>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  return (
    <div>
      <label className="block text-[9px] font-mono text-[color:var(--body)] uppercase tracking-[0.2em] mb-2">
        {label}
      </label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className="w-full bg-[var(--page)] border border-[var(--hairline)] rounded-lg px-3 py-3 text-sm text-[color:var(--ink)] placeholder-[color:var(--faint)] focus:border-[var(--gold)] outline-none"
      />
    </div>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between items-baseline">
      <span className="text-[13px] text-[color:var(--body)]">{k}</span>
      <span className="text-xs font-mono font-bold text-[color:var(--ink)]">{v}</span>
    </div>
  );
}

function Panel({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <div className="bg-[var(--card)] border border-[var(--hairline)] rounded-2xl p-5">
      {title && (
        <p className="text-[9px] font-mono text-[color:var(--gold-ink)] uppercase tracking-[0.2em] mb-4">
          {title}
        </p>
      )}
      {children}
    </div>
  );
}
