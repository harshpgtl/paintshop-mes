"use client";

import React, { useState } from "react";
import {
  UserPlus,
  Trash2,
  Pencil,
  Check,
  X,
  Send,
  Clock,
} from "lucide-react";
import {
  AccessRequest,
  ManagedUser,
  ROOT_ADMIN_EMAIL,
  UserRole,
  canManageUsers,
  normalizePhoneNumber,
  normalizeWorkEmail,
} from "@/lib/accessControl";

interface SettingsSectionProps {
  currentUserIdentifier: string;
  currentUserRole: UserRole;
  users: ManagedUser[];
  onUpdateUsers: (nextUsers: ManagedUser[]) => void;
  accessRequests: AccessRequest[];
  onUpdateRequests: (nextRequests: AccessRequest[]) => void;
}

const ROLE_BADGE: Record<UserRole, { label: string; cls: string }> = {
  read: {
    label: "READ",
    cls: "bg-neutral-100 text-neutral-700 border-neutral-300",
  },
  write: {
    label: "WRITE",
    cls: "bg-sky-50 text-sky-700 border-sky-200",
  },
  admin: {
    label: "ADMIN",
    cls: "bg-orange-50 text-[#ff5e14] border-orange-200",
  },
};

/**
 * Compact settings view displaying a simple role legend, write-access requests, and authorized users.
 */
