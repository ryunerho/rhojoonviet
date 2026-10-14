export type SearchableCurrencyOption = {
  code: string;
  nameKo: string;
  nameEn: string;
};

const SEARCH_ALIASES: Record<string, string[]> = {
  PHP: ["PEP"],
};

export function filterCurrencyOptions<T extends SearchableCurrencyOption>(options: T[], query: string) {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return options;

  return options.filter((option) => [
    option.code,
    option.nameKo,
    option.nameEn,
    ...(SEARCH_ALIASES[option.code] ?? []),
  ].some((value) => value.toLowerCase().includes(normalizedQuery)));
}
