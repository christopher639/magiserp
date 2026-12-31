import { z } from "zod";
import { translate } from "@/i18n/translations";
const validationT = (text: string) =>
  typeof window !== "undefined" && localStorage.getItem("preferred_language") === "ar"
    ? translate(text, "ar")
    : text;

export const teacherSchema = z.object({
  tsc_number: z.string()
    .trim()
    .min(1, validationT("TSC number is required"))
    .max(50, validationT("TSC number must be less than 50 characters"))
    .regex(/^[A-Z0-9-/]+$/i, validationT("TSC number can only contain letters, numbers, hyphens, and slashes")),
  
  employee_number: z.string()
    .trim()
    .min(1, validationT("Employee number is required"))
    .max(50, validationT("Employee number must be less than 50 characters"))
    .regex(/^[A-Z0-9-/]+$/i, validationT("Employee number can only contain letters, numbers, hyphens, and slashes")),
  
  id_number: z.string()
    .trim()
    .min(1, validationT("ID number is required"))
    .max(50, validationT("ID number must be less than 50 characters"))
    .regex(/^[A-Z0-9]+$/i, validationT("ID number can only contain letters and numbers")),
  
  first_name: z.string()
    .trim()
    .min(1, validationT("First name is required"))
    .max(100, validationT("First name must be less than 100 characters"))
    .regex(/^[a-zA-Z\s'-]+$/, validationT("First name can only contain letters, spaces, hyphens, and apostrophes")),
  
  last_name: z.string()
    .trim()
    .min(1, validationT("Last name is required"))
    .max(100, validationT("Last name must be less than 100 characters"))
    .regex(/^[a-zA-Z\s'-]+$/, validationT("Last name can only contain letters, spaces, hyphens, and apostrophes")),
  
  email: z.string()
    .trim()
    .email(validationT("Invalid email address"))
    .max(255, validationT("Email must be less than 255 characters")),
  
  phone: z.string()
    .trim()
    .regex(/^(\+?[0-9]{10,15})?$/, validationT("Phone number must be 10-15 digits and can optionally start with +"))
    .optional()
    .or(z.literal("")),
  
  specialization: z.string()
    .trim()
    .max(200, validationT("Specialization must be less than 200 characters"))
    .optional()
    .or(z.literal("")),
  
  hired_date: z.string()
    .optional()
    .or(z.literal("")),
  
  salary: z.string()
    .optional()
    .refine(
      (val) => !val || !isNaN(parseFloat(val)),
      validationT("Salary must be a valid number")
    )
    .refine(
      (val) => !val || parseFloat(val) >= 0,
      validationT("Salary must be a positive number")
    )
    .or(z.literal("")),
});

export type TeacherFormData = z.infer<typeof teacherSchema>;
