"use client";

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import AppMenu from '../components/AppMenu';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowLeft, Layers, Plus, Bot, Gamepad2, 
  Store, Home, Zap, X, Code, Rocket, LucideIcon 
} from 'lucide-react';
import toast, { Toaster } from 'react-hot-toast';
import { supabase } from '../lib/supabaseClient';

// --- TYPE DEFINITION ---
interface DApp {
  id: number;
  name: string;
  desc: string;
  icon: LucideIcon; // This tells TS to expect a Lucide Component
  color: string;
  border: string;
}

// WHAT WAS WRONG HERE, TWICE.
//
// First this was a hardcoded array of four apps. Then 036 removed them on the
// grounds that they "do not exist" — which was wrong. That read public.apps,
// which lists apps registered on the PAYMENT RAIL with an API key, and
// treated it as a list of apps that are real. KobBot, KobPlay, Ready Markets,
// iGit, GitY, TheOb and WittyHub are real; most are simply not wired to the
// rail yet.
//
// The directory now reads app_catalog, where those are two separate facts:
// being in the catalog means the app exists, and takes_kpc means it can
// accept KPC today. An app can be live without taking KPC, and saying so is
// more useful than hiding the gap — it is the integration backlog. (037)
const INITIAL_DAPPS: DApp[] = [];

type CatalogApp = {
  slug: string; name: string; url: string | null; tagline: string | null;
  category: string | null; parent_slug: string | null; takes_kpc: boolean;
};

