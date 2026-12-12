import LoginForm from "./LoginForm";
import { BrandMark } from "@/components/BrandLogo";

export const metadata = { title: "Login — Entron Cards" };

export default function LoginPage() {
  return (
    <main className="min-h-screen flex items-center justify-center px-4" style={{ backgroundColor: "var(--bg)", color: "var(--text)" }}>
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <BrandMark size={64} className="mx-auto mb-4 rounded-2xl shadow-lg" />
          <h1 className="text-3xl font-bold" style={{ color: "var(--text)" }}>Entron</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>Entron Cards · Invite. Share. Celebrate.</p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
