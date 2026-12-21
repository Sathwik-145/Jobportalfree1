import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act } from "@testing-library/react";

const nav = vi.fn();
let verified = false;
const signOut = vi.fn(async () => ({}));
const signIn = vi.fn(async () => ({ data: { user: { id: "u1", email: "a@b.com" } }, error: null }));
vi.mock("@/lib/router-compat", () => ({ useNavigate: () => nav }));
vi.mock("@/lib/adminSessions", () => ({ startAdminSession: vi.fn() }));
vi.mock("@/lib/notifyAdmin", () => ({ notifyAdmin: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/db-client", () => ({
  supabase: {
    auth: { signInWithPassword: (...a: any[]) => (signIn as any)(...a), signOut: () => signOut() },
    from: (t: string) => ({ select: () => ({ eq: () => (t === "profiles" ? { maybeSingle: async () => ({ data: { email_verified: verified } }) } : Promise.resolve({ data: [{ role: "user" }] })) }) }),
  },
}));
import VerifyPending from "@/components/VerifyPending";
import { announceVerified } from "@/lib/verifyFlow";

describe("VerifyPending", () => {
  beforeEach(() => { nav.mockClear(); signOut.mockClear(); signIn.mockClear(); verified = false; });
  it("shows the email and stays signed out until the link is clicked", async () => {
    render(<VerifyPending email="a@gmail.com" password="secret1" onBack={() => {}} />);
    expect(screen.getByText("a@gmail.com")).toBeTruthy(); expect(screen.getByText("Open Gmail")).toBeTruthy();
    await act(async () => { announceVerified(); await new Promise(r => setTimeout(r, 30)); });
    expect(nav).not.toHaveBeenCalled(); expect(signOut).toHaveBeenCalled();
  });
  it("signs the person in automatically once the link is clicked in another tab", async () => {
    render(<VerifyPending email="a@b.com" password="secret1" onBack={() => {}} />);
    verified = true;
    await act(async () => { announceVerified(); await new Promise(r => setTimeout(r, 30)); });
    expect(signIn).toHaveBeenCalledWith({ email: "a@b.com", password: "secret1" });
    expect(nav).toHaveBeenCalledWith("/");
  });
});
