import { AppShell } from "@/components/layout/app-shell";
import type { AppTabId } from "@/types/navigation";

type HomeProps = {
  searchParams?: Promise<{
    tab?: string | string[];
  }>;
};

export default async function Home({ searchParams }: HomeProps) {
  const params = await searchParams;
  const tab = Array.isArray(params?.tab) ? params?.tab[0] : params?.tab;

  return <AppShell initialTab={getAppTabId(tab) ?? "calendar"} />;
}

function getAppTabId(value: string | undefined): AppTabId | null {
  if (value === "spending") {
    return "calculator";
  }

  if (value === "calendar"
    || value === "analytics"
    || value === "calculator"
    || value === "electric"
    || value === "database") {
    return value;
  }

  return null;
}
