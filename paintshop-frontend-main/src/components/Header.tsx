"use client";

import React from "react";
import { LogOut, UserCheck } from "lucide-react";
import { UserRole } from "@/lib/accessControl";

interface HeaderProps {
  currentTab?: string;
  onActionClick?: () => void;
  signedInUser?: string;
  userRole?: UserRole;
  onSignOut?: () => void;
}

/**
 * Top production line bar displaying active line title and signed-in operator controls.
 */
export default function Header({
  signedInUser,
  userRole,
  onSignOut,
}: HeaderProps): React.ReactElement {
  return (
    <header className="h-13 sm:h-14 px-4 sm:px-6 flex flex-row items-center justify-between gap-3 border-b border-neutral-200 bg-white shrink-0">
      <div>
        <h1 className="text-sm sm:text-base md:text-lg font-bold tracking-tight text-neutral-950 font-mono uppercase">
          Production Line <span className="font-medium text-neutral-500">PGTL</span>
        </h1>
      </div>

      {signedInUser ? (
        <div className="flex items-center gap-2">
          <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-neutral-100 border border-neutral-200 text-[11px] font-mono text-neutral-700">
            <UserCheck className="w-3.5 h-3.5 text-[#ff5e14]" />
            <span className="truncate max-w-[200px]">{signedInUser}</span>
            {userRole ? (
              <span className="ml-1 px-1.5 py-0.2 rounded-[3px] bg-white border border-neutral-200 text-[9px] font-bold uppercase text-neutral-700">
                {userRole}
              </span>
            ) : null}
          </div>

          {onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border border-neutral-200 bg-white hover:bg-neutral-50 text-[11px] font-mono font-semibold text-neutral-700 hover:text-neutral-950 transition-colors cursor-pointer"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}
