import { NextResponse, after } from "next/server";
import { supabaseAdmin } from "@/app/lib/supabaseServer";
import { deliverQueuedWebhooks } from "@/app/lib/webhooks";

// The one address the apps POST to.
//
// Sixteen WittyHub apps are built and switched off waiting on this. Their
// client (engine/kobpay.js) is already written to this exact shape, so this
// matches it rather than the other way round:
//
//   POST  { "method": "...", "params": { ... } }
//   x-kobpay-key        the app's key
//   x-kobpay-timestamp  unix seconds
//   x-kobpay-signature  HMAC-SHA256 hex of timestamp + "." + body
//
//   success  { "ok": true,  "result": { ... } }
//   refusal  { "ok": false, "error": { "code": "...", "message": "..." } }
//
// 4xx means never retry. 5xx and 429 mean try again — the apps retry twice.
//
// WHERE THE SIGNATURE IS CHECKED, AND WHY NOT HERE
//
// Verifying an HMAC needs the secret itself; a hash cannot do it. Rather
// than ship sixteen live signing secrets into this process's memory on every
// request, verify_app_signature() does the work inside Postgres and returns
// an app id. The secret is never selected and never crosses the wire.
//
// THE RAW BODY MATTERS
//
// The signature covers the bytes the app sent. Parsing to JSON and
// re-serialising reorders keys and drops whitespace, so the text read here
// is what gets verified, and only then is it parsed.
//
// TOP-UPS, WHICH USED TO BE THE GAP HERE
//
// create_topup reads auth.uid(), so a server-to-server call had nothing to
// pass and the method was left out. 092 split the body into
// create_topup_for(user, ...) and added kobpay_app_create_topup, so it is
// served now — under the method name kobpay_create_topup, which is NOT the
// function of that name.

export const dynamic = "force-dynamic";

// Only what is deliberately exposed. A method missing from here cannot be
// reached, which is the point: the gateway must not become a way to call
// anything in the schema that happens to be named kobpay_*.
//
// Each entry says how to turn the app's params into the function's
// arguments. The api key is passed through even though the signature has
// already proved it: the functions check it themselves, and two checks that
// agree cost nothing.
type Handler = (p: Record<string, unknown>, apiKey: string) => Record<string, unknown>;