export default function EcosystemPage() {
  const [dapps, setDapps] = useState<DApp[]>(INITIAL_DAPPS);
  const [catalog, setCatalog] = useState<CatalogApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [isStaff, setIsStaff] = useState(false);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [newAppName, setNewAppName] = useState("");
  const [newAppUrl, setNewAppUrl] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    supabase.rpc("public_catalog").then(({ data }) => {
      const list = (data as { apps?: CatalogApp[] } | null)?.apps ?? [];
      setCatalog(list);
      setDapps(
        list.map((a, i) => ({
          id: i + 1,
          name: a.name,
          desc: a.tagline ?? "",
          icon: Rocket,
          color: "text-[color:var(--gold-ink)]",
          border: "hover:border-[var(--gold)]",
        })),
      );
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    load();
    // Wait for the session before am_i_staff, or it goes out as anon.
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) return;
      supabase.rpc("am_i_staff").then(({ data: staff }) => setIsStaff(Boolean(staff)));
    });
  }, [load]);

  // This used to push onto React state and say "added to this session" — the
  // entry disappeared on reload, so the form never actually added anything.
  const addApp = async () => {
    const name = newAppName.trim();
    if (!name || saving) return;
    setSaving(true);
    const { error } = await supabase.rpc("admin_save_app", {
      p_slug: name,
      p_name: name,
      p_url: newAppUrl.trim() || null,
    });
    setSaving(false);
    if (error) {
      toast.error(
        /url_check/i.test(error.message)
          ? "That link does not look right. It needs to start with https://"
          : error.message,
        { style: { background: 'var(--bad)', color: 'var(--ink)', fontWeight: 'bold', fontSize: '12px', fontFamily: 'monospace' } },
      );
      return;
    }
    setNewAppName("");
    setNewAppUrl("");
    setIsAdminOpen(false);
    load();
    toast.success(`${name} added`, {
      style: { background: 'var(--good)', color: 'var(--ink)', fontWeight: 'bold', fontSize: '12px', fontFamily: 'monospace' }
    });
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--page)] text-[color:var(--ink)] p-4 lg:p-6 lg:p-10 font-sans relative">
      <Toaster position="top-center" />

      {/* --- HEADER SECTION --- */}
      <div className="max-w-[1400px] mx-auto">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-12">
          <div className="flex items-center gap-4">
            <Link href="/" className="p-3 bg-[var(--card)] rounded-xl border border-[var(--hairline)] hover:border-[var(--gold)] transition-colors">
              <ArrowLeft size={20} />
            </Link>
            <AppMenu />
            <div>
              <h1 className="font-display text-4xl font-light tracking-tight flex items-center gap-3">
                <Layers className="text-[color:var(--gold-ink)]" size={28} /> Apps that take KPC
              </h1>
              <p className="text-[10px] font-mono text-[color:var(--body)] uppercase tracking-[0.3em] mt-1">Verified Protocol Directory</p>
            </div>
          </div>

          <button 
            onClick={() => setIsAdminOpen(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-[var(--card)] border border-[var(--hairline)] rounded-full text-[10px] font-mono font-bold uppercase tracking-widest hover:bg-[var(--raise)] hover:border-[var(--gold)] transition-all shadow-[var(--lift-2)]"
          >
            <Plus size={14} className="text-[color:var(--gold-ink)]" /> Register Protocol
          </button>
        </div>

        {/* --- DYNAMIC APP GRID --- */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
          <AnimatePresence>
            {!loading && dapps.length === 0 && (
              <div className="col-span-full bg-[var(--card)] border border-[var(--hairline)] rounded-2xl p-8 text-center">
                <p className="text-[13px] text-[color:var(--body)] leading-relaxed">
                  No apps have joined yet. When one does, it appears here.
                </p>
              </div>
            )}
            {catalog.map((app) => {
              const Icon = Rocket;
              const children = catalog.filter((c) => c.parent_slug === app.slug);
              if (app.parent_slug) return null; // rendered under its hub
              return (
                <motion.div
                  key={app.slug}
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className={`bg-[var(--card)]/60 backdrop-blur-xl border border-[var(--hairline)] p-8 rounded-[2rem] transition-all duration-300 group cursor-pointer hover:-translate-y-2 hover:border-[var(--gold)]/50 relative overflow-hidden shadow-2xl`}
                >
                  {/* Background Watermark Icon */}
                  <div className="absolute top-0 right-0 p-6 opacity-[0.03] group-hover:opacity-10 transition-opacity">
                    <Icon size={120} />
                  </div>
                  
                  {/* Primary Icon */}
                  <div className={`w-14 h-14 bg-[var(--page)] rounded-2xl flex items-center justify-center mb-6 border border-[var(--line)] group-hover:scale-110 transition-transform text-[color:var(--gold-ink)]`}>
                    <Icon size={28} />
                  </div>

                  <h3 className="text-2xl font-display font-light text-[color:var(--ink)] mb-2 tracking-tight">{app.name}</h3>
                  <p className="text-[10px] font-mono text-[color:var(--body)] uppercase leading-relaxed mb-4 min-h-[2.5rem]">
                    {app.tagline ?? (children.length > 0
                      ? `Home to ${children.length} app${children.length === 1 ? "" : "s"}.`
                      : "")}
                  </p>

                  {/* The apps a hub carries, so a hub reads as a hub. */}
                  {children.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-4">
                      {children.slice(0, 12).map((c) => (
                        <span key={c.slug} className="text-[8px] font-mono uppercase tracking-[0.1em] px-2 py-1 rounded bg-[var(--raise)] text-[color:var(--body)]">
                          {c.name}
                        </span>
                      ))}
                      {children.length > 12 && (
                        <span className="text-[8px] font-mono uppercase tracking-[0.1em] px-2 py-1 text-[color:var(--muted)]">
                          +{children.length - 12} more
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-6 border-t border-[var(--hairline)] gap-3">
                    {/* Being live and taking KPC are different facts. */}
                    <span className={`text-[9px] font-mono flex items-center gap-1.5 uppercase tracking-widest ${app.takes_kpc ? "text-[color:var(--good)]" : "text-[color:var(--body)]"}`}>
                      <Zap size={10} className={app.takes_kpc ? "fill-[var(--good)]" : ""} />
                      {app.takes_kpc ? "Takes KPC" : "Not on KobPay yet"}
                    </span>
                    {app.url ? (
                      <a
                        href={app.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[9px] font-mono font-bold text-[color:var(--gold-ink)] uppercase tracking-[0.2em] group-hover:underline shrink-0"
                      >
                        Open
                      </a>
                    ) : (
                      <span className="text-[9px] font-mono text-[color:var(--muted)] uppercase tracking-[0.2em] shrink-0">
                        No link yet
                      </span>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      </div>

      {/* --- ADMIN SLIDE-OUT PANEL --- */}
      <AnimatePresence>
        {isAdminOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }} 
              className="fixed inset-0 bg-[var(--page)]/80 backdrop-blur-sm z-[100]" 
              onClick={() => setIsAdminOpen(false)} 
            />
            <motion.div 
              initial={{ x: '100%' }} 
              animate={{ x: 0 }} 
              exit={{ x: '100%' }} 
              className="fixed right-0 top-0 bottom-0 w-full max-w-md bg-[var(--card)] border-l border-[var(--hairline)] z-[101] p-10 shadow-2xl"
            >
              <div className="flex justify-between items-center mb-10">
                <h2 className="text-2xl font-display font-light flex items-center gap-3 tracking-tight">
                  <Code className="text-[color:var(--gold-ink)]" /> Deployment Registry
                </h2>
                <button onClick={() => setIsAdminOpen(false)} className="text-[color:var(--body)] hover:text-[color:var(--ink)] transition-colors">
                  <X size={20} />
                </button>
              </div>
              
              <div className="space-y-8">
                <div>
                  <label className="text-[10px] font-mono text-[color:var(--body)] uppercase tracking-[0.3em] block mb-4">Protocol Identifier</label>
                  <input 
                    autoFocus
                    value={newAppName}
                    onChange={(e) => setNewAppName(e.target.value)}
                    placeholder="E.G. KOB-LENDING"
                    className="w-full bg-[var(--page)] border border-[var(--line)] rounded-xl px-5 py-4 text-xs font-mono text-[color:var(--ink)] focus:border-[var(--gold)] outline-none transition-all placeholder:text-[color:var(--muted)]"
                  />
                </div>
                
                <div className="p-6 bg-[var(--page)] border border-dashed border-[var(--line)] rounded-2xl">
                  <p className="text-[12px] text-[color:var(--body)] leading-relaxed">
                    A preview, visible only to you.
                  </p>
                </div>

                <button 
                  onClick={addApp}
                  className="w-full py-5 bg-[var(--gold)] text-[color:var(--ink)] font-black font-mono text-[11px] uppercase tracking-[0.2em] rounded-xl hover:bg-[var(--warn)] transition-all shadow-[var(--lift-2)]"
                >
                  Add this app
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}