export default function SettingsSection({
  currentUserIdentifier,
  currentUserRole,
  users,
  onUpdateUsers,
  accessRequests,
  onUpdateRequests,
}: SettingsSectionProps): React.ReactElement {
  const isAdmin = canManageUsers(currentUserRole);
  const isReadOnly = currentUserRole === "read";

  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>("");
  const [newEmail, setNewEmail] = useState<string>("");
  const [newPhone, setNewPhone] = useState<string>("");
  const [newRole, setNewRole] = useState<UserRole>("read");
  const [formError, setFormError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState<string>("");
  const [editEmail, setEditEmail] = useState<string>("");
  const [editPhone, setEditPhone] = useState<string>("");
  const [editRole, setEditRole] = useState<UserRole>("read");
  const [editError, setEditError] = useState<string | null>(null);

  const [showRequestForm, setShowRequestForm] = useState<boolean>(false);
  const [requestReason, setRequestReason] = useState<string>("");
  const [requestError, setRequestError] = useState<string | null>(null);

  const myPendingRequest = accessRequests.find(
    (r) =>
      r.identifier.toLowerCase() === currentUserIdentifier.toLowerCase() &&
      r.status === "pending"
  );
  const pendingRequests = accessRequests.filter((r) => r.status === "pending");

  const handleAddUser = (e: React.FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const rawEmail = newEmail.trim();
    const rawPhone = newPhone.trim();

    if (!rawEmail && !rawPhone) {
      setFormError("Enter an email or phone number.");
      return;
    }

    let validatedEmail = "";
    if (rawEmail) {
      const parsed = normalizeWorkEmail(rawEmail);
      if (!parsed.valid) {
        setFormError(parsed.error || "Invalid @pgel.in email.");
        return;
      }
      validatedEmail = parsed.normalized;
    }

    let validatedPhone = "";
    if (rawPhone) {
      validatedPhone = normalizePhoneNumber(rawPhone);
      if (!validatedPhone) {
        setFormError("Enter a 10-digit phone number.");
        return;
      }
    }

    const duplicate = users.some(
      (u) =>
        (validatedEmail && u.email?.toLowerCase() === validatedEmail) ||
        (validatedPhone && u.phone === validatedPhone)
    );
    if (duplicate) {
      setFormError("User already exists.");
      return;
    }

    const fallbackName = validatedEmail
      ? validatedEmail.split("@")[0]
      : validatedPhone;

    const entry: ManagedUser = {
      id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: newName.trim() || fallbackName,
      email: validatedEmail || undefined,
      phone: validatedPhone || undefined,
      role: newRole,
      createdAt: new Date().toISOString(),
    };

    onUpdateUsers([...users, entry]);
    setNewName("");
    setNewEmail("");
    setNewPhone("");
    setNewRole("read");
    setFormError(null);
    setShowAddForm(false);
  };

  const handleStartEdit = (user: ManagedUser): void => {
    setEditingId(user.id);
    setEditName(user.name);
    setEditEmail(user.email || "");
    setEditPhone(
      user.phone ? user.phone.replace(/^\+91\s*/, "").replace(/\s+/g, "") : ""
    );
    setEditRole(user.role);
    setEditError(null);
  };

  const handleSaveEdit = (user: ManagedUser): void => {
    const rawEmail = editEmail.trim();
    const rawPhone = editPhone.trim();

    if (!rawEmail && !rawPhone) {
      setEditError("Email or phone required.");
      return;
    }

    let validatedEmail = "";
    if (rawEmail) {
      const parsed = normalizeWorkEmail(rawEmail);
      if (!parsed.valid) {
        setEditError(parsed.error || "Invalid @pgel.in email.");
        return;
      }
      validatedEmail = parsed.normalized;
    }

    let validatedPhone = "";
    if (rawPhone) {
      validatedPhone = normalizePhoneNumber(rawPhone);
      if (!validatedPhone) {
        setEditError("Invalid 10-digit phone.");
        return;
      }
    }

    const duplicate = users.some(
      (u) =>
        u.id !== user.id &&
        ((validatedEmail && u.email?.toLowerCase() === validatedEmail) ||
          (validatedPhone && u.phone === validatedPhone))
    );
    if (duplicate) {
      setEditError("Duplicate email or phone.");
      return;
    }

    const updated = users.map((u) => {
      if (u.id !== user.id) return u;
      return {
        ...u,
        name: editName.trim() || u.name,
        email: validatedEmail || undefined,
        phone: validatedPhone || undefined,
        role:
          (u.email || "").toLowerCase() === ROOT_ADMIN_EMAIL
            ? "admin"
            : editRole,
      };
    });

    onUpdateUsers(updated);
    setEditingId(null);
    setEditError(null);
  };

  const handleRoleChange = (user: ManagedUser, role: UserRole): void => {
    if ((user.email || "").toLowerCase() === ROOT_ADMIN_EMAIL) return;
    onUpdateUsers(users.map((u) => (u.id === user.id ? { ...u, role } : u)));
  };

  const handleDeleteUser = (user: ManagedUser): void => {
    if ((user.email || "").toLowerCase() === ROOT_ADMIN_EMAIL) return;
    onUpdateUsers(users.filter((u) => u.id !== user.id));
    if (editingId === user.id) {
      setEditingId(null);
    }
  };

  const handleSubmitWriteRequest = (e: React.FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const reason = requestReason.trim();
    if (!reason) {
      setRequestError("Enter a brief reason.");
      return;
    }
    const req: AccessRequest = {
      id: `req-${Date.now()}`,
      identifier: currentUserIdentifier,
      reason,
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    onUpdateRequests([req, ...accessRequests]);
    setRequestReason("");
    setRequestError(null);
    setShowRequestForm(false);
  };

  const handleResolveRequest = (
    req: AccessRequest,
    decision: "approved" | "rejected"
  ): void => {
    if (decision === "approved") {
      const targetId = req.identifier.trim().toLowerCase();
      const targetPhone = normalizePhoneNumber(req.identifier);
      const updatedUsers = users.map((u) => {
        const emailMatch = u.email?.toLowerCase() === targetId;
        const phoneMatch = targetPhone && u.phone === targetPhone;
        if (emailMatch || phoneMatch) {
          return { ...u, role: "write" as UserRole };
        }
        return u;
      });
      onUpdateUsers(updatedUsers);
    }
    onUpdateRequests(
      accessRequests.map((r) => (r.id === req.id ? { ...r, status: decision } : r))
    );
  };

  return (
    <div className="max-w-3xl mx-auto w-full space-y-3.5 py-1">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-1 text-[11px] text-neutral-500">
        <span>
          <strong className="text-neutral-800 font-semibold">Read:</strong> View, export &amp; report
        </span>
        <span>
          <strong className="text-sky-700 font-semibold">Write:</strong> + Add SAP code
        </span>
        <span>
          <strong className="text-[#ff5e14] font-semibold">Admin:</strong> + Manage users
        </span>
      </div>

      {isAdmin && pendingRequests.length > 0 ? (
        <div className="bg-white border border-orange-200 p-4 rounded-[8px] space-y-2.5">
          <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wide font-mono">
            Write Access Requests ({pendingRequests.length})
          </h3>
          <div className="divide-y divide-neutral-100">
            {pendingRequests.map((req) => (
              <div
                key={req.id}
                className="py-2 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-mono font-semibold text-neutral-900">
                    {req.identifier}
                  </div>
                  <div className="text-[11px] text-neutral-600 mt-0.5">
                    {req.reason}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleResolveRequest(req, "approved")}
                    className="h-7 px-2.5 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-[4px] cursor-pointer"
                  >
                    Approve Write
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResolveRequest(req, "rejected")}
                    className="h-7 px-2.5 text-[11px] font-semibold bg-neutral-100 hover:bg-neutral-200 text-neutral-700 rounded-[4px] cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="bg-white border border-neutral-200 p-4 rounded-[8px]">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-neutral-100 mb-3">
          <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wide font-mono">
            Authorized Users ({users.length})
          </h3>

          {isAdmin ? (
            <button
              type="button"
              onClick={() => {
                setShowAddForm(!showAddForm);
                setFormError(null);
              }}
              className="h-7 px-2.5 inline-flex items-center gap-1.5 text-[11px] font-semibold bg-[#ff5e14] hover:bg-[#e55310] text-white transition-colors cursor-pointer rounded-[5px]"
            >
              {showAddForm ? <X className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
              <span>{showAddForm ? "Cancel" : "Add User"}</span>
            </button>
          ) : isReadOnly ? (
            myPendingRequest ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-[5px]">
                <Clock className="w-3 h-3" />
                <span>Write request pending</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setShowRequestForm(!showRequestForm);
                  setRequestError(null);
                }}
                className="h-7 px-2.5 inline-flex items-center gap-1.5 text-[11px] font-semibold bg-neutral-900 hover:bg-neutral-800 text-white transition-colors cursor-pointer rounded-[5px]"
              >
                <Send className="w-3 h-3" />
                <span>{showRequestForm ? "Cancel" : "Request Write Access"}</span>
              </button>
            )
          ) : null}
        </div>

        {isReadOnly && showRequestForm ? (
          <form
            onSubmit={handleSubmitWriteRequest}
            className="mb-4 p-3 bg-neutral-50 border border-neutral-200 rounded-[6px] space-y-2"
          >
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={requestReason}
                onChange={(e) => setRequestReason(e.target.value)}
                placeholder="Reason for write access (e.g. Need to add new SAP codes)"
                className="flex-1 h-8 px-2.5 text-xs bg-white border border-neutral-300 focus:outline-none focus:border-[#ff5e14] rounded-[4px]"
              />
              <button
                type="submit"
                className="h-8 px-3 text-[11px] font-semibold bg-[#ff5e14] hover:bg-[#e55310] text-white rounded-[4px] cursor-pointer shrink-0"
              >
                Send to Admin
              </button>
            </div>
            {requestError ? (
              <p className="text-[11px] font-medium text-red-600">{requestError}</p>
            ) : null}
          </form>
        ) : null}

        {isAdmin && showAddForm ? (
          <form
            onSubmit={handleAddUser}
            className="mb-4 p-3 bg-neutral-50 border border-neutral-200 rounded-[6px] space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Name (optional)"
                className="h-8 px-2.5 text-xs bg-white border border-neutral-300 focus:outline-none focus:border-[#ff5e14] rounded-[4px]"
              />
              <input
                type="text"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Email (@pgel.in)"
                className="h-8 px-2.5 text-xs bg-white border border-neutral-300 focus:outline-none focus:border-[#ff5e14] font-mono rounded-[4px]"
              />
              <input
                type="tel"
                inputMode="numeric"
                value={newPhone}
                onChange={(e) =>
                  setNewPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                }
                placeholder="Phone (10 digits)"
                className="h-8 px-2.5 text-xs bg-white border border-neutral-300 focus:outline-none focus:border-[#ff5e14] font-mono rounded-[4px]"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="h-8 px-2 text-xs bg-white border border-neutral-300 focus:outline-none focus:border-[#ff5e14] font-mono rounded-[4px]"
              >
                <option value="read">READ</option>
                <option value="write">WRITE</option>
                <option value="admin">ADMIN</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-red-600 font-medium">
                {formError || ""}
              </span>
              <button
                type="submit"
                className="h-7 px-3 text-[11px] font-semibold bg-neutral-900 hover:bg-neutral-800 text-white rounded-[4px] cursor-pointer"
              >
                Save User
              </button>
            </div>
          </form>
        ) : null}

        {editError ? (
          <p className="mb-2 text-[11px] font-medium text-red-600">{editError}</p>
        ) : null}

        <div className="divide-y divide-neutral-100">
          {users.map((user) => {
            const isRootAdmin =
              (user.email || "").toLowerCase() === ROOT_ADMIN_EMAIL;
            const isEditing = editingId === user.id;

            return (
              <div
                key={user.id}
                className="py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  {isEditing ? (
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Name"
                        className="h-7 px-2 text-xs bg-white border border-neutral-300 rounded-[4px] w-36"
                      />
                      <input
                        type="text"
                        value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                        placeholder="Email (@pgel.in)"
                        className="h-7 px-2 text-xs bg-white border border-neutral-300 rounded-[4px] w-44 font-mono"
                      />
                      <input
                        type="tel"
                        inputMode="numeric"
                        value={editPhone}
                        onChange={(e) =>
                          setEditPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                        }
                        placeholder="Phone"
                        className="h-7 px-2 text-xs bg-white border border-neutral-300 rounded-[4px] w-32 font-mono"
                      />
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-neutral-900 truncate">
                          {user.name}
                        </span>
                        {isRootAdmin ? (
                          <span className="text-[9px] font-mono uppercase px-1.5 py-0.2 bg-neutral-100 text-neutral-500 rounded-[3px]">
                            Root
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[11px] font-mono text-neutral-500 mt-0.5 truncate">
                        {[user.email, user.phone].filter(Boolean).join(" · ")}
                      </div>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isAdmin && !isRootAdmin ? (
                    <select
                      value={isEditing ? editRole : user.role}
                      onChange={(e) => {
                        const nextRole = e.target.value as UserRole;
                        if (isEditing) {
                          setEditRole(nextRole);
                        } else {
                          handleRoleChange(user, nextRole);
                        }
                      }}
                      className="h-7 px-2 text-[11px] font-mono font-semibold bg-white border border-neutral-300 rounded-[4px] focus:outline-none focus:border-[#ff5e14]"
                    >
                      <option value="read">READ</option>
                      <option value="write">WRITE</option>
                      <option value="admin">ADMIN</option>
                    </select>
                  ) : (
                    <span
                      className={`px-2 py-0.5 text-[10px] font-mono font-bold border rounded-[4px] ${ROLE_BADGE[user.role].cls}`}
                    >
                      {ROLE_BADGE[user.role].label}
                    </span>
                  )}

                  {isAdmin && !isRootAdmin ? (
                    isEditing ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(user)}
                          className="h-7 w-7 inline-flex items-center justify-center rounded-[4px] bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                          title="Save"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditError(null);
                          }}
                          className="h-7 w-7 inline-flex items-center justify-center rounded-[4px] bg-neutral-200 text-neutral-700 hover:bg-neutral-300 cursor-pointer"
                          title="Cancel"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(user)}
                          className="h-7 w-7 inline-flex items-center justify-center rounded-[4px] text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 cursor-pointer"
                          title="Edit"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(user)}
                          className="h-7 w-7 inline-flex items-center justify-center rounded-[4px] text-red-600 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
