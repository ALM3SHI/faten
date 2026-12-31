"use client";

import { OwnLine } from "@/components/own-line";

/** How to get to a room our plan does not have: written once by the student, read every week. */
export function RoomNote({ room, building, picture, className }: { room: string; building?: string | null; /** On the sky of «اليوم». */ picture?: boolean; className?: string }) {
  return (
    <OwnLine
      kind="uqu_room_notes"
      name={[building, room].map((x) => String(x ?? "").trim()).filter(Boolean).join(" ")}
      ask="اكتب طريقها"
      label="كيف توصل لها؟"
      placeholder="من المدخل الجانبي، الدور الأول يمين"
      picture={picture}
      className={className}
    />
  );
}
