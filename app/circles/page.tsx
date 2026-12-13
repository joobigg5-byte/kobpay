"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, Users, Plus, LogIn, Play, Copy, Check,
  Clock, Trophy, AlertTriangle, Wallet,
} from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import AppMenu from "../components/AppMenu";
import { useKpcBalance } from "../lib/useKpcBalance";
import { formatKpcAsUsd } from "../lib/kpcPeg";
import toast, { Toaster } from "react-hot-toast";

// Every function here is granted to `authenticated` by 012 and checks
// membership and auth.uid() in SQL, so calling them straight from the browser
// is safe. run_circle_payouts is service-role only and runs nightly on cron —
// there is deliberately no way to trigger a payout from this page.
type Circle = {
  id: string;
  reference: string;
  name: string;
  amount_per_round: number;
  currency: string;
  cadence: string;
  size: number;
  status: string;
  current_round: number;
  started_at: string | null;
  i_created_it: boolean;
  my_position: number | null;
  i_received_in_round: number | null;
  times_i_was_passed_over: number;
  members: number;
  rounds_i_owe: number;
  next_due: string | null;
  pot_when_full: number;
  in_the_pot: number;
};

const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0));

const CADENCE_WORD: Record<string, string> = {
  daily: "every day",
  weekly: "every week",
  monthly: "every month",
};

