import { z } from "zod";

export const loginSchema = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z.string().min(1).max(128),
});

export const signupSchema = loginSchema.extend({
  inviteCode: z.string().min(1).max(256),
  password: z.string().min(12).max(128),
});
