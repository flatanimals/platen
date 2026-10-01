import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { isSignupEnabled } from "@/lib/signup";
import { MarketingLayout, DemoTagSheetResponsive } from "@/components/marketing";

export default async function Home() {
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
          <div className="text-center max-w-3xl mx-auto">
            <h1 className="text-4xl md:text-5xl font-bold text-ink leading-tight">
              Print-ready shelf tags from your catalog
            </h1>
            <p className="mt-6 text-lg md:text-xl text-slate leading-relaxed">
              Data in. Tags out. Correct price, product identity, no retyping.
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

      {/* Who It's For - Split Section */}
      <section className="bg-surface py-16 md:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl md:text-3xl font-bold text-ink text-center mb-12">
            Who it&apos;s for
          </h2>
          <div className="grid md:grid-cols-2 gap-8 lg:gap-12">
            {/* Shopify Retailers */}
            <Link 
              href="/shopify"
              className="group bg-paper rounded-xl p-8 border border-metal/50 hover:border-press/50 hover:shadow-lg transition-all"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-lg bg-press/10 flex items-center justify-center">
                  <svg className="w-5 h-5 text-press" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-ink group-hover:text-press transition-colors">
                  Shopify stores
                </h3>
              </div>
              <p className="text-slate leading-relaxed">
                Shelf tags from your Shopify prices. Change a price in Shopify. Print the tag. Done.
              </p>
              <p className="mt-4 text-press font-medium flex items-center gap-1">
                Learn more
                <svg className="w-4 h-4 group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </p>
            </Link>

            {/* Distributors */}
            <Link 
              href="/distributors"
              className="group bg-paper rounded-xl p-8 border border-metal/50 hover:border-press/50 hover:shadow-lg transition-all"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-lg bg-press/10 flex items-center justify-center">
                  <svg className="w-5 h-5 text-press" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 14v3m4-3v3m4-3v3M3 21h18M3 10h18M3 7l9-4 9 4M4 10h16v11H4V10z" />
                  </svg>
                </div>
                <h3 className="text-xl font-semibold text-ink group-hover:text-press transition-colors">
                  Distributors
                </h3>
              </div>
              <p className="text-slate leading-relaxed">
                The print press for the warehouse. Price book in, account print run out.
              </p>
              <p className="mt-4 text-press font-medium flex items-center gap-1">
                Learn more
                <svg className="w-4 h-4 group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </p>
            </Link>
          </div>
        </div>
      </section>

      {/* Live Sample Sheet */}
      <section className="bg-paper py-16 md:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="text-2xl md:text-3xl font-bold text-ink">
              Real tag preview
            </h2>
            <p className="mt-3 text-slate">
              What you see is what prints. Same templates, same renderer.
            </p>
          </div>
          <div className="flex justify-center">
            <DemoTagSheetResponsive variant="retailer" themeId="standard-split" />
          </div>
        </div>
      </section>

      {/* How It Works - 3 Steps */}
      <section className="bg-surface py-16 md:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl md:text-3xl font-bold text-ink text-center mb-12">
            How it works
          </h2>
          <div className="grid md:grid-cols-3 gap-8">
            {/* Step 1 */}
            <div className="text-center">
              <div className="w-14 h-14 rounded-full bg-press text-white text-xl font-bold flex items-center justify-center mx-auto mb-4">
                1
              </div>
              <h3 className="text-lg font-semibold text-ink mb-2">Data in</h3>
              <p className="text-slate text-sm leading-relaxed">
                Import your catalog from Shopify, your ERP, or a CSV. Brands, packages, prices.
              </p>
            </div>

            {/* Step 2 */}
            <div className="text-center">
              <div className="w-14 h-14 rounded-full bg-press text-white text-xl font-bold flex items-center justify-center mx-auto mb-4">
                2
              </div>
              <h3 className="text-lg font-semibold text-ink mb-2">Preview</h3>
              <p className="text-slate text-sm leading-relaxed">
                See your tags exactly as they&apos;ll print. Pick a template, adjust quantities, check the layout.
              </p>
            </div>

            {/* Step 3 */}
            <div className="text-center">
              <div className="w-14 h-14 rounded-full bg-press text-white text-xl font-bold flex items-center justify-center mx-auto mb-4">
                3
              </div>
              <h3 className="text-lg font-semibold text-ink mb-2">Print-ready PDF</h3>
              <p className="text-slate text-sm leading-relaxed">
                Generate a PDF ready for your printer. Correct prices, correct products, every time.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Tag Truth Section */}
      <section className="bg-ink text-paper py-16 md:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="text-2xl md:text-3xl font-bold mb-6">
              Tag truth
            </h2>
            <p className="text-lg text-paper/80 leading-relaxed mb-8">
              A wrong price on a shelf tag travels farther than you will today.
            </p>
            <div className="grid sm:grid-cols-3 gap-6 text-left">
              <div className="bg-paper/5 rounded-lg p-5">
                <div className="text-press font-semibold mb-2">Correct price</div>
                <p className="text-paper/70 text-sm">
                  The price from your system, not a copy-paste error.
                </p>
              </div>
              <div className="bg-paper/5 rounded-lg p-5">
                <div className="text-press font-semibold mb-2">Product identity</div>
                <p className="text-paper/70 text-sm">
                  Brand, package, SKU. The right product on the right shelf.
                </p>
              </div>
              <div className="bg-paper/5 rounded-lg p-5">
                <div className="text-press font-semibold mb-2">No internal IDs</div>
                <p className="text-paper/70 text-sm">
                  Your customers see product names, not database keys.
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
              ? "Sign in to start, or try the demo with sample data."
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
