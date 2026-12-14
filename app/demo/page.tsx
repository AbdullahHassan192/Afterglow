import Link from "next/link";
import { SampleWall } from "../home-live-demo";
import { SampleActions } from "../sample-actions";
import { SitePage } from "../site-chrome";
import DemoLauncher from "./launcher";
import { liveDemoSample } from "./sample";
import "../home.css";
import "../guest/invite.css";

export const metadata = { title: "Try the demo | Guestpaper", description: "Try the live wall and make a sample wedding newspaper without an account." };

export default function DemoPage() {
  return (
    <SitePage active="/demo">
      <section className="live-hero">
        <div className="live-intro">
          <h1>Try a wedding reception</h1>
          <p className="live-summary">Send a photo as a guest, then approve it as the couple and see it appear on the wall. You can try it in one browser or scan a sample QR on your phone.</p>
          <DemoLauncher />
          <Link className="link" href="/studio/new">Start a rehearsal with your names and photos</Link>
        </div>
        <SampleWall />
      </section>
      <section className="demo-newspaper" aria-labelledby="demo-newspaper-title">
        <h2 id="demo-newspaper-title">Make the newspaper</h2>
        <p>Choose a cover, add a guest message, and try the couple’s game. You can download the A4 proof without an account.</p>
        <SampleActions sample={liveDemoSample} placement="demo" />
        <Link className="link demo-browse" href="/examples">Browse sample editions</Link>
      </section>
    </SitePage>
  );
}
