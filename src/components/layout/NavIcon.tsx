import {
  Anchor,
  BarChart3,
  Boxes,
  Briefcase,
  Building2,
  ClipboardCheck,
  Compass,
  Container,
  FileBarChart,
  FileSpreadsheet,
  FileText,
  Globe2,
  History,
  KeyRound,
  LayoutDashboard,
  Package,
  Radar,
  Route,
  Settings,
  ShieldCheck,
  Ship,
  UserCheck,
  Users,
  Warehouse,
  Waypoints,
} from 'lucide-react';
import type { NavIconKey } from '../../lib/navigation/routes';

const ICON_MAP = {
  'layout-dashboard': LayoutDashboard,
  ship: Ship,
  route: Route,
  anchor: Anchor,
  waypoints: Waypoints,
  'building-2': Building2,
  package: Package,
  'file-spreadsheet': FileSpreadsheet,
  boxes: Boxes,
  container: Container,
  warehouse: Warehouse,
  radar: Radar,
  briefcase: Briefcase,
  'globe-2': Globe2,
  'user-check': UserCheck,
  'file-text': FileText,
  'shield-check': ShieldCheck,
  'clipboard-check': ClipboardCheck,
  'file-bar-chart': FileBarChart,
  'bar-chart-3': BarChart3,
  users: Users,
  'key-round': KeyRound,
  history: History,
  settings: Settings,
  compass: Compass,
} as const;

export function NavIcon({
  name,
  className = 'h-4 w-4',
}: {
  name: NavIconKey;
  className?: string;
}) {
  const Icon = ICON_MAP[name];
  return <Icon className={className} aria-hidden="true" />;
}
