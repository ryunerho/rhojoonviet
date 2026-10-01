import { LoginForm } from "@/app/login/login-form";
import { normalizeLoginNextPath } from "@/lib/auth/login-next";

type LoginPageProps = {
  searchParams: Promise<{
    error?: string;
    next?: string | string[];
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;

  return <LoginForm configError={params.error === "config"} nextPath={normalizeLoginNextPath(params.next)} />;
}
