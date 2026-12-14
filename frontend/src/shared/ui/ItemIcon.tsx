import { BookOpen, CalendarDays, GraduationCap, Landmark } from "lucide-react";
import type { ItemType } from "@/shared/types";

export function ItemIcon({ type, className = "" }: { type: ItemType; className?: string }) {
  const iconClass = `size-5 ${className}`;
  switch (type) {
    case "journal":
      return <BookOpen className={iconClass} />;
    case "grant":
      return <Landmark className={iconClass} />;
    case "course":
      return <GraduationCap className={iconClass} />;
    case "conference":
    default:
      return <CalendarDays className={iconClass} />;
  }
}
