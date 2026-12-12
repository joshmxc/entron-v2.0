"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Phone, Lock } from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import type { AxiosError } from "axios";

const schema = z.object({
  phone: z.string().min(3, "Username or phone number is required"),
  password: z.string().min(6, "Password is required"),
});

type FormData = z.infer<typeof schema>;

export default function LoginForm() {
  const router = useRouter();
  const { setAccessToken, setUser } = useAuthStore();
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState("");

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    setError("");
    try {
      const res = await api.post("/auth/login", data);
      const { accessToken, user } = res.data.data;
      setAccessToken(accessToken);
      setUser(user);
      router.push("/dashboard");
    } catch (caught) {
      const axiosError = caught as AxiosError<{ error?: string }>;
      setError(axiosError.response?.data?.error || "Invalid phone number or password");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-slate-700">Username or phone number *</label>
        <div className="relative">
          <Phone className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            {...register("phone")}
            type="tel"
            placeholder="username or 0700 000 000"
            className="login-input pl-10"
          />
        </div>
        {errors.phone && <p className="mt-1 text-xs text-red-500">{errors.phone.message}</p>}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-slate-700">Password *</label>
          <button type="button" className="text-xs font-semibold text-[#1746d1]">Forgot password?</button>
        </div>
        <div className="relative">
          <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            {...register("password")}
            type={showPass ? "text" : "password"}
            placeholder="••••••••"
            className="login-input pl-10 pr-10"
          />
          <button
            type="button"
            onClick={() => setShowPass(!showPass)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
          >
            {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        {errors.password && <p className="mt-1 text-xs text-red-500">{errors.password.message}</p>}
      </div>

      <label className="!mb-0 flex items-center gap-2 text-xs !font-normal text-slate-500">
        <input type="checkbox" className="!h-4 !w-4 accent-[#1746d1]" />
        Keep me logged in
      </label>

      <button type="submit" disabled={isSubmitting} className="login-submit mt-1 w-full">
        {isSubmitting ? "Signing in..." : "Login"}
      </button>
    </form>
  );
}
