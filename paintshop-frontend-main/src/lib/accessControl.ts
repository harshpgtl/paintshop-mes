export type UserRole = "read" | "write" | "admin";

export const ROOT_ADMIN_EMAIL = "software.2040@pgel.in";
export const USERS_STORAGE_KEY = "paintshop_mes_users_v4";
export const ACCESS_REQUESTS_STORAGE_KEY = "paintshop_mes_access_requests_v1";

export interface AccessRequest {
  id: string;
  identifier: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
}

export interface ManagedUser {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  role: UserRole;
  createdAt: string;
}

const DEFAULT_ADMIN_USER: ManagedUser = {
  id: "root-admin",
  name: "PG Software Admin",
  email: ROOT_ADMIN_EMAIL,
  role: "admin",
  createdAt: "2026-01-01T00:00:00.000Z",
};

const SEEDED_USERS: ManagedUser[] = [
  DEFAULT_ADMIN_USER,
  {
    id: "seed-read-dhruv",
    name: "Dhruv Tak",
    email: "dhruv.tak4@pgel.in",
    role: "read",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "seed-write-smdprod",
    name: "SMD Prod PGTL8",
    email: "smdprod.pgtl8@pgel.in",
    role: "write",
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];

/**
 * Normalizes a 10-digit Indian phone number into "+91 XXXXX XXXXX" format, or returns "" if invalid.
 */
export function normalizePhoneNumber(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, "");
  const tenDigits = digits.length > 10 && digits.startsWith("91") ? digits.slice(-10) : digits;
  if (tenDigits.length !== 10) return "";
  return `+91 ${tenDigits.slice(0, 5)} ${tenDigits.slice(5)}`;
}

/**
 * Normalizes and validates a @pgel.in work email (accepts username-only or full @pgel.in address).
 */
export function normalizeWorkEmail(rawEmail: string): {
  valid: boolean;
  normalized: string;
  error: string;
} {
  const trimmed = rawEmail.trim().toLowerCase();
  if (!trimmed) {
    return { valid: false, normalized: "", error: "" };
  }
  if (trimmed.includes("@")) {
    if (/^[a-z0-9._+-]+@pgel\.in$/.test(trimmed)) {
      return { valid: true, normalized: trimmed, error: "" };
    }
    return {
      valid: false,
      normalized: "",
      error: "Only @pgel.in work emails are allowed.",
    };
  }
  if (/^[a-z0-9._+-]+$/.test(trimmed)) {
    return { valid: true, normalized: `${trimmed}@pgel.in`, error: "" };
  }
  return {
    valid: false,
    normalized: "",
    error: "Enter a valid @pgel.in work email.",
  };
}

/**
 * Ensures the root admin account is present and immutable as admin in the directory.
 */
export function ensureRootAdmin(users: ManagedUser[]): ManagedUser[] {
  const filtered = users.filter(
    (u) => (u.email || "").toLowerCase() !== ROOT_ADMIN_EMAIL
  );
  const existingRoot = users.find(
    (u) => (u.email || "").toLowerCase() === ROOT_ADMIN_EMAIL
  );
  const rootRecord: ManagedUser = existingRoot
    ? { ...existingRoot, email: ROOT_ADMIN_EMAIL, role: "admin" }
    : DEFAULT_ADMIN_USER;
  return [rootRecord, ...filtered];
}

/**
 * Loads persisted users from localStorage, seeded with software.2040@pgel.in as admin.
 */
export function loadManagedUsers(): ManagedUser[] {
  if (typeof window === "undefined") {
    return SEEDED_USERS;
  }
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(SEEDED_USERS));
      return SEEDED_USERS;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return ensureRootAdmin(parsed);
    }
  } catch {
    // Ignore storage read errors and fall back to seeded users
  }
  return SEEDED_USERS;
}

/**
 * Persists user directory to localStorage while preserving the root admin record.
 */
export function saveManagedUsers(users: ManagedUser[]): ManagedUser[] {
  const sanitized = ensureRootAdmin(users);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // Ignore storage write errors
    }
  }
  return sanitized;
}

/**
 * Finds an authorized user record matching the email or +91 phone identifier, or null if not allowed.
 */
export function findAuthorizedUser(
  identifier: string,
  users: ManagedUser[]
): ManagedUser | null {
  const cleanId = identifier.trim().toLowerCase();
  const phoneKey = normalizePhoneNumber(identifier);
  const matched = users.find((u) => {
    if (u.email && u.email.toLowerCase() === cleanId) return true;
    if (phoneKey && u.phone && normalizePhoneNumber(u.phone) === phoneKey) return true;
    return false;
  });
  if (matched) return matched;
  if (cleanId === ROOT_ADMIN_EMAIL) return DEFAULT_ADMIN_USER;
  return null;
}

/**
 * Resolves the effective role for a signed-in email or +91 phone identifier.
 */
export function resolveUserRole(identifier: string, users: ManagedUser[]): UserRole {
  const matched = findAuthorizedUser(identifier, users);
  return matched ? matched.role : "read";
}

/**
 * Returns true if the role permits adding SAP material code mappings.
 */
export function canWriteSap(role: UserRole): boolean {
  return role === "write" || role === "admin";
}

/**
 * Returns true if the role permits adding, updating, and deleting users and roles.
 */
export function canManageUsers(role: UserRole): boolean {
  return role === "admin";
}

/**
 * Loads persisted write-access requests from localStorage.
 */
export function loadAccessRequests(): AccessRequest[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(ACCESS_REQUESTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Persists write-access requests to localStorage.
 */
export function saveAccessRequests(requests: AccessRequest[]): AccessRequest[] {
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(ACCESS_REQUESTS_STORAGE_KEY, JSON.stringify(requests));
    } catch {
      // Ignore storage write errors
    }
  }
  return requests;
}
