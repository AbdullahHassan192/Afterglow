"use client";

import { useEffect } from "react";
import { track, useAnalyticsView } from "./analytics/browser";
import { Faq } from "./landing/faq";
import { FlipExamples } from "./landing/flip-examples";
import { Hero } from "./landing/hero";
import { PhotoJourney } from "./landing/journey";
import { PricingCompare } from "./landing/pricing-compare";
import { ProjectorDemo } from "./landing/projector-demo";
import { NoteTicker } from "./landing/ticker";
import { SiteFooter, SiteHeader } from "./site-chrome";
import "./landing/landing.css";

const visitor = { actor_role: "visitor", surface: "home", mode: "marketing" } as const;
type Placement = "nav" | "hero" | "pricing";
const cta = (name: "try_demo" | "examples" | "price" | "sign_in", placement: Placement) => () =>
  track("home_cta_clicked", { ...visitor, cta: name, placement });

export default function Home() {
  useAnalyticsView("home_viewed", visitor, "home");
  useReveal();
  return (
    <div className="shell site-shell">
      <SiteHeader onAction={(action) => cta(action, "nav")()} />
      <main className="front">
        <Hero onStart={cta("try_demo", "hero")} onExamples={cta("examples", "hero")} />
        <NoteTicker />
        <PhotoJourney />
        <ProjectorDemo />
        <FlipExamples onOpen={(sample_id, placement) => track("sample_issue_opened", { ...visitor, sample_id, placement })} />
        <Faq />
        <PricingCompare onDemo={cta("try_demo", "pricing")} onGoLive={cta("price", "pricing")} />
      </main>
      <SiteFooter />
    </div>
  );
}

// Sections fade up as they scroll into view. Without JavaScript, or with reduced motion, they are simply there.
function useReveal() {
  useEffect(() => {
    if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.documentElement;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-in");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    const watch = () =>
      document.querySelectorAll(".front .reveal:not(.is-in)").forEach((node) => {
        // Anything already on screen shows at once, so nothing blinks on load.
        if (node.getBoundingClientRect().top < innerHeight) node.classList.add("is-in");
        else observer.observe(node);
      });
    watch();
    root.classList.add("can-reveal");
    // Sections that render later (the flip-through closing, for example) join in too.
    const mutations = new MutationObserver(watch);
    const main = document.querySelector(".front");
    if (main) mutations.observe(main, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      mutations.disconnect();
      root.classList.remove("can-reveal");
    };
  }, []);
}
