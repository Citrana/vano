import { z } from "zod";
import { customerNoteProblem } from "../../../convex/lib/salesRecords/customerInsights";
import {
  cleanCustomerPhone,
  customerNameProblem,
} from "../../../convex/lib/salesRecords/rules";

type TV = (key: "name" | "phone" | "empty") => string;

/** The edit-customer form: the shared server rules, plus "a name or a phone". */
export function customerSchema(tv: TV, ctx: { country: string }) {
  return z
    .object({ name: z.string(), phone: z.string() })
    .superRefine((v, issue) => {
      if (customerNameProblem(v.name) !== null)
        issue.addIssue({ code: "custom", path: ["name"], message: tv("name") });
      if (cleanCustomerPhone(v.phone, ctx.country) === null)
        issue.addIssue({
          code: "custom",
          path: ["phone"],
          message: tv("phone"),
        });
      else if (v.name.trim() === "" && v.phone.trim() === "")
        issue.addIssue({
          code: "custom",
          path: ["name"],
          message: tv("empty"),
        });
    });
}

export type CustomerFormValues = z.infer<ReturnType<typeof customerSchema>>;

/** The customer's private note: the shared server rule (500 characters). */
export function noteSchema(tv: (key: "tooLong") => string) {
  return z.object({
    note: z.string().superRefine((value, issue) => {
      if (customerNoteProblem(value) !== null) issue.addIssue({ code: "custom", message: tv("tooLong") });
    }),
  });
}

export type NoteFormValues = z.infer<ReturnType<typeof noteSchema>>;
