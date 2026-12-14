import type { GuestRoom } from "./guest/shared";

export type VoteRow = { prompt: string; first: number; second: number; couple: string };

// Real votes plus, while sample content is showing, the example votes a rehearsal starts with.
export function roomTallies(room: Pick<GuestRoom, "tallies" | "sample_tallies">, samples: boolean) {
  const totals: Record<string, [number, number]> = { ...room.tallies };
  if (samples)
    for (const [id, [first, second]] of Object.entries(room.sample_tallies ?? {})) {
      const [a, b] = totals[id] ?? [0, 0];
      totals[id] = [a + first, b + second];
    }
  return totals;
}

export function voteResults(
  room: Pick<GuestRoom, "questions" | "tallies" | "sample_tallies">,
  partners: readonly string[],
  samples = false,
): VoteRow[] {
  const tallies = roomTallies(room, samples);
  return (room.questions ?? []).flatMap((question) => {
    const [first, second] = tallies[question.id] ?? [0, 0];
    if (first + second === 0) return [];
    return [{ prompt: question.prompt, first, second, couple: partners[question.answer === "first" ? 0 : 1] }];
  });
}
