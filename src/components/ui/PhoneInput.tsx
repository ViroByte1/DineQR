"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { validatePhoneNumber } from "@/lib/validation";

function limitPhoneInput(raw: string): string {
  // Keep only digits, spaces, dashes, parentheses, and a leading '+'
  let cleaned = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "+" && cleaned.length === 0) {
      cleaned += ch;
    } else if (/[\d\s\-()]/.test(ch)) {
      cleaned += ch;
    }
  }

  const digits = cleaned.replace(/\D/g, "");
  const maxDigits = digits.startsWith("03")
    ? 11
    : cleaned.startsWith("+92") || digits.startsWith("92")
    ? 12
    : 15;

  if (digits.length <= maxDigits) {
    return cleaned;
  }

  // Truncate to maxDigits while preserving formatting up to that digit
  let result = "";
  let seenDigits = 0;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (/\d/.test(ch)) {
      if (seenDigits >= maxDigits) break;
      seenDigits++;
    }
    result += ch;
  }
  return result;
}

export default function PhoneInput({
  value,
  onChange,
  required = false,
  placeholder = "e.g. +92 300 1234567 or 03001234567",
  className = "",
  accent = "orange",
}: {
  value: string;
  onChange: (next: string) => void;
  required?: boolean;
  placeholder?: string;
  className?: string;
  accent?: "orange" | "indigo";
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [touched, setTouched] = useState(false);

  const error = validatePhoneNumber(value, required);
  const hasValue = value.trim().length > 0;
  const showError = Boolean(error && (touched || hasValue));
  const showValid = !error && hasValue;

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.setCustomValidity(error || "");
    }
  }, [error]);

  return (
    <div className="w-full">
      <div className="relative">
        <input
          ref={inputRef}
          type="tel"
          inputMode="tel"
          required={required}
          value={value}
          onChange={(e) => onChange(limitPhoneInput(e.target.value))}
          onBlur={() => setTouched(true)}
          onInvalid={() => setTouched(true)}
          placeholder={placeholder}
          className={`ui-input !pr-9 ${
            accent === "indigo" ? "ui-input-indigo" : ""
          } ${
            showError
              ? "!border-red-400 !bg-red-50/40 focus:!ring-red-500/20"
              : showValid
              ? "!border-emerald-400"
              : ""
          } ${className}`}
        />
        {showError && (
          <AlertCircle className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-red-500" />
        )}
        {showValid && (
          <CheckCircle2 className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-500" />
        )}
      </div>
      {showError && (
        <p className="mt-1 text-[11px] font-semibold text-red-600">{error}</p>
      )}
    </div>
  );
}
