"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ESTIMATE_NOTE, STARTER_CHIPS, type Answer } from "@/lib/chat/answer";

type Msg = { from: "me"; text: string } | { from: "bot"; answer: Answer };

/** Ask-a-question chat: prepared answers filled with our own figures, each with source and date. No account, nothing stored. */
export default function ChatSheet() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs, busy, open]);
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // The map page has its own bottom sheets; the chat stays off it until it is designed together with them.
  if (pathname === "/map" || pathname.startsWith("/map/")) return null;

  async function ask(text: string) {
    const question = text.trim();
    if (question.length < 2 || busy) return;
    setQ("");
    setMsgs((m) => [...m, { from: "me", text: question }]);
    setBusy(true);
    try {
      const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: question }) });
      if (res.status === 429) {
        setMsgs((m) => [...m, { from: "bot", answer: { intent: "unknown", text: "You have asked a lot in a short time. Please wait a moment and try again.", sources: [], links: [], chips: [] } }]);
      } else if (!res.ok) {
        throw new Error(String(res.status));
      } else {
        const d = (await res.json()) as { answer: Answer };
        setMsgs((m) => [...m, { from: "bot", answer: d.answer }]);
      }
    } catch {
      setMsgs((m) => [...m, { from: "bot", answer: { intent: "unknown", text: "Something went wrong. Please try again.", sources: [], links: [], chips: STARTER_CHIPS.slice(0, 3) } }]);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} aria-label="Ask a question"
        className="fixed bottom-4 end-4 z-40 inline-flex min-h-12 items-center gap-2 rounded-full bg-[var(--accent)] px-4 text-sm font-medium text-white shadow-lg">
        <span aria-hidden>?</span> Ask
      </button>
    );
  }

  return (
    <div role="dialog" aria-label="Ask a question" className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-2xl border border-[var(--border)] bg-[var(--panel)] shadow-2xl sm:inset-x-auto sm:end-4 sm:bottom-4 sm:w-[24rem] sm:rounded-2xl">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
        <div>
          <p className="text-sm font-medium">Ask about Dubai property</p>
          <p className="text-xs text-[var(--muted)]">Answers come from our own data, with source and date.</p>
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="min-h-10 min-w-10 rounded-md text-lg text-[var(--muted)] hover:bg-[var(--grid)]">×</button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3" aria-live="polite">
        {msgs.length === 0 && (
          <div>
            <p className="mb-2 text-sm">Try one of these:</p>
            <Chips items={STARTER_CHIPS} onPick={ask} />
          </div>
        )}
        {msgs.map((m, i) => m.from === "me"
          ? <p key={i} className="ms-8 rounded-lg bg-[var(--grid)] px-3 py-2 text-sm">{m.text}</p>
          : <AnswerCard key={i} a={m.answer} onPick={ask} last={i === msgs.length - 1} />)}
        {busy && <p className="text-sm text-[var(--muted)]">Looking it up…</p>}
        <div ref={endRef} />
      </div>

      <form onSubmit={(e) => { e.preventDefault(); void ask(q); }} className="border-t border-[var(--border)] p-3">
        <div className="flex gap-2">
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} placeholder="e.g. Rent in JVC"
            className="min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3" aria-label="Your question" />
          <button type="submit" disabled={busy || q.trim().length < 2} className="min-h-11 rounded-md bg-[var(--accent)] px-4 text-sm font-medium text-white disabled:opacity-50">Ask</button>
        </div>
        <p className="mt-2 text-[11px] text-[var(--muted)]">Please don&apos;t type personal details. Questions are not saved with your name. Not financial or legal advice.</p>
      </form>
    </div>
  );
}

function Chips({ items, onPick }: { items: string[]; onPick: (q: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((c) => <button key={c} type="button" onClick={() => onPick(c)} className="min-h-9 rounded-full border border-[var(--border)] px-3 text-xs hover:border-[var(--accent)]">{c}</button>)}
    </div>
  );
}

function AnswerCard({ a, onPick, last }: { a: Answer; onPick: (q: string) => void; last: boolean }) {
  return (
    <div className="me-4 space-y-2 rounded-lg border border-[var(--border)] px-3 py-2 text-sm">
      <p>{a.text}</p>
      {a.rows && a.rows.length > 0 && (
        <dl className="space-y-0.5 text-xs">
          {a.rows.map((r) => <div key={r.label} className="flex justify-between gap-3"><dt className="text-[var(--muted)]">{r.label}</dt><dd className="font-medium tabular-nums">{r.value}</dd></div>)}
        </dl>
      )}
      {a.sources.length > 0 && <p className="text-[11px] text-[var(--muted)]">Source: {a.sources.join("; ").replace(/\.$/, "")}.</p>}
      {a.estimate && <p className="text-[11px] text-[var(--muted)]">{ESTIMATE_NOTE}</p>}
      {a.links.length > 0 && (
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
          {a.links.map((l) => l.external
            ? <a key={l.href} className="link" href={l.href} target="_blank" rel="noopener noreferrer">{l.label}</a>
            : <Link key={l.href} className="link" href={l.href}>{l.label}</Link>)}
        </p>
      )}
      {last && a.chips.length > 0 && <Chips items={a.chips} onPick={onPick} />}
    </div>
  );
}
