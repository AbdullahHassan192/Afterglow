import Review from "./review";
import "../guest/invite.css";
export const metadata = {
  title: "Review guest stories | Guestpaper",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
export default function Page() {
  return <Review />;
}
