import { z } from "zod";

/**
 * Password rules shared by signup and change-password.
 *
 * Minimum 8 characters for any NEW password. Sign-in deliberately does not
 * apply it (see signInSchema): accounts created under the old 6-character
 * rule, and the 7-character demo logins, keep working. bcrypt only looks
 * at the first 72 bytes of its input, so anything longer would silently be
 * truncated; reject it instead of pretending it counts.
 */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_BYTES = 72;

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .refine((v) => new TextEncoder().encode(v).length <= PASSWORD_MAX_BYTES, {
    message: `Password must be at most ${PASSWORD_MAX_BYTES} bytes`,
  });

/**
 * Sign-in only checks that a password was given. Length rules apply when a
 * password is set (signup, change-password), never when one is checked.
 */
export const signInSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ["newPassword"],
    message: "New password must be different from your current password",
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

/** Same message whatever was wrong with the current password. */
export const WRONG_CURRENT_PASSWORD =
  "Could not change your password. Check your current password and try again.";

/** bcrypt cost factor used everywhere a password is hashed (signup, tenant:create, change). */
export const BCRYPT_COST = 12;
