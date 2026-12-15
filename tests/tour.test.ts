import { expect, test } from "vitest";
import { completed, coreSteps, firstRealPhoto, nextStep, questionSignature, steps, type TourState } from "../app/studio/tour/steps";
import { parseBrowserEvent } from "../app/analytics/events";

const sampleGame = [
  { id: "a", prompt: "cry during the vows?", answer: "first" as const },
  { id: "b", prompt: "be first on the dance floor?", answer: "second" as const },
];

// A fresh rehearsal: empty fields, the seeded sample game and only sample submissions.
function fresh(): TourState {
  return {
    wedding: { cover_path: null, opening_story: "", editor_note: "" },
    questions: sampleGame,
    stories: [
      { id: "s1", status: "pending", sample: true },
      { id: "s2", status: "approved", sample: true },
      { id: "s3", status: "pending", sample: true, isMessage: true },
    ],
    signals: [],
    baselineQuestions: questionSignature(sampleGame),
  };
}

test("a new rehearsal starts with nothing ticked off", () => {
  expect([...completed(fresh())]).toEqual([]);
  expect(nextStep(completed(fresh()))?.id).toBe("card");
});

test("steps tick off from saved data, not from the sample content", () => {
  const state = fresh();
  state.wedding = { cover_path: null, opening_story: "We met at a barbecue.", editor_note: "Welcome!" };
  expect(completed(state)).toEqual(new Set(["details", "welcome"]));

  // Saving the sample game unchanged doesn't count; writing their own question does.
  state.questions = [...sampleGame];
  expect(completed(state).has("game")).toBe(false);
  state.questions = [...sampleGame, { id: "c", prompt: "forget the rings?", answer: "second" }];
  expect(completed(state).has("game")).toBe(true);
  state.questions = [];
  expect(completed(state).has("game")).toBe(false);
});

test("the guest and approve steps follow the first real photo", () => {
  const state = fresh();
  // A real note isn't a photo.
  state.stories = [{ id: "n", status: "pending", isMessage: true }, ...state.stories];
  expect(completed(state).has("guest")).toBe(false);

  state.stories = [{ id: "mine", status: "pending" }, ...state.stories];
  expect(firstRealPhoto(state.stories)?.id).toBe("mine");
  expect(completed(state).has("guest")).toBe(true);
  expect(completed(state).has("approve")).toBe(false);

  // Newer photos don't replace it: the inbox lists the newest first.
  state.stories = [{ id: "later", status: "approved" }, { id: "mine", status: "approved" }, ...state.stories.slice(1)];
  expect(firstRealPhoto(state.stories)?.id).toBe("mine");
  expect(completed(state).has("approve")).toBe(true);
});

test("steps that need two actions wait for both", () => {
  const state = fresh();
  state.signals = ["screen-opened", "newspaper-opened"];
  expect(completed(state).has("projector")).toBe(false);
  expect(completed(state).has("newspaper")).toBe(false);
  state.signals = [...state.signals, "layout-changed", "newspaper-edited", "card-saved"];
  expect(completed(state)).toEqual(new Set(["projector", "newspaper", "card"]));
});

test("next step follows the core steps, skipping finished ones and wrapping around", () => {
  const done = new Set(["card", "approve", "details"] as const);
  expect(nextStep(done)?.id).toBe("guest");
  expect(nextStep(done, "guest")?.id).toBe("projector");
  expect(nextStep(done, "newspaper")?.id).toBe("guest");
  // Optional steps are a detour: after one, the tour goes back to the first unfinished core step.
  expect(nextStep(done, "welcome")?.id).toBe("guest");
  expect(nextStep(new Set(coreSteps.map((step) => step.id)), "game")).toBeUndefined();
  expect(nextStep(new Set(steps.map((step) => step.id)))).toBeUndefined();
});

test("five core steps, and printing is optional", () => {
  expect(coreSteps.map((step) => step.id)).toEqual(["card", "guest", "approve", "projector", "newspaper"]);
  expect(steps.find((step) => step.id === "card-print")?.optional).toBe(true);
  // Every tip offers an optional step.
  for (const step of coreSteps)
    if (step.tip) expect(steps.find((other) => other.id === step.tip!.step)?.optional).toBe(true);
});

test("onboarding analytics events accept the tour's steps only", () => {
  const context = { mode: "rehearsal", actor_role: "host", surface: "studio", visit_id: crypto.randomUUID() };
  const event = (name: string, step: string) =>
    parseBrowserEvent({ event: name, browser_id: crypto.randomUUID(), properties: { ...context, step } });
  expect(event("onboarding_step_completed", "approve")).not.toBeNull();
  expect(event("onboarding_skipped", "intro")).not.toBeNull();
  expect(event("onboarding_step_completed", "intro")).toBeNull();
  expect(event("onboarding_skipped", "anything")).toBeNull();
});
