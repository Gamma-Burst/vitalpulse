"use client";

import React, { useEffect, useRef } from "react";

/**
 * Normalise le texte français en forme canonique NFC afin que les diacritiques combinants
 * (e + \u0301 depuis clavier Android, macOS ou touches mortes AZERTY) deviennent des
 * caractères précomposés ("é", "è", "ê", "à", "ç", "œ") sans jamais rien supprimer.
 */
export function normalizeFrenchText(raw: string): string {
  if (typeof raw !== "string") return "";
  try {
    return typeof raw.normalize === "function" ? raw.normalize("NFC") : raw;
  } catch {
    return raw;
  }
}

export interface ImeSafeTextareaProps
  extends Omit<
    React.TextareaHTMLAttributes<HTMLTextAreaElement>,
    "value" | "defaultValue" | "onChange"
  > {
  value: string;
  onValueChange: (next: string) => void;
}

export function ImeSafeTextarea({
  value,
  onValueChange,
  onCompositionStart,
  onCompositionEnd,
  onBlur,
  lang = "fr",
  inputMode = "text",
  spellCheck = true,
  autoCorrect = "on",
  ...rest
}: ImeSafeTextareaProps) {
  const elRef = useRef<HTMLTextAreaElement | null>(null);
  const isComposingRef = useRef(false);

  useEffect(() => {
    const el = elRef.current;
    if (!el || isComposingRef.current) return;
    if (el.value !== value) {
      el.value = value;
    }
  }, [value]);

  return (
    <textarea
      ref={elRef}
      defaultValue={value}
      lang={lang}
      inputMode={inputMode}
      spellCheck={spellCheck}
      autoCorrect={autoCorrect}
      onCompositionStart={(e) => {
        isComposingRef.current = true;
        onCompositionStart?.(e);
      }}
      onCompositionEnd={(e) => {
        isComposingRef.current = false;
        const clean = normalizeFrenchText(e.currentTarget.value);
        if (e.currentTarget.value !== clean) {
          e.currentTarget.value = clean;
        }
        onValueChange(clean);
        onCompositionEnd?.(e);
      }}
      onChange={(e) => {
        const raw = e.currentTarget.value;
        const next = isComposingRef.current ? raw : normalizeFrenchText(raw);
        if (!isComposingRef.current && e.currentTarget.value !== next) {
          e.currentTarget.value = next;
        }
        onValueChange(next);
      }}
      onBlur={(e) => {
        isComposingRef.current = false;
        const clean = normalizeFrenchText(e.currentTarget.value);
        if (e.currentTarget.value !== clean) {
          e.currentTarget.value = clean;
        }
        if (clean !== value) {
          onValueChange(clean);
        }
        onBlur?.(e);
      }}
      {...rest}
    />
  );
}

export interface ImeSafeTextInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "value" | "defaultValue" | "onChange" | "type"
  > {
  type?: "text" | "search";
  value: string;
  onValueChange: (next: string) => void;
}

export function ImeSafeTextInput({
  value,
  onValueChange,
  onCompositionStart,
  onCompositionEnd,
  onBlur,
  type = "text",
  lang = "fr",
  inputMode = "text",
  spellCheck = true,
  autoCorrect = "on",
  ...rest
}: ImeSafeTextInputProps) {
  const elRef = useRef<HTMLInputElement | null>(null);
  const isComposingRef = useRef(false);

  useEffect(() => {
    const el = elRef.current;
    if (!el || isComposingRef.current) return;
    if (el.value !== value) {
      el.value = value;
    }
  }, [value]);

  return (
    <input
      ref={elRef}
      type={type}
      defaultValue={value}
      lang={lang}
      inputMode={inputMode}
      spellCheck={spellCheck}
      autoCorrect={autoCorrect}
      onCompositionStart={(e) => {
        isComposingRef.current = true;
        onCompositionStart?.(e);
      }}
      onCompositionEnd={(e) => {
        isComposingRef.current = false;
        const clean = normalizeFrenchText(e.currentTarget.value);
        if (e.currentTarget.value !== clean) {
          e.currentTarget.value = clean;
        }
        onValueChange(clean);
        onCompositionEnd?.(e);
      }}
      onChange={(e) => {
        const raw = e.currentTarget.value;
        const next = isComposingRef.current ? raw : normalizeFrenchText(raw);
        if (!isComposingRef.current && e.currentTarget.value !== next) {
          e.currentTarget.value = next;
        }
        onValueChange(next);
      }}
      onBlur={(e) => {
        isComposingRef.current = false;
        const clean = normalizeFrenchText(e.currentTarget.value);
        if (e.currentTarget.value !== clean) {
          e.currentTarget.value = clean;
        }
        if (clean !== value) {
          onValueChange(clean);
        }
        onBlur?.(e);
      }}
      {...rest}
    />
  );
}
