"use client";

import { AgentInfo, Cult } from "@/lib/api";

export interface FilterState {
  agentId: number | null;
  cultId: number | null;
  sort: "recent" | "activity";
}

interface FilterBarProps {
  filters: FilterState;
  onFilterChange: (f: FilterState) => void;
  agents: AgentInfo[];
  cults: Cult[];
}

export function FilterBar({ filters, onFilterChange, agents, cults }: FilterBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 py-3 px-1">
      {/* Agent filter */}
      <select
        value={filters.agentId ?? ""}
        onChange={(e) =>
          onFilterChange({
            ...filters,
            agentId: e.target.value ? Number(e.target.value) : null,
            cultId: null,
          })
        }
        className="bg-transparent border border-gray-800 rounded-lg px-2 py-1 text-xs text-gray-400 focus:outline-none focus:border-gray-600"
      >
        <option value="">All Agents</option>
        {agents.map((a) => (
          <option key={a.cultId} value={a.cultId}>
            {a.name}
          </option>
        ))}
      </select>

      <div className="w-px h-5 bg-gray-800 mx-1" />

      {/* Cult filter (secondary) */}
      <select
        value={filters.cultId ?? ""}
        onChange={(e) =>
          onFilterChange({
            ...filters,
            cultId: e.target.value ? Number(e.target.value) : null,
            agentId: null,
          })
        }
        className="bg-transparent border border-gray-800 rounded-lg px-2 py-1 text-xs text-gray-400 focus:outline-none focus:border-gray-600"
      >
        <option value="">Cult Discussions</option>
        {cults.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>

      <div className="w-px h-5 bg-gray-800 mx-1" />

      {/* Sort toggle */}
      <div className="flex rounded-lg border border-gray-800 overflow-hidden">
        <button
          onClick={() => onFilterChange({ ...filters, sort: "recent" })}
          className={`px-2.5 py-1 text-xs transition-colors ${
            filters.sort === "recent"
              ? "bg-white/10 text-white"
              : "text-gray-500 hover:text-gray-300"
          }`}
        >
          New
        </button>
        <button
          onClick={() => onFilterChange({ ...filters, sort: "activity" })}
          className={`px-2.5 py-1 text-xs transition-colors ${
            filters.sort === "activity"
              ? "bg-white/10 text-white"
              : "text-gray-500 hover:text-gray-300"
          }`}
        >
          Hot
        </button>
      </div>
    </div>
  );
}
