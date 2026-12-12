import LoginForm from "./LoginForm";
import { BrandMark } from "@/components/BrandLogo";

export const metadata = { title: "Login — Entron Cards" };

export default function LoginPage() {
  return (
    <main className="login-shell min-h-screen flex items-center justify-center px-4 py-6">
      <div className="login-card grid w-full max-w-[920px] overflow-hidden rounded-[24px] md:grid-cols-[1fr_0.88fr]">
        <section className="login-form-panel flex min-h-[620px] flex-col px-6 py-6 sm:px-10 sm:py-8">
          <div className="mb-auto flex items-center justify-between">
            <BrandMark size={38} className="rounded-[11px]" />
            <p className="text-xs text-slate-400">
              <span>Need an account?</span>{" "}
              <a href="mailto:Entrontz@gmail.com" className="font-semibold text-[#1746d1]">Contact us</a>
            </p>
          </div>

          <div className="mx-auto w-full max-w-[360px] py-8">
            <div className="mb-7 text-center">
              <h1 className="text-[28px] font-bold tracking-tight text-slate-950">Login to your account</h1>
              <p className="mt-1 text-sm text-slate-500">Enter your details to login.</p>
            </div>
            <LoginForm />
          </div>

          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>© 2026 Entron Cards</span>
            <span>East Africa · Swahili / English</span>
          </div>
        </section>

        <section className="login-brand-panel relative hidden min-h-[620px] flex-col overflow-hidden p-8 text-white md:flex">
          <div className="absolute inset-0 login-grid-pattern" />
          <div className="login-visual-art" aria-hidden="true">
            <span className="login-shard login-shard-left" />
            <span className="login-shard login-shard-right" />
            <span className="login-shard login-shard-center" />
          </div>
          <div className="relative z-10 flex items-center gap-3">
            <BrandMark size={46} className="rounded-[14px] bg-white p-1.5 shadow-xl" />
            <div>
              <p className="text-base font-bold leading-none">ENTRON CARDS</p>
              <p className="mt-2 text-sm text-blue-100">Invite. Share. Celebrate.</p>
            </div>
          </div>

          <div className="relative z-10 mt-auto pb-28">
            <p className="max-w-[270px] text-3xl font-bold leading-[1.08] tracking-tight">
              Your event starts with the invite.
            </p>
          </div>

          <div className="absolute bottom-8 right-8 left-8 z-10 grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-md">
              <p className="text-sm font-bold">Get access</p>
              <p className="mt-1 text-xs leading-5 text-blue-100">Sign in to manage guests and event cards.</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/10 p-4 backdrop-blur-md">
              <p className="text-sm font-bold">Need help?</p>
              <p className="mt-1 text-xs leading-5 text-blue-100">Entrontz@gmail.com</p>
              <p className="text-xs text-blue-100">+255 620 299 264</p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
