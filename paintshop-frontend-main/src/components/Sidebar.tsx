"use client";

import React from "react";
import {
  Video,
  BarChart3,
  Flag,
  FileSpreadsheet,
  Database,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";

interface SidebarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
  defectCount: number;
  alertCount: number;
}

export default function Sidebar({
  currentTab,
  setCurrentTab,
  isCollapsed,
  setIsCollapsed,
  defectCount,
  alertCount,
}: SidebarProps) {
  const menuItems = [
    {
      id: "live",
      label: "Live View",
      icon: Video,
      badge: null,
    },
    {
      id: "analytics",
      label: "Analytics",
      icon: BarChart3,
      badge: null,
    },
    {
      id: "alerts",
      label: "Reports",
      icon: FileSpreadsheet,
      badge: alertCount > 0 ? alertCount : null,
      badgeColor: "bg-amber-100 text-amber-700",
    },
    {
      id: "defects",
      label: "Flag Issue",
      icon: Flag,
      badge: defectCount > 0 ? defectCount : null,
      badgeColor: "bg-red-100 text-red-700",
    },
    {
      id: "sap",
      label: "SAP Map",
      icon: Database,
      badge: null,
    },
  ];

  return (
    <aside
      className={`relative flex flex-col bg-white border-r border-neutral-200 transition-all duration-200 select-none ${
        isCollapsed ? "w-[48px] sm:w-[60px]" : "w-[216px] sm:w-[232px]"
      } shrink-0 h-full py-3 sm:py-3.5 px-1 sm:px-2 z-20`}
    >
      {/* Brand Header: Logo is completely removed when sidebar is collapsed */}
      <div
        className={`flex items-center ${
          isCollapsed ? "justify-center" : "justify-between"
        } px-1 pb-3.5 border-b border-neutral-200 mb-2`}
      >
        {!isCollapsed && (
          <div className="flex items-center gap-2 overflow-hidden min-w-0">
            <img
              src="/logo.png"
              alt="PG Logo"
              className="h-5 sm:h-5.5 w-auto object-contain shrink-0"
            />
            <span className="font-semibold text-[13px] sm:text-[14px] tracking-tight text-neutral-900 leading-none whitespace-nowrap uppercase font-sans">
              PaintShop<span className="font-black text-[#ff5e14] tracking-normal">MES</span>
            </span>
          </div>
        )}

        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="h-6.5 w-6.5 flex items-center justify-center text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100 transition-colors cursor-pointer rounded-[4px]"
          title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {isCollapsed ? (
            <PanelLeftOpen className="w-4 h-4" />
          ) : (
            <PanelLeftClose className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* 5 Core Navigation Menu Items */}
      <nav className="flex-1 space-y-1 mt-1">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;

          return (
            <button
              key={item.id}
              onClick={() => setCurrentTab(item.id)}
              title={isCollapsed ? item.label : undefined}
              className={`w-full h-7 sm:h-7.5 flex items-center ${
                isCollapsed ? "justify-center px-0" : "justify-between px-2.5"
              } text-xs transition-all cursor-pointer rounded-[4px] ${
                isActive
                  ? "bg-[#ff5e14] text-white shadow-2xs font-semibold"
                  : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 font-medium"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isActive ? "text-white" : "text-neutral-500"
                  }`}
                />
                {!isCollapsed && (
                  <span className={`whitespace-nowrap uppercase text-[11px] ${
                    isActive ? "font-semibold tracking-wide text-white" : "font-medium tracking-normal text-neutral-600"
                  }`}>
                    {item.label}
                  </span>
                )}
              </div>

              {!isCollapsed && item.badge !== null && (
                <span
                  className={`px-1.5 py-0.2 text-[9px] font-semibold tabular-nums rounded-[3px] ${
                    isActive ? "bg-white text-[#ff5e14]" : item.badgeColor
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="pt-2 mt-2 border-t border-neutral-200">
        <button
          onClick={() => setCurrentTab("settings")}
          title={isCollapsed ? "Settings" : undefined}
          className={`w-full h-7 sm:h-7.5 flex items-center ${
            isCollapsed ? "justify-center px-0" : "justify-between px-2.5"
          } text-xs transition-all cursor-pointer rounded-[4px] ${
            currentTab === "settings"
              ? "bg-[#ff5e14] text-white shadow-2xs font-semibold"
              : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 font-medium"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Settings
              className={`w-3.5 h-3.5 shrink-0 ${
                currentTab === "settings" ? "text-white" : "text-neutral-500"
              }`}
            />
            {!isCollapsed && (
              <span
                className={`whitespace-nowrap uppercase text-[11px] ${
                  currentTab === "settings"
                    ? "font-semibold tracking-wide text-white"
                    : "font-medium tracking-normal text-neutral-600"
                }`}
              >
                Settings
              </span>
            )}
          </div>
        </button>
      </div>
    </aside>
  );
}