const METHODS: Record<string, { fn: string; args: Handler }> = {
  kobpay_get_balance: {
    fn: "kobpay_get_balance",
    args: (p, k) => ({ p_api_key: k, p_user_id: p.user_ref ?? p.user_id }),
  },
  kobpay_charge: {
    fn: "kobpay_charge",
    args: (p, k) => ({
      p_api_key: k,
      p_user_id: p.user_ref ?? p.user_id,
      p_amount: p.amount,
      p_reason: p.reason ?? null,
      p_idempotency_key: p.idempotency_key ?? null,
    }),
  },
  kobpay_charge_split: {
    fn: "kobpay_charge_split",
    args: (p, k) => ({
      p_api_key: k,
      p_user_ref: p.user_ref,
      // Always an array. A single recipient sent bare is the most likely
      // mistake a caller will make here, so it is accepted and wrapped
      // rather than refused on a technicality.
      p_to_user_refs: Array.isArray(p.to_user_refs)
        ? p.to_user_refs
        : p.to_user_ref
          ? [p.to_user_ref]
          : [],
      p_amount: p.amount,
      p_currency: p.currency ?? "KPC",
      p_reason: p.reason ?? null,
      p_ref: p.ref ?? null,
      p_idempotency_key: p.idempotency_key ?? null,
      p_meta: p.meta ?? null,
    }),
  },
  kobpay_create_safe_payment: {
    fn: "kobpay_create_safe_payment",
    args: (p, k) => ({
      p_api_key: k,
      // Whose money is held.
      p_user_ref: p.user_ref,
      // Who gets it on release — an email, a phone, a handle, or a KobPay
      // user id. Apps holding only our id are not stuck.
      p_seller_ref: p.seller_ref ?? p.to_user_ref ?? p.recipient,
      p_amount: p.amount,
      // Shown to both parties and the thing they will refer to in a dispute,
      // so it is required rather than defaulted to something useless.
      p_description: p.description ?? p.reason,
      p_days: p.days ?? null,
      // The app's own handle for this: an auction lot, a group order, a deal.
      p_app_ref: p.app_ref ?? p.ref ?? null,
      p_idempotency_key: p.idempotency_key ?? null,
    }),
  },
  // Whether somebody may buy something age restricted. Answers yes or no
  // against a minimum and returns no date and no age, because an auction
  // does not need a bidder's birthday to know they may bid.
  //
  // There is deliberately no method to SET a date of birth. An app vouching
  // for its own users' ages is the gate checking itself.
  kobpay_user_age_check: {
    fn: "kobpay_user_age_check",
    args: (p, k) => ({
      p_api_key: k,
      p_user_ref: p.user_ref,
      p_min_age: p.min_age ?? 18,
    }),
  },
  // Named kobpay_create_topup to the apps, served by
  // kobpay_app_create_topup, because the kobpay_create_topup FUNCTION is
  // 069's session-scoped alias. Two SQL functions of one name, one reading
  // auth.uid() and one taking a user_ref, is the kind of thing that looks
  // fine until somebody calls the wrong one.
  kobpay_create_topup: {
    fn: "kobpay_app_create_topup",
    args: (p, k) => ({
      p_api_key: k,
      p_user_ref: p.user_ref,
      p_amount_fiat: p.amount_fiat ?? p.amount,
      // Omitted means "work it out from who they are". An app guessing a
      // currency is how somebody in Oslo gets charged in cedis.
      p_currency: p.currency ?? null,
      p_method: p.method ?? "momo",
      p_idempotency_key: p.idempotency_key ?? null,
    }),
  },
  // Releasing to the seller, on the buyer's instruction. The function
  // refuses unless user_ref is the buyer and the hold is this app's, so the
  // gateway does not need to know those rules — and must not, or there would
  // be two places they live.
  kobpay_confirm_safe_payment: {
    fn: "kobpay_confirm_safe_payment",
    args: (p, k) => ({
      p_api_key: k,
      p_user_ref: p.user_ref,
      p_payment_id: p.safe_payment_id ?? p.payment_id ?? null,
      p_app_ref: p.app_ref ?? p.ref ?? null,
      // The app's cut, as an amount it has worked out itself — KobPay does
      // not know anyone's commission rate and should not be guessing at one.
      // Taken in the same transaction as the release, so there is no window
      // where the seller has been paid and the commission has not.
      p_commission_kpc: p.commission_kpc ?? p.commission ?? 0,
    }),
  },
  // Returning it to the buyer, on the seller's instruction.
  kobpay_cancel_safe_payment: {
    fn: "kobpay_cancel_safe_payment",
    args: (p, k) => ({
      p_api_key: k,
      p_user_ref: p.user_ref,
      p_payment_id: p.safe_payment_id ?? p.payment_id ?? null,
      p_app_ref: p.app_ref ?? p.ref ?? null,
      p_why: p.why ?? p.reason ?? null,
    }),
  },
  // How an app finds out a hold auto-released. Escrow outcomes do not raise
  // webhooks yet, so without this an app has no way to know.
  kobpay_get_safe_payment: {
    fn: "kobpay_get_safe_payment",
    args: (p, k) => ({
      p_api_key: k,
      p_payment_id: p.safe_payment_id ?? p.payment_id ?? null,
      p_app_ref: p.app_ref ?? p.ref ?? null,
    }),
  },
  kobpay_refund: {
    fn: "kobpay_refund",
    args: (p, k) => ({
      p_api_key: k,
      // Either our charge id or the app's own order reference. Apps know
      // their order number; most will never have stored ours.
      p_charge_id: p.charge_id ?? null,
      p_app_ref: p.app_ref ?? p.ref ?? null,
      // Absent means all of what is left, which is what "refund this" means.
      p_amount: p.amount ?? null,
      p_reason: p.reason ?? null,
      p_idempotency_key: p.idempotency_key ?? null,
    }),
  },
  kobpay_payout: {
    fn: "kobpay_payout",
    args: (p, k) => ({
      p_api_key: k,
      p_user_id: p.user_ref ?? p.user_id,
      p_amount: p.amount,
      p_reason: p.reason ?? null,
      p_idempotency_key: p.idempotency_key ?? null,
    }),
  },
  kobpay_send_abroad: {
    fn: "kobpay_send_abroad",
    args: (p, k) => ({
      p_api_key: k,
      p_user_ref: p.user_ref,
      p_amount_kpc: p.amount,
      p_rail_code: p.rail_code,
      p_destination: p.destination,
      p_recipient_name: p.recipient_name ?? null,
      p_bank_code: p.bank_code ?? null,
      p_reason: p.reason ?? null,
      p_idempotency_key: p.idempotency_key ?? null,
    }),
  },
  kobpay_remittance_quote: {
    fn: "kobpay_remittance_quote",
    args: (p, k) => ({
      p_api_key: k,
      p_amount_kpc: p.amount,
      p_rail_code: p.rail_code,
    }),
  },
  kobpay_crypto_quote: {
    fn: "kobpay_crypto_quote",
    args: (p, k) => ({
      p_api_key: k,
      p_asset: p.asset,
      p_network: p.network,
      p_amount_kpc: p.amount,
    }),
  },
  kobpay_crypto_reserve: {
    fn: "kobpay_crypto_reserve",
    args: (p, k) => ({
      p_api_key: k,
      p_user_ref: p.user_ref,
      p_asset: p.asset,
      p_network: p.network,
      p_address: p.address,
      p_amount_kpc: p.amount,
      p_idempotency_key: p.idempotency_key ?? null,
    }),
  },
};

