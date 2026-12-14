// app/dashboard/ClientDashboard.tsx
"use client";

import React, { useEffect, useState, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, AnimatePresence, useMotionValue, useTransform, animate } from 'framer-motion';
import { translations, LanguageCode } from '../translations';
import AppMenu from '../components/AppMenu';
import { 
  LayoutDashboard, Search, Wallet, TrendingUp, Send, 
  ShoppingCart, BarChart2, Layers, Code, Shield, User, Globe,
  Activity, Globe2, Menu, X, ChevronDown, ChevronRight, Zap, Lock, Server, Coins,
  BarChart, PieChart, Users, HardDrive, Loader2,
  PiggyBank, LineChart as LineChartIcon, Receipt, ShieldCheck, Store, Scale, Gauge, HandCoins,
  CreditCard, Bitcoin
} from 'lucide-react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend 
} from 'recharts';
import toast, { Toaster } from 'react-hot-toast';
import BuyKpcModal from '../components/BuyKpcModal';
import HeroRotator from '../components/HeroRotator';
import { supabase } from '../lib/supabaseClient';
import { browserRegion } from '../lib/region';
import { NAV_AGENT, NAV_GROUPS, NAV_HOME, NAV_STAFF, navLabel } from '../lib/nav';
import { readLang, writeLang, onLangChange } from '../lib/lang';

// Loaded only when this component renders, in its own chunk. ssr:false
// because wagmi and rainbowkit reach for window during render, and because
// a wallet connection is a client-side concern by definition.
const WalletConnect = dynamic(() => import('../components/WalletConnect'), {
  ssr: false,
  loading: () => <span className="w-[7.5rem] h-[34px]" aria-hidden />,
});

// --- HYDRATION SHIELD ---
const useIsMounted = () => {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
};

// --- THE ENGINE: ROLLING MONOSPACE NUMBERS ---
function RollingNum({ value, decimals = 0, prefix = "", suffix = "" }: { value: number, decimals?: number, prefix?: string, suffix?: string }) {
  const count = useMotionValue(0);
  const rounded = useTransform(count, (latest) => 
    `${prefix}${new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(latest)}${suffix}`
  );
  useEffect(() => {
    const controls = animate(count, value, { duration: 2.5, ease: [0.16, 1, 0.3, 1] });
    return controls.stop;
  }, [value, count]);
  return <motion.span className="font-mono tracking-tighter">{rounded}</motion.span>;
}

// --- INITIAL CHART DATA ---
// WHAT THIS CHART USED TO BE
//
// A hardcoded six-point series — GHS ending at 0.55, NGN at 0.30, ZAR at
// 0.70 — that nobody measured, on an axis labelled in percent, on the front
// page of a financial product. The ZAR figure was the clearest tell: the
// rand was broadly flat against the dollar over the period the chart showed
// it losing 30%. And a setInterval added a random walk to all three series
// every 2.5 seconds, so it was not merely wrong once, it was animated.
//
// 007 has been writing every rate change to fx_rate_history since the day it
// went in. 043 adds a reader. The chart now draws what was actually
// recorded, and says how far back the recording goes.
type RatePoint = { day: string; index: number };
type RateSeries = { currency: string; name: string; points: number; from: string; to: string; series: RatePoint[] };

// The currencies the chart argues about. Each one has to be priced and
// recorded before it draws; anything missing is simply absent rather than
// filled in.
//
// This was a fixed ['GHS', 'NGN', 'KES', 'ZAR']. The chart's whole argument
// is that the money in your pocket loses value and KPC does not — which only
// lands if your money is on it. Four African currencies make that case to a
// Ghanaian and show a reader in Berlin four lines about countries they have
// no money in.
//
// So the viewer's own currency goes first, worked out from their browser's
// region and the dial_codes table that already maps country to currency. The
// rest fill in behind it. A currency with no recorded history simply does not
// draw, which is the existing behaviour and needs no special case.
const BASE_CODES = ['GHS', 'NGN', 'KES', 'ZAR'];
const MAX_CHART_SERIES = 4;

const CHART_COLOURS: Record<string, string> = {
  GHS: '#E74C3C', NGN: '#8FB8D4', KES: '#9A8FC4', ZAR: '#D98B4A',
};
// For a currency with no colour of its own. Same muted register as the four
// above — nothing that glows.
const SPARE_COLOURS = ['#7FA68A', '#B08D7A', '#A3899C', '#C2A878'];

function colourFor(code: string, index: number): string {
  return CHART_COLOURS[code] ?? SPARE_COLOURS[index % SPARE_COLOURS.length];
}


// Was six invented products carrying invented metrics, scrolling across the
// top of a live payments site:
//
//   KobBot 2.0 — 2,341 active today      Axiom Oracle — 892 users today
//   KobPlay — 45,230 KC earned           RANKR LIVE — 12,450 rankings
//   Ready Markets — 1,204 KPC escrow     AegisProp — 14,000 KPC settled
//
// None of those apps exist. Two apps are registered on the rail, and neither
// is named there. A regulator reading that banner alongside the ledger finds
// six products and ~76,000 KPC of activity that cannot be reconciled to
// anything — which is a representation, not decoration.
//
// Replaced with facts the ledger can produce. Anything still at zero is left
// out rather than printed as "0 countries", so the banner is short before
// launch and grows on its own.
const staticTickerItems = [
  // "always" was a promise no issuer can keep unconditionally — it survives
  // insolvency, which nothing does. "Backed 1:1" is the claim that is both
  // true and checkable, and the reserve panel on this page checks it.
  "⚡ 1 KPC = $1.00, backed 1:1",
  "💸 Sending KPC is free",
  "🔍 Reserve published on the Ledger page",
];

