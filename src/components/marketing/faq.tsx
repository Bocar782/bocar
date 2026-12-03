"use client";

import { useState } from "react";
import { FAQ_ITEMS } from "./faq-data";

// `items` optionnel (Prompt 05.28) : par défaut la liste complète, mais
// /pricing passe un sous-ensemble volontairement court ("pas trop longue").
export function Faq({ items = FAQ_ITEMS }: { items?: typeof FAQ_ITEMS }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div className="mx-auto w-full max-w-2xl space-y-3">
      {items.map((item, i) => {
        const isOpen = openIndex === i;
        return (
          <div
            key={item.question}
            className={`glass-card overflow-hidden rounded-xl transition-colors duration-300 ${isOpen ? "border-accent-violet/40" : ""}`}
          >
            <button
              type="button"
              onClick={() => setOpenIndex(isOpen ? null : i)}
              aria-expanded={isOpen}
              className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
            >
              <span className="text-sm font-medium text-foreground">{item.question}</span>
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-base transition-all duration-300 ${isOpen ? "rotate-45 border border-border-subtle bg-overlay/[0.06] text-foreground" : "border border-border-subtle text-foreground-muted"}`}
                aria-hidden
              >
                +
              </span>
            </button>
            <div
              className={`grid transition-[grid-template-rows] duration-300 ease-out ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
            >
              <div className="overflow-hidden">
                <p className="px-5 pb-4 text-sm leading-relaxed text-foreground-muted">
                  {item.answer}
                </p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