// A business refusal is not a server fault, and the app must be able to tell
// one reason from another without reading English.
//
// This matches on the message, which is fragile, and it is the wrong place
// for the knowledge: the right fix is for the money functions to RAISE with
// their own SQLSTATE, so the code travels with the error instead of being
// guessed at the edge. Until they do, this keeps the contract the apps were
// promised.
type Mapped = {
  code: string;
  message: string;
  /** Extra the app can act on, rather than only display. */
  detail?: Record<string, unknown>;
};

// check_spend_limit raises a machine-readable code before anything else:
//
//   LIMIT_SINGLE:2000.00000000:default_enhanced
//   LIMIT_DAILY:340.00000000:minimum
//   LIMIT_MONTHLY:1200.00000000:medium
//
// The second field is the amount still allowed (the ceiling for SINGLE, the
// remaining headroom for DAILY and MONTHLY), and the third is the tier.
// Without this, all three reached the apps as "rejected" and a bidder who
// hit their daily limit saw a dead button with no reason — while the server
// knew both the reason and the number.
const LIMIT = /^LIMIT_(SINGLE|DAILY|MONTHLY):([0-9.]+):([a-z0-9_]+)/i;

function mapLimit(message: string): Mapped | null {
  const m = LIMIT.exec(message);
  if (!m) return null;
  const kind = m[1].toLowerCase();
  const allowed = Number(m[2]);
  const tier = m[3];

  // Written for the person who will read it on a phone, not for a log.
  const say =
    kind === "single"
      ? `The most you can send in one payment is ${allowed} KPC.`
      : allowed > 0
        ? `You can send ${allowed} more KPC ${kind === "daily" ? "today" : "this month"}.`
        : `You have reached your ${kind} limit.`;

  return {
    code: `limit_${kind}`,
    message: `${say} Verifying your identity raises it.`,
    detail: { limit: kind, allowed_kpc: allowed, tier },
  };
}

// kobpay_refund raises REFUND_UNFUNDED:<needed>:<available> when neither the
// creators nor the app's revenue account can cover the reversal. The app can
// act on that — top the account up and retry — which it cannot do with
// "insufficient_funds", so it gets its own code and the two numbers.
const UNFUNDED = /^REFUND_UNFUNDED:([0-9.]+):([0-9.]+)/;

function mapUnfunded(message: string): Mapped | null {
  const m = UNFUNDED.exec(message);
  if (!m) return null;
  const needed = Number(m[1]);
  const available = Number(m[2]);
  return {
    code: "refund_unfunded",
    message:
      `This refund needs ${needed} KPC from your revenue account, which ` +
      `holds ${available}. Top it up and retry with the same ` +
      `idempotency_key.`,
    detail: { needed_kpc: needed, available_kpc: available },
  };
}

function codeFor(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("already fully refunded")) return "already_refunded";
  // Both refunds and escrow say "belonging to this app", so each is matched
  // on the noun. Matching the shared phrase first made the second check dead
  // code and reported every missing hold as a missing charge.
  if (m.includes("no charge")) return "charge_not_found";
  if (m.includes("no safe payment")) return "safe_payment_not_found";
  if (m.includes("no such payment")) return "safe_payment_not_found";
  if (m.includes("no kobpay account")) return "recipient_not_found";
  if (m.includes("can confirm") || m.includes("can cancel")) return "not_the_right_party";
  if (m.includes("this payment is already")) return "wrong_status";
  if (m.includes("cannot tell which currency")) return "currency_unknown";
  if (m.includes("cannot price a top-up")) return "currency_unpriceable";
  if (m.includes("momo, card or bank")) return "bad_payment_method";
  if (m.includes("that is you")) return "recipient_is_payer";
  if (m.includes("say what you are paying for")) return "description_required";
  if (m.includes("available") || m.includes("insufficient")) return "insufficient_funds";
  if (m.includes("not authorized") || m.includes("has not authorized")) return "not_authorized";
  if (m.includes("invalid api key")) return "unauthorized";
  if (m.includes("under 18") || m.includes("age")) return "age_restricted";
  if (m.includes("smallest") || m.includes("largest")) return "amount_out_of_range";
  if (m.includes("already")) return "already_processed";
  return "rejected";
}

