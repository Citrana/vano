"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "convex/react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useErrorMessage } from "@/lib/use-error-message";
import { customerSchema, type CustomerFormValues } from "./schemas";

export type PickedCustomer = {
  _id: Id<"customers">;
  name: string | null;
  phone: string | null;
};

/**
 * Edit a customer's name and phone (every plan). The change reaches every
 * sale of theirs, because sales point at the customer instead of copying it.
 * Used from the Customers page and from the Record-a-sale dialog.
 */
export function EditCustomerDialog({
  customer,
  country,
  onClose,
  onSaved,
}: {
  customer: PickedCustomer | null;
  country: string;
  onClose: () => void;
  onSaved?: (customer: PickedCustomer) => void;
}) {
  return (
    <Dialog
      open={customer !== null}
      onOpenChange={(open) => (open ? undefined : onClose())}
    >
      <DialogContent>
        {customer ? (
          <EditForm
            key={customer._id}
            customer={customer}
            country={country}
            onClose={onClose}
            onSaved={onSaved}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function EditForm({
  customer,
  country,
  onClose,
  onSaved,
}: {
  customer: PickedCustomer;
  country: string;
  onClose: () => void;
  onSaved?: (customer: PickedCustomer) => void;
}) {
  const t = useTranslations("Customers.edit");
  const tv = useTranslations("Customers.validation");
  const id = useId();
  const errorMessage = useErrorMessage();
  const update = useMutation(api.customers.update);
  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema(tv, { country })),
    defaultValues: { name: customer.name ?? "", phone: customer.phone ?? "" },
  });
  const { errors, isSubmitting } = form.formState;

  async function submit(values: CustomerFormValues) {
    try {
      const saved = await update({
        customerId: customer._id,
        name: values.name.trim() || undefined,
        phone: values.phone.trim() || undefined,
      });
      toast.success(t("saved"));
      onSaved?.(saved);
      onClose();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <form
      onSubmit={(event) => {
        // This dialog can sit inside another form (Record a sale): React bubbles
        // submit events through portals, which would submit that form too.
        event.stopPropagation();
        void form.handleSubmit(submit)(event);
      }}
      className="flex flex-col gap-4"
      noValidate
    >
      <DialogTitle>{t("title")}</DialogTitle>
      <p className="text-sm text-muted-foreground">{t("hint")}</p>
      <Field id={`${id}-name`} label={t("name")} error={errors.name?.message}>
        {(props) => (
          <Input autoComplete="off" {...props} {...form.register("name")} />
        )}
      </Field>
      <Field
        id={`${id}-phone`}
        label={t("phone")}
        error={errors.phone?.message}
      >
        {(props) => (
          <Input
            type="tel"
            inputMode="tel"
            autoComplete="off"
            {...props}
            {...form.register("phone")}
          />
        )}
      </Field>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          {t("cancel")}
        </DialogClose>
        <Button type="submit" disabled={isSubmitting}>
          {t("save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
