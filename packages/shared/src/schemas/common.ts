import { z } from 'zod';

export const SourceSchema = z.enum(['mic', 'tab']);
export type Source = z.infer<typeof SourceSchema>;

export const CaptureSurfaceSchema = z.enum(['extension', 'web_mic', 'web_tab']);
export type CaptureSurface = z.infer<typeof CaptureSurfaceSchema>;

export const PlatformSchema = z.enum(['google_meet', 'zoom', 'teams', 'other']);
export type Platform = z.infer<typeof PlatformSchema>;

export const LanguageSchema = z.enum(['en-IN', 'en-US', 'en-GB', 'multi']);
export type Language = z.infer<typeof LanguageSchema>;

export const WordSchema = z.object({
  w: z.string(),
  s: z.number().int().nonnegative(),
  e: z.number().int().nonnegative(),
  c: z.number().min(0).max(1).optional(),
});
export type Word = z.infer<typeof WordSchema>;

export const UuidSchema = z.string().uuid();
