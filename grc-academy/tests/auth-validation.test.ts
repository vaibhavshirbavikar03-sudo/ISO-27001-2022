import { describe, expect, it } from "vitest";
import { fieldErrors, forgotPasswordSchema, loginSchema, registerOrganizationSchema } from "@/lib/validation/auth";

const validRegistration = {
  organizationName: "Acme Health Pvt Ltd",
  industry: "Healthcare",
  organizationSize: "51-200",
  fullName: "Asha Rao",
  email: "  Asha.Rao@Example.com ",
  password: "Str0ngPassword!",
  confirmPassword: "Str0ngPassword!",
  acceptTerms: true,
};

describe("loginSchema", () => {
  it("normalises email and accepts any non-empty password", () => {
    const r = loginSchema.parse({ email: " USER@Example.COM ", password: "x" });
    expect(r.email).toBe("user@example.com");
  });

  it("rejects invalid email and empty password", () => {
    const r = loginSchema.safeParse({ email: "not-an-email", password: "" });
    expect(r.success).toBe(false);
    if (!r.success) {
      const errs = fieldErrors(r.error);
      expect(errs.email).toMatch(/valid email/);
      expect(errs.password).toMatch(/required/);
    }
  });
});

describe("registerOrganizationSchema", () => {
  it("accepts a valid registration", () => {
    const r = registerOrganizationSchema.parse(validRegistration);
    expect(r.email).toBe("asha.rao@example.com");
  });

  it.each([
    ["short", "Short1A"],
    ["no uppercase", "lowercaseonly123"],
    ["no lowercase", "UPPERCASEONLY123"],
    ["no digit", "NoDigitsHereAtAll"],
  ])("rejects weak password (%s)", (_, password) => {
    const r = registerOrganizationSchema.safeParse({ ...validRegistration, password, confirmPassword: password });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).password).toBeDefined();
  });

  it("rejects mismatched passwords on confirmPassword", () => {
    const r = registerOrganizationSchema.safeParse({ ...validRegistration, confirmPassword: "Different123A" });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).confirmPassword).toBe("Passwords do not match.");
  });

  it("rejects markup in names (XSS hardening)", () => {
    const r = registerOrganizationSchema.safeParse({ ...validRegistration, organizationName: "<script>alert(1)</script>" });
    expect(r.success).toBe(false);
  });

  it("rejects values outside the allowed lists", () => {
    const r = registerOrganizationSchema.safeParse({ ...validRegistration, industry: "Piracy", organizationSize: "huge" });
    expect(r.success).toBe(false);
    if (!r.success) {
      const errs = fieldErrors(r.error);
      expect(errs.industry).toBeDefined();
      expect(errs.organizationSize).toBeDefined();
    }
  });

  it("requires accepting the terms", () => {
    const r = registerOrganizationSchema.safeParse({ ...validRegistration, acceptTerms: false });
    expect(r.success).toBe(false);
  });
});

describe("forgotPasswordSchema", () => {
  it("requires a valid email", () => {
    expect(forgotPasswordSchema.safeParse({ email: "" }).success).toBe(false);
    expect(forgotPasswordSchema.safeParse({ email: "a@b.co" }).success).toBe(true);
  });
});
