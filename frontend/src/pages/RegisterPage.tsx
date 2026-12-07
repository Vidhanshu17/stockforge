import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Building2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";

const registerSchema = z.object({
  company_name: z
    .string()
    .min(2, "Company name must be at least 2 characters"),
  full_name: z.string().min(2, "Enter your full name"),
  email: z.string().email("Enter a valid admin email"),
  alert_email: z.string().email("Enter a valid email for low-stock alerts"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const { isAuthenticated, registerTenant } = useAuth();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    defaultValues: {
      company_name: "",
      full_name: "",
      email: "",
      alert_email: "",
      password: "",
    },
  });

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const onSubmit = async (values: RegisterFormValues) => {
    clearErrors();
    const parsed = registerSchema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof RegisterFormValues | undefined;
        if (field) setError(field, { message: issue.message });
      }
      return;
    }

    setSubmitting(true);
    try {
      const session = await registerTenant(parsed.data);
      toast.success(
        `Tenant "${session.tenant.name}" provisioned with default HQ warehouse`
      );
      navigate("/dashboard", { replace: true });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Registration failed";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout
      title="Provision a new tenant"
      subtitle="Create an isolated company workspace, initial admin user, and default warehouse."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="company_name"
            className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
          >
            Company / Organization Name
          </label>
          <input
            id="company_name"
            type="text"
            placeholder="Orbit Supply Chain Pvt Ltd"
            {...register("company_name")}
            className="w-full rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
          {errors.company_name && (
            <p className="text-xs text-rose-500">
              {errors.company_name.message}
            </p>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="full_name"
              className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
            >
              Admin Full Name
            </label>
            <input
              id="full_name"
              type="text"
              placeholder="Rohan Verma"
              {...register("full_name")}
              className="w-full rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
            {errors.full_name && (
              <p className="text-xs text-rose-500">
                {errors.full_name.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="email"
              className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
            >
              Admin Login Email
            </label>
            <input
              id="email"
              type="email"
              placeholder="rohan@orbitsupply.io"
              {...register("email")}
              className="w-full rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
            {errors.email && (
              <p className="text-xs text-rose-500">{errors.email.message}</p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="alert_email"
            className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
          >
            Low-Stock Alert Recipient Email
          </label>
          <input
            id="alert_email"
            type="email"
            placeholder="ops-alerts@orbitsupply.io"
            {...register("alert_email")}
            className="w-full rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
          {errors.alert_email && (
            <p className="text-xs text-rose-500">
              {errors.alert_email.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="password"
            className="block text-xs font-medium uppercase tracking-wider text-muted-foreground"
          >
            Password
          </label>
          <input
            id="password"
            type="password"
            placeholder="Minimum 6 characters"
            {...register("password")}
            className="w-full rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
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
            <Building2 className="h-4 w-4" />
          )}
          {submitting ? "Provisioning workspace..." : "Create Tenant Workspace"}
        </button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Already have a workspace?{" "}
        <Link
          to="/login"
          className="font-medium text-emerald-500 hover:text-emerald-400 underline-offset-4 hover:underline"
        >
          Sign In
        </Link>
      </p>
    </AuthSplitLayout>
  );
}
