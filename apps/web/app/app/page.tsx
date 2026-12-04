import Link from 'next/link';
import { Button, EmptyState, ErrorState, Keycap } from '@vinxa/ui';
import { getProfile } from '@/lib/repos/profile';
import { listMeetings } from '@/lib/repos/meetings';
import { createClient } from '@/lib/supabase/server';
import { ExtensionStatusChip } from '@/components/app/extension-status-chip';
import { StatTiles } from '@/components/app/stat-tiles';
import { RecentMeetings } from '@/components/app/recent-meetings';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const [meetingsResult, profileResult] = await Promise.all([listMeetings(), getProfile()]);

  if (!meetingsResult.ok) {
    return (
      <ErrorState
        title="Could not load your meetings"
        message={meetingsResult.error.userMessage}
      />
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const meetings = meetingsResult.value;
  const profileName = profileResult.ok ? profileResult.value?.display_name : undefined;
  const fallbackName = user?.email?.split('@')[0] ?? 'there';
  const displayName = profileName !== undefined && profileName.length > 0 ? profileName : fallbackName;
  const totalMs = meetings.reduce((sum, meeting) => sum + (meeting.duration_ms ?? 0), 0);

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">Your workspace</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Welcome back, {displayName}
          </h1>
          <p className="mt-2 max-w-xl text-muted">
            Start a session, or press the hotkey inside a Meet, Teams or Zoom web tab once the
            extension ships.
          </p>
        </div>
        <Button size="lg" asChild>
          <Link href="/app/record">Start recording</Link>
        </Button>
      </section>

      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <span>Hotkey</span>
        <Keycap>Alt</Keycap>
        <Keycap>Shift</Keycap>
        <Keycap>V</Keycap>
        <ExtensionStatusChip variant="hotkey" />
      </div>

      <StatTiles meetings={meetings.length} totalMs={totalMs} openActions={0} />

      <section aria-labelledby="recent-meetings">
        <div className="mb-3 flex items-end justify-between">
          <h2 id="recent-meetings" className="font-display text-xl font-bold tracking-tight">
            Recent meetings
          </h2>
          {meetings.length > 0 ? (
            <span className="text-xs text-muted">Double-click a title to rename</span>
          ) : null}
        </div>

        {meetings.length === 0 ? (
          <EmptyState
            title="No meetings yet"
            description="Press Alt+Shift+V in a Meet, Teams or Zoom tab — or start from here."
            action={
              <Button asChild>
                <Link href="/app/record">Start from here</Link>
              </Button>
            }
          />
        ) : (
          <RecentMeetings meetings={meetings} />
        )}
      </section>

      <section aria-labelledby="open-actions">
        <h2 id="open-actions" className="mb-3 font-display text-xl font-bold tracking-tight">
          Open action items
        </h2>
        <EmptyState
          title="No open actions yet"
          description="Action items appear here once your first meeting notes are generated. Owners and due dates are only filled when someone actually says them."
        />
      </section>
    </div>
  );
}
