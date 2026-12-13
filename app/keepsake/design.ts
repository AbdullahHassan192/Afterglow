export const designs = {
  classic: {
    name: "Broadsheet",
    ink: "#1e1c18",
    accent: "#ac2c27",
    paper: "#ffffff",
    description: "Blackletter masthead and traditional columns",
  },
  garden: {
    name: "Garden",
    ink: "#21493c",
    accent: "#65754a",
    paper: "#faf9ee",
    description: "Fine green frame and centered typography",
  },
  modern: {
    name: "City press",
    ink: "#142a62",
    accent: "#244cba",
    paper: "#ffffff",
    description: "Bold blue headlines above the photographs",
  },
  rose: {
    name: "Rose album",
    ink: "#682444",
    accent: "#96344d",
    paper: "#fff2ef",
    description: "Inset photos and a soft, rounded border",
  },
  postcard: {
    name: "Postcard",
    ink: "#3d2a1a",
    accent: "#a9492c",
    paper: "#fdf6e8",
    description: "Wide photographs and a colored date band",
  },
  gazette: {
    name: "Gazette",
    ink: "#302c38",
    accent: "#735b7b",
    paper: "#ffffff",
    description: "An understated masthead and paired inside columns",
  },
  night: {
    name: "Evening",
    ink: "#fdf8eb",
    accent: "#e3be82",
    paper: "#17253a",
    description: "Dark pages with gold rules, best for digital reading",
  },
} as const;
export const typefaces = {
  theme: "Match design",
  serif: "Editorial serif",
  sans: "Modern sans",
  blackletter: "Blackletter masthead",
} as const;
export type PrintType = keyof typeof typefaces;
export type Design = keyof typeof designs;
export type GameQuestion = { prompt: string; answer: "first" | "second" };
export const gameQuestionLimit = 6;
export const gamePromptLength = 100;

export function printOptions(input: unknown, sampleIds: readonly string[] = []) {
  const raw = (input ?? {}) as Record<string, unknown>;
  const design: Design =
    typeof raw.design === "string" && Object.hasOwn(designs, raw.design) ? (raw.design as Design) : "classic";
  const typography =
    typeof raw.typography === "string" && Object.hasOwn(typefaces, raw.typography)
      ? (raw.typography as PrintType)
      : "theme";
  const accent = typeof raw.accent === "string" && /^#[0-9a-f]{6}$/i.test(raw.accent) ? raw.accent : "";
  const order = Array.isArray(raw.order)
    ? [
        ...new Set(
          raw.order
            .filter((id): id is string => typeof id === "string" && (sampleIds.includes(id) || /^[0-9a-f-]{36}$/i.test(id)))
            .slice(0, 200),
        ),
      ]
    : [];
  const game: GameQuestion[] = Array.isArray(raw.game) ? raw.game.slice(0, gameQuestionLimit).flatMap((item) => {
    if (!item || typeof item.prompt !== "string" || (item.answer !== "first" && item.answer !== "second")) return [];
    const prompt = printText(item.prompt, gamePromptLength);
    return prompt ? [{ prompt, answer: item.answer }] : [];
  }) : [];
  return { design, typography, accent, order, game, includeMessages: raw.includeMessages !== false, mono: raw.mono === true, solo: raw.solo === true };
}

export function printText(value: unknown, limit: number) {
  if (typeof value !== "string") return "";
  return Array.from(value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim()).slice(0, limit).join("").trim();
}

export const sampleGame: GameQuestion[] = [
  { prompt: "Start dancing before the first course?", answer: "first" },
  { prompt: "Keep the last piece of wedding cake?", answer: "second" },
  { prompt: "Get everyone together for one more photo?", answer: "first" },
];
