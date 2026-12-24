import { z } from "zod";

export const adminLoginSchema = z.object({
  email: z.string().trim().max(254).email("Enter a valid email address."),
  password: z.string().max(1024).min(8, "Password must be at least 8 characters."),
});

export type AdminLoginInput = z.infer<typeof adminLoginSchema>;
