import {
  Award,
  Bell,
  BookOpen,
  Building2,
  ChartColumn,
  ClipboardList,
  GraduationCap,
  History,
  LayoutDashboard,
  Library,
  Network,
  Settings,
  ShieldCheck,
  Upload,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { NavIcon as NavIconName } from "@/lib/navigation";

const ICONS: Record<NavIconName, LucideIcon> = {
  dashboard: LayoutDashboard,
  building: Building2,
  library: Library,
  book: BookOpen,
  users: Users,
  network: Network,
  clipboard: ClipboardList,
  chart: ChartColumn,
  award: Award,
  settings: Settings,
  shield: ShieldCheck,
  history: History,
  graduation: GraduationCap,
  upload: Upload,
  bell: Bell,
};

export function NavIcon({ name, className }: { name: NavIconName; className?: string }) {
  const Icon = ICONS[name];
  return <Icon aria-hidden className={className} />;
}
