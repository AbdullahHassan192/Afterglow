import Link from "next/link";
import { demoHref, SitePage } from "../site-chrome";
import { ExamplesFlip } from "./examples-flip";

export const metadata = { title: "Examples | Guestpaper", description: "Read three sample wedding newspapers made from guests' photos and notes." };

export default function SampleEditions() {
  return (
    <SitePage active="/examples">
      <header className="site-intro">
        <h1>Examples</h1>
        <p>Three wedding newspapers made from guests’ photos and notes. Flip through one here, or read it online. <Link className="link" href={demoHref}>Start a free rehearsal</Link> to make one with your own names.</p>
      </header>
      <ExamplesFlip />
    </SitePage>
  );
}
