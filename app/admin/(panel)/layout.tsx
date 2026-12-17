import Link from "next/link";
import LogoutButton from "@/components/admin/LogoutButton";

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <nav className="nav">
        <b>Luna 3D · Admin</b>
        <Link href="/admin">Dashboard</Link>
        <Link href="/admin/materials">Materials &amp; stock</Link>
        <Link href="/admin/leads">Unfinished quotes</Link>
        <span className="sp" />
        <LogoutButton />
      </nav>
      <main className="page">{children}</main>
    </>
  );
}
