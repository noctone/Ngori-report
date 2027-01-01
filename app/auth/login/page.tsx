import { LoginForm } from "@/components/login-form";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import Link from "next/link";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return (
    <div className="min-h-svh flex flex-col">
      <SiteHeader />
      <main className="flex-1 flex flex-col items-center justify-center p-6 md:p-10">
        <div className="w-full max-w-md">
          <div className="mb-4 text-center">
            <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">← Back to home</Link>
          </div>
          <LoginForm next={next} />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
