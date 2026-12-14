import type { GuestRoom } from "./guest/shared";

export type VoteRow = { prompt: string; first: number; second: number; couple: string };

export function voteResults(
  room: Pick<GuestRoom, "questions" | "tallies">,
  partners: readonly string[],
): VoteRow[] {
  return (room.questions ?? []).flatMap((question) => {
    const [first, second] = room.tallies?.[question.id] ?? [0, 0];
    if (first + second === 0) return [];
    return [{ prompt: question.prompt, first, second, couple: partners[question.answer === "first" ? 0 : 1] }];
  });
}
