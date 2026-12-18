import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

const nav = vi.fn(), setTheme = vi.fn();
let pathname = "/";
vi.mock("@/hooks/useFeature", () => ({ useFeature: () => ({ ready: true, live: true, on: true, preview: false }) }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ isAdmin: true }) }));
vi.mock("@/components/ThemeProvider", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme }) }));
vi.mock("@/lib/router-compat", () => ({ useNavigate: () => nav, useLocation: () => ({ pathname }) }));
vi.mock("@/lib/db-client", () => ({ supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }) } }));
import KeyboardShortcuts from "@/components/KeyboardShortcuts";

const press = (key: string, target: Element | Window = window) => act(() => { fireEvent.keyDown(target, { key }); });
describe("KeyboardShortcuts component", () => {
  beforeEach(() => { nav.mockClear(); setTheme.mockClear(); pathname = "/"; });
  it("G then J goes to the jobs page and shows the follow-up hint after G", async () => {
    render(<KeyboardShortcuts />); await act(async () => { await Promise.resolve(); });
    press("g"); expect(await screen.findByText(/then press/i)).toBeTruthy();
    press("j"); expect(nav).toHaveBeenCalledWith("/jobs");
  });
  it("? opens the cheat sheet and Escape closes it", async () => {
    render(<KeyboardShortcuts />); await act(async () => { await Promise.resolve(); });
    press("?"); expect(await screen.findByRole("dialog", { name: /keyboard shortcuts/i })).toBeTruthy();
    const box = screen.getByLabelText(/find a shortcut/i);
    press("Escape", box);   // even with the search box focused
    await vi.waitFor(() => expect(screen.queryByRole("dialog", { name: /keyboard shortcuts/i })).toBeNull(), { timeout: 3000 });
  });
  it("T switches the theme, and admins can use A then F", async () => {
    render(<KeyboardShortcuts />); await act(async () => { await Promise.resolve(); });
    press("t"); expect(setTheme).toHaveBeenCalledWith("dark");
    press("a"); press("f"); expect(nav).toHaveBeenCalledWith("/admin/features");
  });
  it("does nothing while typing in a box or on exam pages", async () => {
    const { rerender } = render(<><input data-testid="box" /><KeyboardShortcuts /></>); await act(async () => { await Promise.resolve(); });
    press("t", screen.getByTestId("box")); expect(setTheme).not.toHaveBeenCalled();
    pathname = "/exam-take/abc"; rerender(<><input /><KeyboardShortcuts /></>);
    press("t"); expect(setTheme).not.toHaveBeenCalled();
  });
});
