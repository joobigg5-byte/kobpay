"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "../lib/supabaseClient";
import { browserRegion } from "../lib/region";
import { useT } from "../lib/i18n";
import { Phone, ShieldCheck, Loader2 } from "lucide-react";

type DialCode = {
  dial_code: string;
  country: string;
  country_name: string;
  currency: string;
};

// Supabase stores auth.users.phone WITHOUT the plus, and currency_for_phone
// matches on digits. So the only thing that matters is that the country code
// is actually there — which a free-text box never guaranteed. Somebody in
// Accra typing 0244123456 used to get a failed OTP and, if it did land, a
// phone number no dial code could ever resolve.
function toE164(dial: string, national: string): string {
  const cc = dial.replace(/\D/g, "");
  // Trunk prefix: 0244123456 is the same line as +233244123456. Dropping the
  // leading zeros is the whole conversion for almost every country.
  const rest = national.replace(/\D/g, "").replace(/^0+/, "");
  return `+${cc}${rest}`;
}

function AuthForm() {
  const searchParams = useSearchParams();
  const redirectUri = searchParams.get("redirect_uri");

  const { t } = useT();
  const [dialCodes, setDialCodes] = useState<DialCode[]>([]);
  const [chargeable, setChargeable] = useState<string[] | null>(null);
  // Empty, not Ghana.
  //
  // A hardcoded +233 meant every customer on earth opened the sign-up page
  // with a Ghanaian dial code already chosen, and a New Yorker reads that
  // as an app that is not for them. The browser's own region fills it in
  // below when we recognise the country; otherwise it stays empty and they
  // choose.
  const [dial, setDial] = useState("");
  const [national, setNational] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const phone = useMemo(() => toE164(dial, national), [dial, national]);
  const selected = useMemo(
    () => dialCodes.find((d) => d.dial_code === dial) ?? null,
    [dialCodes, dial],
  );

  useEffect(() => {
    // dial_codes is readable signed-out by design — this runs before anyone
    // has an account.
    supabase
      .from("dial_codes")
      .select("dial_code, country, country_name, currency")
      .order("country_name")
      .then(({ data }) => {
        if (!data) return;
        const codes = data as DialCode[];
        setDialCodes(codes);
        setDial((current) => {
          if (current) return current;
          const region = browserRegion();
          return codes.find((c) => c.country === region)?.dial_code ?? "";
        });
      });

    supabase.rpc("chargeable_currencies").then(({ data }) => {
      if (Array.isArray(data)) {
        setChargeable(data.map((r: { code: string }) => r.code));
      }
    });
  }, []);

  const handleSendCode = async () => {
    const digits = national.replace(/\D/g, "").replace(/^0+/, "");
    if (digits.length < 6) {
      setError(t("auth.tooShort", "That number looks too short"));
      return;
    }
    setIsLoading(true);
    setError(null);

    const { error } = await supabase.auth.signInWithOtp({ phone });

    if (error) {
      setError(error.message);
    } else {
      setStep("otp");
    }
    setIsLoading(false);
  };

  const handleVerifyCode = async () => {
    if (!otp) return;
    setIsLoading(true);
    setError(null);

    const { data, error } = await supabase.auth.verifyOtp({
      phone,
      token: otp,
      type: "sms",
    });

    if (error) {
      setError(error.message);
      setIsLoading(false);
      return;
    }

    const session = data.session;
    if (!session) {
      setError("No session returned after verification");
      setIsLoading(false);
      return;
    }

    if (redirectUri) {
      // Validation now happens server-side, against the apps table —
      // not a hardcoded list checked before the user even signs in.
      const signRes = await fetch("/api/auth/sign-sso-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessToken: session.access_token, redirectUri }),
      });

      const signData = await signRes.json();

      if (!signRes.ok) {
        setError(signData.error || t("auth.couldNotFinish", "We could not finish signing you in. Please try again."));
        setIsLoading(false);
        return;
      }

      const handoffUrl = `${redirectUri}#kobpay_token=${signData.ssoToken}`;
      window.location.href = handoffUrl;
    } else {
      window.location.href = "/wallet";
    }
  };

  // Only say something once we actually know, so nobody is told their money
  // is unsupported because a request was still in flight.
  const topUpNote =
    selected && chargeable
      ? chargeable.includes(selected.currency)
        ? `You can top up in ${selected.currency}`
        : `${selected.currency} top-ups aren't live yet — you can still hold, send and receive KPC`
      : null;

  return (
    <div className="min-h-[100dvh] bg-[var(--page)] text-[color:var(--ink)] flex items-center justify-center p-4 lg:p-6">
      <div className="w-full max-w-sm bg-[var(--card)] border border-[var(--hairline)] rounded-[2rem] p-8 shadow-2xl">
        <div className="flex items-center gap-2 mb-8 text-[10px] font-mono uppercase tracking-widest text-[color:var(--body)]">
          <ShieldCheck size={14} className="text-[color:var(--gold-ink)]" />
          {redirectUri
            ? `Signing in to continue to ${new URL(redirectUri).hostname}`
            : t("auth.title", "Sign in to KobPay")}
        </div>

        {step === "phone" ? (
          <>
            <label className="text-[10px] font-mono text-[color:var(--body)] uppercase tracking-widest block mb-2">
              {t("auth.country", "Country")}
            </label>
            <select
              value={dial}
              onChange={(e) => setDial(e.target.value)}
              className="w-full mb-4 bg-[var(--page)] border border-[var(--line)] rounded-xl px-4 py-4 text-sm font-mono text-[color:var(--ink)] outline-none focus:border-[var(--gold)] appearance-none"
            >
              {dialCodes.length === 0 ? (
                <option value={dial}>Loading…</option>
              ) : (
                dialCodes.map((d) => (
                  <option key={d.dial_code} value={d.dial_code}>
                    {d.country_name} ({d.dial_code})
                  </option>
                ))
              )}
            </select>

            <label className="text-[10px] font-mono text-[color:var(--body)] uppercase tracking-widest block mb-2">
              {t("auth.phone", "Phone Number")}
            </label>
            <div className="relative mb-2">
              <Phone
                className="absolute left-4 top-1/2 -translate-y-1/2 text-[color:var(--muted)]"
                size={16}
              />
              <span className="absolute left-11 top-1/2 -translate-y-1/2 text-sm font-mono text-[color:var(--body)]">
                {dial}
              </span>
              <input
                type="tel"
                inputMode="tel"
                value={national}
                onChange={(e) => setNational(e.target.value)}
                placeholder="24 412 3456"
                style={{ paddingLeft: `${44 + dial.length * 9}px` }}
                className="w-full bg-[var(--page)] border border-[var(--line)] rounded-xl pr-4 py-4 text-sm font-mono text-[color:var(--ink)] outline-none focus:border-[var(--gold)]"
              />
            </div>

            {/* Show the number exactly as it will be stored, so a wrong
                country is obvious before an SMS goes to the wrong place. */}
            <p className="text-[9px] font-mono text-[color:var(--muted)] uppercase tracking-[0.15em] mb-4 min-h-[14px]">
              {national.replace(/\D/g, "") ? `Sending to ${phone}` : " "}
            </p>

            <button
              onClick={handleSendCode}
              disabled={isLoading}
              className="w-full py-4 bg-[var(--gold)] disabled:bg-[var(--sunken)] text-[color:var(--ink)] font-black font-mono text-[11px] uppercase tracking-[0.2em] rounded-xl flex items-center justify-center gap-2"
            >
              {isLoading && <Loader2 size={16} className="animate-spin" />}
              {t("auth.sendCode", "Send Code")}
            </button>

            {topUpNote && (
              <p className="text-[9px] font-mono text-[color:var(--muted)] uppercase tracking-[0.15em] text-center mt-4 leading-relaxed">
                {topUpNote}
              </p>
            )}
          </>
        ) : (
          <>
            <label className="text-[13px] text-[color:var(--body)] block mb-2">
              Enter the code sent to {phone}
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder="123456"
              className="w-full bg-[var(--page)] border border-[var(--line)] rounded-xl px-4 py-4 text-xl font-black font-mono text-[color:var(--ink)] outline-none focus:border-[var(--gold)] mb-4 tracking-widest text-center"
            />
            <button
              onClick={handleVerifyCode}
              disabled={isLoading}
              className="w-full py-4 bg-[var(--gold)] disabled:bg-[var(--sunken)] text-[color:var(--ink)] font-black font-mono text-[11px] uppercase tracking-[0.2em] rounded-xl flex items-center justify-center gap-2"
            >
              {isLoading && <Loader2 size={16} className="animate-spin" />}
              {t("auth.verify", "Verify & Continue")}
            </button>
            <button
              onClick={() => {
                setStep("phone");
                setOtp("");
                setError(null);
              }}
              className="w-full mt-3 text-[9px] font-mono uppercase tracking-[0.2em] text-[color:var(--muted)] hover:text-[color:var(--body)]"
            >
              {t("auth.wrongNumber", "Wrong number? Go back")}
            </button>
          </>
        )}

        {error && (
          <div className="text-[10px] font-mono text-[color:var(--bad)] uppercase tracking-widest mt-4">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-[var(--page)]" />}>
      <AuthForm />
    </Suspense>
  );
}
