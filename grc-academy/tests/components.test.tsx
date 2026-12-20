import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Sidebar } from "@/components/layout/sidebar";
import { AppShell } from "@/components/layout/app-shell";
import { RegisterForm } from "@/components/auth/register-form";
import { LoginForm } from "@/components/auth/login-form";
import { PlannedSection } from "@/components/dashboard/planned-section";
import { StatCard } from "@/components/ui";
import { navigationState } from "./setup";

describe("Sidebar", () => {
  it("marks only the current section as active", () => {
    navigationState.pathname = "/org/employees";
    render(<Sidebar role="org_admin" />);
    const nav = screen.getByRole("navigation", { name: /organization admin navigation/i });
    expect(within(nav).getByRole("link", { name: "Employees" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current");
  });

  it("shows only the employee's own sections", () => {
    navigationState.pathname = "/learn";
    render(<Sidebar role="employee" />);
    expect(screen.getByRole("link", { name: "My Training" })).toHaveAttribute("href", "/learn/training");
    expect(screen.queryByRole("link", { name: "Employees" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Organizations" })).not.toBeInTheDocument();
  });
});

describe("AppShell", () => {
  it("opens and closes the mobile navigation drawer", async () => {
    navigationState.pathname = "/coordinator";
    const user = userEvent.setup();
    render(
      <AppShell role="coordinator" user={{ name: "Test User", email: "t@example.invalid", organizationName: "Org" }}>
        <p>content</p>
      </AppShell>,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /open navigation menu/i }));
    expect(screen.getByRole("dialog", { name: /navigation menu/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /close navigation menu/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("RegisterForm", () => {
  it("shows field errors returned by the server action", async () => {
    const user = userEvent.setup();
    render(<RegisterForm />);
    await user.click(screen.getByRole("button", { name: /register organization/i }));
    expect(await screen.findByText("Organization name must be at least 2 characters.")).toBeInTheDocument();
    expect(screen.getByLabelText("Organization name")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Organization name")).toHaveAttribute("aria-describedby", "organizationName-error");
  });
});

describe("LoginForm", () => {
  it("shows the server's generic error and never echoes the password", async () => {
    const user = userEvent.setup();
    render(<LoginForm />);
    await user.type(screen.getByLabelText(/work email/i), "user@example.com");
    await user.type(screen.getByLabelText(/password/i), "anything");
    await user.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByText("Invalid email or password.")).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toHaveValue("");
  });

  it("explains an expired email link", () => {
    navigationState.search = "message=link_invalid";
    render(<LoginForm />);
    expect(screen.getByText(/invalid or has expired/i)).toBeInTheDocument();
    navigationState.search = "";
  });
});

describe("PlannedSection", () => {
  it("renders the planned phase for a known section", () => {
    render(<PlannedSection role="super_admin" segment="settings" />);
    expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByText("Settings is delivered in Phase 9")).toBeInTheDocument();
  });

  it("returns not-found for sections outside the role", () => {
    expect(() => render(<PlannedSection role="employee" segment="organizations" />)).toThrow("NEXT_NOT_FOUND");
  });

  it("returns not-found for sections that are already built", () => {
    expect(() => render(<PlannedSection role="org_admin" segment="employees" />)).toThrow("NEXT_NOT_FOUND");
    expect(() => render(<PlannedSection role="org_admin" segment="reports" />)).toThrow("NEXT_NOT_FOUND");
  });
});

describe("StatCard", () => {
  it("renders an em dash instead of an invented value", () => {
    render(<StatCard label="Total employees" value={null} />);
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});
