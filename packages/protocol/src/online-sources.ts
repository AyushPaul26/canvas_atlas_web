import {z} from 'zod';
export const onlineSourceSelectionSchema=z.object({provider:z.literal('wikipedia'),pageId:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),revisionId:z.number().int().positive().max(Number.MAX_SAFE_INTEGER)}).strict();
export const onlineSourceLicenseSchema=z.object({name:z.string().min(1).max(200),url:z.literal('https://creativecommons.org/licenses/by-sa/4.0/')}).strict();
export const onlineSourceCandidateSchema=onlineSourceSelectionSchema.extend({title:z.string().min(1).max(250),url:z.string().url().max(500),license:onlineSourceLicenseSchema}).strict();
export type OnlineSourceSelection=z.infer<typeof onlineSourceSelectionSchema>;
export type OnlineSourceCandidate=z.infer<typeof onlineSourceCandidateSchema>;
