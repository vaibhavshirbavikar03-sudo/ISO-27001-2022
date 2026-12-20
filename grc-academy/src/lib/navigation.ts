import type { Role } from "./roles";
import { ROLE_DEFINITIONS } from "./roles";

/**
 * Sidebar navigation — single source of truth per role.
 * Icons are referenced by name so this module stays server/client neutral.
 */
export type NavIcon =
  | "dashboard"
  | "building"
  | "library"
  | "book"
  | "users"
  | "network"
  | "clipboard"
  | "chart"
  | "award"
  | "settings"
  | "shield"
  | "history"
  | "graduation"
  | "upload"
  | "bell";

/** Highest completed development phase. Sections of later phases render a placeholder. */
export const CURRENT_PHASE = 7;

export interface NavItem {
  label: string;
  /** Path segment below the role's base path; "" is the role dashboard. */
  segment: string;
  icon: NavIcon;
  /** Absolute href when the item links outside the role's area (e.g. the learner portal). */
  href?: `/${string}`;
  /** Development phase in which this section becomes functional. */
  phase: number;
  description: string;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

export const NAVIGATION: Record<Role, NavSection[]> = {
  super_admin: [
    {
      items: [
        { label: "Dashboard", segment: "", icon: "dashboard", phase: 1, description: "Platform overview." },
      ],
    },
    {
      title: "Platform",
      items: [
        { label: "Organizations", segment: "organizations", icon: "building", phase: 2, description: "Review, activate and suspend organizations." },
        { label: "Framework Library", segment: "frameworks", icon: "library", phase: 3, description: "Manage frameworks, versions and categories." },
        { label: "Training Content", segment: "content", icon: "book", phase: 4, description: "Author, review and publish pre-built training." },
        { label: "Question Bank", segment: "questions", icon: "clipboard", phase: 7, description: "Platform assessment questions." },
      ],
    },
    {
      title: "Governance",
      items: [
        { label: "Audit Logs", segment: "audit-logs", icon: "shield", phase: 2, description: "Platform-wide audit trail." },
        { label: "Settings", segment: "settings", icon: "settings", phase: 9, description: "Application configuration." },
      ],
    },
  ],
  org_admin: [
    {
      items: [
        { label: "Dashboard", segment: "", icon: "dashboard", phase: 1, description: "Organization training overview." },
      ],
    },
    {
      title: "Organization",
      items: [
        { label: "Departments", segment: "departments", icon: "network", phase: 2, description: "Create and manage departments and coordinators." },
        { label: "Employees", segment: "employees", icon: "users", phase: 2, description: "Add, update and deactivate employees." },
        { label: "Profile", segment: "profile", icon: "building", phase: 2, description: "Organization details." },
      ],
    },
    {
      title: "Training",
      items: [
        { label: "Frameworks", segment: "frameworks", icon: "library", phase: 3, description: "Select applicable GRC frameworks." },
        { label: "Custom Content", segment: "content", icon: "upload", phase: 4, description: "Organization-specific modules, policies and files." },
        { label: "Assignments", segment: "assignments", icon: "clipboard", phase: 5, description: "Assign training, deadlines and pass criteria." },
        { label: "My Training", segment: "my-training", href: "/learn/training", icon: "book", phase: 6, description: "Training assigned to you." },
      ],
    },
    {
      title: "Insights",
      items: [
        { label: "Assessment Results", segment: "results", icon: "graduation", phase: 7, description: "Scores and attempt history." },
        { label: "Certificates", segment: "certificates", icon: "award", phase: 8, description: "Issued certificates register." },
        { label: "Reports", segment: "reports", icon: "chart", phase: 8, description: "Excel and PDF management reports." },
      ],
    },
  ],
  coordinator: [
    {
      items: [
        { label: "Dashboard", segment: "", icon: "dashboard", phase: 1, description: "Department training overview." },
      ],
    },
    {
      title: "Department",
      items: [
        { label: "Employees", segment: "employees", icon: "users", phase: 2, description: "Employees in your department." },
        { label: "Training Status", segment: "training", icon: "clipboard", phase: 5, description: "Assignment progress and reminders." },
        { label: "My Training", segment: "my-training", href: "/learn/training", icon: "book", phase: 6, description: "Training assigned to you." },
        { label: "Reports", segment: "reports", icon: "chart", phase: 8, description: "Department-level reports." },
      ],
    },
  ],
  employee: [
    {
      items: [
        { label: "My Dashboard", segment: "", icon: "dashboard", phase: 1, description: "Your training at a glance." },
      ],
    },
    {
      title: "Learning",
      items: [
        { label: "My Training", segment: "training", icon: "book", phase: 6, description: "Assigned training and lessons." },
        { label: "Assessments", segment: "assessments", icon: "graduation", phase: 7, description: "Your assessment results." },
        { label: "Certificates", segment: "certificates", icon: "award", phase: 8, description: "Download your certificates." },
        { label: "History", segment: "history", icon: "history", phase: 6, description: "Your training history." },
      ],
    },
  ],
};

/** Absolute href of a nav item for a role. */
export function navHref(role: Role, item: Pick<NavItem, "segment" | "href">): string {
  if (item.href) return item.href;
  const base = ROLE_DEFINITIONS[role].basePath;
  return item.segment ? `${base}/${item.segment}` : base;
}

export function allNavItems(role: Role): NavItem[] {
  return NAVIGATION[role].flatMap((section) => section.items);
}

/** Look up a nav item by its segment (used by section pages). */
export function findNavItem(role: Role, segment: string): NavItem | undefined {
  return allNavItems(role).find((item) => item.segment === segment);
}

/**
 * Whether `pathname` belongs to `href`. The role dashboard matches only exactly;
 * other items also match nested routes (e.g. /org/employees/123).
 */
export function isActivePath(pathname: string, href: string, isRoot: boolean): boolean {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (isRoot) return clean === href;
  return clean === href || clean.startsWith(`${href}/`);
}
