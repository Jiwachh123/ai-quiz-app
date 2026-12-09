import { User } from "@frontend/types";
import { hydrateFromServer } from "@frontend/lib/cloud-sync";
import { emailKey } from "@frontend/lib/email-key";

const USERS_KEY = "ai_quiz_users";
const CURRENT_USER_KEY = "ai_quiz_current_user";

export function validatePassword(password: string): { valid: boolean; message: string } {
  if (password.length < 8) {
    return {
      valid: false,
      message: "Password must be at least 8 characters long.",
    };
  }
  return { valid: true, message: "" };
}

export const validateStrictPassword = validatePassword;

export function getUsers(): User[] {
  if (typeof window === "undefined") return [];
  const data = localStorage.getItem(USERS_KEY);
  return data ? JSON.parse(data) : [];
}

export function saveUsers(users: User[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

// Old accounts that only exist in this browser (created before the cloud database)
function hasLegacyAccount(email: string): boolean {
  return getUsers().some((u) => emailKey(u.email) === emailKey(email));
}

export function getUserNameByEmail(email: string): string {
  const found = getUsers().find((u) => emailKey(u.email) === emailKey(email));
  return found?.name || "Student";
}

export function getCurrentUser(): User | null {
  if (typeof window === "undefined") return null;
  const data = localStorage.getItem(CURRENT_USER_KEY);
  return data ? JSON.parse(data) : null;
}

export function setCurrentUser(user: User | null) {
  if (typeof window === "undefined") return;
  if (user) {
    localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
  } else {
    localStorage.removeItem(CURRENT_USER_KEY);
  }
}

async function callAccount(payload: object): Promise<{ ok: boolean; error?: string; user?: User }> {
  try {
    const res = await fetch("/api/account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error || "Request failed" };
    return { ok: true, user: data.user as User, ...data };
  } catch {
    return { ok: false, error: "Could not reach the server. Check your internet and try again." };
  }
}

// Saves the user locally, then downloads their cloud data (quizzes, attempts, revision, plan)
async function finishLogin(user: User): Promise<User> {
  setCurrentUser(user);
  await hydrateFromServer();
  return user;
}

export async function isEmailRegistered(email: string): Promise<boolean> {
  const r = await callAccount({ action: "exists", email });
  return Boolean((r as any).exists);
}

// Used by "Forgot password": true for cloud accounts AND old browser-only accounts
export async function canResetPassword(email: string): Promise<boolean> {
  return hasLegacyAccount(email) || (await isEmailRegistered(email));
}

export async function registerUser(
  name: string,
  email: string,
  password: string,
  otpToken: string,
  otp: string
): Promise<{ success: boolean; message: string; user?: User }> {
  const pwdCheck = validatePassword(password);
  if (!pwdCheck.valid) return { success: false, message: pwdCheck.message };
  const r = await callAccount({ action: "register", name, email, password, otpToken, otp });
  if (!r.ok || !r.user) return { success: false, message: r.error || "Registration failed" };
  return { success: true, message: "Registration successful", user: await finishLogin(r.user) };
}

export async function loginUser(
  email: string,
  password: string
): Promise<{ success: boolean; message: string; user?: User }> {
  const pwdCheck = validatePassword(password);
  if (!pwdCheck.valid) return { success: false, message: pwdCheck.message };
  const r = await callAccount({ action: "login", email, password });
  if (!r.ok || !r.user) return { success: false, message: r.error || "Invalid email or password" };
  return { success: true, message: "Login successful", user: await finishLogin(r.user) };
}

export async function resetUserPassword(
  email: string,
  newPassword: string,
  otpToken: string,
  otp: string
): Promise<{ success: boolean; message: string }> {
  const pwdCheck = validatePassword(newPassword);
  if (!pwdCheck.valid) return { success: false, message: pwdCheck.message };
  const r = await callAccount({
    action: "reset",
    email,
    password: newPassword,
    otpToken,
    otp,
    name: getUserNameByEmail(email),
  });
  if (!r.ok) return { success: false, message: r.error || "Could not reset password" };
  return { success: true, message: "Password updated successfully! You can now sign in." };
}

export function logoutUser() {
  setCurrentUser(null);
  try {
    fetch("/api/classroom/auth", {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
  } catch {}
}

export async function loginWithGoogleToken(
  token: string
): Promise<{ success: boolean; message: string; user?: User; classroomRole?: "teacher" | "student" }> {
  const r = await callAccount({ action: "google", token });
  if (!r.ok || !r.user) return { success: false, message: r.error || "Could not complete Google Sign-In." };
  return {
    success: true,
    message: "OK",
    user: await finishLogin(r.user),
    classroomRole: (r.user as User & { classroomRole?: "teacher" | "student" }).classroomRole,
  };
}
