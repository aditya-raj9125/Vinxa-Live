'use client';

import { useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { ExternalLink, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { type MeetingRow as MeetingRowType, formatDuration } from '@vinxa/shared';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Input,
  StatusChip,
} from '@vinxa/ui';
import { renameMeetingAction } from '@/lib/actions/meetings';
import { DeleteMeetingDialog } from './delete-meeting-dialog';

const PLATFORM_LABELS: Record<MeetingRowType['platform'], string> = {
  google_meet: 'Google Meet',
  zoom: 'Zoom',
  teams: 'Microsoft Teams',
  other: 'Browser',
};

const DATE_FORMAT = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Kolkata',
});

export function MeetingRow({ meeting }: { meeting: MeetingRowType }) {
  const [title, setTitle] = useState(meeting.title);
  const [draft, setDraft] = useState(meeting.title);
  const [editing, setEditing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [, startTransition] = useTransition();
  const skipBlur = useRef(false);

  function beginRename(): void {
    setDraft(title);
    skipBlur.current = false;
    setEditing(true);
  }

  function commitRename(): void {
    const nextTitle = draft.trim();
    if (nextTitle.length === 0 || nextTitle === title) {
      setEditing(false);
      return;
    }

    const previous = title;
    setTitle(nextTitle);
    setEditing(false);

    startTransition(async () => {
      const result = await renameMeetingAction({ id: meeting.id, title: nextTitle });
      if (!result.ok) {
        setTitle(previous);
        toast.error(result.message);
        return;
      }
      toast.success('Meeting renamed');
    });
  }

  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
      <div className="min-w-0 flex-1">
        {editing ? (
          <Input
            autoFocus
            value={draft}
            maxLength={200}
            aria-label="Meeting title"
            className="h-8 max-w-md"
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => {
              if (skipBlur.current) {
                skipBlur.current = false;
                return;
              }
              commitRename();
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.currentTarget.blur();
              }
              if (event.key === 'Escape') {
                skipBlur.current = true;
                setEditing(false);
              }
            }}
          />
        ) : (
          <button
            type="button"
            onDoubleClick={beginRename}
            title="Double-click to rename"
            className="block max-w-full truncate rounded-sm text-left font-medium text-fg hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {title}
          </button>
        )}
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <span>{DATE_FORMAT.format(new Date(meeting.started_at))}</span>
          <span aria-hidden="true">·</span>
          <span>{formatDuration(meeting.duration_ms ?? 0)}</span>
          <span aria-hidden="true">·</span>
          <span>{PLATFORM_LABELS[meeting.platform]}</span>
        </p>
      </div>

      <StatusChip status={meeting.status} />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Actions for ${title}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-pill text-muted transition-colors hover:bg-surface2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <Link href={`/app/meetings/${meeting.id}`}>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Open meeting
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={beginRename}>
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Rename
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-rec"
            onSelect={() => setDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DeleteMeetingDialog
        meetingId={meeting.id}
        title={title}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
      />
    </li>
  );
}
