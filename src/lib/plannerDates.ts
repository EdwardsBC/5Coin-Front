import type { Payment } from "../types/planner";

export function bumpDueDate(p: Payment, dir: 1 | -1): string {
  const d = new Date(`${p.dueDate}T12:00:00`);
  const m = dir === 1 ? 1 : -1;
  switch (p.cycle) {
    case "daily":
      d.setDate(d.getDate() + m);
      break;
    case "weekly":
      d.setDate(d.getDate() + 7 * m);
      break;
    case "biweekly":
      d.setDate(d.getDate() + 14 * m);
      break;
    case "monthly":
    case "last_day":
    case "custom":
      d.setMonth(d.getMonth() + m);
      break;
    case "yearly":
      d.setFullYear(d.getFullYear() + m);
      break;
    default:
      d.setMonth(d.getMonth() + m);
  }
  return d.toISOString().split("T")[0];
}
