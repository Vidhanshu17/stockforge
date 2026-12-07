import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Building2, Eye, EyeOff, Loader2, LogIn } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { api } from "@/lib/api";

const loginSchema = z.object({
  email: z.string().email("Enter a valid work email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

const DEMO_TENANTS = [
  {
    name: "Apex Logistics Inc.",
    tag: "3 Warehouses | 8 SKUs",
    email: "admin@apexlogistics.io",
    password: "password123",
  },
  {
    name: "Nova Retail Group",
    tag: "2 Warehouses | 4 SKUs",
    email: "admin@novaretail.io",
    password: "password123",
  },
];

export function LoginPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const from =
    (location.state as { from?: string } | null)?.from || "/dashboard";

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<LoginFormValues>({
    defaultValues: {
      email: "",
      password: "",
    },
  });

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const onSubmit = async (values: LoginFormValues) => {
    clearErrors();
    const parsed = loginSchema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof LoginFormValues | undefined;
        if (field) setError(field, { message: issue.message });
      }
      return;
    }

    setSubmitting(true);
    try {
      const session = await login(parsed.data);
      toast.success(`Signed in to ${session.tenant.name}`);
      navigate(from, { replace: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Sign in failed";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (email: string, password: string) => {
    clearErrors();
    setValue("email", email);
    setValue("password", password);
  };

  return (
    <AuthSplitLayout
      title="Sign in to your workspace"
      subtitle="Access your organization's warehouses, live barcode scanner, and audit ledger."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="email"
            className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
          >
            Work Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="admin@apexlogistics.io"
            {...register("email")}
            className="w-full rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
          {errors.email && (
            <p className="text-xs text-rose-500">{errors.email.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="password"
            className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              {...register("password")}
              className="w-full rounded-lg border border-border bg-card px-3.5 py-2.5 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
          {errors.password && (
            <p className="text-xs text-rose-500">{errors.password.message}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60 transition-colors cursor-pointer"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <LogIn className="h-4 w-4" />
          )}
          {submitting ? "Signing in..." : "Sign In"}
        </button>
      </form>

      {api.isMock && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Demo Tenants (Test Isolation)
            </p>
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-500">
              1-CLICK FILL
            </span>
          </div>
          <div className="grid gap-2">
            {DEMO_TENANTS.map((demo) => (
              <button
                key={demo.email}
                type="button"
                onClick={() => fillDemo(demo.email, demo.password)}
                className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2.5 text-left hover:border-emerald-500/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Building2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground truncate">
                      {demo.name}
                    </p>
                    <p className="text-[11px] font-mono text-muted-foreground truncate">
                      {demo.email}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-muted-foreground shrink-0 ml-2">
                  {demo.tag}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <p className="text-center text-sm text-muted-foreground">
        Onboarding a new company?{" "}
        <Link
          to="/register"
          className="font-medium text-emerald-500 hover:text-emerald-400 underline-offset-4 hover:underline"
        >
          Register a Tenant
        </Link>
      </p>
    </AuthSplitLayout>
  );
}

