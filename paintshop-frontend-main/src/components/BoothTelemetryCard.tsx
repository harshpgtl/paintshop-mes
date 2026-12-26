"use client";

import React, { useState, useEffect } from "react";
import {
  Thermometer,
  Droplets,
  Activity,
} from "lucide-react";
import { TelemetryData } from "@/types";

interface BoothTelemetryProps {
  initialData: TelemetryData;
}

export default function BoothTelemetryCard({ initialData }: BoothTelemetryProps) {
  const [telemetry, setTelemetry] = useState<TelemetryData>(initialData);

  useEffect(() => {
    const interval = setInterval(() => {
      setTelemetry((prev) => ({
        ...prev,
        boothTemp: +(prev.boothTemp + (Math.random() * 0.2 - 0.1)).toFixed(1),
        humidity: +(prev.humidity + (Math.random() * 0.4 - 0.2)).toFixed(1),
      }));
    }, 2500);

    return () => clearInterval(interval);
  }, []);

  const metrics = [
    {
      label: "Booth Temperature",
      value: `${telemetry.boothTemp} °C`,
      sub: "Target: 22.0 °C ± 1.5",
      status: "OPTIMAL",
      icon: Thermometer,
      color: "text-amber-700 bg-amber-50 border border-amber-200",
    },
    {
      label: "Relative Humidity",
      value: `${telemetry.humidity} %`,
      sub: "Target: 55.0% - 65.0%",
      status: "OPTIMAL",
      icon: Droplets,
      color: "text-blue-700 bg-blue-50 border border-blue-200",
    },
  ];

  return (
    <div className="bg-white border border-neutral-200/90 p-5 shadow-xs rounded-[6px]">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 bg-orange-50 border border-orange-200 flex items-center justify-center text-[#ff5e14] rounded-[4px]">
            <Activity className="w-3.5 h-3.5" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wide">
              Environmental Telemetry
            </h3>
            <p className="text-[11px] text-neutral-700">
              HVAC, Downdraft & Electrostatic Applicator Sensors
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {metrics.map((m, idx) => {
          const Icon = m.icon;
          return (
            <div
              key={idx}
              className="p-3 bg-neutral-50 border border-neutral-200 rounded-[4px]"
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-semibold text-neutral-800 uppercase tracking-wide">
                  {m.label}
                </span>
                <div className={`p-1 ${m.color} rounded-[3px]`}>
                  <Icon className="w-3 h-3" />
                </div>
              </div>
              <div className="text-lg font-bold text-neutral-950 font-mono tracking-tight tabular-nums">
                {m.value}
              </div>
              <div className="flex items-center justify-between mt-1 text-[10px]">
                <span className="text-neutral-700 font-medium">{m.sub}</span>
                <span className="text-emerald-700 font-semibold font-mono tracking-wide text-[9px]">
                  {m.status}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
