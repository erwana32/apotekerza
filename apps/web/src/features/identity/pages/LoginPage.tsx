import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Navigate, useLocation, useNavigate } from "react-router-dom";

import { PATHS } from "@/paths";
import { useAuth } from "@/shared/auth/AuthProvider";
import { AppLogo } from "@/shared/brand/AppLogo";
import { messageForCode, messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent } from "@/shared/ui/Card";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { FieldError } from "@/shared/ui/FieldMessage";

import { loginFormSchema, type LoginFormValues } from "../schemas/loginFormSchema";

/** `reason: "expired"` is set when a running session ended (see `SessionExpiredListener`). */
type LoginLocationState = { from?: string; reason?: "expired" } | null;

/**
 * LoginPage signs a user in with react-hook-form + zod. A failed sign-in shows
 * the backend code translated to Indonesian by `shared/errorMessages`; the
 * English developer `message` is never shown.
 *
 * On success it returns the user to the path the guard (or a session expiry)
 * remembered, so a deep link survives the login round-trip.
 */
export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as LoginLocationState;
  const from = locationState?.from ?? PATHS.home;
  const expired = locationState?.reason === "expired";

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { username: "", password: "" },
  });

  // An already signed-in visitor skips the form.
  if (user) {
    return <Navigate to={from} replace />;
  }

  const onSubmit = handleSubmit(async (values) => {
    try {
      await login.mutateAsync(values);
      navigate(from, { replace: true });
    } catch (error) {
      setError("root", { message: messageForError(error) });
    }
  });

  const busy = isSubmitting || login.isPending;

  return (
    <div className="grid min-h-dvh place-items-center bg-surface-muted px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-2 text-center">
          <AppLogo size={56} />
          <h1 className="text-2xl font-semibold text-ink">Masuk ke Apotek Erza</h1>
          <p className="text-sm text-ink-muted">Sistem ERP Apotek</p>
        </div>

        <Card>
          <CardContent>
            <form className="space-y-4" onSubmit={onSubmit} noValidate>
              {expired && !errors.root?.message && <Alert tone="warning">{messageForCode("SESSION_EXPIRED")}</Alert>}
              {errors.root?.message && <Alert>{errors.root.message}</Alert>}

              <div>
                <Label htmlFor="username">Nama pengguna</Label>
                <Input
                  id="username"
                  className="mt-1"
                  autoComplete="username"
                  autoFocus
                  invalid={Boolean(errors.username)}
                  aria-describedby={errors.username ? "username-error" : undefined}
                  {...register("username")}
                />
                {errors.username && (
                  <FieldError id="username-error">
                    {errors.username.message}
                  </FieldError>
                )}
              </div>

              <div>
                <Label htmlFor="password">Kata sandi</Label>
                <Input
                  id="password"
                  className="mt-1"
                  type="password"
                  autoComplete="current-password"
                  invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? "password-error" : undefined}
                  {...register("password")}
                />
                {errors.password && (
                  <FieldError id="password-error">
                    {errors.password.message}
                  </FieldError>
                )}
              </div>

              <Button type="submit" className="w-full" loading={busy}>
                {busy ? "Memproses…" : "Masuk"}
              </Button>
            </form>

            <p className="mt-4 text-center text-sm text-ink-muted">
              Lupa kata sandi? Hubungi Administrator apotek Anda.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
