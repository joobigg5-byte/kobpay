"use client";

// Every hero scene on one screen, in the order they rotate. Not linked from
// anywhere — it exists so the five can be judged against each other instead
// of three minutes apart.

import { SCENES, HeroScene, sceneIndexFor } from "../components/HeroRotator";

export default function HeroPreview() {
  return (
    <div className="min-h-screen bg-[var(--page)] px-4 py-8">
      <div className="max-w-5xl mx-auto">
        <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[color:var(--muted)] mb-6">
          Hero scenes · slot right now is {sceneIndexFor(Date.now())}
        </p>
        {SCENES.map((s) => (
          <div key={s.id}>
            <p className="font-mono text-[10px] text-[color:var(--gold-ink)] mb-2">
              {s.id}
              {s.illustration ? "" : " — no artwork yet, out of rotation"}
            </p>
            <HeroScene scene={s} />
          </div>
        ))}
      </div>
    </div>
  );
}
