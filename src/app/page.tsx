import { redirect } from "next/navigation";

/** DevNotes is a notebook, not a website: the front door is the person's own notes (the sign-in page when nobody is signed in). */
export default function Home() {
  redirect("/admin");
}
