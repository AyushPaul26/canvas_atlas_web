import { z } from 'zod';
import { contractIdSchema as id } from './documents';

/** Separate from draft contracts so core's eager provider schema has no import cycle. */
export const storyBeatMetadataSchema = z.object({ storyId: id, storyRevision: z.number().int().positive(), shotId: id, focusObjectId: id, scaleLabel: z.string().min(1).max(240) }).strict();
export type StoryBeatMetadata = z.infer<typeof storyBeatMetadataSchema>;
