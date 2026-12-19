import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  ClipboardList,
  Eye,
  EyeOff,
  GraduationCap,
  LockKeyhole,
  ShieldCheck,
  UserRound,
  Users,
} from 'lucide-react'
import { useForm, type SubmitHandler } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useLoginRedirect } from '@/app/router/useLoginRedirect'
import { appConfig } from '@/app/config/appConfig'
import { useAuth } from '@/hooks/useAuth'
import { toApiError } from '@/lib/api/errors'
import { loginCredentialsSchema, type LoginCredentials } from '@/features/auth/types'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const redirectTo = useLoginRedirect()
  const [showPassword, setShowPassword] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    formState: { errors, isSubmitting },
    handleSubmit,
    register,
    setError,
  } = useForm<LoginCredentials>({
    resolver: zodResolver(loginCredentialsSchema),
    defaultValues: {
      username: '',
      password: '',
    },
  })

  const onSubmit: SubmitHandler<LoginCredentials> = async (credentials) => {
    setServerError(null)

    try {
      await login(credentials)
      navigate(redirectTo, { replace: true })
    } catch (error) {
      const apiError = toApiError(error)
      const usernameError = apiError.fieldErrors.username?.[0]
      const passwordError = apiError.fieldErrors.password?.[0]
      const formError = apiError.fieldErrors.non_field_errors?.[0]

      if (usernameError) {
        setError('username', { message: usernameError, type: 'server' })
      }

      if (passwordError) {
        setError('password', { message: passwordError, type: 'server' })
      }

      setServerError(formError ?? apiError.message)
    }
  }

  return (
    <main className="min-h-screen bg-canvas lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(420px,0.95fr)]">
      <section className="relative hidden overflow-hidden bg-brand-navy px-12 py-12 lg:flex">
        <div className="pointer-events-none absolute -left-24 top-1/4 size-80 rounded-full bg-brand-blue/25 blur-3xl" />
        <div className="pointer-events-none absolute -right-20 bottom-0 size-96 rounded-full bg-brand-teal/20 blur-3xl" />
        <div className="relative flex w-full max-w-xl flex-col justify-between">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-white/10 text-brand-gold ring-1 ring-white/15">
              <GraduationCap aria-hidden="true" className="size-6" />
            </span>
            <div>
              <p className="text-base font-semibold text-white">{appConfig.appName}</p>
              <p className="text-sm text-white/70">University student support</p>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-gold">
              Connected university workflows
            </p>
            <h2 className="mt-4 text-4xl font-semibold leading-tight tracking-tight text-white">
              Guidance from request to resolution.
            </h2>
            <p className="mt-4 max-w-lg text-base leading-7 text-white/70">
              MU SmartPath keeps students, class representatives, lecturers and officers aligned
              through a single, role-aware pathway.
            </p>

            <div className="mt-10 grid gap-3">
              <div className="flex gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                <ClipboardList aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand-gold" />
                <div>
                  <p className="text-sm font-semibold text-white">CR-mediated requests</p>
                  <p className="mt-1 text-sm leading-6 text-white/65">
                    Student → Class Representative → Responsible Lecturer/Officer → CR → Student.
                  </p>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <ShieldCheck aria-hidden="true" className="size-5 text-brand-gold" />
                  <p className="mt-3 text-sm font-semibold text-white">Role-aware access</p>
                  <p className="mt-1 text-sm leading-6 text-white/65">
                    Each area is limited to the roles assigned to your account.
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <Users aria-hidden="true" className="size-5 text-brand-gold" />
                  <p className="mt-3 text-sm font-semibold text-white">One university community</p>
                  <p className="mt-1 text-sm leading-6 text-white/65">
                    Students, staff and administrators use the same verified sign-in.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-white/50">Secure access for every MU SmartPath role</p>
        </div>
      </section>

      <section className="flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:px-14 lg:py-10">
        <header className="flex items-center gap-3 lg:hidden">
          <span className="grid size-10 place-items-center rounded-xl bg-brand-navy text-brand-gold">
            <GraduationCap aria-hidden="true" className="size-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-ink">{appConfig.appName}</p>
            <p className="text-xs text-ink-muted">University student support</p>
          </div>
        </header>

        <div className="flex flex-1 items-center justify-center py-8">
          <div className="w-full max-w-md">
            <div className="rounded-3xl border border-line bg-surface p-6 shadow-floating sm:p-8">
              <div className="mb-7">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-blue">
                  Secure sign in
                </p>
                <h1 className="mt-3 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                  Sign in to MU SmartPath
                </h1>
                <p className="mt-2 text-sm leading-6 text-ink-muted">
                  Use the university account provisioned for your role.
                </p>
              </div>

              {serverError ? (
                <div
                  aria-live="polite"
                  className="mb-5 rounded-xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm leading-6 text-danger"
                  role="alert"
                >
                  {serverError}
                </div>
              ) : null}

              <form className="space-y-5" noValidate onSubmit={handleSubmit(onSubmit)}>
                <Input
                  autoCapitalize="none"
                  autoComplete="username"
                  error={errors.username?.message}
                  label="Username"
                  leadingIcon={<UserRound aria-hidden="true" className="size-4" />}
                  placeholder="Enter your username"
                  spellCheck={false}
                  type="text"
                  {...register('username')}
                />

                <Input
                  autoComplete="current-password"
                  error={errors.password?.message}
                  label="Password"
                  leadingIcon={<LockKeyhole aria-hidden="true" className="size-4" />}
                  placeholder="Enter your password"
                  trailing={
                    <button
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      className="grid size-8 place-items-center rounded-lg text-ink-muted transition hover:bg-surface-muted hover:text-ink"
                      onClick={() => setShowPassword((current) => !current)}
                      type="button"
                    >
                      {showPassword ? (
                        <EyeOff aria-hidden="true" className="size-4" />
                      ) : (
                        <Eye aria-hidden="true" className="size-4" />
                      )}
                    </button>
                  }
                  type={showPassword ? 'text' : 'password'}
                  {...register('password')}
                />

                <Button className="w-full" loading={isSubmitting} size="lg" type="submit">
                  {isSubmitting ? 'Signing in...' : 'Sign in'}
                </Button>
              </form>

              <p className="mt-5 text-xs leading-5 text-ink-muted">
                Account recovery and new account requests are handled by university administrators.
              </p>
            </div>

            <p className="mt-6 text-center text-xs text-ink-muted">
              Protected by role-aware access controls.
            </p>
          </div>
        </div>
      </section>
    </main>
  )
}
