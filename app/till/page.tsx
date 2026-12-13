"use client";

// The till.
//
// A merchant types an amount, holds the phone up, and the customer pays. It
// is deliberately its own route rather than a tab on /merchant: this screen
// gets turned around and shown to a stranger, so nothing else belongs on it.
//
// The sale is an ordinary payment link with one use and minutes to live, so
// it settles through pay_link exactly as a link sent by message does —
// same fee, same ledger legs, same sales list, same refund button. See
// 102_pos_terminal.sql.
//
// Today the customer completes it by scanning. The day an acquirer signs,
// tap goes inside this same screen and nothing here changes but the hint
// under the code.

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "react-qr-code";
import {
  ArrowLeft, Delete, X, Check, Loader2, Plus, Store,
} from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import toast, { Toaster } from "react-hot-toast";

type Terminal = { id: string; label: string; kind: string };

type Sale = {
  sale_id: string;
  reference: string;
  pay_url: string;
  amount: number | null;
  open_amount: boolean;
  currency: string;
  terminal: string | null;
  expires_at: string;
};

type Status = {
  reference: string;
  status: "waiting" | "paid" | "expired" | "cancelled";
  amount?: number | null;
  fee?: number;
  net?: number;
  paid_by?: string;
  paid_at?: string;
  note?: string | null;
  expires_at?: string;
};

const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0));