// WHAT THESE USED TO SAY
//
// Every one of these was crypto-speak, and several were untrue of KobPay:
// "aggregate price feed from decentralized nodes" (there are no nodes, the
// price is fixed at a dollar by design), "live status of validators and
// consensus health" (no validators), "average gas cost" (no gas — sending is
// free), "one currency for all integrated dApps" (they are apps), "Mint
// Sovereign Asset", "Proof-of-Engagement", "Token Emission".
//
// A customer in New York, Accra or Lagos has to be able to read these. The
// test applied to every line: would somebody who has never heard of a
// stablecoin know what this means, and is it actually true of KobPay?
const drawerContent: Record<string, any> = {
  "buy": { title: "Add money", subtitle: "Turn cash into KPC", icon: <Coins className="text-[color:var(--gold-ink)]" size={24} />, color: "text-[color:var(--gold-ink)]", bg: "bg-[var(--gold)]/10", border: "border-[var(--gold)]/30", details: "Pay with mobile money or a card and the same value lands in your wallet as KPC. One KPC costs one dollar.", metrics: [] },
  "live_price": { title: "What 1 KPC is worth", subtitle: "One US dollar", icon: <Activity className="text-[color:var(--good)]" size={24} />, color: "text-[color:var(--good)]", bg: "bg-[var(--good)]/10", border: "border-[var(--good)]/30", details: "KPC does not go up and down. One KPC is one US dollar, and we hold money to back every one that exists. The Ledger page shows what we hold.", metrics: [] },
  "volume": { title: "Moved in 24 hours", subtitle: "Between wallets", icon: <BarChart className="text-[color:var(--info)]" size={24} />, color: "text-[color:var(--info)]", bg: "bg-[var(--info-tint)]/10", border: "border-[var(--info)]/30", details: "How much KPC people sent each other in the last day, counted from the ledger.", metrics: [] },
  "market_cap": { title: "KPC in existence", subtitle: "All wallets and savings", icon: <PieChart className="text-[color:var(--gold-ink)]" size={24} />, color: "text-[color:var(--gold-ink)]", bg: "bg-[var(--gold)]/10", border: "border-[var(--gold)]/30", details: "Every KPC that exists. Each one is a dollar we owe somebody, so this is also the size of what we have to back.", metrics: [] },
  "txns": { title: "Payments today", subtitle: "In the last 24 hours", icon: <Zap className="text-[color:var(--accent)]" size={24} />, color: "text-[color:var(--accent)]", bg: "bg-[var(--tint-violet)]/10", border: "border-[var(--accent)]/30", details: "How many payments went through in the last day.", metrics: [] },
  "holders": { title: "People holding KPC", subtitle: "Wallets with money in them", icon: <Users className="text-[#F472B6]" size={24} />, color: "text-[#F472B6]", bg: "bg-[#F472B6]/10", border: "border-[#F472B6]/30", details: "How many wallets have some KPC in them right now.", metrics: [] },
  "network": { title: "Countries", subtitle: "Where you can send", icon: <Globe2 className="text-[color:var(--good)]" size={24} />, color: "text-[color:var(--good)]", bg: "bg-[var(--good)]/10", border: "border-[var(--good)]/30", details: "You can send KPC to a phone number in any of these countries. Putting money in needs a payment provider that covers your country, which is fewer places for now.", metrics: [] },
  "fee": { title: "What sending costs", subtitle: "Nothing", icon: <Code className="text-[color:var(--body)]" size={24} />, color: "text-[color:var(--body)]", bg: "bg-[var(--raise)]/50", border: "border-[var(--line)]/50", details: "Sending KPC to another person is free. Moving money out to a bank or mobile money has a small fee, and you see it before you confirm.", metrics: [] },
  "circulating": { title: "Held by people", subtitle: "Not counting savings", icon: <Layers className="text-[color:var(--gold-ink)]" size={24} />, color: "text-[color:var(--gold-ink)]", bg: "bg-[var(--gold)]/10", border: "border-[var(--gold)]/30", details: "KPC sitting in everyday wallets, ready to spend. Money locked in savings plans is counted separately.", metrics: [] },
  "global": { title: "Send anywhere", subtitle: "A phone number is enough", icon: <Globe2 className="text-[color:var(--info)]" size={24} />, color: "text-[color:var(--info)]", bg: "bg-[var(--info-tint)]/10", border: "border-[var(--info)]/30", details: "You need the other person\u2019s phone number, not their bank details. It arrives straight away, and it does not cost anything to send.", metrics: [] },
  "hedge": { title: "Protect your savings", subtitle: "Hold dollars instead", icon: <Shield className="text-[color:var(--gold-ink)]" size={24} />, color: "text-[color:var(--gold-ink)]", bg: "bg-[var(--gold)]/10", border: "border-[var(--gold)]/30", details: "When your local currency loses value against the dollar, money you hold as KPC keeps its dollar value. That is the whole idea.", metrics: [] },
  "earn": { title: "Earn points", subtitle: "For using KobPay", icon: <TrendingUp className="text-[color:var(--good)]" size={24} />, color: "text-[color:var(--good)]", bg: "bg-[var(--good)]/10", border: "border-[var(--good)]/30", details: "You collect KC points as you use KobPay. Points are not money and do not hold a value \u2014 you swap them for KPC when you have enough.", metrics: [] },
  "pay": { title: "Pay with KPC", subtitle: "Shops and apps", icon: <ShoppingCart className="text-[color:var(--accent)]" size={24} />, color: "var(--accent)", bg: "bg-[var(--tint-violet)]/10", border: "border-[var(--accent)]/30", details: "Any business or app signed up to KobPay can take KPC, so the same balance works everywhere.", metrics: [] },
  "protect": { title: "Keep your value", subtitle: "Swap into dollars", icon: <Lock className="text-[color:var(--good)]" size={24} />, color: "text-[color:var(--good)]", bg: "bg-[var(--good)]/10", border: "border-[var(--good)]/30", details: "Change your local currency into KPC and it stops tracking the local currency. A dollar today is still a dollar later.", metrics: [] }
};

