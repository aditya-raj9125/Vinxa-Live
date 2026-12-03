'use client';

import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';
import type { Json } from '@vinxa/shared';
import { Button } from '@vinxa/ui';
import { createClient } from '@/lib/supabase/browser';

interface NotesEditorProps {
  meetingId: string;
  initialContent: Json | null;
  onRegenerate: () => Promise<void>;
  regenerating: boolean;
}

export function NotesEditor({
  meetingId,
  initialContent,
  onRegenerate,
  regenerating,
}: NotesEditorProps) {
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [confirmRegen, setConfirmRegen] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: 'Write or edit your meeting notes…' }),
    ],
    content: (initialContent as Record<string, unknown> | null) ?? '',
    editorProps: {
      attributes: {
        class:
          'prose prose-sm max-w-none min-h-[200px] rounded-lg border border-line bg-surface p-4 text-fg focus:outline-none focus:ring-2 focus:ring-accent',
      },
    },
    onUpdate: ({ editor: ed }) => {
      setSaveState('saving');
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        const json = ed.getJSON() as Json;
        const supabase = createClient();
        void supabase
          .from('notes_docs')
          .upsert({ meeting_id: meetingId, content: json, updated_at: new Date().toISOString() })
          .then(({ error }) => {
            setSaveState(error ? 'error' : 'saved');
          });
      }, 700);
    },
  });

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-lg font-bold">Document</h2>
          {saveState === 'saving' ? (
            <span className="text-xs text-muted">Saving…</span>
          ) : saveState === 'saved' ? (
            <span className="text-xs text-muted">Saved</span>
          ) : saveState === 'error' ? (
            <span className="text-xs text-rec">Save failed</span>
          ) : null}
        </div>
        {confirmRegen ? (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted">Overwrite AI notes?</span>
            <Button
              size="sm"
              variant="destructive"
              loading={regenerating}
              onClick={() => {
                setConfirmRegen(false);
                void onRegenerate();
              }}
            >
              Confirm
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmRegen(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            size="sm"
            variant="secondary"
            loading={regenerating}
            onClick={() => setConfirmRegen(true)}
          >
            Regenerate
          </Button>
        )}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
