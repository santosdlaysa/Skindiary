export type Period = "am" | "pm" | "both";
export type Category =
  "Limpeza" | "Tratamento" | "Hidratação" | "Proteção solar" | "Outro";
export type SkinCondition =
  "Normal" | "Hidratada" | "Ressecada" | "Oleosa" | "Sensível" | "Irritada";
export const skinTypes = ["Normal", "Seca", "Oleosa", "Mista", "Não sei ainda"] as const;
export type SkinType = (typeof skinTypes)[number];

export interface Product {
  id: string;
  name: string;
  brand: string;
  category: Category;
  period: Period;
  days: number[];
  notes: string;
  enabled: boolean;
  expiry: string;
  photo?: string;
}
export interface ApplicationRecord {
  at: string;
  name: string;
  brand: string;
  category: Category;
}
export interface JournalEntry {
  skin: SkinCondition;
  note: string;
}
export interface DiaryState {
  products: Product[];
  checks: Record<string, ApplicationRecord>;
  journal: Record<string, JournalEntry>;
  onboarding?: { productStepDone: true; skinType?: SkinType };
}
export const emptyDiary = (): DiaryState => ({
  products: [],
  checks: {},
  journal: {},
});
export const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export const checkKey = (
  date: Date,
  period: Exclude<Period, "both">,
  id: string,
) => `${dateKey(date)}|${period}|${id}`;
export const starterProducts: Product[] = [
  {
    id: "centella",
    name: "Madagascar Centella Tone Brightening Gel Foam",
    brand: "SKIN1004",
    category: "Limpeza",
    period: "both",
    days: [0, 1, 2, 3, 4, 5, 6],
    notes: "Massagear suavemente e enxaguar.",
    enabled: false,
    expiry: "",
  },
  {
    id: "retinal",
    name: "Retinal Shot Tightening Booster 0,1%",
    brand: "Celimax",
    category: "Tratamento",
    period: "pm",
    days: [1, 4],
    notes:
      "Começar duas noites por semana, em pele seca. Evitar lábios e olhos. Não usar na gravidez.",
    enabled: false,
    expiry: "",
  },
  {
    id: "pdrn",
    name: "PDRN Pink Collagen Capsule Cream",
    brand: "Medicube",
    category: "Hidratação",
    period: "both",
    days: [0, 1, 2, 3, 4, 5, 6],
    notes: "Misturar cápsula e gel antes de aplicar.",
    enabled: false,
    expiry: "",
  },
];
