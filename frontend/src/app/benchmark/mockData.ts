import { CATEGORIES } from "@/shared/constants";
import { normalizeItem } from "@/shared/api";
import type { Item, ItemType } from "@/shared/types";

/** Deterministic PRNG (mulberry32): the same catalogue on every run and every machine. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ADJECTIVES = [
  "International",
  "Applied",
  "Advanced",
  "Global",
  "Open",
  "Modern",
  "Computational",
  "Sustainable",
  "Digital",
  "Regional",
  "Strategic",
  "Quantitative",
];
const SUBJECTS = [
  "Machine Learning",
  "Data Science",
  "Software Engineering",
  "Economics",
  "Finance",
  "Management",
  "Education",
  "Linguistics",
  "Mathematics",
  "Robotics",
  "Energy Systems",
  "Public Policy",
  "Cybersecurity",
  "Bioinformatics",
];
const NOUNS: Record<ItemType, string[]> = {
  journal: ["Journal of", "Review of", "Letters in", "Transactions on", "Annals of"],
  grant: [
    "Research Grant in",
    "Young Scientist Fund for",
    "Innovation Programme in",
    "Seed Grant for",
  ],
  course: ["Certificate in", "Bootcamp:", "Professional Course on", "Summer School on"],
  conference: ["Conference on", "Symposium on", "Workshop on", "Congress of"],
};
const TAGS = [
  "scopus",
  "wos",
  "open-access",
  "remote",
  "funded",
  "erasmus",
  "ieee",
  "acm",
  "springer",
  "elsevier",
  "national",
  "international",
];
const KPIS: Record<ItemType, string[]> = {
  journal: ["publications", "q1q2Publications", "citations"],
  grant: ["grants", "publications"],
  course: ["pdHours"],
  conference: ["conferences", "publications"],
};
const TYPES: ItemType[] = ["journal", "grant", "course", "conference"];

export const DEFAULT_ITEM_COUNT = 2000;

/** Catalogue size: `?items=N` in the URL, otherwise 2,000 (the assignment's minimum). */
export function requestedItemCount(): number {
  if (typeof window === "undefined") return DEFAULT_ITEM_COUNT;
  const n = Number(new URLSearchParams(window.location.search).get("items"));
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), 100_000) : DEFAULT_ITEM_COUNT;
}

export function generateItems(count: number, seed = 42): Item[] {
  const rnd = mulberry32(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rnd() * list.length)];
  const base = Date.UTC(2026, 11, 1);
  const day = 86_400_000;

  return Array.from({ length: count }, (_, i) => {
    const type = TYPES[i % TYPES.length];
    const subject = pick(SUBJECTS);
    const name = `${pick(ADJECTIVES)} ${pick(NOUNS[type])} ${subject} #${i + 1}`;
    const rolling = rnd() < 0.2;
    const deadline = rolling
      ? null
      : new Date(base + Math.round((rnd() * 540 - 180) * day)).toISOString();
    const views = Math.round(rnd() ** 2 * 5000);
    const ratingCount = Math.round(rnd() * 40);
    const kpiTargets = KPIS[type]
      .slice(0, 1 + Math.floor(rnd() * KPIS[type].length))
      .map((kpi) => ({
        kpi,
        expectedGain: Math.round((0.5 + rnd() * 2.5) * 10) / 10,
      }));

    return normalizeItem({
      id: `item-${String(i + 1).padStart(6, "0")}`,
      name,
      type,
      category: pick(CATEGORIES),
      description: `${name} supports faculty working on ${subject.toLowerCase()} and related KPI goals.`,
      tags: [pick(TAGS), pick(TAGS)],
      cost: type === "grant" ? 0 : Math.round(rnd() * 1500),
      deadline,
      kpiTargets,
      eligibility: null,
      journal:
        type === "journal"
          ? {
              quartile: pick(["Q1", "Q2", "Q3", "Q4"]),
              publisher: pick(["Elsevier", "Springer", "IEEE", "Wiley"]),
            }
          : undefined,
      grant:
        type === "grant"
          ? {
              funder: pick(["MES RK", "NSF", "Horizon Europe"]),
              fundingAmount: Math.round(5 + rnd() * 195) * 1000,
              durationMonths: 12 + Math.floor(rnd() * 25),
            }
          : undefined,
      course:
        type === "course"
          ? { provider: pick(["Coursera", "edX", "AITU"]), hours: 8 + Math.floor(rnd() * 72) }
          : undefined,
      conference:
        type === "conference"
          ? {
              location: pick(["Astana", "Almaty", "Berlin", "Seoul"]),
              startDate: deadline ?? new Date(base).toISOString(),
            }
          : undefined,
      stats: {
        views,
        saves: Math.round(views * 0.1),
        applications: Math.round(views * 0.04),
        completions: Math.round(views * 0.02),
        successes: Math.round(views * 0.01),
        ratingCount,
        avgRating: ratingCount ? Math.round((2.5 + rnd() * 2.5) * 10) / 10 : 0,
      },
      createdAt: new Date(base - Math.round(rnd() * 400) * day).toISOString(),
    });
  });
}
