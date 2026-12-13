import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageHeader from "@/components/PageHeader";
import { Shield } from "lucide-react";

const sections: { title: string; body: string[] }[] = [
  { title: "What we collect", body: [
    "Account details you give us (name, email), your profile, resumes you build, jobs you save or apply to, and results of tests you take on the exam portal.",
    "Basic usage information needed to run the site, such as when you sign in and which pages you use.",
  ] },
  { title: "Private chat", body: [
    "Private chats are protected by a password and are only shown to people who have the link and the password. They are not listed anywhere on the site.",
    "To keep the service safe, the site administrator can view chat activity (who created and joined a chat, who is online, and how long people spend in it) and can read the messages, photos, PDFs and GIFs shared in a chat when needed for safety, abuse reports, support or legal reasons.",
    "Messages and files stay in a chat until the chat is deleted by its creator or by the administrator. Anyone you give the link and password to can read what you share, so only share what you are comfortable with.",
  ] },
  { title: "On your device", body: [
    "We keep small settings in your browser (for example your theme, saved notes on jobs, recently viewed jobs, your daily practice streak, and the email and name you used to join a chat). You can clear them from your browser settings at any time.",
  ] },
  { title: "Emails", body: [
    "We send emails you ask for or that the service needs, such as verification, job alerts, exam invitations, credentials and results.",
  ] },
  { title: "Your choices", body: [
    "You can ask us to correct or delete your account and data by writing to us from the Contact page.",
  ] },
];

export default function Privacy() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <main className="container max-w-3xl px-4 py-8">
        <PageHeader icon={Shield} eyebrow="Legal" title="Privacy" description="What we collect, how private chat works and what the site administrator can see." />
        <div className="space-y-4">
          {sections.map((s) => (
            <section key={s.title} className="surface p-5">
              <h2 className="font-display text-lg font-bold">{s.title}</h2>
              <div className="mt-2 space-y-2 text-sm leading-relaxed text-muted-foreground">{s.body.map((b) => <p key={b}>{b}</p>)}</div>
            </section>))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