const money = (v: unknown) =>
  num(v).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function Till() {
  const [userId, setUserId] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [isMerchant, setIsMerchant] = useState(false);

  const [terminals, setTerminals] = useState<Terminal[]>([]);
  const [terminalId, setTerminalId] = useState<string | null>(null);

  const [typed, setTyped] = useState("");
  const [title, setTitle] = useState("");
  const [sale, setSale] = useState<Sale | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [addingTill, setAddingTill] = useState(false);

  // Kept in a ref so the polling effect does not restart every time the
  // status object is replaced, which would reset the interval on each tick.
  const reference = sale?.reference ?? null;

  const load = useCallback(async (uid: string) => {
    const [m, t] = await Promise.all([
      supabase.from("merchants").select("user_id").eq("user_id", uid).maybeSingle(),
      supabase.from("terminals").select("id,label,kind").eq("is_active", true),
    ]);
    setIsMerchant(Boolean(m.data));
    setTerminals((t.data as Terminal[]) ?? []);
    setChecking(false);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const uid = data.session?.user.id ?? null;
      setUserId(uid);
      if (uid) void load(uid);
      else setChecking(false);
    });
  }, [load]);

  // While a sale is waiting, ask the database how it is going. Two seconds
  // is slow enough not to hammer it and fast enough that the merchant sees
  // "paid" at about the moment the customer does.
  useEffect(() => {
    if (!reference) return;
    if (status && status.status !== "waiting") return;

    let alive = true;
    const tick = async () => {
      const { data, error } = await supabase.rpc("pos_sale_status", {
        p_reference: reference,
      });
      if (!alive || error) return;
      setStatus(data as Status);
    };
    void tick();
    const id = setInterval(tick, 2000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [reference, status]);

  const amount = Number(typed) || 0;

  const press = (k: string) => {
    setTyped((cur) => {
      if (k === "del") return cur.slice(0, -1);
      if (k === ".") return cur.includes(".") || cur === "" ? cur : cur + ".";
      // Two decimal places is what money has. Letting a third be typed and
      // rounding it later shows the customer one number and charges another.
      const dot = cur.indexOf(".");
      if (dot >= 0 && cur.length - dot > 2) return cur;
      if (cur === "0") return k;
      return cur + k;
    });
  };

  const charge = async (open: boolean) => {
    setBusy(true);
    const { data, error } = await supabase.rpc("start_pos_sale", {
      p_amount: open ? null : amount,
      p_title: title.trim() || null,
      p_terminal: terminalId,
      p_minutes: 15,
    });
    setBusy(false);
    if (error) {
      toast.error(error.message.replace(/^.*?:\s*/, ""));
      return;
    }
    setSale(data as Sale);
    setStatus(null);
  };

  const cancel = async () => {
    if (!sale) return;
    setBusy(true);
    const { error } = await supabase.rpc("cancel_pos_sale", {
      p_reference: sale.reference,
    });
    setBusy(false);
    if (error) {
      toast.error(error.message.replace(/^.*?:\s*/, ""));
      return;
    }
    reset();
  };

  const reset = () => {
    setSale(null);
    setStatus(null);
    setTyped("");
    setTitle("");
  };

  const addTill = async (label: string) => {
    const { error } = await supabase.rpc("add_terminal", {
      p_label: label,
      p_kind: "phone",
    });
    if (error) {
      toast.error(error.message.replace(/^.*?:\s*/, ""));
      return;
    }
    setAddingTill(false);
    if (userId) await load(userId);
    toast.success("Till added");
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--page)] text-[color:var(--ink)] font-sans selection:bg-[var(--gold-ink)]/30 relative overflow-hidden">
      <Toaster position="top-center" reverseOrder={false} />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[900px] bg-gradient-to-br from-[var(--gold)]/5 to-transparent rounded-full blur-[120px] pointer-events-none" />

      <div className="relative z-10 max-w-md mx-auto px-5 py-8 min-h-[100dvh] flex flex-col">
        <div className="flex justify-between items-center mb-6">
          <Link
            href="/merchant"
            className="text-[color:var(--body)] hover:text-[color:var(--gold-ink)] transition-colors p-2 bg-[var(--raise)] rounded-lg border border-[var(--line)]"
          >
            <ArrowLeft size={20} />
          </Link>
          <span className="text-[9px] font-mono text-[color:var(--body)] uppercase tracking-[0.2em]">
            Till
          </span>
          <span className="w-9" />
        </div>

        {checking ? (
          <p className="text-[13px] text-[color:var(--muted)] py-10 text-center">Loading...</p>
        ) : !userId ? (
          <Panel>
            <p className="text-[13px] text-[color:var(--body)] leading-relaxed text-center">
              Please{" "}
              <Link href="/auth" className="text-[color:var(--gold-ink)] underline">
                sign in
              </Link>{" "}
              to take payments.
            </p>
          </Panel>
        ) : !isMerchant ? (
          <Panel>
            <Store size={22} className="text-[color:var(--gold-ink)] mx-auto mb-3" />
            <p className="text-[13px] text-[color:var(--body)] leading-relaxed text-center">
              A sale needs a business name on it, so the customer knows who
              they are paying.{" "}
              <Link href="/merchant" className="text-[color:var(--gold-ink)] underline">
                Set that up
              </Link>{" "}
              and come back.
            </p>
          </Panel>
        ) : sale ? (
          <Waiting
            sale={sale}
            status={status}
            busy={busy}
            onCancel={cancel}
            onNew={reset}
          />
        ) : (
          <Keypad
            typed={typed}
            amount={amount}
            title={title}
            setTitle={setTitle}
            terminals={terminals}
            terminalId={terminalId}
            setTerminalId={setTerminalId}
            addingTill={addingTill}
            setAddingTill={setAddingTill}
            onAddTill={addTill}
            busy={busy}
            onPress={press}
            onCharge={charge}
          />
        )}
      </div>
    </div>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-[var(--card)]/80 backdrop-blur-xl border border-[var(--hairline)] rounded-2xl p-7">
      {children}
    </div>
  );
}

