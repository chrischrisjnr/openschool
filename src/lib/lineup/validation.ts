import { z } from "zod";

const classNames = z
  .string()
  .trim()
  .transform((s) => s.split(",").map((n) => n.trim()).filter(Boolean))
  .pipe(
    z
      .array(z.string().max(20, "Keep class names short, e.g. 4A."))
      .min(1, "Add at least one class.")
      .max(12, "That's a lot of classes — 12 at most.")
      .refine((list) => new Set(list.map((n) => n.toLowerCase())).size === list.length, "Each class needs a different name."),
  );

const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("")])
  .optional()
  .transform((v) => v === "on" || v === "true");

export const roundSchema = z.object({
  name: z.string().trim().min(3, "Give the placement a name, e.g. “2027 classes · Year 4”.").max(80),
  fromYearLevel: z.coerce.number().int().min(0).max(12),
  classNames,
  friendsPerStudent: z.coerce.number().int().min(0).max(5),
  studentsOpen: checkbox,
  familiesOpen: checkbox,
});

export const settingsSchema = roundSchema.omit({ fromYearLevel: true }).extend({ roundId: z.string().min(1) });

export const studentInputSchema = z.object({
  roundId: z.string().min(1),
  studentId: z.string().min(1),
  gender: z.enum(["f", "m", "x", ""]).transform((v) => (v === "" ? null : v)),
  academic: z.enum(["1", "2", "3", ""]).transform((v) => (v === "" ? null : Number(v))),
  learningSupport: checkbox,
  behaviour: checkbox,
  eal: checkbox,
  notes: z
    .string()
    .trim()
    .max(500, "Notes are limited to 500 characters.")
    .transform((v) => v || null),
});

export const ruleSchema = z
  .object({
    roundId: z.string().min(1),
    studentId: z.string().min(1, "Choose the first student."),
    otherId: z.string().min(1, "Choose the second student."),
    kind: z.enum(["together", "apart"]),
    reason: z.string().trim().max(200).optional().transform((v) => v || null),
  })
  .refine((v) => v.studentId !== v.otherId, { message: "Choose two different students.", path: ["otherId"] });

export const familyNoteSchema = z.object({
  roundId: z.string().min(1),
  studentId: z.string().min(1),
  body: z
    .string()
    .trim()
    .min(10, "Tell us a little more (at least a sentence).")
    .max(1000, "Please keep it under 1,000 characters."),
});
