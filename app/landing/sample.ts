// Emma & James are the couple every rehearsal starts with. These photos, headlines and notes come from the same
// sample set the studio seeds (supabase/migrations/*_sample_content.sql), so the homepage matches the demo.
export const couple = { one: "Emma", two: "James" } as const;

export type SamplePhoto = { src: string; width: number; height: number; headline: string; by: string; y?: number };

const photo = (name: string, landscape: boolean, headline: string, by: string, y?: number): SamplePhoto => ({
  src: "/weddings/sample/" + name + ".webp",
  width: landscape ? 1152 : 864,
  height: landscape ? 864 : 1152,
  headline,
  by,
  y,
});

export const photos = {
  confetti: photo("exit-confetti", true, "Emma & James make it official", "Lucy", 29),
  grandpa: photo("grandpa-dance", true, "Grandpa Joe hits the dance floor", "Ben", 35),
  cake: photo("cake", false, "The cake survives (barely)", "Sophie", 40),
  speech: photo("speech", true, "The best man’s speech brings the house down", "Max", 45),
  sparklers: photo("sparklers", true, "A sparkler send-off to remember", "Hannah", 45),
  carol: photo("aunt-carol", false, "Aunt Carol didn’t make it past the vows", "Tom", 30),
  selfie: photo("bridesmaids-selfie", false, "The bridesmaids, one last selfie", "Sophie", 25),
  fries: photo("midnight-fries", true, "Midnight fries save the night", "Ben", 45),
} as const;

export const guestNotes = [
  { note: "Grandpa Joe wants a rematch on the dance floor next year.", by: "Lucy" },
  { note: "Wishing you a lifetime of Sunday pancakes. Love you both!", by: "Aunt Carol" },
  { note: "He promised one song. He stayed for six and taught the bride his best move.", by: "Ben" },
  { note: "Best wedding we’ve been to. Save us a seat at the anniversary party!", by: "Hannah & Tom" },
  { note: "Three tiers, one wobble, zero casualties.", by: "Sophie" },
  { note: "Nobody knows who ordered the midnight fries. Everybody is grateful.", by: "Ben" },
  { note: "She brought tissues for everyone and still ran out.", by: "Tom" },
] as const;