function Keypad({
  typed, amount, title, setTitle,
  terminals, terminalId, setTerminalId,
  addingTill, setAddingTill, onAddTill,
  busy, onPress, onCharge,
}: {
  typed: string;
  amount: number;
  title: string;
  setTitle: (v: string) => void;
  terminals: Terminal[];
  terminalId: string | null;
  setTerminalId: (v: string | null) => void;
  addingTill: boolean;
  setAddingTill: (v: boolean) => void;
  onAddTill: (label: string) => void;
  busy: boolean;
  onPress: (k: string) => void;
  onCharge: (open: boolean) => void;
}) {
  const [newTill, setNewTill] = useState("");

  return (
    <div className="flex-1 flex flex-col">
      <div className="text-center py-8">
        <span className="block text-[9px] font-mono text-[color:var(--body)] uppercase tracking-[0.2em] mb-3">
          Amount
        </span>
        <div className="flex items-baseline justify-center gap-2">
          <span
            className={`font-display text-6xl font-light tracking-tight tabular-nums ${
              amount > 0 ? "text-[color:var(--ink)]" : "text-[color:var(--muted)]"
            }`}
          >
            {typed === "" ? "0" : typed}
          </span>
          <span className="text-[13px] font-mono text-[color:var(--body)]">KPC</span>
        </div>
      </div>

      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="What is it for? (optional)"
        className="w-full bg-[var(--page)] border border-[var(--hairline)] rounded-lg px-3 py-2.5 text-[13px] text-[color:var(--ink)] text-center placeholder:text-[color:var(--muted)] focus:border-[var(--gold)] outline-none mb-4"
      />

      {terminals.length > 0 && (
        <div className="flex flex-wrap gap-2 justify-center mb-4">
          {terminals.map((t) => (
            <button
              key={t.id}
              onClick={() => setTerminalId(terminalId === t.id ? null : t.id)}
              className={`text-[11px] px-3 py-1.5 rounded-full border transition-colors ${
                terminalId === t.id
                  ? "border-[var(--gold)] text-[color:var(--gold-ink)] bg-[var(--gold)]/10"
                  : "border-[var(--line)] text-[color:var(--body)] hover:border-[var(--line)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {addingTill ? (
        <div className="flex gap-2 mb-4">
          <input
            value={newTill}
            onChange={(e) => setNewTill(e.target.value)}
            placeholder="Counter 1"
            className="flex-1 bg-[var(--page)] border border-[var(--hairline)] rounded-lg px-3 py-2 text-[13px] text-[color:var(--ink)] placeholder:text-[color:var(--muted)] focus:border-[var(--gold)] outline-none"
          />
          <button
            onClick={() => newTill.trim() && onAddTill(newTill.trim())}
            className="px-3 py-2 rounded-lg bg-[var(--gold)] text-[color:var(--ink)] text-[12px] font-bold"
          >
            Add
          </button>
          <button
            onClick={() => setAddingTill(false)}
            className="px-3 py-2 rounded-lg border border-[var(--line)] text-[color:var(--body)]"
          >
            <X size={14} />
          </button>
        </div>
      ) : (
        <button
          onClick={() => setAddingTill(true)}
          className="text-[11px] text-[color:var(--muted)] hover:text-[color:var(--gold-ink)] transition-colors mb-4 inline-flex items-center gap-1 self-center"
        >
          <Plus size={12} />
          {terminals.length === 0
            ? "Name this till, so receipts say where the sale happened"
            : "Add another till"}
        </button>
      )}

      <div className="grid grid-cols-3 gap-2 mb-4">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"].map((k) => (
          <button
            key={k}
            onClick={() => onPress(k)}
            className="h-16 rounded-xl bg-[var(--card)] border border-[var(--hairline)] text-xl font-light text-[color:var(--ink)] active:bg-[var(--raise)] transition-colors flex items-center justify-center"
          >
            {k === "del" ? <Delete size={20} className="text-[color:var(--body)]" /> : k}
          </button>
        ))}
      </div>

      <button
        disabled={busy || amount <= 0}
        onClick={() => onCharge(false)}
        className="w-full py-4 rounded-xl bg-[var(--gold)] text-[color:var(--ink)] font-bold text-[15px] disabled:opacity-30 disabled:cursor-not-allowed transition-opacity"
      >
        {busy ? "..." : `Charge ${amount > 0 ? money(amount) : ""} KPC`}
      </button>

      <button
        disabled={busy}
        onClick={() => onCharge(true)}
        className="w-full py-3 mt-2 text-[12px] text-[color:var(--body)] hover:text-[color:var(--gold-ink)] transition-colors disabled:opacity-30"
      >
        Or let the customer decide the amount
      </button>
    </div>
  );
}

function Waiting({
  sale, status, busy, onCancel, onNew,
}: {
  sale: Sale;
  status: Status | null;
  busy: boolean;
  onCancel: () => void;
  onNew: () => void;
}) {
  const state = status?.status ?? "waiting";

  if (state === "paid") {
    return (
      <div className="flex-1 flex flex-col justify-center">
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-full bg-[#2E7D32]/15 border border-[#2E7D32]/40 flex items-center justify-center mx-auto mb-5">
            <Check size={28} className="text-[#4CAF50]" />
          </div>
          <span className="block text-[9px] font-mono text-[color:var(--body)] uppercase tracking-[0.2em] mb-2">
            Paid
          </span>
          <span className="font-display text-5xl font-light tracking-tight tabular-nums">
            {money(status?.amount)}
          </span>
          <span className="text-[13px] font-mono text-[color:var(--body)] ml-2">KPC</span>
          <p className="text-[12px] text-[color:var(--muted)] mt-3">
            {status?.paid_by ?? "a customer"}
          </p>
        </div>

        <div className="bg-[var(--card)] border border-[var(--hairline)] rounded-xl p-4 space-y-2 mb-6">
          <Row label="Fee" value={`${money(status?.fee)} KPC`} />
          <Row label="You keep" value={`${money(status?.net)} KPC`} gold />
          {sale.terminal && <Row label="Till" value={sale.terminal} />}
          <Row label="Reference" value={sale.reference} />
        </div>

        <button
          onClick={onNew}
          className="w-full py-4 rounded-xl bg-[var(--gold)] text-[color:var(--ink)] font-bold text-[15px]"
        >
          New sale
        </button>
      </div>
    );
  }

  if (state === "expired" || state === "cancelled") {
    return (
      <div className="flex-1 flex flex-col justify-center">
        <Panel>
          <p className="text-[13px] text-[color:var(--body)] leading-relaxed text-center">
            {state === "expired"
              ? "That sale timed out, so nobody can pay it now. Start another one."
              : "That sale was cancelled."}
          </p>
        </Panel>
        <button
          onClick={onNew}
          className="w-full py-4 mt-4 rounded-xl bg-[var(--gold)] text-[color:var(--ink)] font-bold text-[15px]"
        >
          New sale
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col justify-center">
      <div className="text-center mb-6">
        <span className="block text-[9px] font-mono text-[color:var(--body)] uppercase tracking-[0.2em] mb-2">
          {sale.open_amount ? "They choose the amount" : "Show this to your customer"}
        </span>
        {!sale.open_amount && (
          <>
            <span className="font-display text-5xl font-light tracking-tight tabular-nums">
              {money(sale.amount)}
            </span>
            <span className="text-[13px] font-mono text-[color:var(--body)] ml-2">KPC</span>
          </>
        )}
      </div>

      {/* White plate behind the code on purpose: a dark QR on a dark panel
          is a QR most cameras will not read. */}
      <div className="bg-white p-5 rounded-2xl mx-auto mb-5">
        <QRCode value={sale.pay_url} size={208} />
      </div>

      <p className="text-[12px] text-[color:var(--body)] text-center mb-1 inline-flex items-center justify-center gap-2">
        <Loader2 size={13} className="animate-spin text-[color:var(--gold-ink)]" />
        Waiting for payment
      </p>
      <p className="text-[11px] text-[color:var(--muted)] text-center mb-6 font-mono">
        {sale.reference}
      </p>

      <button
        disabled={busy}
        onClick={onCancel}
        className="w-full py-3 rounded-xl border border-[var(--line)] text-[color:var(--body)] text-[13px] hover:border-[var(--line)] transition-colors disabled:opacity-30"
      >
        Cancel this sale
      </button>
    </div>
  );
}

function Row({
  label, value, gold,
}: {
  label: string;
  value: string;
  gold?: boolean;
}) {
  return (
    <div className="flex justify-between items-baseline">
      <span className="text-[11px] text-[color:var(--body)]">{label}</span>
      <span
        className={`text-[13px] tabular-nums ${
          gold ? "text-[color:var(--gold-ink)] font-bold" : "text-[color:var(--ink)]"
        }`}
      >
        {value}
      </span>
    </div>
  );
}
