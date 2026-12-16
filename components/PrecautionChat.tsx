"use client";

import { useState } from "react";
import CommunityChat from "@/components/CommunityChat";

const ROOMS = [
  { id: "maharashtra", label: "Maharashtra" },
  { id: "mumbai", label: "Mumbai" },
  { id: "pune", label: "Pune" },
  { id: "konkan", label: "Konkan" },
] as const;

type RoomId = (typeof ROOMS)[number]["id"];

export default function PrecautionChat() {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState<RoomId>("maharashtra");

  return (
    <section className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-white">Community Chat</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Share local conditions with people nearby. Unverified, so verify
            before acting.
          </p>
        </div>
        {isOpen && (
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="shrink-0 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
          >
            Hide chat
          </button>
        )}
      </div>

      {!isOpen ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="mt-3 w-full rounded-xl border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 px-4 py-2.5 text-sm font-semibold text-cyan-300 transition-colors cursor-pointer"
        >
          Open community chat
        </button>
      ) : (
        <div className="mt-3 space-y-2.5">
          {/* Room selector */}
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Chat rooms">
            {ROOMS.map((room) => {
              const active = selectedRoom === room.id;
              return (
                <button
                  key={room.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedRoom(room.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-cyan-500 text-slate-950 font-semibold"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  {room.label}
                </button>
              );
            })}
          </div>

          <div className="h-96 overflow-hidden rounded-xl border border-slate-700">
            <CommunityChat key={selectedRoom} room={selectedRoom} />
          </div>
        </div>
      )}
    </section>
  );
}
