import { LinkForm } from "./LinkForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your link — Atelier" };

/** The link's token comes after the #, which only the browser sees, so the form does the rest. */
export default function InvitePage() {
  return <LinkForm />;
}
