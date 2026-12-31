import { z } from "zod";
import { translate } from "@/i18n/translations";
const validationT = (text: string) =>
  typeof window !== "undefined" && localStorage.getItem("preferred_language") === "ar"
    ? translate(text, "ar")
    : text;

export const userSchema = z.object({
  fullName: z.string()
    .trim()
    .min(1, validationT("Full name is required"))
    .max(200, validationT("Full name must be less than 200 characters"))
    .regex(/^[a-zA-Z\s'-]+$/, validationT("Full name can only contain letters, spaces, hyphens, and apostrophes")),
  
  email: z.string()
    .trim()
    .email(validationT("Invalid email address"))
    .max(255, validationT("Email must be less than 255 characters")),
  
  password: z.string()
    .min(8, validationT("Password must be at least 8 characters"))
    .max(100, validationT("Password must be less than 100 characters"))
    .regex(/[A-Z]/, validationT("Password must contain at least one uppercase letter"))
    .regex(/[a-z]/, validationT("Password must contain at least one lowercase letter"))
    .regex(/[0-9]/, validationT("Password must contain at least one number")),
  
  role: z.enum(["admin", "teacher", "parent", "student", "learner"]),
});

export type UserFormData = z.infer<typeof userSchema>;
