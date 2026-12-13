"use client";

import React, { useState } from "react";
import { X, Loader2, ShieldCheck } from "lucide-react";
import { KPC_PEG_USD } from "../lib/kpcPeg";

interface BuyKpcModalProps {
  accessToken: string;
  onClose: () => void;
}

export default function BuyKpcModal({ accessToken, onClose }: BuyKpcModalProps) {
  const [amountUsd, setAmountUsd] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleBuy = async () => {
    const amount = Number(amountUsd);
    if (!amount || amount <= 0) {
      setError("Enter a valid amount");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/payments/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessToken, amountUsd: amount }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "We could not start that payment. Nothing has been charged.");
      }

      window.location.href = data.authorizationUrl;
    } catch (err: any) {
      setError(err.message);
      setIsLoading(false);
    }
  };

  const kpcReceived = Number(amountUsd) > 0 ? Number(amountUsd) / KPC_PEG_USD : 0;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[var(--page)]/80 backdrop-blur-sm">
      <div className="w-full max-w-sm bg-[var(--card)] border border-[var(--hairline)] rounded-[2rem] p-8 shadow-2xl relative">
        <button onClick={onClose} className="absolute top-6 right-6 text-[color:var(--body)] hover:text-[color:var(--ink)]">
          <X size={20} />
        </button>

        <h2 className="font-display text-2xl font-light tracking-tight text-[color:var(--ink)] mb-2">Buy KPC</h2>
        <p className="text-[10px] font-mono text-[color:var(--body)] uppercase tracking-widest mb-6">
          1 KPC = ${KPC_PEG_USD.toFixed(2)} USD, always
        </p>

        <label className="text-[10px] font-mono text-[color:var(--body)] uppercase tracking-widest block mb-2">
          Amount (USD)
        </label>
        <input
          type="number"
          value={amountUsd}
          onChange={(e) => setAmountUsd(e.target.value)}
          placeholder="0.00"
          className="w-full bg-[var(--page)] border border-[var(--line)] rounded-xl px-4 py-4 text-xl font-black font-mono text-[color:var(--ink)] outline-none focus:border-[var(--gold)] transition-colors mb-2"
        />

        <p className="text-[10px] font-mono text-[color:var(--good)] uppercase tracking-widest mb-6">
          You'll receive {kpcReceived.toLocaleString(undefined, { maximumFractionDigits: 2 })} KPC
        </p>

        {error && (
          <div className="text-[10px] font-mono text-[color:var(--bad)] uppercase tracking-widest mb-4">
            {error}
          </div>
        )}

        <button
          onClick={handleBuy}
          disabled={isLoading}
          className="w-full py-4 bg-[var(--gold)] disabled:bg-[var(--sunken)] text-[color:var(--ink)] font-black font-mono text-[11px] uppercase tracking-[0.2em] rounded-xl hover:bg-[var(--warn)] transition-all flex items-center justify-center gap-2"
        >
          {isLoading ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
          {isLoading ? "Redirecting to secure checkout..." : "Continue to Payment"}
        </button>

        <p className="text-[9px] font-mono text-[color:var(--muted)] uppercase tracking-widest text-center mt-4">
          Secured by Paystack
        </p>
      </div>
    </div>
  );
}