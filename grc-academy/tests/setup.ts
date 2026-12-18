import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => cleanup());

// next/navigation is mocked per test via `mockPathname`.
export const navigationState = { pathname: "/" };
vi.mock("next/navigation", () => ({
  usePathname: () => navigationState.pathname,
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
