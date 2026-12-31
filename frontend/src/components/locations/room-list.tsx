"use client";

import { Button } from "@/components/ds/button";
import { Card } from "@/components/ui/card";
import { PlaceLabel } from "@/components/map/names";
import { cn } from "@/lib/utils";
import type { Room, RoomGroup } from "@/data/mapData";

// ── Constants ─────────────────────────────────────────────────────────

export const GROUP_ORDER: RoomGroup[] = ["قاعات", "مكاتب", "مرافق"];

const GROUP_LIMIT_DEFAULT = 5; // collapsed view per group
const QUICK = ["library", "mosque", "amphitheater", "wc"];


// ──────────────────────────────────────────────────────────────────
// Sidebar pieces
// ──────────────────────────────────────────────────────────────────

export function GroupedList({
  grouped,
  expanded,
  onToggleGroup,
  selectedId,
  onSelect,
}: {
  grouped: Map<RoomGroup, Room[]>;
  expanded: Record<RoomGroup, boolean>;
  onToggleGroup: (g: RoomGroup) => void;
  selectedId: string | null;
  onSelect: (r: Room) => void;
}) {
  // what is looked for most and is not a number: one press, not a scroll to the last group
  const quick = QUICK.flatMap((type) => (grouped.get("مرافق") ?? []).find((r) => r.type === type) ?? []);
  return (
    <div className="space-y-5">
      {quick.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="أماكن يكثر السؤال عنها">
          {quick.map((r) => (
            <Button key={r.id} size="sm" onClick={() => onSelect(r)} className="rounded-full" aria-label={`اختصار ${r.label}`}>
              {r.label}
            </Button>
          ))}
        </div>
      )}
      {GROUP_ORDER.map((g) => {
        const items = grouped.get(g) ?? [];
        if (items.length === 0) return null;
        const isOpen = expanded[g];
        const visible = isOpen ? items : items.slice(0, GROUP_LIMIT_DEFAULT);
        return (
          <section key={g}>
            <div className="flex items-baseline justify-between mb-2 px-1">
              <h2 className="text-subheading font-bold">
                {g} <span className="nums text-small font-normal text-ink-muted">{items.length}</span>
              </h2>
              {items.length > GROUP_LIMIT_DEFAULT && (
                <Button variant="bare"
                  onClick={() => onToggleGroup(g)}
                  className="tap-area text-small font-bold text-info-ink"
                >
                  {isOpen ? "إخفاء" : `عرض الكل (${items.length})`}
                </Button>
              )}
            </div>
            <div className="divide-y divide-line overflow-hidden rounded-card border border-line">
              {visible.map((r) => (
                <RoomRow
                  key={r.id}
                  room={r}
                  selected={r.id === selectedId}
                  onClick={() => onSelect(r)}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}


export function SearchResults({
  results,
  selectedId,
  onSelect,
}: {
  results: Room[];
  selectedId: string | null;
  onSelect: (r: Room) => void;
}) {
  if (results.length === 0) {
    return (
      <Card className="rounded-control border-line bg-surface-sunken p-6 text-center">
        <p className="text-small text-ink-muted">ما لقينا شي بهذا الاسم.</p>
      </Card>
    );
  }
  return (
    <div className="space-y-2">
      <p className="px-1 text-subheading font-bold">
        نتائج البحث <span className="nums text-small font-normal text-ink-muted">{results.length}</span>
      </p>
      <div className="divide-y divide-line overflow-hidden rounded-card border border-line">
        {results.map((r) => (
          <RoomRow key={r.id} room={r} selected={r.id === selectedId} onClick={() => onSelect(r)} />
        ))}
      </div>
    </div>
  );
}


function RoomRow({
  room,
  selected,
  onClick,
}: {
  room: Room;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="bare"
      onClick={onClick}
      className={cn("focus-ring flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2.5 text-start transition-colors", selected ? "bg-info-soft" : "bg-surface hover:bg-surface-sunken")}
    >
      <span className="truncate text-body font-semibold"><PlaceLabel label={room.label} /></span>
      <span className="shrink-0 text-small text-ink-muted">{roomTypeAr(room.type)}</span>
    </Button>
  );
}


const ROOM_TYPE_AR: Record<string, string> = {
  lab: "معمل",
  office: "مكتب",
  classroom: "قاعة دراسية",
  amphitheater: "مدرج",
  admin: "إداري",
  library: "مكتبة",
  mosque: "مصلى",
  wc: "دورات مياه",
  stairs: "درج",
  corridor: "ممر",
  other: "مرفق",
};

export const roomTypeAr = (t: unknown) => ROOM_TYPE_AR[String(t)] ?? String(t);
