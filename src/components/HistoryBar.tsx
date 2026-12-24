import { useEffect, useMemo, useRef, useState } from "react";
import { countChanges } from "../history";
import { useI18n } from "../i18n";
import type { Language } from "../i18n";
import type { HistoryState } from "../types/history";
import { ChevronIcon } from "./icons";

type T = (key: string, args?: Record<string, string | number>) => string;

/** "Today, 15:20" or the date with the time; the year only if it is not the current one. */
export function stateTime(state: HistoryState, language: Language, t: T): string {
  const date = new Date(state.savedAt);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return t("history.today", { time: new Intl.DateTimeFormat(language, { timeStyle: "short" }).format(date) });
  }
  return new Intl.DateTimeFormat(language, {
    day: "numeric",
    month: "long",
    year: date.getFullYear() === today.getFullYear() ? undefined : "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function summary(states: HistoryState[], index: number, t: T): string {
  if (index === 0) {
    return t("history.first");
  }
  const { more, less } = countChanges(states[index - 1], states[index]);
  return [
    states[index].afterUpdate !== null && t("history.newVersion"),
    more > 0 && t("history.countMore", { count: more }),
    less > 0 && t("history.countLess", { count: less }),
  ]
    .filter(Boolean)
    .join(" · ");
}

interface Props {
  states: HistoryState[];
  index: number;
  onSelect: (index: number) => void;
}

/** Steps through the saved states; the date opens the list of all (SPEC.md, History). */
export function HistoryBar({ states, index, onSelect }: Props) {
  const { t, language } = useI18n();
  const [open, setOpen] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const current = useMemo(() => summary(states, index, t), [states, index, t]);
  const all = useMemo(() => (open ? states.map((_, i) => summary(states, i, t)) : []), [open, states, t]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointer = (event: PointerEvent) => {
      if (!bar.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const select = (next: number) => {
    setOpen(false);
    onSelect(next);
  };
  const step = (key: "older" | "newer", next: number) => (
    <button
      type="button"
      className={`plain history-step history-${key}`}
      aria-label={t(`history.${key}`)}
      title={t(`history.${key}`)}
      disabled={next < 0 || next >= states.length}
      onClick={() => select(next)}
    >
      <ChevronIcon />
    </button>
  );

  return (
    <div ref={bar} className="history" role="group" aria-label={t("history.label")}>
      {step("older", index - 1)}
      <button
        ref={button}
        type="button"
        className="plain history-current"
        title={t("history.all")}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="history-time">{stateTime(states[index], language, t)}</span>
        <span className="muted small">{current}</span>
      </button>
      {step("newer", index + 1)}
      {open && (
        <ul className="history-list" aria-label={t("history.all")}>
          {states
            .map((state, i) => (
              <li key={`${state.savedAt}-${i}`}>
                <button
                  type="button"
                  className="plain"
                  aria-current={i === index}
                  onClick={() => {
                    select(i);
                    button.current?.focus();
                  }}
                >
                  <span>{stateTime(state, language, t)}</span>
                  <span className="muted small">{all[i]}</span>
                </button>
              </li>
            ))
            .reverse()}
        </ul>
      )}
    </div>
  );
}