export default function CirclesPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [circles, setCircles] = useState<Circle[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const { balance } = useKpcBalance(userId);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("my_circles")
      .select("*")
      .order("started_at", { ascending: false, nullsFirst: true });
    if (error) toast.error(error.message);
    setCircles((data as Circle[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUserId(data.session?.user.id ?? null);
      setCheckingSession(false);
      if (data.session?.user.id) load();
      else setLoading(false);
    });
  }, [load]);

  // One place for every RPC, so the busy state, the error surface and the
  // reload after a change all behave the same way everywhere.
  const call = async (
    fn: string,
    args: Record<string, unknown>,
    ok: string,
    key: string,
  ) => {
    setBusy(key);
    const { error } = await supabase.rpc(fn, args);
    setBusy(null);
    if (error) {
      // These come from RAISE EXCEPTION in SQL and are written for people:
      // "you are already in this circle", "that circle is full".
      toast.error(error.message.replace(/^.*?:\s*/, ""));
      return false;
    }
    toast.success(ok);
    await load();
    return true;
  };

  const active = circles.filter((c) => c.status === "active");
  const owed = active.reduce((s, c) => s + num(c.rounds_i_owe) * num(c.amount_per_round), 0);
  const inPots = active.reduce((s, c) => s + num(c.in_the_pot), 0);

  return (
    <div className="min-h-[100dvh] bg-[var(--page)] text-[color:var(--ink)] font-sans selection:bg-[var(--gold-ink)]/30 relative overflow-hidden">
      <Toaster position="top-center" reverseOrder={false} />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[900px] bg-gradient-to-br from-[var(--gold)]/5 to-transparent rounded-full blur-[120px] pointer-events-none" />

      <div className="relative z-10 max-w-3xl mx-auto px-5 py-8 sm:px-8">
        <div className="flex justify-between items-start mb-8">
          <Link
            href="/wallet"
            className="text-[color:var(--body)] hover:text-[color:var(--gold-ink)] transition-colors p-2 bg-[var(--raise)] rounded-lg border border-[var(--line)]"
          >
            <ArrowLeft size={20} />
          </Link>
          <AppMenu />
        </div>

        <h1 className="font-display text-4xl font-light tracking-tight mb-1">Circles</h1>
        <p className="text-[13px] text-[color:var(--body)] mb-8">
          A savings group where nobody has to hold the cash
        </p>

        {checkingSession ? (
          <p className="text-[13px] text-[color:var(--muted)] py-10 text-center">
            Loading...
          </p>
        ) : !userId ? (
          <div className="bg-[var(--card)] border border-[var(--hairline)] p-6 rounded-xl">
            <p className="text-xs font-mono text-[color:var(--body)] leading-relaxed uppercase">
              Please{" "}
              <Link href="/auth" className="underline">
                sign in
              </Link>{" "}
              to join a circle.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3 mb-6">
              <Stat label="Spendable" value={num(balance)} />
              <Stat label="In the pots" value={inPots} />
              <Stat label="You owe" value={owed} warn={owed > 0} />
            </div>

            <div className="grid grid-cols-2 gap-3 mb-6">
              <button
                onClick={() => {
                  setShowCreate((v) => !v);
                  setShowJoin(false);
                }}
                className="flex items-center justify-center gap-2 bg-[var(--gold)] hover:bg-[var(--gold-ink)] text-[color:var(--ink)] font-black uppercase tracking-widest text-xs py-4 rounded-xl transition-colors"
              >
                <Plus size={14} /> Start one
              </button>
              <button
                onClick={() => {
                  setShowJoin((v) => !v);
                  setShowCreate(false);
                }}
                className="flex items-center justify-center gap-2 bg-[var(--raise)] hover:bg-[var(--sunken)] border border-[var(--line)] text-[color:var(--ink)] font-black uppercase tracking-widest text-xs py-4 rounded-xl transition-colors"
              >
                <LogIn size={14} /> Join with a code
              </button>
            </div>

            {showCreate && (
              <CreateForm
                busy={busy === "create"}
                onCancel={() => setShowCreate(false)}
                onCreate={async (name, amount, cadence, size) => {
                  const okay = await call(
                    "create_circle",
                    { p_name: name, p_amount: amount, p_cadence: cadence, p_size: size },
                    "Circle created — share the code",
                    "create",
                  );
                  if (okay) setShowCreate(false);
                }}
              />
            )}

            {showJoin && (
              <JoinForm
                busy={busy === "join"}
                onCancel={() => setShowJoin(false)}
                onJoin={async (ref) => {
                  const okay = await call(
                    "join_circle",
                    { p_reference: ref },
                    "You're in",
                    "join",
                  );
                  if (okay) setShowJoin(false);
                }}
              />
            )}

            {loading ? (
              <p className="text-[13px] text-[color:var(--muted)] py-10 text-center">
                Loading...
              </p>
            ) : circles.length === 0 ? (
              <div className="bg-[var(--card)]/80 border border-[var(--hairline)] rounded-2xl p-8 text-center">
                <Users size={28} className="text-[color:var(--muted)] mx-auto mb-3" />
                <p className="text-xs font-mono text-[color:var(--body)] uppercase tracking-widest mb-2">
                  No circles yet
                </p>
                <p className="text-[10px] font-mono text-[color:var(--muted)] leading-relaxed">
                  Everyone pays in each round. Each round, one person takes the
                  whole pot. The order is drawn at random when it starts.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {circles.map((c) => (
                  <CircleCard
                    key={c.id}
                    c={c}
                    busy={busy}
                    onStart={() =>
                      call("start_circle", { p_circle: c.id }, "Started — order drawn", c.id + ":start")
                    }
                    onContribute={() =>
                      call("contribute_to_circle", { p_circle: c.id }, "Paid in", c.id + ":pay")
                    }
                    onLeave={() =>
                      call("leave_circle", { p_circle: c.id }, "You left", c.id + ":leave")
                    }
                  />
                ))}
              </div>
            )}

            <p className="text-[12px] text-[color:var(--muted)] text-center mt-10 leading-relaxed">
              1 KPC = $1.00 · nobody holds the pot but the circle
              <br />
              {formatKpcAsUsd(inPots)} across your circles
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <div className="bg-[var(--page)] border border-[var(--hairline)] p-4 rounded-xl">
      <span className="block text-[9px] font-mono text-[color:var(--body)] uppercase tracking-[0.2em] mb-1">
        {label}
      </span>
      <span className={`text-lg font-black ${warn ? "text-[color:var(--bad)]" : "text-[color:var(--gold-ink)]"}`}>
        {value.toLocaleString(undefined, { maximumFractionDigits: 2 })}
        <span className="text-[9px] text-[color:var(--body)] ml-1">KPC</span>
      </span>
    </div>
  );
}

function CreateForm({
  busy,
  onCreate,
  onCancel,
}: {
  busy: boolean;
  onCreate: (name: string, amount: number, cadence: string, size: number) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [cadence, setCadence] = useState("monthly");
  const [size, setSize] = useState("5");

  const n = Number(amount) || 0;
  const s = Number(size) || 0;

  return (
    <div className="bg-[var(--card)]/80 backdrop-blur-xl border border-[var(--hairline)] rounded-2xl p-5 mb-6 space-y-4">
      <Field label="What is it for">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Market women"
          className="w-full bg-[var(--page)] border border-[var(--hairline)] rounded-lg px-3 py-2.5 text-sm text-[color:var(--ink)] placeholder-[color:var(--faint)] focus:border-[var(--gold)] outline-none"
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Each person pays">
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            placeholder="50"
            className="w-full bg-[var(--page)] border border-[var(--hairline)] rounded-lg px-3 py-2.5 text-sm text-[color:var(--ink)] placeholder-[color:var(--faint)] focus:border-[var(--gold)] outline-none"
          />
        </Field>
        <Field label="How often">
          <select
            value={cadence}
            onChange={(e) => setCadence(e.target.value)}
            className="w-full bg-[var(--page)] border border-[var(--hairline)] rounded-lg px-3 py-2.5 text-sm text-[color:var(--ink)] focus:border-[var(--gold)] outline-none"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </Field>
      </div>

      <Field label="How many people">
        <input
          value={size}
          onChange={(e) => setSize(e.target.value)}
          inputMode="numeric"
          placeholder="5"
          className="w-full bg-[var(--page)] border border-[var(--hairline)] rounded-lg px-3 py-2.5 text-sm text-[color:var(--ink)] placeholder-[color:var(--faint)] focus:border-[var(--gold)] outline-none"
        />
      </Field>

      {n > 0 && s > 1 && (
        <div className="bg-[var(--gold)]/10 border border-[var(--gold)]/30 rounded-lg p-3">
          <p className="text-[13px] text-[color:var(--gold-ink)] leading-relaxed">
            {s} people × {n.toLocaleString()} KPC = {(n * s).toLocaleString()} KPC
            in each pot.
            <br />
            You pay {n.toLocaleString()} {CADENCE_WORD[cadence]} for {s} rounds,
            and take the whole pot once.
          </p>
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={onCancel}
          className="flex-1 bg-[var(--raise)] hover:bg-[var(--sunken)] text-[color:var(--body)] font-black uppercase tracking-widest text-xs py-3.5 rounded-xl transition-colors"
        >
          Cancel
        </button>
        <button
          disabled={busy || !name || n <= 0 || s < 3}
          onClick={() => onCreate(name.trim(), n, cadence, s)}
          className="flex-[2] bg-[var(--gold)] hover:bg-[var(--gold-ink)] disabled:opacity-40 text-[color:var(--ink)] font-black uppercase tracking-widest text-xs py-3.5 rounded-xl transition-colors"
        >
          {busy ? "Creating..." : "Create"}
        </button>
      </div>
    </div>
  );
}

function JoinForm({
  busy,
  onJoin,
  onCancel,
}: {
  busy: boolean;
  onJoin: (ref: string) => void;
  onCancel: () => void;
}) {
  const [ref, setRef] = useState("");
  return (
    <div className="bg-[var(--card)]/80 backdrop-blur-xl border border-[var(--hairline)] rounded-2xl p-5 mb-6 space-y-4">
      <Field label="Circle code">
        <input
          value={ref}
          onChange={(e) => setRef(e.target.value.toUpperCase())}
          placeholder="CIR-XXXXXXXXXX"
          className="w-full bg-[var(--page)] border border-[var(--hairline)] rounded-lg px-3 py-2.5 text-sm font-mono text-[color:var(--ink)] placeholder-[color:var(--faint)] focus:border-[var(--gold)] outline-none"
        />
      </Field>
      <div className="flex gap-2">
        <button
          onClick={onCancel}
          className="flex-1 bg-[var(--raise)] hover:bg-[var(--sunken)] text-[color:var(--body)] font-black uppercase tracking-widest text-xs py-3.5 rounded-xl transition-colors"
        >
          Cancel
        </button>
        <button
          disabled={busy || ref.trim().length < 4}
          onClick={() => onJoin(ref.trim())}
          className="flex-[2] bg-[var(--gold)] hover:bg-[var(--gold-ink)] disabled:opacity-40 text-[color:var(--ink)] font-black uppercase tracking-widest text-xs py-3.5 rounded-xl transition-colors"
        >
          {busy ? "Joining..." : "Join"}
        </button>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <span className="block text-[9px] font-mono text-[color:var(--body)] uppercase tracking-[0.2em] mb-1.5">
        {label}
      </span>
      {children}
    </div>
  );
}

function CircleCard({
  c,
  busy,
  onStart,
  onContribute,
  onLeave,
}: {
  c: Circle;
  busy: string | null;
  onStart: () => void;
  onContribute: () => void;
  onLeave: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const forming = c.status === "forming";
  const done = c.status === "completed";
  const owes = num(c.rounds_i_owe);
  const received = c.i_received_in_round !== null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(c.reference);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Could not copy — the code is " + c.reference);
    }
  };

  return (
    <div
      className={`bg-[var(--card)]/80 backdrop-blur-xl border rounded-2xl p-5 ${
        owes > 0 ? "border-[var(--bad)]/40" : "border-[var(--hairline)]"
      }`}
    >
      <div className="flex justify-between items-start mb-4">
        <div>
          <h3 className="font-bold text-sm">{c.name}</h3>
          <p className="text-[9px] font-mono text-[color:var(--body)] uppercase tracking-[0.15em] mt-1">
            {num(c.amount_per_round).toLocaleString()} KPC {CADENCE_WORD[c.cadence]} ·{" "}
            {c.members} of {c.size}
          </p>
        </div>
        <span
          className={`text-[9px] font-mono uppercase tracking-[0.15em] px-2 py-1 rounded-full border ${
            done
              ? "text-[color:var(--body)] border-[var(--line)]"
              : forming
                ? "text-[color:var(--gold-ink)] border-[var(--gold)]/40"
                : "text-[color:var(--good)] border-[var(--good)]/40"
          }`}
        >
          {done ? "Finished" : forming ? "Forming" : `Round ${c.current_round}`}
        </span>
      </div>

      {/* While forming, the code is the whole point of the card — it is how
          people are invited. */}
      {forming && (
        <button
          onClick={copy}
          className="w-full flex items-center justify-between bg-[var(--page)] border border-[var(--hairline)] hover:border-[var(--gold)]/50 rounded-lg px-3 py-3 mb-4 transition-colors group"
        >
          <span className="font-mono text-sm tracking-[0.2em] text-[color:var(--gold-ink)]">
            {c.reference}
          </span>
          <span className="flex items-center gap-1.5 text-[9px] font-mono uppercase tracking-[0.15em] text-[color:var(--body)] group-hover:text-[color:var(--gold-ink)]">
            {copied ? <Check size={12} /> : <Copy size={12} />}
            {copied ? "Copied" : "Share"}
          </span>
        </button>
      )}

      {!forming && (
        <div className="grid grid-cols-3 gap-2 mb-4">
          <Mini label="Your turn" value={c.my_position ? `#${c.my_position}` : "—"} />
          <Mini
            label="In the pot"
            value={num(c.in_the_pot).toLocaleString(undefined, { maximumFractionDigits: 0 })}
          />
          <Mini
            label={received ? "You got it" : "Still waiting"}
            value={received ? `Round ${c.i_received_in_round}` : "—"}
            good={received}
          />
        </div>
      )}

      {num(c.times_i_was_passed_over) > 0 && !received && (
        <div className="flex gap-2 bg-[var(--bad)]/10 border border-[var(--bad)]/30 rounded-lg p-3 mb-4">
          <AlertTriangle size={14} className="text-[color:var(--bad)] shrink-0 mt-0.5" />
          <p className="text-[10px] font-mono text-[color:var(--bad)] leading-relaxed uppercase">
            You were passed over {c.times_i_was_passed_over}{" "}
            {num(c.times_i_was_passed_over) === 1 ? "time" : "times"} for being
            behind. Catch up and you get the next pot you are due.
          </p>
        </div>
      )}

      {owes > 0 && (
        <div className="flex gap-2 bg-[var(--gold)]/10 border border-[var(--gold)]/30 rounded-lg p-3 mb-4">
          <Clock size={14} className="text-[color:var(--gold-ink)] shrink-0 mt-0.5" />
          <p className="text-[13px] text-[color:var(--gold-ink)] leading-relaxed">
            You owe {owes} {owes === 1 ? "round" : "rounds"} —{" "}
            {(owes * num(c.amount_per_round)).toLocaleString()} KPC.
            {c.next_due ? ` Due ${new Date(c.next_due).toLocaleDateString()}.` : ""}
            <br />
            Falling behind means being passed over when your turn comes.
          </p>
        </div>
      )}

      {done && (
        <div className="flex gap-2 bg-[var(--good)]/10 border border-[var(--good)]/30 rounded-lg p-3 mb-4">
          <Trophy size={14} className="text-[color:var(--good)] shrink-0 mt-0.5" />
          <p className="text-[13px] text-[color:var(--good)] leading-relaxed">
            Finished — everybody had their turn.
          </p>
        </div>
      )}

      <div className="flex gap-2">
        {forming && c.i_created_it && (
          <button
            disabled={busy === c.id + ":start" || c.members < 3}
            onClick={onStart}
            className="flex-[2] flex items-center justify-center gap-2 bg-[var(--gold)] hover:bg-[var(--gold-ink)] disabled:opacity-40 text-[color:var(--ink)] font-black uppercase tracking-widest text-[10px] py-3 rounded-xl transition-colors"
          >
            <Play size={12} />
            {c.members < 3 ? `Need ${3 - c.members} more` : "Start it"}
          </button>
        )}
        {forming && (
          <button
            disabled={busy === c.id + ":leave"}
            onClick={onLeave}
            className="flex-1 bg-[var(--raise)] hover:bg-[var(--bad)]/20 text-[color:var(--body)] hover:text-[color:var(--bad)] font-black uppercase tracking-widest text-[10px] py-3 rounded-xl transition-colors"
          >
            Leave
          </button>
        )}
        {!forming && !done && (
          <button
            disabled={busy === c.id + ":pay" || owes === 0}
            onClick={onContribute}
            className="flex-1 flex items-center justify-center gap-2 bg-[var(--good)] hover:bg-[var(--good)] disabled:opacity-40 text-[color:var(--ink)] font-black uppercase tracking-widest text-[10px] py-3 rounded-xl transition-colors"
          >
            <Wallet size={12} />
            {owes === 0
              ? "Paid up"
              : `Pay ${num(c.amount_per_round).toLocaleString()} KPC`}
          </button>
        )}
      </div>
    </div>
  );
}

function Mini({ label, value, good }: { label: string; value: string; good?: boolean }) {
  return (
    <div className="bg-[var(--page)] border border-[var(--hairline)] rounded-lg p-2.5">
      <span className="block text-[8px] font-mono text-[color:var(--body)] uppercase tracking-[0.15em] mb-0.5">
        {label}
      </span>
      <span className={`text-xs font-black ${good ? "text-[color:var(--good)]" : "text-[color:var(--ink)]"}`}>
        {value}
      </span>
    </div>
  );
}
