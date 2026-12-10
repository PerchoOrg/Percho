/** The admin's place box (phase871): what it may ask `/api/admin/place-search`. */
import { z } from 'zod';

export const placeSearchQuery = z.object({
  q: z.string().trim().min(2).max(60),
});
