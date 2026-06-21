import {
  Compass,
  Code2,
  GitBranch,
  ClipboardList,
  PenLine,
  ScanLine,
  GraduationCap,
  type LucideIcon,
} from "lucide-react";

// Canonical ids — these MUST match the backend (core.py) agent ids.
export type AgentId =
  | "supervisor"
  | "brand"
  | "architect"
  | "coder"
  | "reviewer"
  | "git"
  | "advisor";
export type AgentStatus = "idle" | "active" | "done";

export interface AgentDef {
  id: AgentId;
  name: string;
  title: string;
  icon: LucideIcon;
  accent: string;
  hex: string;
  rgb: string;
  idleHint: string;
}

export const AGENTS: AgentDef[] = [
  {
    id: "supervisor",
    name: "Supervisor",
    title: "Plans & reports",
    icon: ClipboardList,
    accent: "supervisor",
    hex: "#06b6d4",
    rgb: "6, 182, 212",
    idleHint: "Waiting to understand your idea…",
  },
  {
    id: "brand",
    name: "Brand",
    title: "Copy & creative brief",
    icon: PenLine,
    accent: "brand",
    hex: "#ec4899",
    rgb: "236, 72, 153",
    idleHint: "Ready to shape the voice and story…",
  },
  {
    id: "architect",
    name: "Architect",
    title: "Designs the structure",
    icon: Compass,
    accent: "architect",
    hex: "#3b82f6",
    rgb: "59, 130, 246",
    idleHint: "Ready to sketch the layout…",
  },
  {
    id: "coder",
    name: "Coder",
    title: "Writes the code",
    icon: Code2,
    accent: "coder",
    hex: "#10b981",
    rgb: "16, 185, 129",
    idleHint: "Ready to build the files…",
  },
  {
    id: "reviewer",
    name: "Reviewer",
    title: "QA & polish",
    icon: ScanLine,
    accent: "reviewer",
    hex: "#f59e0b",
    rgb: "245, 158, 11",
    idleHint: "Ready to review the result…",
  },
  {
    id: "git",
    name: "Git Master",
    title: "Ships & versions it",
    icon: GitBranch,
    accent: "git",
    hex: "#a855f7",
    rgb: "168, 85, 247",
    idleHint: "Ready to commit the work…",
  },
  {
    id: "advisor",
    name: "Advisor",
    title: "Ask & explain",
    icon: GraduationCap,
    accent: "advisor",
    hex: "#6366f1",
    rgb: "99, 102, 241",
    idleHint: "Ready to answer your questions…",
  },
];

export const AGENT_BY_ID: Record<AgentId, AgentDef> = AGENTS.reduce(
  (acc, a) => ({ ...acc, [a.id]: a }),
  {} as Record<AgentId, AgentDef>,
);

const IDS = new Set<string>(AGENTS.map((a) => a.id));
export function isAgentId(value: string): value is AgentId {
  return IDS.has(value);
}