function fail(code: string, message: string, status: number) {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

export async function POST(request: Request) {
  const apiKey = request.headers.get("x-kobpay-key");
  const timestamp = request.headers.get("x-kobpay-timestamp");
  const signature = request.headers.get("x-kobpay-signature");

  // Read the bytes as sent. Everything about the signature depends on this
  // not being reconstructed.
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return fail("bad_request", "Could not read the request body.", 400);
  }

  if (!apiKey || !timestamp || !signature) {
    return fail(
      "unauthorized",
      "Send x-kobpay-key, x-kobpay-timestamp and x-kobpay-signature.",
      401,
    );
  }

  const { data: appId, error: sigError } = await supabaseAdmin.rpc(
    "verify_app_signature",
    {
      p_api_key: apiKey,
      p_timestamp: timestamp,
      p_body: raw,
      p_signature: signature,
    },
  );

  if (sigError || !appId) {
    // Deliberately the same answer for an unknown key, a wrong signature and
    // a stale timestamp. The difference is only useful to somebody guessing.
    return fail("unauthorized", sigError?.message ?? "Signature rejected.", 401);
  }

  let parsed: { method?: string; params?: Record<string, unknown> };
  try {
    parsed = JSON.parse(raw || "{}");
  } catch {
    return fail("bad_request", "Body is not valid JSON.", 400);
  }

  const method = parsed.method;
  const params = parsed.params ?? {};

  if (!method || !METHODS[method]) {
    return fail(
      "unknown_method",
      `No method "${method ?? ""}". Available: ${Object.keys(METHODS).join(", ")}.`,
      400,
    );
  }

  const idemKey =
    typeof params.idempotency_key === "string" ? params.idempotency_key : null;

  // Claim before the work, so a retry arriving mid-flight cannot run beside
  // the original.
  const { data: claim, error: claimError } = await supabaseAdmin.rpc("gateway_claim", {
    p_app_id: appId,
    p_idempotency_key: idemKey,
    p_method: method,
    p_body: raw,
  });

  if (claimError) {
    return fail("server_error", "Could not record the request.", 500);
  }

  const c = claim as {
    claimed: boolean;
    replayed?: boolean;
    in_flight?: boolean;
    conflict?: boolean;
    response?: unknown;
    http_status?: number;
    error?: { code: string; message: string };
  };

  if (!c.claimed) {
    if (c.replayed) {
      // The same answer as the first time, and no work done.
      return NextResponse.json(c.response, { status: c.http_status ?? 200 });
    }
    if (c.in_flight) {
      // Retryable, so 429 rather than a 4xx the apps would give up on.
      return fail(
        c.error?.code ?? "in_progress",
        c.error?.message ?? "Still processing.",
        429,
      );
    }
    return fail(
      c.error?.code ?? "conflict",
      c.error?.message ?? "Conflicting request.",
      409,
    );
  }

  const spec = METHODS[method];
  let body: unknown;
  let status: number;

  const { data, error } = await supabaseAdmin.rpc(spec.fn, spec.args(params, apiKey));

  if (error) {
    // 42883 is "function does not exist" — the schema is behind the gateway,
    // which is ours to fix and worth a 5xx so the app retries after a deploy
    // rather than treating it as its own bad request.
    const serverSide = error.code === "42883" || error.code === "42501";
    // Both of these are checked before codeFor, which matches on loose words:
    // the unfunded message contains "insufficient" and would otherwise be
    // flattened into insufficient_funds, losing the two numbers.
    const mapped = serverSide
      ? null
      : (mapLimit(error.message ?? "") ?? mapUnfunded(error.message ?? ""));
    status = serverSide ? 502 : 400;
    body = {
      ok: false,
      error: mapped ?? {
        code: serverSide ? "server_error" : codeFor(error.message ?? ""),
        message: error.message ?? "Rejected.",
      },
    };
  } else {
    status = 200;
    body = { ok: true, result: data };
  }

  // Anything the call queued for this app goes out now rather than waiting
  // for the sweeper. after() runs once the response has been sent, so the
  // app is not kept waiting on its own webhook — and if this fails, the
  // cron picks the delivery up on its next pass. Nothing depends on it
  // working.
  after(async () => {
    try {
      await deliverQueuedWebhooks();
    } catch (err) {
      console.error("rpc: webhook kick failed", err);
    }
  });

  if (idemKey) {
    // Recorded whether it succeeded or failed: a refusal replayed as a
    // refusal is still the same answer, and re-running a charge that was
    // already refused for a good reason helps nobody.
    await supabaseAdmin.rpc("gateway_finish", {
      p_app_id: appId,
      p_idempotency_key: idemKey,
      p_response: body,
      p_http_status: status,
    });
  }

  return NextResponse.json(body, { status });
}

// A GET here is somebody checking the address is alive, or a browser that
// followed a link. Say what this is without implying it can be used.
export async function GET() {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "method_not_allowed",
        message:
          "POST a signed {method, params} body. See x-kobpay-key, " +
          "x-kobpay-timestamp and x-kobpay-signature.",
      },
    },
    { status: 405 },
  );
}
