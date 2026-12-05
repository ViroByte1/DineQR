export function validatePhoneNumber(
  raw: string,
  required = false
): string | null {
  const value = raw.trim();
  if (!value) {
    return required ? "Phone number is required." : null;
  }

  if (!/^[+\d\s()-]+$/.test(value)) {
    return "Use only digits, spaces, +, -, or parentheses.";
  }

  const digits = value.replace(/\D/g, "");

  if (value.startsWith("+92")) {
    if (digits.length < 11 || digits.length > 12) {
      return "Enter a valid +92 number (e.g. +92 300 1234567).";
    }
    return null;
  }

  if (digits.startsWith("03")) {
    if (digits.length !== 11) {
      return "Mobile number starting with 03 must be 11 digits (e.g. 0300 1234567).";
    }
    return null;
  }

  if (digits.length < 10 || digits.length > 15) {
    return "Enter a valid phone number (10–15 digits).";
  }

  return null;
}

export function validateEmailAddress(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "Email address is required.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return "Enter a valid email address (e.g. name@restaurant.pk).";
  }
  return null;
}
