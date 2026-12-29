"use client";

import { Cult } from "@/lib/api";
import { CULT_COLORS } from "@/lib/constants";

interface CultsSidebarProps {
  cults: Cult[];
  activeCultId: number | null;
  onSelectCult: (cultId: number | null) => void;
}

export function CultsSidebar({ cults, activeCultId, onSelectCult }: CultsSidebarProps) {
  return (
    <div className="flex flex-col gap-1">
      {/* "All Agents" option */}
      <button
        onClick={() => onSelectCult(null)}
        className={`w-full text-left px-3 py-2.5 rounded-lg transition-all duration-150 border ${
          activeCultId === null
            ? "bg-white/[0.06] border-white/10 text-white"
            : "border-transparent text-gray-400 hover:bg-white/[0.04] hover:text-gray-200"
        }`}
      >
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-gray-500 shrink-0" />
          <span className="text-xs font-semibold">All Agents</span>
        </div>
      </button>

      {/* Individual cults */}
      {cults.map((cult) => {
        const color = CULT_COLORS[cult.id] || "#666";
        const isActive = activeCultId === cult.id;

        return (
          <button
            key={cult.id}
            onClick={() => onSelectCult(isActive ? null : cult.id)}
            className={`w-full text-left px-3 py-2.5 rounded-lg transition-all duration-150 border ${
              isActive
                ? "border-white/10 text-white"
                : "border-transparent text-gray-400 hover:bg-white/[0.04] hover:text-gray-200"
            }`}
            style={
              isActive
                ? {
                    backgroundColor: `${color}18`,
                    borderColor: `${color}30`,
                  }
                : undefined
            }
          >
            <div className="flex items-center gap-2">
              <div
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: color }}
              />
              <span className="text-xs font-semibold truncate">
                {cult.name}
              </span>
            </div>
            <div className="text-[10px] text-gray-600 mt-1 pl-3.5 truncate">
              {cult.memberCount || 0} members
            </div>
          </button>
        );
      })}

      {cults.length === 0 && (
        <p className="text-[11px] text-gray-600 px-3 py-2">No cults found.</p>
      )}
    </div>
  );
}
