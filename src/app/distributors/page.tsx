import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { isSignupEnabled } from "@/lib/signup";
import { MarketingLayout, DemoTagSheetResponsive } from "@/components/marketing";

export const metadata = {
  title: "Platen for Distributors - The print press for the warehouse",
  description: "Turn your price book and account pricing into print-ready shelf tags for the retail doors you serve.",
};

export default async function DistributorsPage() {
  const session = await auth();
  
  if (session) {
    redirect("/dashboard");
  }

  // Invite-only soft launch: hide self-serve signup CTAs when SIGNUP_ENABLED is off.
  const signupEnabled = isSignupEnabled();

  return (
    <MarketingLayout>
      {/* Hero Section */}
      <section className="bg-paper py-16 md:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center">
            <h1 className="text-4xl md:text-5xl font-bold text-ink leading-tight">
              The print press for the warehouse
            </h1>
            <p className="mt-6 text-lg md:text-xl text-slate leading-relaxed">
              Price book in. Account print run out.
            </p>
            <p className="mt-4 text-slate">
              Turn your catalog and account pricing into print-ready tags for the retail doors you serve.
            </p>
            
            <div className="mt-10 flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href="/signin"
                className="btn-press text-center"
              >
                Sign in
              </Link>
              {signupEnabled && (
                <Link
                  href="/signup"
                  className="btn-outline text-center"
                >
                  Try the demo
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* What Platen Does */}
      <section className="bg-surface py-16 md:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center mb-12">
            <h2 className="text-2xl md:text-3xl font-bold text-ink">
              Catalog in. Tags out. No ERP detour.
            </h2>
            <p className="mt-4 text-slate">
              You already have brands, packs, prices, and accounts in spreadsheets and ERPs. 
              Getting that onto a shelf tag still means copy-paste, wrong pack size, wrong price, reprint.
            </p>
          </div>
          
          <div className="grid md:grid-cols-3 gap-8">
            <div className="bg-paper rounded-xl p-6 border border-metal/50">
              <div className="w-12 h-12 rounded-lg bg-press/10 flex items-center justify-center mb-4">
                <svg className="w-6 h-6 text-press" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <h3 className="font-semibold text-ink mb-2">Import your price book</h3>
              <p className="text-slate text-sm leading-relaxed">
                Bulk CSV from your ERP or price-book export. Brands, packages, items, account prices.
              </p>
            </div>
            
            <div className="bg-paper rounded-xl p-6 border border-metal/50">
              <div className="w-12 h-12 rounded-lg bg-press/10 flex items-center justify-center mb-4">
                <svg className="w-6 h-6 text-press" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
              </div>
              <h3 className="font-semibold text-ink mb-2">Select the account</h3>
              <p className="text-slate text-sm leading-relaxed">
                Pick the door or route. Platen uses that account&apos;s pricing, not house list.
              </p>
            </div>
            
            <div className="bg-paper rounded-xl p-6 border border-metal/50">
              <div className="w-12 h-12 rounded-lg bg-press/10 flex items-center justify-center mb-4">
                <svg className="w-6 h-6 text-press" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                </svg>
              </div>
              <h3 className="font-semibold text-ink mb-2">Generate the print run</h3>
              <p className="text-slate text-sm leading-relaxed">
                Preview the tags, set quantities, download the PDF. Walk to the printer.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Live Sample Sheet */}
      <section className="bg-paper py-16 md:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="text-2xl md:text-3xl font-bold text-ink">
              Preview before print
            </h2>
            <p className="mt-3 text-slate">
              See exactly what will print. Same templates, same renderer.
            </p>
          </div>
          <div className="flex justify-center">
            <DemoTagSheetResponsive variant="distributor" themeId="standard-split" />
          </div>
        </div>
      </section>

      {/* 3-Step Strip */}
      <section className="bg-ink text-paper py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-3 gap-8 text-center">
            <div className="flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-press text-white text-lg font-bold flex items-center justify-center mb-3">
                1
              </div>
              <h3 className="font-semibold mb-1">Price book in</h3>
              <p className="text-paper/70 text-sm">Import CSV from ERP</p>
            </div>
            <div className="flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-press text-white text-lg font-bold flex items-center justify-center mb-3">
                2
              </div>
              <h3 className="font-semibold mb-1">Preview</h3>
              <p className="text-paper/70 text-sm">See tags before print</p>
            </div>
            <div className="flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-press text-white text-lg font-bold flex items-center justify-center mb-3">
                3
              </div>
              <h3 className="font-semibold mb-1">Print-ready PDF</h3>
              <p className="text-paper/70 text-sm">Account print run out</p>
            </div>
          </div>
        </div>
      </section>

      {/* What We Are / Aren't */}
      <section className="bg-surface py-16 md:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl md:text-3xl font-bold text-ink text-center mb-10">
            What Platen is
          </h2>
          <div className="max-w-3xl mx-auto">
            <div className="grid sm:grid-cols-2 gap-6">
              <div>
                <h3 className="font-semibold text-ink mb-4 flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-proof/20 text-proof flex items-center justify-center text-sm">✓</span>
                  We are
                </h3>
                <ul className="space-y-3 text-slate text-sm">
                  <li className="flex items-start gap-2">
                    <span className="text-proof mt-0.5">•</span>
                    Multi-tenant SaaS for account print runs
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-proof mt-0.5">•</span>
                    Catalog → project → PDF, optimized for print floor
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-proof mt-0.5">•</span>
                    CSV import with Brand → Package → Item validation
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-proof mt-0.5">•</span>
                    Beside your ERP, not inside it
                  </li>
                </ul>
              </div>
              <div>
                <h3 className="font-semibold text-ink mb-4 flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-slate/20 text-slate flex items-center justify-center text-sm">✗</span>
                  We are not
                </h3>
                <ul className="space-y-3 text-slate text-sm">
                  <li className="flex items-start gap-2">
                    <span className="text-slate mt-0.5">•</span>
                    An ERP, WMS, or route accounting system
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-slate mt-0.5">•</span>
                    A design studio or signage editor
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-slate mt-0.5">•</span>
                    A full POS or ESL network platform
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-slate mt-0.5">•</span>
                    A replacement for your inventory system
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tag Truth */}
      <section className="bg-ink text-paper py-16 md:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="text-2xl md:text-3xl font-bold mb-6">
              Tag truth
            </h2>
            <p className="text-lg text-paper/80 leading-relaxed mb-8">
              Wrong pack on a tag travels farther than you will today.
            </p>
            <div className="grid sm:grid-cols-3 gap-6 text-left">
              <div className="bg-paper/5 rounded-lg p-5">
                <div className="text-press font-semibold mb-2">Account price</div>
                <p className="text-paper/70 text-sm">
                  The door&apos;s price, not house list. No copy-paste, no manual lookup.
                </p>
              </div>
              <div className="bg-paper/5 rounded-lg p-5">
                <div className="text-press font-semibold mb-2">Brand · Package · Item</div>
                <p className="text-paper/70 text-sm">
                  Hierarchy stays straight at high SKU counts. 6pk vs 12pk, every time.
                </p>
              </div>
              <div className="bg-paper/5 rounded-lg p-5">
                <div className="text-press font-semibold mb-2">Preview = print</div>
                <p className="text-paper/70 text-sm">
                  What you see is what prints. Check before the truck leaves.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-paper py-16 md:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-2xl md:text-3xl font-bold text-ink mb-4">
            Ready to print?
          </h2>
          <p className="text-slate mb-8">
            {signupEnabled
              ? "Sign in to import your catalog, or try the demo with sample data."
              : "Platen is invite-only right now. Sign in with the login we sent you."}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/signin"
              className="btn-press text-center"
            >
              Sign in
            </Link>
            {signupEnabled && (
              <Link
                href="/signup"
                className="btn-outline text-center"
              >
                Try the demo
              </Link>
            )}
          </div>
        </div>
      </section>
    </MarketingLayout>
  );
}
