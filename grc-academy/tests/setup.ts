import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => cleanup());

// next/navigation is mocked per test via `mockPathname`.
export const navigationState: { pathname: string; search?: string } = { pathname: "/" };
vi.mock("next/navigation", () => ({
  usePathname: () => navigationState.pathname,
  useSearchParams: () => new URLSearchParams(navigationState.search ?? ""),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

// Server-only modules and server actions are not exercised in jsdom component tests.
vi.mock("server-only", () => ({}));
vi.mock("@/actions/auth", () => ({
  login: vi.fn(async () => ({ status: "error", message: "Invalid email or password.", values: {} })),
  registerOrganization: vi.fn(async () => ({ status: "error", message: "Please correct the highlighted fields.", fieldErrors: { organizationName: "Organization name must be at least 2 characters." } })),
  requestPasswordReset: vi.fn(),
  setPassword: vi.fn(),
  signOut: vi.fn(),
}));
