'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Reveal } from './reveal';

const FAQS = [
  {
    q: 'What is Vinxa Live?',
    a: 'Vinxa Live is a bot-free AI meeting notetaker for Chrome, Edge, and the web. It captures your microphone and meeting tab audio separately, streams live transcripts, and produces grounded decisions and action items.',
  },
  {
    q: 'How does it work without joining as a bot?',
    a: 'Our MV3 extension captures audio directly from your active browser tab using chrome.tabCapture alongside your microphone in an offscreen document — so no extra participant ever enters your Google Meet, Teams, or Zoom-web call.',
  },
  {
    q: 'Does it sync across my devices in real time?',
    a: 'Yes. Transcripts, AI summaries, titles, decisions, and open action items sync through Supabase Realtime so any phone, tablet, or desktop signed into your workspace updates automatically without manual refreshes.',
  },
  {
    q: 'How do you separate "You" from remote speakers?',
    a: 'Your microphone and the remote meeting tab are streamed on two independent Deepgram Nova-3 connections. Your voice is always labeled "You", while remote participants are diarized separately.',
  },
  {
    q: 'Is my data private? Can I permanently delete meetings?',
    a: 'Yes. Capture never starts without explicit consent and an always-visible REC pill and toolbar badge. One-click deletion removes all Supabase Storage audio files and cascades all database rows with a deletion receipt.',
  },
  {
    q: 'How do I get started?',
    a: 'Create an account on the dashboard, then either start directly from the Browser Recorder or load the MV3 extension in Chrome/Edge and press Alt+Shift+V in your next call.',
  },
];

export function Faq() {
  const [openIndex, setOpenIndex] = useState<number>(0);

  return (
    <section id="faq" className="px-4 py-20 sm:px-8 lg:px-10">
      <Reveal className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl font-bold tracking-tight text-fg sm:text-4xl">
              FAQs
            </h2>
            <p className="mt-1 text-sm text-muted">
              Everything you need to know about bot-free capture
            </p>
          </div>
          <Link
            href="/privacy"
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-4 py-1.5 text-xs font-medium text-fg transition-colors hover:border-accent"
          >
            Privacy &amp; Trust <span className="text-warn dark:text-accent">→</span>
          </Link>
        </div>

        <div className="space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={item.q}
                className="overflow-hidden rounded-xl border border-line bg-surface transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <span className="text-sm font-semibold text-fg sm:text-base">{item.q}</span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink transition-transform duration-150">
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    )}
                  </span>
                </button>
                {isOpen ? (
                  <p className="animate-vinxa-fade-up px-5 pb-4 text-sm leading-6 text-muted">
                    {item.a}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </Reveal>
    </section>
  );
}
