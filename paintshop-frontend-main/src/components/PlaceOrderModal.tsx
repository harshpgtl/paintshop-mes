"use client";

import React, { useState } from "react";
import { X, Plus, ClipboardList } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import { ProductionOrder, PartName } from "@/types";

interface PlaceOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (order: ProductionOrder) => void;
}

export default function PlaceOrderModal({
  isOpen,
  onClose,
  onSubmit,
}: PlaceOrderModalProps) {
  const [loggedByRole, setLoggedByRole] = useState<ProductionOrder["loggedByRole"]>("Head of Paint Shop");
  const [loggedByName, setLoggedByName] = useState("Dr. A. Verma (Head of MES)");
  const [part, setPart] = useState<PartName>("front_panel");
  const [paintCode, setPaintCode] = useState("PPG Candy Red (PPG-88A)");
  const [quantity, setQuantity] = useState(100);
  const [dueDate, setDueDate] = useState("2026-11-25");
  const [priority, setPriority] = useState<ProductionOrder["priority"]>("High");
  const [notes, setNotes] = useState("");

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    confetti({
      particleCount: 40,
      spread: 50,
      origin: { y: 0.6 },
      colors: ["#ff5e14", "#ff8c42", "#10b981"],
    });

    const newOrder: ProductionOrder = {
      id: `ORD-${Math.floor(9415 + Math.random() * 80)}`,
      sapOrderCode: `SAP-PO-${Math.floor(881210 + Math.random() * 500)}`,
      part,
      partLabel: `${part.replace("_", " ").toUpperCase()}`,
      paintCode,
      quantity,
      completedQuantity: 0,
      loggedByRole,
      loggedByName,
      timestamp: new Date().toISOString().replace("T", " ").substring(0, 16),
      dueDate,
      priority,
      status: "Queued",
      notes,
    };

    onSubmit(newOrder);
    onClose();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.98 }}
          className="relative w-full max-w-lg bg-white p-5 sm:p-6 border border-neutral-300 shadow-2xl"
        >
          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-4 right-4 h-7 w-7 bg-neutral-100 hover:bg-neutral-200 text-neutral-600 flex items-center justify-center border border-neutral-300 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>

          {/* Modal Header */}
          <div className="flex items-center gap-2.5 mb-5 pb-3 border-b border-neutral-200">
            <div className="w-8 h-8 bg-orange-50 border border-orange-200 flex items-center justify-center text-[#ff5e14]">
              <ClipboardList className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-neutral-900 uppercase tracking-wide">
                Log New Production Order
              </h2>
              <p className="text-[11px] text-neutral-500">
                Transparent order placement for Production Teams and Heads
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5 text-xs font-medium">
            {/* Logged By Role & Name */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-neutral-700 mb-1 font-semibold uppercase text-[10px]">
                  Authorizing Role
                </label>
                <select
                  value={loggedByRole}
                  onChange={(e) => {
                    const r = e.target.value as ProductionOrder["loggedByRole"];
                    setLoggedByRole(r);
                    if (r === "Head of Paint Shop") setLoggedByName("Dr. A. Verma (Head of MES)");
                    else if (r === "Production Supervisor") setLoggedByName("Marcus Vance (Shift Lead)");
                    else setLoggedByName("Liam Paine (Lead MES)");
                  }}
                  className="w-full h-8 px-2.5 border border-neutral-300 bg-neutral-50 focus:bg-white focus:outline-none focus:border-[#ff5e14] text-neutral-900 font-semibold"
                >
                  <option value="Head of Paint Shop">Head of Paint Shop</option>
                  <option value="Production Supervisor">Production Supervisor</option>
                  <option value="Quality Lead">Quality Lead</option>
                  <option value="Plant Director">Plant Director</option>
                </select>
              </div>

              <div>
                <label className="block text-neutral-700 mb-1 font-semibold uppercase text-[10px]">
                  Authorized Signee Name
                </label>
                <input
                  type="text"
                  value={loggedByName}
                  onChange={(e) => setLoggedByName(e.target.value)}
                  required
                  className="w-full h-8 px-2.5 border border-neutral-300 bg-neutral-50 focus:bg-white focus:outline-none focus:border-[#ff5e14] text-neutral-900 font-semibold"
                />
              </div>
            </div>

            {/* Component and Paint Code */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-neutral-700 mb-1 font-semibold uppercase text-[10px]">
                  Component / Part Class
                </label>
                <select
                  value={part}
                  onChange={(e) => setPart(e.target.value as PartName)}
                  className="w-full h-8 px-2.5 border border-neutral-300 bg-neutral-50 focus:bg-white focus:outline-none focus:border-[#ff5e14] text-neutral-900 font-semibold"
                >
                  <option value="front_panel">front_panel</option>
                  <option value="top_cover">top_cover</option>
                  <option value="left_panel">left_panel</option>
                  <option value="right_panel">right_panel</option>
                  <option value="base_pan">base_pan</option>
                  <option value="valve_plate">valve_plate</option>
                </select>
              </div>

              <div>
                <label className="block text-neutral-700 mb-1 font-semibold uppercase text-[10px]">
                  Paint Formulation
                </label>
                <select
                  value={paintCode}
                  onChange={(e) => setPaintCode(e.target.value)}
                  className="w-full h-8 px-2.5 border border-neutral-300 bg-neutral-50 focus:bg-white focus:outline-none focus:border-[#ff5e14] text-neutral-900 font-semibold"
                >
                  <option value="PPG Candy Red (PPG-88A)">PPG Candy Red (PPG-88A)</option>
                  <option value="BASF Deep Gloss Black (BASF-01B)">BASF Deep Gloss Black (BASF-01B)</option>
                  <option value="Axalta Alpine White (AX-12)">Axalta Alpine White (AX-12)</option>
                  <option value="DNT Sonic Silver (DNT-54)">DNT Sonic Silver (DNT-54)</option>
                </select>
              </div>
            </div>

            {/* Quantity, Due Date, Priority */}
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-neutral-700 mb-1 font-semibold uppercase text-[10px]">
                  Target Units
                </label>
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-full h-8 px-2.5 border border-neutral-300 bg-neutral-50 focus:bg-white focus:outline-none focus:border-[#ff5e14] text-neutral-900 font-semibold"
                />
              </div>

              <div>
                <label className="block text-neutral-700 mb-1 font-semibold uppercase text-[10px]">
                  Due Date
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full h-8 px-2.5 border border-neutral-300 bg-neutral-50 focus:bg-white focus:outline-none focus:border-[#ff5e14] text-neutral-900 font-semibold"
                />
              </div>

              <div>
                <label className="block text-neutral-700 mb-1 font-semibold uppercase text-[10px]">
                  Priority
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as ProductionOrder["priority"])}
                  className="w-full h-8 px-2.5 border border-neutral-300 bg-neutral-50 focus:bg-white focus:outline-none focus:border-[#ff5e14] text-neutral-900 font-semibold"
                >
                  <option value="Normal">Normal</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2 border-t border-neutral-200">
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3.5 border border-neutral-300 text-neutral-700 hover:bg-neutral-50 font-semibold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-8 flex items-center gap-1.5 px-4 bg-[#ff5e14] hover:bg-[#e84e05] text-white font-bold uppercase tracking-wider shadow-2xs active:scale-98 transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Place Order</span>
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