export default function KPCSovereignDashboard() {
  const mounted = useIsMounted();
  const pathname = usePathname(); 
  const [isBuyModalOpen, setIsBuyModalOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<{ id: string; email: string; accessToken: string } | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        setCurrentUser({
          id: data.session.user.id,
          email: data.session.user.email ?? '',
          accessToken: data.session.access_token,
        });
      }
    });
  }, []);
  
  // Empty until public_rate_history() answers. An empty chart that fills is
  // honest; a full chart that was never measured is not.
  const [rateHistory, setRateHistory] = useState<RateSeries[]>([]);
  const [recordingSince, setRecordingSince] = useState<string | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  // Staff-only nav entry. am_i_staff() is the same gate the admin readers
  // use, so this can never show a door that will not open — and the page
  // enforces it server-side regardless of what the client believes.
  const [isStaff, setIsStaff] = useState(false);
  // The agent's till. AppMenu already showed it and this sidebar did not, so
  // an agent looking at the dashboard had no way to reach their own till —
  // the third instance of the two nav lists disagreeing. my_agent() answers
  // is_agent:false for everyone else.
  const [isAgent, setIsAgent] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) return;
      supabase.rpc("am_i_staff").then(({ data: staff }) => setIsStaff(Boolean(staff)));
      supabase.rpc("my_agent").then(({ data: ag }) =>
        setIsAgent(Boolean((ag as { is_agent?: boolean } | null)?.is_agent)));
    });
  }, []);
  const [activeDrawer, setActiveDrawer] = useState<string | null>(null);
  // WHAT STOOD HERE
  //
  // A "Live Feed" that manufactured a transaction every second or so: a
  // random 0x hash, random from/to addresses, a random amount up to 25,000
  // KPC, attributed at random to KobBot, Ready Markets, KobPlay and Axiom.
  //
  // Total KPC in existence is 100. The feed showed single transfers of two
  // hundred times the entire supply, continuously, under a pulsing "LIVE"
  // dot, on the front page of a payments company.
  //
  // It is not replaced with a real transaction feed. With a handful of
  // customers, publishing every amount and timestamp would expose those
  // people's financial activity to anyone who loaded the page. Public
  // blockchains do that because pseudonymity is the bargain; a bank's
  // customers never agreed to it.
  //
  // What replaces it is the reserve: what exists, what backs it, and whether
  // the backing covers it. Those are already public through public_stats()
  // and public_reserve(), they are the numbers that should decide whether
  // somebody trusts this, and they identify nobody.
  const [reserve, setReserve] = useState<Record<string, number | string> | null>(null);

  // Was: the latest Ethereum block height, polled from a public RPC and
  // printed as "MAINNET: #26227870" — a number from a chain KobPay does not
  // run, has no account on, and settles nothing through. "NETWORK: OFFLINE"
  // meant that RPC was unreachable, which said nothing about whether KobPay
  // was up. Now it reports whether our own ledger answered.
  const [ledgerLive, setLedgerLive] = useState<boolean | null>(null);
  // These were hardcoded: 84,210 holders, $12.4M volume, 142,850 daily
  // transactions, 54 corridors, 23 apps, 450 merchants. The ledger said 2
  // profiles and 2 apps. Published figures a regulator can test against the
  // database are representations, not marketing — so they now come from
  // public_stats(), which counts from the ledger at call time.
  //
  // Zeros until Paystack settles the first real deposit. That is the correct
  // reading, and every one of them moves the day it does.
  const [networkStats, setNetworkStats] = useState({
    price: 1.00,
    volume: 0,
    marketCap: 0,
    txnsToday: 0,
    holders: 0,
    circulating: 0,
    corridors: 0,
    countries: 0,
    transferFeeBps: 0,
    activeApps: 0,
    merchants: 0
  });

  // The savings rates, read from the table rather than typed into this file.
  // savings_products has an RLS policy of USING (active), so a signed-out
  // visitor can read it — which is the point: the rate a stranger is shown
  // on the landing page is the same row the accrual job pays against. Change
  // it in the database and this follows. There is no second copy to forget.
  const [savingsProducts, setSavingsProducts] = useState<
    { id: string; name: string; blurb: string; apy_bps: number; locked: boolean }[]
  >([]);

  useEffect(() => {
    supabase
      .from("savings_products")
      .select("id,name,blurb,apy_bps,locked")
      .eq("active", true)
      .order("apy_bps", { ascending: false })
      .then(({ data }) => { if (data) setSavingsProducts(data as any); });
  }, []);

  useEffect(() => {
    supabase.rpc("public_stats").then(({ data }) => {
      if (!data) { setLedgerLive(false); return; }
      setLedgerLive(true);
      const d = data as Record<string, number>;
      setNetworkStats((prev) => ({
        ...prev,
        price: Number(d.price_usd ?? 1),
        volume: Number(d.volume_24h ?? 0),
        // Market cap for a pegged unit is simply what exists, times $1.
        marketCap: Number(d.total_supply ?? 0),
        txnsToday: Number(d.transactions_24h ?? 0),
        holders: Number(d.holders ?? 0),
        circulating: Number(d.in_circulation ?? 0),
        // The "Send Globally" card was reading currencies_supported, which
        // counts what you can FUND an account in — one provider, Paystack,
        // GHS, so: 1. Sending has nothing to do with Paystack; KPC moves on
        // our own ledger between two phone numbers. currencies_priced is the
        // number that belongs under a claim about sending. (033)
        corridors: Number(d.currencies_priced ?? d.currencies_supported ?? 0),
        countries: Number(d.countries ?? 0),
        transferFeeBps: Number(d.transfer_fee_bps ?? 0),
        activeApps: Number(d.apps ?? 0),
        merchants: Number(d.merchants ?? 0),
      }));
    });
  }, []);

  // Only facts with a number behind them. A zero is dropped, not printed.
  const tickerItems = React.useMemo(() => {
    const live: string[] = [];
    if (networkStats.countries > 0) live.push(`🌍 ${networkStats.countries} countries`);
    if (networkStats.corridors > 0) live.push(`💱 ${networkStats.corridors} currencies priced`);
    if (networkStats.holders > 0) live.push(`👥 ${networkStats.holders.toLocaleString()} wallets holding KPC`);
    if (networkStats.activeApps > 0) live.push(`📱 ${networkStats.activeApps} apps on the rail`);
    if (networkStats.merchants > 0) live.push(`🛒 ${networkStats.merchants} businesses accepting KPC`);
    return [...staticTickerItems, ...live];
  }, [networkStats]);

  // 'en' until the client has read the stored choice. Reading localStorage in
  // the initial state would run during the server render, where there is no
  // window, and would hand React a first client render that disagrees with
  // the markup it hydrates.
  const [currentLang, setCurrentLang] = useState<LanguageCode>('en');
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const t = translations[currentLang];

  // The choice used to live only in the state above, so it lasted until the
  // next navigation and the slide-over menu beside this sidebar could never
  // know about it — a Spanish customer read "Billetera" here and "Wallet"
  // there. chooseLang persists it and tells the rest of the page.
  useEffect(() => {
    setCurrentLang(readLang());
    return onLangChange(setCurrentLang);
  }, []);

  const chooseLang = (lang: LanguageCode) => {
    setCurrentLang(lang);
    writeLang(lang);
    setIsLangMenuOpen(false);
  };

  // REMOVED: a 12-second poll of a public Ethereum RPC that, on every tick,
  // did this to the figures 025 had just made honest —
  //
  //   txnsToday: prev.txnsToday + Math.floor(Math.random() * 5),
  //   holders:   prev.holders   + (blockNum % 5 === 0 ? 1 : 0),
  //   volume:    prev.volume    + (Math.random() * 500)
  //
  // So the counts came from the ledger and were then walked upward by random
  // numbers, every twelve seconds, for as long as the tab stayed open. Leave
  // the page open an hour and it invents roughly 150,000 KPC of volume and
  // several hundred payments that never happened. That is the exact thing
  // 025 was written to stop, and it was undoing it on the client.
  //
  // Nothing replaces it. The figures move when the ledger moves.
  useEffect(() => {
    const refresh = setInterval(() => {
      supabase.rpc("public_stats").then(({ data }) => {
        if (!data) return;
        const d = data as Record<string, number>;
        setNetworkStats((prev) => ({
          ...prev,
          volume: Number(d.volume_24h ?? prev.volume),
          txnsToday: Number(d.transactions_24h ?? prev.txnsToday),
          holders: Number(d.holders ?? prev.holders),
          circulating: Number(d.in_circulation ?? prev.circulating),
          marketCap: Number(d.total_supply ?? prev.marketCap),
        }));
      });
    }, 60000);
    return () => clearInterval(refresh);
  }, []);

  // Recorded rate history for the chart, and the reserve for the panel beside
  // it. Both are read once — neither changes second to second, and pretending
  // otherwise with a timer is how the previous version ended up animating
  // numbers nobody had measured.
  useEffect(() => {
    // Ask dial_codes what this region spends, then put that currency at the
    // front. dial_codes is readable signed-out by design — the auth page
    // reads it before anyone has an account — so this needs no session.
    const region = browserRegion();

    const buildCodes = async (): Promise<string[]> => {
      if (!region) return BASE_CODES.slice(0, MAX_CHART_SERIES);
      const { data } = await supabase
        .from("dial_codes")
        .select("currency")
        .eq("country", region)
        .maybeSingle();
      const mine = (data as { currency?: string } | null)?.currency;
      if (!mine) return BASE_CODES.slice(0, MAX_CHART_SERIES);
      return Array.from(new Set([mine, ...BASE_CODES])).slice(0, MAX_CHART_SERIES);
    };

    buildCodes().then((codes) => {
      supabase.rpc("public_rate_history", { p_codes: codes, p_days: 365 })
        .then(({ data, error }) => {
          if (error || !data) return;
          const d = data as { currencies?: RateSeries[]; recording_since?: string };
          setRateHistory(Array.isArray(d.currencies) ? d.currencies : []);
          setRecordingSince(d.recording_since ?? null);
        });
    });

    supabase.rpc("public_reserve").then(({ data, error }) => {
      if (error || !data) return;
      setReserve(data as Record<string, number | string>);
    });
  }, []);

  // Fold the per-currency series into one row per day, which is the shape
  // recharts wants. A day with no recorded rate carries the previous value
  // forward rather than dropping to zero — the rate did not change, so there
  // was nothing to record, and a gap would read as a crash.
  const chartRows = React.useMemo(() => {
    if (rateHistory.length === 0) return [];
    const days = Array.from(new Set(
      rateHistory.flatMap(s => s.series.map(p => p.day))
    )).sort();
    const last: Record<string, number> = {};
    return days.map(day => {
      const row: Record<string, string | number> = { day, KPC: 1 };
      for (const s of rateHistory) {
        const hit = s.series.find(p => p.day === day);
        if (hit) last[s.currency] = Number(hit.index);
        if (last[s.currency] !== undefined) row[s.currency] = last[s.currency];
      }
      return row;
    });
  }, [rateHistory]);

  // Two points is a line between two dots, not a trend. Below this the panel
  // says what it has rather than drawing a shape the data cannot support.
  const haveTrend = chartRows.length >= 3;

  useEffect(() => {
    if (isMobileMenuOpen || activeDrawer) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
  }, [isMobileMenuOpen, activeDrawer]);

  // handleFeatureClick was removed with its last caller. It raised a toast
  // reading "Connecting to <X> Protocol..." for buttons that then did
  // nothing — the shape of a feature without the feature.

  const handleExecuteFunction = () => {
    toast.success('Done', {
      icon: '✅',
      style: { borderRadius: '10px', background: 'var(--good)', color: 'var(--ink)', fontWeight: 'bold', fontSize: '12px', fontFamily: 'monospace' }
    });
    setActiveDrawer(null); 
  };

  if (!mounted) return <div className="min-h-[100dvh] bg-[var(--page)]" />;
  const activeDrawerData = activeDrawer ? drawerContent[activeDrawer] : null;

  return (
    <div className="flex h-[100dvh] bg-[var(--page)] text-[color:var(--ink)] font-sans overflow-hidden selection:bg-[var(--gold-ink)]/30 relative">
      <Toaster position="top-center" reverseOrder={false} />
      
      <aside className={`fixed inset-y-0 left-0 w-64 bg-[var(--card)] border-r border-[var(--hairline)] flex flex-col justify-between z-50 transform ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'} lg:relative lg:translate-x-0 transition-transform duration-300 ease-in-out shrink-0`}>
        <div className="flex-1 overflow-y-auto [&::-webkit-scrollbar]:hidden">
          <div className="p-4 lg:p-6 border-b border-[var(--hairline)] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[var(--gold)] to-[var(--warn)] flex items-center justify-center shadow-[var(--lift-2)] shrink-0"><span className="font-black text-[color:var(--ink)]">K</span></div>
              <div className="flex flex-col"><h2 className="font-display font-light text-[13px] leading-none mb-1.5 whitespace-nowrap tracking-tight">KOBPAY</h2><p className="text-[8px] font-mono text-[color:var(--gold-ink)] tracking-[0.3em] uppercase leading-none">Holds its value</p></div>
            </div>
            <button className="lg:hidden text-[color:var(--body)] hover:text-[color:var(--ink)]" onClick={() => setIsMobileMenuOpen(false)}>
              <X size={20} />
            </button>
          </div>
          <nav className="p-3 lg:p-4 pb-8 space-y-0.5 lg:space-y-1">
            {/* Grouped, because a flat list of fifteen is a list nobody
                reads. The money features were previously reachable only from
                /wallet, which orphaned Savings, Invest, Circles, Safe Send,
                Activity and Take Payments behind a single page.

                The entries themselves live in app/lib/nav.ts and are read by
                this sidebar and by the AppMenu slide-over. They used to be
                two hand-kept copies and drifted twice: Cards was added to
                AppMenu and not here, so the page most people are looking at
                had no way to reach it, and Send Abroad and Buy Crypto then
                did the same thing in reverse. */}
            <NavItem
              icon={<NAV_HOME.icon size={18} />}
              label={navLabel(NAV_HOME, currentLang)}
              href={NAV_HOME.href}
              active={pathname === NAV_HOME.href}
              onClick={() => setIsMobileMenuOpen(false)}
            />

            {[
              ...NAV_GROUPS,
              ...(isAgent ? [NAV_AGENT] : []),
              ...(isStaff ? [NAV_STAFF] : []),
            ].map((g) => (
              <React.Fragment key={g.group}>
                <NavGroup label={g.group} />
                {g.items.map((it) => (
                  <NavItem
                    key={it.href}
                    icon={<it.icon size={18} />}
                    label={navLabel(it, currentLang)}
                    href={it.href}
                    active={pathname === it.href}
                    onClick={() => setIsMobileMenuOpen(false)}
                  />
                ))}
              </React.Fragment>
            ))}
          </nav>
        </div>
      </aside>

      <div className="flex-1 flex flex-col relative h-full overflow-y-auto [&::-webkit-scrollbar]:hidden">
        <header className="h-16 sm:h-20 border-b border-[var(--hairline)] bg-[var(--card)]/80 backdrop-blur-xl sticky top-0 z-30 flex items-center justify-between px-4 sm:px-8 shrink-0">
          <div className="flex items-center gap-3 sm:gap-6 min-w-0">
            {/* THE PHONE MENU WAS NEVER OPENABLE.
                The sidebar sits off-canvas at -translate-x-full until
                isMobileMenuOpen is true, and nothing in the app ever set it
                to true — the only toggle was the close button INSIDE the
                sidebar, so it was off-screen too. Below lg there was no way
                to reach Wallet, Send, Savings or anything else.
                AppMenu is the same slide-over the other pages use. */}
            <div className="lg:hidden">
              <AppMenu />
            </div>
            <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono font-bold tracking-widest bg-[var(--raise)]/50 px-4 py-2 rounded-full border border-[var(--hairline)]"><span className="text-[color:var(--gold-ink)]">1 KPC</span><span className="text-[color:var(--body)]">=</span><span className="text-[color:var(--ink)]">$1.00 USD</span></div>
            <div className="flex items-center gap-2 text-[9px] sm:text-[10px] font-mono tracking-widest text-[color:var(--body)] uppercase whitespace-nowrap">
              <div className={`w-2 h-2 rounded-full shadow-[0_0_8px_#2ECC71] ${ledgerLive === true ? 'bg-[var(--good)] animate-pulse' : ledgerLive === false ? 'bg-[var(--bad)]' : 'bg-[var(--faint)]'}`} />
              {/* The dot is the signal; the words are the caption. At phone
                  width the caption is what pushed Connect Wallet into the
                  status text and made the header overlap itself, so below
                  sm the dot carries it alone. */}
              <span className="hidden sm:inline">{ledgerLive === true ? 'Ledger live' : ledgerLive === false ? 'Ledger unreachable' : 'Checking...'}</span>
            </div>
          </div>
          
          <div className="flex items-center gap-2 sm:gap-4 z-10 shrink-0">
           <div className="relative">
              <button 
                onClick={() => setIsLangMenuOpen(!isLangMenuOpen)}
                className="flex items-center gap-2 px-3 py-2 text-[color:var(--body)] hover:text-[color:var(--ink)] bg-[var(--card)] hover:bg-[var(--raise)] border border-[var(--hairline)] rounded-lg transition-colors font-mono text-[10px] uppercase tracking-widest"
              >
                <Globe size={14} />
                <span className="hidden sm:inline">
                  {currentLang === 'en' ? 'EN' : currentLang === 'es' ? 'ES' : currentLang === 'fr' ? 'FR' : currentLang === 'pt' ? 'PT' : currentLang === 'zh' ? '中文' : '日本語'}
                </span>
                <ChevronDown size={14} className={`transition-transform duration-200 ${isLangMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              <AnimatePresence>
                {isLangMenuOpen && (
                  <motion.div 
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="absolute right-0 mt-2 w-32 bg-[var(--card)] border border-[var(--hairline)] rounded-xl shadow-[0_0_30px_rgba(0,0,0,0.8)] overflow-hidden z-50 flex flex-col"
                  >
                    <button onClick={() => chooseLang('en')} className={`px-4 py-3 text-left text-xs font-mono tracking-widest hover:bg-[var(--raise)] transition-colors ${currentLang === 'en' ? 'text-[color:var(--gold-ink)]' : 'text-[color:var(--ink)]'}`}>English</button>
                    <button onClick={() => chooseLang('es')} className={`px-4 py-3 text-left text-xs font-mono tracking-widest hover:bg-[var(--raise)] transition-colors border-t border-[var(--hairline)] ${currentLang === 'es' ? 'text-[color:var(--gold-ink)]' : 'text-[color:var(--ink)]'}`}>Español</button>
                    <button onClick={() => chooseLang('fr')} className={`px-4 py-3 text-left text-xs font-mono tracking-widest hover:bg-[var(--raise)] transition-colors border-t border-[var(--hairline)] ${currentLang === 'fr' ? 'text-[color:var(--gold-ink)]' : 'text-[color:var(--ink)]'}`}>Français</button>
                    <button onClick={() => chooseLang('pt')} className={`px-4 py-3 text-left text-xs font-mono tracking-widest hover:bg-[var(--raise)] transition-colors border-t border-[var(--hairline)] ${currentLang === 'pt' ? 'text-[color:var(--gold-ink)]' : 'text-[color:var(--ink)]'}`}>Português</button>
                    <button onClick={() => chooseLang('zh')} className={`px-4 py-3 text-left text-xs font-mono tracking-widest hover:bg-[var(--raise)] transition-colors border-t border-[var(--hairline)] ${currentLang === 'zh' ? 'text-[color:var(--gold-ink)]' : 'text-[color:var(--ink)]'}`}>简体中文</button>
                    <button onClick={() => chooseLang('ja')} className={`px-4 py-3 text-left text-xs font-mono tracking-widest hover:bg-[var(--raise)] transition-colors border-t border-[var(--hairline)] ${currentLang === 'ja' ? 'text-[color:var(--gold-ink)]' : 'text-[color:var(--ink)]'}`}>日本語</button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            
            {/* Two separate things, which the old page conflated into one
                gold button labelled "Launch Wallet" that opened MetaMask.
                Somebody clicking the primary action on a money app wants
                their money, so that is what it does now. Connecting an
                external wallet is still here, as its own control, loaded
                only when someone asks for it. */}
            <div className="flex items-center gap-2 sm:gap-3">
              <WalletConnect />
              <Link
                href="/wallet"
                className="text-[9px] sm:text-[10px] font-mono font-bold tracking-[0.1em] sm:tracking-[0.2em] bg-[var(--gold)] text-[color:var(--ink)] px-3 sm:px-6 py-2 rounded uppercase whitespace-nowrap shadow-[var(--lift-2)] hover:bg-[var(--warn)] transition-colors"
              >
                Launch Wallet
              </Link>
            </div>
          </div>
        </header>

        <div className="w-full bg-[var(--gold-tint)] text-[color:var(--gold-ink)] py-2 overflow-hidden flex items-center whitespace-nowrap z-20 border-y border-[var(--gold-line)]">
          <motion.div animate={{ x: ["0%", "-50%"] }} transition={{ repeat: Infinity, ease: "linear", duration: 30 }} className="flex gap-8 sm:gap-16 text-[10px] sm:text-[11px] font-mono font-black tracking-widest uppercase">
            {[...tickerItems, ...tickerItems].map((item, i) => <span key={i}>{item}</span>)}
          </motion.div>
        </div>

        <main className="p-4 sm:p-6 lg:px-12 lg:py-10 relative z-10 flex-1">
          <div className="max-w-[1800px] mx-auto space-y-6 lg:space-y-10">
            
            <div className="bg-[var(--page)]/80 backdrop-blur-xl border border-[var(--hairline)] rounded-2xl sm:rounded-3xl p-5 sm:p-8 relative overflow-hidden group shadow-[0_0_80px_rgba(0,0,0,0.8)] max-w-4xl mt-0 sm:mt-2 flex flex-col items-center justify-center gap-4 sm:gap-5 text-center mx-auto">
              <div className="absolute top-1/2 left-1/2 w-full lg:w-[80%] h-64 -translate-y-1/2 -translate-x-1/2 bg-gradient-to-r from-[var(--tint-violet)]/40 via-[var(--tint-lilac)]/30 to-transparent blur-[90px]" />
              <div className="relative z-10 inline-flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2 border border-[var(--gold)]/30 rounded-full bg-[var(--page)]/60"><Shield size={12} className="text-[color:var(--gold-ink)] shrink-0" /><span className="text-[12px] sm:text-[13px] text-[color:var(--gold-ink)] font-bold">One KPC is one US dollar.</span></div>
              <div className="relative z-10 w-full max-w-xl aspect-video rounded-[20px] overflow-hidden ring-1 ring-[var(--line)] bg-[var(--tint-lilac)] shadow-[var(--lift-3)]"><video src="/kpc-video.mp4" autoPlay loop muted playsInline className="w-full h-full object-cover scale-105" /></div>
              <div className="relative z-10 flex gap-3 sm:gap-4 w-full justify-center max-w-md">
                <motion.button 
                  onClick={() => {
                    if (!currentUser) {
                      window.location.href = '/auth?redirect_uri=' + encodeURIComponent(window.location.href);
                      return;
                    }
                    setIsBuyModalOpen(true);
                  }}
                  whileHover={{ scale: 1.03 }} 
                  whileTap={{ scale: 0.95 }} 
                  animate={{ boxShadow: ["0px 0px 15px rgba(244, 208, 104, 0.4)", "0px 0px 45px rgba(255, 240, 168, 0.8)", "0px 0px 15px rgba(244, 208, 104, 0.4)"] }} 
                  transition={{ duration: 2, repeat: Infinity }} 
                  className="relative overflow-hidden w-1/2 px-2 sm:px-6 py-3.5 sm:py-4 bg-gradient-to-r from-[var(--gold-ink)] via-[var(--gold-lift)] to-[var(--gold-ink)] bg-[length:200%_auto] text-[color:var(--ink)] rounded-lg cursor-pointer border border-[var(--gold)]/60 font-mono font-black tracking-[0.06em] sm:tracking-[0.2em] text-[10px] sm:text-[11px] uppercase whitespace-nowrap flex items-center justify-center gap-1.5 sm:gap-2"
                >
                  <motion.div className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/70 to-transparent skew-x-[-20deg]" initial={{ left: '-100%' }} animate={{ left: '200%' }} transition={{ repeat: Infinity, duration: 2.5, ease: "linear", repeatDelay: 1 }} />
                  Buy KPC <Zap size={14} className="animate-pulse" />
                </motion.button>
                {/* Was a button that raised a toast saying "Connecting to Explorer
                    Protocol..." and did nothing else. There is no protocol to
                    connect to; the thing it was pretending to open is the
                    Ledger, which is real and public. Now it goes there. */}
                <Link href="/explorer" className="w-1/2 px-2 sm:px-6 py-3.5 sm:py-4 bg-[var(--card)] text-[color:var(--ink)] border border-[var(--hairline)] font-mono font-bold tracking-[0.06em] sm:tracking-[0.2em] text-[10px] sm:text-[11px] uppercase whitespace-nowrap hover:border-[var(--gold)]/50 rounded-lg flex items-center justify-center transition-all">Explore Network</Link>
              </div>
            </div>

            {/* One of five scenes, chosen by the clock: everyone sees the
                same one for three minutes and it moves on by itself. Sits
                under the price and above the stats because it is the offer,
                and the numbers are the proof. */}
            <HeroRotator />

            <div className="grid grid-cols-2 md:grid-cols-4 2xl:grid-cols-8 gap-3 lg:gap-4">
              <StatCard label="Live Price" value={networkStats.price} prefix="$" suffix=" USD" decimals={2} noRoll onClick={() => setActiveDrawer("live_price")} />
              <StatCard label="24h Volume" value={networkStats.volume} prefix="$" isShort onClick={() => setActiveDrawer("volume")} />
              <StatCard label="Market Cap" value={networkStats.marketCap} prefix="$" isShort onClick={() => setActiveDrawer("market_cap")} />
              <StatCard label="Txns Today" value={networkStats.txnsToday} onClick={() => setActiveDrawer("txns")} />
              <StatCard label="Holders" value={networkStats.holders} onClick={() => setActiveDrawer("holders")} />
              {/* Was "Network LIVE/OFFLINE", meaning a public Ethereum RPC
                  answered. Countries is a fact about KobPay. */}
              <StatCard label="Countries" value={networkStats.countries} onClick={() => setActiveDrawer("global")} />
              {/* Was a hardcoded $0.001 of Ethereum gas. transfer_fee_bps is
                  0, so sending really is free, and a true zero is worth more
                  than an invented fraction. */}
              <StatCard label="Send Fee" customValue={<span className="text-[color:var(--good)]">{networkStats.transferFeeBps === 0 ? "FREE" : `${(networkStats.transferFeeBps / 100).toFixed(2)}%`}</span>} onClick={() => setActiveDrawer("fee")} />
              <StatCard label="Circulating" value={networkStats.circulating} suffix="M KPC" decimals={1} onClick={() => setActiveDrawer("circulating")} />
            </div>

            {/* WHAT YOU GET, NOT ONLY WHAT IT IS.
                The page led with the peg, which is the proof rather than the
                offer. A visitor had to click into /savings to learn that
                money sitting here earns. These rates are already live and
                already accruing daily; they were simply not on the page
                anybody lands on. */}
            {savingsProducts.length > 0 && (
              <div>
                <div className="mb-4 sm:mb-6">
                  <h3 className="text-2xl sm:text-3xl font-display font-light tracking-tight mb-1">Money you leave here earns</h3>
                  <p className="text-[13px] text-[color:var(--body)]">Interest is worked out every day, not at the end of the month.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 lg:gap-4">
                  {savingsProducts.map((p) => (
                    <Link
                      key={p.id}
                      href="/savings"
                      className="bg-[var(--card)] border border-[var(--hairline)] rounded-2xl p-5 lg:p-6 flex flex-col gap-3 hover:border-[var(--gold)]/40 hover:-translate-y-1 transition-all duration-300 shadow-lg group"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[15px] font-bold text-[color:var(--ink)]">{p.name}</span>
                        {p.locked && (
                          <span className="text-[9px] font-mono uppercase tracking-[0.15em] text-[color:var(--body)] border border-[var(--line)] rounded-full px-2 py-0.5">
                            Fixed term
                          </span>
                        )}
                      </div>
                      <div className="flex items-baseline gap-1.5">
                        {/* apy_bps is basis points: 800 is 8%. Divided here
                            rather than stored as a percent so the ledger
                            keeps one unit for every rate it holds. */}
                        <span className="font-display text-4xl lg:text-5xl font-light text-[color:var(--gold-ink)] leading-none">
                          {(p.apy_bps / 100).toFixed(p.apy_bps % 100 === 0 ? 0 : 2)}
                        </span>
                        <span className="text-[13px] text-[color:var(--gold-ink)]">% a year</span>
                      </div>
                      <p className="text-[13px] text-[color:var(--body)] leading-relaxed flex-1">{p.blurb}</p>
                      <span className="text-[11px] font-mono uppercase tracking-[0.15em] text-[color:var(--muted)] group-hover:text-[color:var(--gold-ink)] transition-colors">
                        Start saving &rarr;
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8">
              <div className="lg:col-span-8 bg-[var(--card)]/80 backdrop-blur-xl border border-[var(--hairline)] rounded-2xl sm:rounded-[2rem] p-5 sm:p-8 lg:p-10 flex flex-col shadow-2xl">
                <div className="flex justify-between items-center mb-5 sm:mb-8">
                  <div><h3 className="text-2xl sm:text-xl font-display font-light mb-2 flex items-center gap-2 sm:gap-3 tracking-tight"><Activity className="text-[color:var(--gold-ink)]" size={20} /> What a dollar is worth</h3><p className="text-[13px] text-[color:var(--body)]">Local currencies lose value against the dollar. KPC does not.</p></div>
                </div>
                <div className="h-[240px] sm:h-[300px] lg:h-[350px] w-full font-mono text-[9px] sm:text-[10px]">
                  {haveTrend ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartRows}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--muted)" vertical={false} />
                        <XAxis dataKey="day" stroke="var(--body)" />
                        <YAxis stroke="var(--body)" domain={['auto', 'auto']} tickFormatter={(val: number) => `${(val * 100).toFixed(0)}%`} />
                        <Tooltip
                          contentStyle={{ backgroundColor: 'var(--page)', border: '1px solid #26262E' }}
                          formatter={(val) => `${(Number(val) * 100).toFixed(1)}% of starting value`}
                        />
                        <Legend />
                        <Line type="monotone" dataKey="KPC" name="KPC" stroke="var(--gold-ink)" strokeWidth={3} dot={false} isAnimationActive={false} />
                        {rateHistory.map((s, i) => (
                          <Line
                            key={s.currency}
                            type="monotone"
                            dataKey={s.currency}
                            name={s.currency}
                            stroke={colourFor(s.currency, i)}
                            strokeWidth={2}
                            strokeOpacity={0.7}
                            dot={false}
                            isAnimationActive={false}
                            connectNulls
                          />
                        ))}
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    // The honest empty state. The previous version filled this
                    // space with six invented points rather than admit the
                    // series was short.
                    <div className="h-full flex flex-col items-center justify-center text-center gap-3 px-4">
                      <Activity className="text-[color:var(--muted)]" size={40} />
                      <p className="text-[11px] font-mono text-[color:var(--body)] uppercase tracking-widest max-w-xs leading-relaxed">
                        {recordingSince
                          ? `Recording rates since ${new Date(recordingSince).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}. This chart draws once there are enough days to show a direction.`
                          : "This chart draws from rates we record ourselves, once there are enough days of them."}
                      </p>
                      <p className="text-[10px] font-mono text-[color:var(--muted)] uppercase tracking-widest">
                        1 KPC = $1.00 throughout
                      </p>
                    </div>
                  )}
                </div>
                {haveTrend && recordingSince && (
                  <p className="text-[12px] text-[color:var(--muted)] mt-3">
                    Rates recorded by KobPay since {new Date(recordingSince).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} · 100% = value on the first day recorded
                  </p>
                )}
              </div>

              <div className="lg:col-span-4 bg-[var(--card)]/80 border border-[var(--hairline)] rounded-2xl sm:rounded-[2rem] p-5 sm:p-8 flex flex-col shadow-2xl overflow-hidden relative">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[var(--info-tint)] to-transparent opacity-50" />
                <h3 className="text-2xl font-display font-light flex items-center gap-3 mb-6 relative z-10 tracking-tight">
                  <Shield className="text-[color:var(--info)]" size={16} /> The reserve
                </h3>
                <div className="flex-1 flex flex-col gap-4">
                  <div>
                    <p className="text-[9px] font-mono text-[color:var(--body)] uppercase tracking-widest mb-1.5">KPC in existence</p>
                    <p className="text-3xl font-black font-mono text-[color:var(--ink)]">
                      {reserve ? Number(reserve.owed_to_customers ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—"}
                      <span className="text-[color:var(--gold-ink)] text-sm ml-2">KPC</span>
                    </p>
                    <p className="text-[10px] font-mono text-[color:var(--muted)] mt-1">Each one is a dollar we owe somebody</p>
                  </div>

                  <div className="border-t border-[var(--hairline)] pt-4">
                    <p className="text-[12px] text-[color:var(--body)] mb-1.5">Money held to back it</p>
                    <p className="text-3xl font-black font-mono text-[color:var(--ink)]">
                      <span className="text-[color:var(--good)] text-sm mr-1">$</span>
                      {reserve ? Number(reserve.backing_total ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—"}
                    </p>
                  </div>

                  <div className="border-t border-[var(--hairline)] pt-4">
                    <p className="text-[9px] font-mono text-[color:var(--body)] uppercase tracking-widest mb-1.5">Cover</p>
                    {(() => {
                      // Below 100 the reserve does not cover what is owed, and
                      // that has to look like what it is rather than being
                      // coloured green because it is our own number.
                      const c = reserve?.coverage_percent == null ? null : Number(reserve.coverage_percent);
                      const tone = c == null ? "text-[color:var(--body)]" : c >= 100 ? "text-[color:var(--good)]" : "text-[color:var(--bad)]";
                      return (
                        <>
                          <p className={`text-3xl font-black font-mono ${tone}`}>
                            {c == null ? "—" : `${c.toFixed(2)}%`}
                          </p>
                          <p className="text-[10px] font-mono text-[color:var(--muted)] mt-1">
                            {c == null ? "No KPC issued yet"
                              : c >= 100 ? "Every KPC is covered"
                              : "Backing is short of what is owed"}
                          </p>
                        </>
                      );
                    })()}
                  </div>

                  <Link
                    href="/explorer"
                    className="mt-auto flex items-center justify-center gap-2 py-3 border border-[var(--hairline)] rounded-xl text-[10px] font-mono uppercase tracking-widest text-[color:var(--body)] hover:border-[var(--gold)]/40 hover:text-[color:var(--ink)] transition-colors"
                  >
                    See every account <ChevronRight size={12} />
                  </Link>
                </div>
              </div>
            </div>

            <div className="pb-8 sm:pb-12 pt-2 sm:pt-4">
              <div className="flex items-center gap-3 sm:gap-4 mb-5 sm:mb-8"><Layers className="text-[color:var(--gold-ink)] shrink-0" /><h2 className="text-2xl sm:text-2xl lg:text-3xl font-display font-light text-[color:var(--ink)] tracking-tight">{t.infrastructure}</h2></div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                {/* These four counters are why this section read badly: the
                    card claiming global reach printed 1, and the card about
                    paying printed 0.

                    "Currencies 1" came from currencies_supported — what you
                    can FUND in, which is Paystack/GHS only. The card is
                    about sending, so it now shows countries reached.

                    "Stability 100%" was a hardcoded 100 presented as a
                    measurement. The peg is the honest version of that claim.

                    "Merchants 0" was true and will stay 0 until the first
                    business signs up. A traction counter on a pre-launch
                    page measures the wrong thing, so this shows what the
                    product does — merchant fee capped at 1% — which is a
                    fact from platform_settings, not a number waiting to
                    grow. Apps stays a real count: 2 is small but true. */}
                <WhyCard art={[{ src: "/hero/send-globally-1.webp", at: "62% 55%" }, { src: "/hero/send-globally-5.webp", at: "66% 55%" }, { src: "/hero/send-globally-2.webp", at: "60% 55%" }, { src: "/hero/send-globally-3.webp", at: "62% 55%" }]} tint="--tint-peri"  index={0} icon={<Globe2 size={24} className="text-[color:var(--info)]" />} title="Send Globally" desc="All you need is their phone number. No bank account, no fee." statLabel="Countries" statValue={networkStats.countries} onClick={() => setActiveDrawer("global")} />
                <WhyCard art={[{ src: "/hero/protect-savings-2.webp", at: "72% 50%" }, { src: "/hero/protect-savings-1.webp", at: "55% 58%" }, { src: "/hero/protect-savings-3.webp", at: "52% 55%" }]} tint="--tint-coral"  index={1} icon={<Shield size={24} className="text-[color:var(--gold-ink)]" />} title="Protect Savings" desc="Hold your money as dollars so it keeps its value." statLabel="Backed at" statText="$1.00" onClick={() => setActiveDrawer("hedge")} />
                <WhyCard art={[{ src: "/hero/earn-daily-1.webp", at: "58% 55%" }, { src: "/hero/earn-daily-2.webp", at: "60% 55%" }, { src: "/hero/savings.webp", at: "62% 50%" }]} tint="--tint-lilac"  index={2} icon={<TrendingUp size={24} className="text-[color:var(--good)]" />} title="Earn Daily" desc="Collect KC points as you use KobPay, and swap them for KPC." statLabel="Live Apps" statValue={networkStats.activeApps} onClick={() => setActiveDrawer("earn")} />
                <WhyCard art={[{ src: "/hero/universal-pay-1.webp", at: "62% 55%" }, { src: "/hero/universal-pay-3.webp", at: "66% 58%" }, { src: "/hero/universal-pay-2.webp", at: "62% 52%" }, { src: "/hero/universal-pay-4.webp", at: "58% 55%" }, { src: "/hero/universal-pay-5.webp", at: "70% 55%" }]} tint="--tint-blush"  index={3} icon={<ShoppingCart size={24} className="text-[color:var(--accent)]" />} title="Universal Pay" desc="One balance that works across every shop and app on KobPay." statLabel={networkStats.merchants > 0 ? "Businesses" : "Merchant fee"} statValue={networkStats.merchants > 0 ? networkStats.merchants : undefined} statText={networkStats.merchants > 0 ? undefined : "1%"} onClick={() => setActiveDrawer("pay")} />
              </div>
            </div>
          </div>
        </main>
      </div>

      <AnimatePresence>
        {activeDrawer && activeDrawerData && (
          <><motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-[var(--page)]/70 backdrop-blur-sm z-[90]" onClick={() => setActiveDrawer(null)} />
          <motion.div initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 25, stiffness: 200 }} className="fixed right-0 top-0 bottom-0 w-full sm:w-[450px] bg-[var(--card)] border-l border-[var(--hairline)] z-[100] shadow-2xl flex flex-col">
            <div className="p-5 sm:p-8 border-b border-[var(--hairline)] flex items-start justify-between bg-[var(--card)]/90 backdrop-blur-md">
              <div className="flex gap-4 items-center"><div className={`w-12 h-12 rounded-xl flex items-center justify-center border ${activeDrawerData.bg} ${activeDrawerData.border}`}>{activeDrawerData.icon}</div><div><h3 className="text-2xl font-display font-light text-[color:var(--ink)] tracking-tight">{activeDrawerData.title}</h3><p className={`text-[10px] font-mono tracking-[0.2em] uppercase mt-1 ${activeDrawerData.color}`}>{activeDrawerData.subtitle}</p></div></div>
              <button onClick={() => setActiveDrawer(null)} className="text-[color:var(--body)] hover:text-[color:var(--ink)] p-2 bg-[var(--raise)] rounded-full"><X size={20} /></button>
            </div>
            <div className="p-5 sm:p-8 flex-1 overflow-y-auto"><p className="text-xs text-[color:var(--body)] font-mono leading-relaxed uppercase tracking-widest bg-[var(--page)] p-5 rounded-2xl border border-[var(--hairline)] mb-8">{activeDrawerData.details}</p><div className="space-y-4">{activeDrawerData.metrics.length > 0 && (<h4 className="text-[10px] font-mono text-[color:var(--ink)] tracking-[0.3em] uppercase flex items-center gap-2"><Server size={12} /> Live Metrics</h4>)}{activeDrawerData.metrics.map((m: any, i: number) => (<div key={i} className="bg-[var(--page)] border border-[var(--hairline)] p-4 rounded-xl flex justify-between items-center group hover:border-[var(--gold)]/30 transition-colors"><span className="text-[9px] font-mono text-[color:var(--body)] uppercase">{m.label}</span><span className="text-sm font-black font-mono text-[color:var(--ink)]">{m.value}</span></div>))}</div></div>
            <div className="p-5 sm:p-8 border-t border-[var(--hairline)] bg-[var(--card)]">
              <button onClick={handleExecuteFunction} className="w-full py-4 bg-[var(--gold)] text-[color:var(--ink)] font-black font-mono text-[10px] uppercase rounded flex items-center justify-center gap-2 shadow-lg hover:bg-[var(--warn)] transition-all">
                Execute Function <ChevronRight size={14} />
              </button>
            </div>
          </motion.div></>
        )}
      </AnimatePresence>

      <KobBotChat />
      {isBuyModalOpen && currentUser && (
  <BuyKpcModal
    accessToken={currentUser.accessToken}
    onClose={() => setIsBuyModalOpen(false)}
  />
)}
    </div>
  );
}

// --- COMPONENTS ---
function NavGroup({ label }: { label: string }) {
  return (
    <p className="px-3 lg:px-4 pt-3 lg:pt-4 pb-1 text-[9px] font-mono font-bold uppercase tracking-[0.2em] text-[color:var(--muted)]">
      {label}
    </p>
  );
}

function NavItem({ icon, label, active = false, onClick, href = "#" }: { icon: React.ReactNode, label: string, active?: boolean, onClick?: () => void, href?: string }) {
  return (
    <Link 
      href={href} 
      onClick={onClick} 
      className={`w-full flex items-center gap-3 lg:gap-4 px-3 lg:px-4 py-2.5 lg:py-3 rounded-lg transition-all ${active ? 'bg-[var(--gold)]/10 text-[color:var(--gold-ink)] border border-[var(--gold)]/20' : 'text-[color:var(--body)] border border-transparent hover:bg-[var(--raise)] hover:text-[color:var(--ink)]'}`}
    >
      {icon}<span className="text-[11px] font-mono font-bold uppercase tracking-[0.15em]">{label}</span>
    </Link>
  );
}

// noRoll exists for one reason: the peg. RollingNum counts up from zero, so
// a card showing $1.00 renders $0.43, $0.96, $0.99 on its way there. For a
// unit whose whole claim is that it is always one dollar, that is the page
// displaying KPC off-peg for a second every time it loads — and longer on a
// slow phone, which is most of them. Counts can animate; the peg cannot.
function StatCard({ label, value, prefix = "", suffix = "", customValue, isShort = false, decimals = 0, noRoll = false, onClick }: any) {
  return (
    <div onClick={onClick} className="bg-[var(--card)]/90 backdrop-blur-md border border-[var(--hairline)] p-4 lg:p-5 rounded-2xl flex flex-col justify-between group hover:border-[var(--gold)]/30 hover:-translate-y-1 transition-all duration-300 shadow-lg cursor-pointer overflow-hidden">
      <span className="text-[9px] font-mono text-[color:var(--body)] uppercase tracking-[0.15em] whitespace-nowrap group-hover:text-[color:var(--ink)] transition-colors">{label}</span>
      <div className="text-sm md:text-base 2xl:text-xl font-black mt-2 lg:mt-3 text-[color:var(--ink)] tracking-tighter group-hover:text-[color:var(--gold-ink)] transition-colors flex items-baseline gap-0.5">
        {customValue ? customValue : (<>{prefix}{isShort ? <span className="font-mono">{(value / 1000000).toFixed(2)}M</span> : noRoll ? <span className="font-mono">{Number(value).toFixed(decimals)}</span> : <RollingNum value={value} decimals={decimals} />}<span className="text-[8px] xl:text-[10px] text-[color:var(--gold-ink)] whitespace-nowrap ml-0.5">{suffix}</span></>)}
      </div>
    </div>
  );
}

// statText renders a stat that is not a count — a peg, a rate, a fee. Without
// it every stat had to be a number, which is how "Stability" ended up as a
// hardcoded 100 dressed as a measurement.
/**
 * One of the four cards under "What you can do".
 *
 * Each one is headed by a band of flat colour with a cut-out standing in it
 * — the same cut-outs the hero uses, which were drawn for those scenes and
 * were otherwise doing nothing on four screens out of five. A ghost of the
 * icon, which is what used to sit here, is decoration; a cloud, a coin, a
 * sparrow and a tram are pictures of the thing the card is about.
 *
 * The icon tile straddles the join, which is what stops the band reading as
 * a separate object stuck on top of the card.
 */
function WhyCard({ index = 0, icon, title, desc, statLabel, statValue, statText, statSuffix = "", onClick, art = [], tint = "--tint-lilac" }: any) {
  // Where in the pool this card starts. Picked once, on mount, so two people
  // loading the page at the same moment are not looking at the same four
  // pictures — the point of a pool is that the page is never quite the same
  // page twice.
  const [shot, setShot] = useState(0);
  useEffect(() => {
    if (art.length < 2) return;
    setShot(Math.floor(Math.random() * art.length));
  }, [art.length]);

  // And then it keeps moving. The hero holds a scene for an hour because it
  // is one big statement; these are small and there are four of them, so
  // they turn over in seconds, staggered, so the page always has something
  // moving in it without anything ever demanding to be watched.
  useEffect(() => {
    if (art.length < 2) return;
    const id = setInterval(() => setShot((n) => (n + 1) % art.length), 7000 + index * 900);
    return () => clearInterval(id);
  }, [art.length, index]);

  const current = art[shot % (art.length || 1)];

  return (
    <div onClick={onClick} className="bg-[var(--card)] border border-[var(--hairline)] rounded-2xl sm:rounded-[2rem] flex flex-col group hover:-translate-y-1 hover:border-[var(--gold)]/30 transition-all duration-300 shadow-[var(--lift-2)] hover:shadow-[var(--lift-3)] cursor-pointer relative overflow-hidden min-h-[200px] sm:min-h-[300px] h-full">
      <div className="relative h-36 shrink-0 overflow-hidden" style={{ background: `var(${tint})` }}>
        <AnimatePresence mode="sync">
          {current && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <motion.img
              key={current.src}
              src={current.src}
              alt=""
              aria-hidden
              className={`absolute inset-0 w-full h-full ${current.fit === "contain" ? "object-contain p-3" : "object-cover"}`}
              style={current.fit === "contain" ? undefined : { objectPosition: current.at ?? "68% 50%" }}
              initial={{ opacity: 0, scale: 1.1 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              // The fade is quick, the zoom is not: it carries on for the
              // whole time the picture is up, so the card is never a still.
              transition={{ opacity: { duration: 1.2, ease: "easeInOut" }, scale: { duration: 9.5, ease: "linear" } }}
            />
          )}
        </AnimatePresence>
      </div>

      <div className="px-6 lg:px-8 pb-6 lg:pb-8 flex flex-col flex-1">
        <div className="w-12 h-12 rounded-2xl bg-[var(--card)] flex items-center justify-center -mt-6 mb-5 ring-1 ring-[var(--hairline)] shadow-[var(--lift-1)] relative z-10">{icon}</div>
        <div className="flex-1">
          <h3 className="text-2xl xl:text-lg font-display font-light mb-3 text-[color:var(--ink)] tracking-tight">{title}</h3>
          <p className="text-[13px] text-[color:var(--body)] leading-relaxed">{desc}</p>
        </div>
        <div className="mt-auto pt-5 border-t border-[var(--hairline)] flex justify-between items-end">
          <span className="text-[9px] font-mono text-[color:var(--muted)] uppercase tracking-[0.08em]">{statLabel}</span>
          <span className="text-xl xl:text-2xl font-black tracking-tighter text-[color:var(--ink)] group-hover:text-[color:var(--gold-ink)] transition-colors tabular-nums">
            {statText ? statText : <><RollingNum value={statValue ?? 0} decimals={(statValue ?? 0) % 1 !== 0 ? 1 : 0} />{statSuffix}</>}
          </span>
        </div>
      </div>
    </div>
  );
}

const KobBotAvatar = ({ className = "w-full h-full" }: { className?: string }) => (
  <svg viewBox="0 0 100 100" className={className} xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="gold-grad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="var(--gold-ink)" />
        <stop offset="50%" stopColor="var(--gold-ink)" />
        <stop offset="100%" stopColor="var(--gold-ink)" />
      </linearGradient>
      <linearGradient id="bg-grad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="var(--muted)" />
        <stop offset="100%" stopColor="var(--ink)" />
      </linearGradient>
      <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="2" result="blur" />
        <feComposite in="SourceGraphic" in2="blur" operator="over" />
      </filter>
    </defs>
    <circle cx="50" cy="50" r="48" fill="url(#bg-grad)" stroke="url(#gold-grad)" strokeWidth="2" />
    <circle cx="50" cy="50" r="42" fill="none" stroke="var(--gold-ink)" strokeWidth="0.5" strokeDasharray="4 2" opacity="0.4"/>
    <path d="M 50 12 L 50 25 L 35 25 L 35 35" fill="none" stroke="url(#gold-grad)" strokeWidth="1" />
    <circle cx="50" cy="12" r="1.5" fill="var(--gold-ink)" />
    <circle cx="35" cy="35" r="1.5" fill="var(--gold-ink)" />
    <path d="M 50 12 L 50 25 L 65 25 L 65 35" fill="none" stroke="url(#gold-grad)" strokeWidth="1" />
    <circle cx="65" cy="35" r="1.5" fill="var(--gold-ink)" />
    <path d="M 15 50 L 25 50 L 25 65 L 35 65" fill="none" stroke="url(#gold-grad)" strokeWidth="1" opacity="0.7"/>
    <circle cx="15" cy="50" r="1.5" fill="var(--gold-ink)" />
    <path d="M 85 50 L 75 50 L 75 65 L 65 65" fill="none" stroke="url(#gold-grad)" strokeWidth="1" opacity="0.7"/>
    <circle cx="85" cy="50" r="1.5" fill="var(--gold-ink)" />
    <path d="M 38 32 L 38 68 L 44 68 L 44 52 L 55 68 L 64 68 L 49 48 L 64 32 L 55 32 L 44 45 L 44 32 Z" fill="url(#gold-grad)" filter="url(#glow)"/>
    <rect x="33" y="46" width="4" height="2" fill="#FFF" filter="url(#glow)" />
    <rect x="63" y="46" width="4" height="2" fill="#FFF" filter="url(#glow)" />
    <path d="M 40 76 L 60 76 L 56 82 L 44 82 Z" fill="url(#gold-grad)" />
  </svg>
);

function KobBotChat() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<{role: string, content: string}[]>([{ role: 'model', content: "Hi, I am KobBot. Ask me anything about sending money, saving, or your balance." }]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim()) return;
    const userText = input;
    setInput("");
    
    const newMessages = [...messages, { role: 'user', content: userText }];
    setMessages(newMessages);
    setIsLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: userText,
          history: messages.map(m => ({ role: m.role, parts: [{ text: m.content }] }))
        }),
      });

      const data = await response.json();
      if (data.error) throw new Error(data.error);

      setMessages(prev => [...prev, { role: 'model', content: data.text }]);
    } catch (error) {
      console.error(error);
      toast.error("KobBot connection lost.");
      setMessages(prev => [...prev, { role: 'model', content: "I could not reach my brain just then. Try asking again." }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <motion.button 
        onClick={() => setIsOpen(!isOpen)}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        // Lifted clear of the bottom bar on phones. The bar is 56px plus the
        // home-indicator inset, so 96px leaves a thumb's worth of gap; on
        // desktop there is no bar and it returns to where it was.
        className="fixed bottom-24 md:bottom-8 right-6 md:right-8 w-14 h-14 bg-gradient-to-br from-[var(--card)] to-[var(--page)] rounded-full shadow-[var(--lift-2)] flex items-center justify-center z-[100] overflow-hidden border border-[var(--gold)]/30"
      >
        {isOpen ? <X size={24} className="text-[color:var(--gold-ink)]" /> : <KobBotAvatar className="w-12 h-12 drop-shadow-[var(--lift-2)]" />}
      </motion.button>

      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.2 }}
          // Same lift, and a width that cannot exceed the screen — 350px was
          // wider than a 320px phone.
          className="fixed bottom-40 md:bottom-28 right-6 md:right-8 w-[min(350px,calc(100vw-3rem))] h-[500px] max-h-[calc(100dvh-230px)] md:max-h-[calc(100vh-140px)] bg-[var(--card)]/95 backdrop-blur-xl border border-[var(--hairline)] rounded-2xl shadow-[0_0_40px_rgba(0,0,0,0.8)] z-[100] flex flex-col overflow-hidden"
          >
            <div className="p-4 border-b border-[var(--hairline)] bg-[var(--page)]/50 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-[var(--page)] border border-[var(--line)] flex items-center justify-center overflow-hidden shrink-0 shadow-[var(--lift-2)]">
                  <KobBotAvatar className="w-full h-full scale-110" />
                </div>
                <div>
                  <div className="font-mono font-bold text-[color:var(--ink)] tracking-widest text-xs uppercase flex items-center gap-2">
                    KobBot 2.0 <div className="w-1.5 h-1.5 bg-[var(--good)] rounded-full animate-pulse shadow-[0_0_8px_#2ECC71]" />
                  </div>
                  <div className="text-[9px] font-mono text-[color:var(--body)] tracking-widest uppercase mt-0.5">Your money assistant</div>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 [&::-webkit-scrollbar]:hidden">
              {messages.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] p-3 rounded-xl text-xs font-mono leading-relaxed ${
                    msg.role === 'user' 
                      ? 'bg-[var(--gold)]/20 text-[color:var(--gold-ink)] border border-[var(--gold)]/30 rounded-br-none' 
                      : 'bg-[var(--raise)] text-[color:var(--ink)] border border-[var(--line)] rounded-bl-none'
                  }`}>
                    {msg.content}
                  </div>
                </div>
              ))}
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-[var(--raise)] text-[color:var(--body)] p-3 rounded-xl rounded-bl-none border border-[var(--line)] flex items-center gap-2">
                    <Loader2 size={14} className="animate-spin" /> <span className="text-[10px] font-mono tracking-widest uppercase">Processing...</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="p-4 border-t border-[var(--hairline)] bg-[var(--page)]/50 flex gap-2">
              <input 
                type="text" 
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                placeholder="Query network data..."
                className="flex-1 bg-[var(--card)] border border-[var(--line)] rounded-lg px-4 py-2 text-xs font-mono text-[color:var(--ink)] outline-none focus:border-[var(--gold)]/50 transition-colors"
              />
              <button 
                onClick={handleSend}
                disabled={isLoading || !input.trim()}
                className="bg-[var(--gold)] text-[color:var(--ink)] p-2 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-[var(--warn)] transition-colors flex items-center justify-center w-10"
              >
                <Send size={16} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}