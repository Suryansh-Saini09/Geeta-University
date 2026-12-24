import { z } from "zod";

const optionalTrimmedString = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .optional()
    .or(z.literal("").transform(() => undefined));

export const admissionEnquirySchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(120),
    email: z
      .string()
      .trim()
      .email("Enter a valid email address.")
      .max(254)
      .transform((value) => value.toLowerCase())
      .optional()
      .or(z.literal("").transform(() => undefined)),
    mobile: z
      .string()
      .trim()
      .regex(/^\d{10,15}$/, "Enter a valid mobile number (10 to 15 digits)."),
    state: optionalTrimmedString(100),
    city: optionalTrimmedString(100),
    discipline: optionalTrimmedString(150),
    course: optionalTrimmedString(150),
    message: optionalTrimmedString(2000),
    agree: z.boolean().default(true).optional(),
    type: z.string().trim().max(50).default("ADMISSION_ENQUIRY").optional(),
    page_url: z
      .string()
      .url()
      .refine(value => /^https?:\/\//i.test(value), "Invalid page URL.")
      .max(2000)
      .transform(value => {
        const url = new URL(value);
        return url.origin + url.pathname;
      })
      .optional()
      .or(z.literal("").transform(() => undefined)),
  })
  .superRefine((data, ctx) => {
    if (data.type === "CONTACT_US") {
      if (data.name.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["name"],
          message: "Please enter your full name.",
        });
      }
      return;
    }

    if (!data.state) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["state"],
        message: "State is required",
      });
    }
    if (!data.city) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["city"],
        message: "City is required",
      });
    }
    if (!data.course) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["course"],
        message: "Course or program is required",
      });
    }
  });

export type AdmissionEnquiryInput = z.infer<typeof admissionEnquirySchema>;
