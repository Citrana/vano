"use client";

import { useQuery } from "convex/react";
import { PencilIcon, SearchIcon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { formatWhatsapp } from "../../../convex/lib/phone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PickedCustomer } from "./edit-customer-dialog";

/** The customer's name, the phone small under it (shared by the results and the picked card). */
export function CustomerLine({ customer }: { customer: PickedCustomer }) {
  const t = useTranslations("Customers");
  return (
    <span className="flex min-w-0 flex-col text-left">
      <span className="truncate text-sm font-medium">
        {customer.name ?? t("noName")}
      </span>
      {customer.phone ? (
        <span className="truncate text-xs text-muted-foreground tabular-nums">
          {formatWhatsapp(customer.phone)}
        </span>
      ) : null}
    </span>
  );
}

/**
 * "Find a returning customer" (Record a sale): searches the shop's customers
 * by name or phone as you type (`customers.search`, every plan). Picking one
 * shows them with Edit / Change; the parent decides what picking does.
 */
export function CustomerPicker({
  picked,
  onPick,
  onClear,
  onEdit,
}: {
  picked: PickedCustomer | null;
  onPick: (customer: PickedCustomer) => void;
  onClear: () => void;
  onEdit: (customer: PickedCustomer) => void;
}) {
  const t = useTranslations("Customers.picker");
  const id = useId();
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text), 200);
    return () => clearTimeout(timer);
  }, [text]);
  const results = useQuery(
    api.customers.search,
    picked === null && open ? { q: query } : "skip",
  );

  if (picked) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 p-2 pl-3">
        <div className="flex min-w-0 flex-col">
          <span className="text-xs text-muted-foreground">
            {t("returning")}
          </span>
          <CustomerLine customer={picked} />
        </div>
        <div className="flex shrink-0 gap-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onEdit(picked)}
          >
            <PencilIcon aria-hidden /> {t("edit")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClear}
            aria-label={t("clear")}
          >
            <XIcon aria-hidden />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative flex flex-col gap-2"
      onBlur={(event) =>
        event.currentTarget.contains(event.relatedTarget)
          ? undefined
          : setOpen(false)
      }
    >
      <Label htmlFor={id}>{t("label")}</Label>
      <div className="relative">
        <SearchIcon
          aria-hidden
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          id={id}
          className="pl-9"
          autoComplete="off"
          placeholder={t("placeholder")}
          value={text}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setText(event.target.value);
            setOpen(true);
          }}
        />
      </div>
      {open && results !== undefined && results.length > 0 ? (
        <ul
          role="listbox"
          aria-label={t("label")}
          className="flex max-h-56 flex-col overflow-y-auto rounded-md border bg-popover p-1"
        >
          {results.map((customer) => (
            <li key={customer._id} role="option" aria-selected={false}>
              <button
                type="button"
                className="focus-ring flex min-h-11 w-full items-center rounded-sm px-2 py-1 hover:bg-muted"
                onClick={() => {
                  onPick(customer);
                  setText("");
                  setOpen(false);
                }}
              >
                <CustomerLine customer={customer} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {open &&
      results !== undefined &&
      results.length === 0 &&
      query.trim() !== "" ? (
        <p className="text-xs text-muted-foreground">{t("none")}</p>
      ) : null}
    </div>
  );
}
