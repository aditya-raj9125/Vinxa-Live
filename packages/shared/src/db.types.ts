/**
 * Minimal hand-written Supabase types for the Phase 1 surface.
 *
 * Replace with generated types once the project exists:
 *   pnpm dlx supabase gen types typescript --project-id <ref> > packages/shared/src/db.types.ts
 *
 * Rows/tables mirror supabase/migrations/0001_init.sql.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type MeetingStatus =
  | 'recording'
  | 'paused'
  | 'processing'
  | 'ready'
  | 'failed'
  | 'deleting';

type TitleSource = 'auto' | 'user' | 'ai';
type CaptureSurface = 'extension' | 'web_mic' | 'web_tab';
type Platform = 'google_meet' | 'zoom' | 'teams' | 'other';
type Source = 'mic' | 'tab';
type SegmentPass = 'live' | 'refined';
type ThemePreference = 'system' | 'dark' | 'light';
type ConsentMethod = 'modal' | 'hotkey_countdown';

interface TableShape<Row, Insert, Update> {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
}

export type ProfileRow = {
  id: string;
  display_name: string;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export type SettingsRow = {
  user_id: string;
  language: string;
  keyterms: string[];
  quick_start: boolean;
  quick_start_acknowledged_at: string | null;
  theme: ThemePreference;
  webhook_url: string | null;
  webhook_secret: string | null;
  updated_at: string;
}

export type MeetingRow = {
  id: string;
  owner_id: string;
  title: string;
  title_source: TitleSource;
  platform: Platform;
  capture_surface: CaptureSurface;
  room_mode: boolean;
  language: string;
  status: MeetingStatus;
  started_at: string;
  ended_at: string | null;
  duration_ms: number | null;
  source_host: string | null;
  tags: string[];
  share_token: string | null;
  share_enabled: boolean;
  refined: boolean;
  created_at: string;
  updated_at: string;
}

export type SpeakerRow = {
  id: string;
  meeting_id: string;
  source: Source;
  diar_index: number;
  display_name: string;
  color_index: number;
  is_self: boolean;
}

export type SegmentRow = {
  id: string;
  meeting_id: string;
  speaker_id: string | null;
  source: Source;
  pass: SegmentPass;
  seq: number;
  start_ms: number;
  end_ms: number;
  text: string;
  confidence: number | null;
  words: Json;
  edited: boolean;
  created_at: string;
  tsv: unknown;
}

export type MeetingEventRow = {
  id: string;
  meeting_id: string;
  type: string;
  at_ms: number;
  payload: Json;
  created_at: string;
}

export type BookmarkRow = {
  id: string;
  meeting_id: string;
  at_ms: number;
  note: string;
  created_at: string;
}

export type ConsentRecordRow = {
  id: string;
  meeting_id: string;
  user_id: string;
  consent_version: string;
  method: ConsentMethod;
  announce_copied: boolean;
  user_agent: string | null;
  accepted_at: string;
}

export type RecordingRow = {
  id: string;
  meeting_id: string;
  source: Source;
  part: number;
  start_ms: number;
  duration_ms: number | null;
  storage_path: string;
  bytes: number | null;
  mime_type: string;
  created_at: string;
}

export type NotesDocRow = {
  meeting_id: string;
  content: Json;
  updated_at: string;
}

export type DeletionReceiptRow = {
  id: string;
  owner_id: string;
  meeting_id: string;
  deleted_at: string;
  storage_objects_deleted: number;
  rows_deleted: Json;
}

export type ClientErrorRow = {
  id: string;
  user_id: string | null;
  area: string;
  code: string | null;
  message: string;
  meta: Json;
  created_at: string;
}

export interface Database {
  public: {
    Tables: {
      profiles: TableShape<
        ProfileRow,
        {
          id: string;
          display_name?: string;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          display_name?: string;
          avatar_url?: string | null;
          updated_at?: string;
        }
      >;
      user_settings: TableShape<
        SettingsRow,
        {
          user_id: string;
          language?: string;
          keyterms?: string[];
          quick_start?: boolean;
          quick_start_acknowledged_at?: string | null;
          theme?: ThemePreference;
          webhook_url?: string | null;
          webhook_secret?: string | null;
          updated_at?: string;
        },
        {
          language?: string;
          keyterms?: string[];
          quick_start?: boolean;
          quick_start_acknowledged_at?: string | null;
          theme?: ThemePreference;
          webhook_url?: string | null;
          webhook_secret?: string | null;
          updated_at?: string;
        }
      >;
      meetings: TableShape<
        MeetingRow,
        {
          id?: string;
          owner_id?: string;
          title?: string;
          title_source?: TitleSource;
          platform?: Platform;
          capture_surface: CaptureSurface;
          room_mode?: boolean;
          language?: string;
          status?: MeetingStatus;
          started_at?: string;
          ended_at?: string | null;
          duration_ms?: number | null;
          source_host?: string | null;
          tags?: string[];
          share_token?: string | null;
          share_enabled?: boolean;
          refined?: boolean;
          created_at?: string;
          updated_at?: string;
        },
        {
          title?: string;
          title_source?: TitleSource;
          platform?: Platform;
          room_mode?: boolean;
          language?: string;
          status?: MeetingStatus;
          ended_at?: string | null;
          duration_ms?: number | null;
          source_host?: string | null;
          tags?: string[];
          share_token?: string | null;
          share_enabled?: boolean;
          refined?: boolean;
          updated_at?: string;
        }
      >;
      speakers: TableShape<
        SpeakerRow,
        {
          id?: string;
          meeting_id: string;
          source: Source;
          diar_index: number;
          display_name: string;
          color_index?: number;
          is_self?: boolean;
        },
        {
          display_name?: string;
          color_index?: number;
          is_self?: boolean;
        }
      >;
      transcript_segments: TableShape<
        SegmentRow,
        {
          id?: string;
          meeting_id: string;
          speaker_id?: string | null;
          source: Source;
          pass?: SegmentPass;
          seq: number;
          start_ms: number;
          end_ms: number;
          text: string;
          confidence?: number | null;
          words?: Json;
          edited?: boolean;
          created_at?: string;
        },
        {
          speaker_id?: string | null;
          text?: string;
          confidence?: number | null;
          words?: Json;
          edited?: boolean;
        }
      >;
      meeting_events: TableShape<
        MeetingEventRow,
        {
          id?: string;
          meeting_id: string;
          type: string;
          at_ms: number;
          payload?: Json;
          created_at?: string;
        },
        {
          payload?: Json;
        }
      >;
      bookmarks: TableShape<
        BookmarkRow,
        {
          id?: string;
          meeting_id: string;
          at_ms: number;
          note?: string;
          created_at?: string;
        },
        {
          note?: string;
        }
      >;
      consent_records: TableShape<
        ConsentRecordRow,
        {
          id?: string;
          meeting_id: string;
          user_id?: string;
          consent_version: string;
          method: ConsentMethod;
          announce_copied?: boolean;
          user_agent?: string | null;
          accepted_at?: string;
        },
        {
          announce_copied?: boolean;
        }
      >;
      recordings: TableShape<
        RecordingRow,
        {
          id?: string;
          meeting_id: string;
          source: Source;
          part: number;
          start_ms?: number;
          duration_ms?: number | null;
          storage_path: string;
          bytes?: number | null;
          mime_type?: string;
          created_at?: string;
        },
        {
          start_ms?: number;
          duration_ms?: number | null;
          storage_path?: string;
          bytes?: number | null;
          mime_type?: string;
        }
      >;
      notes_docs: TableShape<
        NotesDocRow,
        {
          meeting_id: string;
          content?: Json;
          updated_at?: string;
        },
        {
          content?: Json;
          updated_at?: string;
        }
      >;
      deletion_receipts: TableShape<
        DeletionReceiptRow,
        {
          id?: string;
          owner_id?: string;
          meeting_id: string;
          deleted_at?: string;
          storage_objects_deleted?: number;
          rows_deleted?: Json;
        },
        {
          storage_objects_deleted?: number;
          rows_deleted?: Json;
        }
      >;
      client_errors: TableShape<
        ClientErrorRow,
        {
          id?: string;
          user_id?: string | null;
          area: string;
          code?: string | null;
          message: string;
          meta?: Json;
          created_at?: string;
        },
        {
          meta?: Json;
        }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      create_meeting: {
        Args: {
          p_title: string;
          p_surface: CaptureSurface;
          p_platform: Platform;
          p_language: string;
          p_room_mode: boolean;
          p_source_host: string | null;
          p_consent_version: string;
          p_consent_method: ConsentMethod;
          p_announce_copied: boolean;
          p_user_agent: string | null;
        };
        Returns: MeetingRow;
      };
      ensure_speaker: {
        Args: { p_meeting_id: string; p_source: Source; p_diar_index: number };
        Returns: SpeakerRow;
      };
      apply_refinement: {
        Args: { p_meeting_id: string; p_segments: Json };
        Returns: number;
      };
      search_notes: {
        Args: { q: string; max_results?: number };
        Returns: Array<{
          meeting_id: string;
          meeting_title: string;
          segment_id: string;
          speaker_name: string | null;
          start_ms: number;
          snippet: string;
          rank: number;
        }>;
      };
      delete_meeting_rows: {
        Args: { p_meeting_id: string; p_storage_objects_deleted: number };
        Returns: Json;
      };
      get_shared_meeting: {
        Args: { p_token: string };
        Returns: Json | null;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type MeetingInsert = Database['public']['Tables']['meetings']['Insert'];
export type MeetingUpdate = Database['public']['Tables']['meetings']['Update'];
export type SettingsUpdate = Database['public']['Tables']['user_settings']['Update'];
export type SpeakerInsert = Database['public']['Tables']['speakers']['Insert'];
export type SegmentInsert = Database['public']['Tables']['transcript_segments']['Insert'];
export type ClientErrorInsert = Database['public']['Tables']['client_errors']['Insert'];
export type RecordingInsert = Database['public']['Tables']['recordings']['Insert'];
