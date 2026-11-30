import LoginForm from "./LoginForm";

export const metadata = { title: "Login — Entron" };

export default function LoginPage() {
  return (
    <main className="min-h-screen flex items-center justify-center px-4" style={{ backgroundColor: "var(--bg)", color: "var(--text)" }}>
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-entron-blue rounded-2xl flex items-center justify-center mx-auto mb-4">
            <span className="text-white font-bold text-2xl">E</span>
          </div>
          <h1 className="text-3xl font-bold" style={{ color: "var(--text)" }}>Entron</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>Event Guest Management</p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
