// Same helper exists in frontend/lib/email-key.ts - keep both copies identical.
// One canonical form of an email, so "a.b@gmail.com", "ab@gmail.com" and "ab+x@gmail.com"
// are the SAME account (fixes duplicate accounts from Google vs OTP sign-up).
export function emailKey(email: string): string {
  const e = String(email || "").trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at < 1) return e;
  const local = e.slice(0, at);
  const domain = e.slice(at + 1);
  if (domain === "gmail.com" || domain === "googlemail.com") {
    return `${local.split("+")[0].replace(/\./g, "")}@gmail.com`;
  }
  return e;
}
