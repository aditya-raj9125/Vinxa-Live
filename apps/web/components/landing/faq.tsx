const FAQS = [
  {
    q: 'Does a bot join my Google Meet, Teams or Zoom call?',
    a: 'No. Vinxa Live captures the tab audio and your microphone locally in Chrome or Edge, then streams it to the transcription provider. Nothing joins as a participant.',
  },
  {
    q: 'Are participants told they are being recorded?',
    a: 'You must confirm you will tell them, and the app gives you the announcement text to share. A pulsing REC pill and toolbar badge stay visible the entire time.',
  },
  {
    q: 'What happens if my connection drops?',
    a: 'Audio stays buffered locally, the transcription socket reconnects with backoff, and finalized segments queue in an outbox until Supabase accepts them. Nothing is silently lost.',
  },
  {
    q: 'Can I delete a meeting permanently?',
    a: 'Yes. Deletion removes audio objects, transcript rows and notes, then returns a receipt with the counts. There is no soft-delete grace period.',
  },
  {
    q: 'Does it work with the Zoom desktop app?',
    a: 'Not yet. Use Zoom in the browser, or record from the dashboard. Desktop capture is explicitly out of scope for this build.',
  },
];

export function Faq() {
  return (
    <section className="py-16 sm:py-24">
      <div className="mx-auto w-full max-w-3xl px-4 sm:px-6">
        <h2 className="text-balance font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Questions, answered.
        </h2>

        <div className="mt-8 divide-y divide-line rounded-lg border border-line bg-surface">
          {FAQS.map((item) => (
            <details key={item.q} className="group px-5 py-4">
              <summary className="cursor-pointer list-none font-medium marker:hidden [&::-webkit-details-marker]:hidden">
                <span className="flex items-center justify-between gap-4">
                  {item.q}
                  <span className="text-muted transition-transform group-open:rotate-45" aria-hidden="true">
                    +
                  </span>
                </span>
              </summary>
              <p className="mt-3 text-sm leading-6 text-muted">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
