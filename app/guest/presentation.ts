export type GuestAppearance = {
  theme: "paper" | "garden" | "evening";
  accent: string;
  showCover: boolean;
  showDate: boolean;
  photoTitle: string;
  thanks: string;
};

export type ProjectorAppearance = {
  custom: boolean;
  columns: number;
  count: number;
  gap: number;
  background: string;
  ink: string;
  fit: "cover" | "contain";
  text: "overlay" | "below" | "hidden";
  textSize: number;
  captions: boolean;
  bylines: boolean;
  masthead: boolean;
  qr: "right" | "left" | "hidden";
};

export const defaultGuest: GuestAppearance = {
  theme: "paper",
  accent: "#850e19",
  showCover: false,
  showDate: true,
  photoTitle: "",
  thanks: "",
};
export const defaultProjector: ProjectorAppearance = {
  custom: false,
  columns: 2,
  count: 4,
  gap: 12,
  background: "#131410",
  ink: "#fcf9f2",
  fit: "cover",
  text: "overlay",
  textSize: 100,
  captions: false,
  bylines: true,
  masthead: true,
  qr: "right",
};
