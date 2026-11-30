import { z } from "zod";

export const sessionTokenPattern = /^[A-Za-z0-9_-]{43}$/u;
export const loginSchema = z.object({
  username: z.string().min(1).max(160),
  password: z.string().min(1).max(1024),
});
