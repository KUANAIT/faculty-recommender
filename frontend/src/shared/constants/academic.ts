import type { ItemType, Position } from "@/shared/types";

export const DEPARTMENTS = [
  "Computer Science",
  "Information Systems",
  "Electrical Engineering",
  "Economics",
  "Management",
  "Finance",
  "Pedagogy",
  "Foreign Languages",
  "Mathematics",
] as const;

export const CATEGORIES = [
  "Computer Science",
  "Data Science",
  "Engineering",
  "Economics",
  "Management",
  "Finance",
  "Education",
  "Linguistics",
  "Mathematics",
] as const;

export const POSITIONS: ReadonlyArray<{ value: Position; label: string }> = [
  { value: "assistant", label: "Assistant" },
  { value: "seniorLecturer", label: "Senior Lecturer" },
  { value: "associateProfessor", label: "Associate Professor" },
  { value: "professor", label: "Professor" },
];

export const ITEM_TYPES: ReadonlyArray<{ value: ItemType; label: string }> = [
  { value: "journal", label: "Journals" },
  { value: "grant", label: "Grants" },
  { value: "course", label: "Courses" },
  { value: "conference", label: "Conferences" },
];

export const QUARTILES = ["Q1", "Q2", "Q3", "Q4"] as const;

export const KPI_LABELS: Record<string, string> = {
  publications: "Scopus/WoS Publications",
  q1q2Publications: "Q1/Q2 Publications",
  citations: "Citations",
  grants: "Research Grants",
  conferences: "Conferences",
  pdHours: "Professional Development Hours",
};

export const KPI_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "publications", label: "Publications" },
  { value: "q1q2Publications", label: "Q1/Q2 Publications" },
  { value: "citations", label: "Citations" },
  { value: "grants", label: "Grants" },
  { value: "conferences", label: "Conferences" },
  { value: "pdHours", label: "PD Hours" },
];
