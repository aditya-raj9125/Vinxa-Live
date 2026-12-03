'use client';

import { useEffect, useRef } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { toast } from 'sonner';
import type { Json } from '@vinxa/shared';
import { createClient } from '@/lib/supabase/browser';

export function Scratchpad({ meetingId }: { meetingId: string }) {
  const saveTimer = useRef<number | null>(null);

  const editor = useEditor({
    extensions: [StarterKit],
    content: '',
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class:
          'min-h-40 px-3 py-2 text-sm leading-6 text-fg focus:outline-none',
        'aria-label': 'Meeting scratchpad',
      },
    },
    onUpdate: ({ editor: current }) => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => {
        const supabase = createClient();
        void supabase
          .from('notes_docs')
          .upsert({
            meeting_id: meetingId,
            content: current.getJSON() as unknown as Json,
            updated_at: new Date().toISOString(),
          })
          .then(({ error }) => {
            if (error !== null) toast.error('Scratchpad could not save.');
          });
      }, 800);
    },
  });

  useEffect(() => {
    if (!editor) return;
    const supabase = createClient();
    void supabase
      .from('notes_docs')
      .select('content')
      .eq('meeting_id', meetingId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error !== null || data === null) return;
        if (typeof data.content === 'object' && data.content !== null) {
          editor.commands.setContent(data.content);
        }
      });
  }, [editor, meetingId]);

  useEffect(
    () => () => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    },
    [],
  );

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface">
      <div className="border-b border-line px-3 py-2 text-sm font-semibold">Scratchpad</div>
      <EditorContent editor={editor} />
    </div>
  );
}
