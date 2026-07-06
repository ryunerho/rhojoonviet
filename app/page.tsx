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

  return <AppShell initialTab={isAppTabId(tab) ? tab : "spending"} />;
}

function isAppTabId(value: string | undefined): value is AppTabId {
  return value === "spending"
    || value === "calendar"
    || value === "analytics"
    || value === "electric"
    || value === "database";
}
