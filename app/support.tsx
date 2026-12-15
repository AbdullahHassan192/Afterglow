// The one place the support address lives. Set NEXT_PUBLIC_SUPPORT_EMAIL for the deployed site.
export const supportEmail = process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "";

export function SupportLink({ subject }: { subject?: string }) {
  if (!supportEmail) return <>our support email</>;
  const query = subject ? "?subject=" + encodeURIComponent(subject) : "";
  return <a className="link" href={"mailto:" + supportEmail + query}>{supportEmail}</a>;
}
