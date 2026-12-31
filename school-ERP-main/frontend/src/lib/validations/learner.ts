import { z } from "zod";
import { translate } from "@/i18n/translations";
const validationT = (text: string) =>
  typeof window !== "undefined" && localStorage.getItem("preferred_language") === "ar"
    ? translate(text, "ar")
    : text;

export const LEARNER_ACADEMIC_STAGES = [
  "Kindergarten",
  "Primary Stage",
  "Middle School",
  "High School",
] as const;

export const learnerSchema = z.object({
  // Basic Info
  firstName: z.string()
    .trim()
    .min(1, validationT("First name is required"))
    .max(100, validationT("First name must be less than 100 characters"))
    .regex(/^[a-zA-Z\s'-]+$/, validationT("First name can only contain letters, spaces, hyphens, and apostrophes")),
  
  lastName: z.string()
    .trim()
    .min(1, validationT("Last name is required"))
    .max(100, validationT("Last name must be less than 100 characters"))
    .regex(/^[a-zA-Z\s'-]+$/, validationT("Last name can only contain letters, spaces, hyphens, and apostrophes")),
  
  dateOfBirth: z.string()
    .min(1, validationT("Date of birth is required")),
  
  gender: z.enum(["male", "female", "other"], {
    errorMap: () => ({ message: validationT("Please select a valid gender") }),
  }),
  
  birthCertificateNumber: z.string()
    .trim()
    .max(50, validationT("Birth certificate number must be less than 50 characters"))
    .regex(/^[A-Z0-9-]*$/i, validationT("Birth certificate number can only contain letters, numbers, and hyphens"))
    .optional()
    .or(z.literal("")),
  
  boardingStatus: z.enum(["day_scholar", "boarder"]),
  
  // Parent Info
  parentFirstName: z.string()
    .trim()
    .min(1, validationT("Parent first name is required"))
    .max(100, validationT("Parent first name must be less than 100 characters"))
    .regex(/^[a-zA-Z\s'-]+$/, validationT("Parent first name can only contain letters, spaces, hyphens, and apostrophes")),
  
  parentLastName: z.string()
    .trim()
    .min(1, validationT("Parent last name is required"))
    .max(100, validationT("Parent last name must be less than 100 characters"))
    .regex(/^[a-zA-Z\s'-]+$/, validationT("Parent last name can only contain letters, spaces, hyphens, and apostrophes")),
  
  parentPhone: z.string()
    .trim()
    .regex(/^\+?[0-9]{10,15}$/, validationT("Phone number must be 10-15 digits and can optionally start with +")),
  
  parentEmail: z.string()
    .trim()
    .max(255, validationT("Email must be less than 255 characters"))
    .refine((val) => val === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
      message: validationT("Invalid email address"),
    })
    .optional()
    .or(z.literal("")),
  
  parentOccupation: z.string()
    .trim()
    .max(200, validationT("Occupation must be less than 200 characters"))
    .optional(),
  
  parentAddress: z.string()
    .trim()
    .max(500, validationT("Address must be less than 500 characters"))
    .optional(),
  
  // Academic Info
  academicStage: z.enum(LEARNER_ACADEMIC_STAGES, {
    errorMap: () => ({ message: validationT("Please select an academic stage") }),
  }),

  gradeId: z.string()
    .min(1, validationT("Please select a grade")),
  
  streamId: z.string()
    .min(1, validationT("Please select a stream")),
  
  enrollmentDate: z.string()
    .min(1, validationT("Enrollment date is required")),
  
  previousSchool: z.string()
    .trim()
    .max(200, validationT("Previous school name must be less than 200 characters"))
    .optional(),
  
  previousGrade: z.string()
    .trim()
    .max(50, validationT("Previous grade must be less than 50 characters"))
    .optional(),
  
  reasonForTransfer: z.string()
    .trim()
    .max(500, validationT("Reason for transfer must be less than 500 characters"))
    .optional(),
  
  // Medical Info
  medicalInfo: z.string()
    .trim()
    .max(2000, validationT("Medical information must be less than 2000 characters"))
    .optional(),
  
  allergies: z.string()
    .trim()
    .max(500, validationT("Allergies information must be less than 500 characters"))
    .optional(),
  
  emergencyContact: z.string()
    .trim()
    .max(200, validationT("Emergency contact name must be less than 200 characters"))
    .optional(),
  
  emergencyPhone: z.string()
    .trim()
    .regex(/^(\+?[0-9]{10,15})?$/, validationT("Emergency phone must be 10-15 digits and can optionally start with +"))
    .optional(),
});

export type LearnerFormData = z.infer<typeof learnerSchema>;
