import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { MarketingLayout, DemoTagSheetResponsive } from "@/components/marketing";
import { ShopifyDomainInput } from "@/components/marketing/ShopifyDomainInput";

export const metadata = {
  title: "Platen for Shopify - Shelf tags from your Shopify prices",
  description: "Change a price in Shopify. Print the tag. Done. Shelf tags for Shopify merchants with physical stores.",
};

export default async function ShopifyPage() {
  const session = await auth();
  
  if (session) {
    redirect("/dashboard");
  }

  const shopifyEnabled = process.env.SHOPIFY_APP_ENABLED === "true";

  return (
    <MarketingLayout>
      {/* Hero Section */}
      <section className="bg-paper py-16 md:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center">
            <h1 className="text-4xl md:text-5xl font-bold text-ink leading-tight">
              Shelf tags from your Shopify prices
            </h1>
            <p className="mt-6 text-lg md:text-xl text-slate leading-relaxed">
              Change a price in Shopify. Print the tag. Done.
            </p>
            
            {/* Shop domain input */}
            <div className="mt-10 flex justify-center">
              <div id="connect" className="scroll-mt-24"><ShopifyDomainInput shopifyEnabled={shopifyEnabled} /></div>
            </div>
            
            {/* Trust line */}
            <p className="mt-4 text-sm text-slate">
              Read-only. Platen never changes your products or prices.
            </p>

            {/* CSV alternative */}
            <div className="mt-8 pt-6 border-t border-metal">
              <p className="text-slate mb-3">or</p>
              <Link
                href="/signin"
                className="inline-flex items-center gap-2 text-press font-medium hover:text-press/80 transition-colors"
              >
                Start with a product CSV export (no install)
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </Link>
              <p className="mt-2 text-sm text-slate/70">
                Export from Shopify admin → Products → Export → CSV for Excel
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Live Sample Sheet */}
      <section className="bg-surface py-16 md:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="text-2xl md:text-3xl font-bold text-ink">
              Your products, ready to print
            </h2>
            <p className="mt-3 text-slate">
              Same preview you&apos;ll see in the app. Same renderer that makes your PDF.
            </p>
          </div>
          <div className="flex justify-center">
            <DemoTagSheetResponsive variant="retailer" themeId="standard-split" />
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
              <h3 className="font-semibold mb-1">Connect</h3>
              <p className="text-paper/70 text-sm">Link your Shopify store</p>
            </div>
            <div className="flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-press text-white text-lg font-bold flex items-center justify-center mb-3">
                2
              </div>
              <h3 className="font-semibold mb-1">Pick stores</h3>
              <p className="text-paper/70 text-sm">Select which locations print tags</p>
            </div>
            <div className="flex flex-col items-center">
              <div className="w-12 h-12 rounded-full bg-press text-white text-lg font-bold flex items-center justify-center mb-3">
                3
              </div>
              <h3 className="font-semibold mb-1">Print</h3>
              <p className="text-paper/70 text-sm">Generate PDF, walk to the printer</p>
            </div>
          </div>
        </div>
      </section>

      {/* Trust Section */}
      <section className="bg-paper py-16 md:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto">
            <h2 className="text-2xl md:text-3xl font-bold text-ink text-center mb-10">
              Shopify is the source of truth
            </h2>
            <div className="grid sm:grid-cols-2 gap-6">
              <div className="bg-surface rounded-lg p-6 border border-metal/50">
                <h3 className="font-semibold text-ink mb-2">Prices come from Shopify</h3>
                <p className="text-slate text-sm leading-relaxed">
                  Platen reads your product prices. Change them in Shopify, see them here, print the updated tag.
                </p>
              </div>
              <div className="bg-surface rounded-lg p-6 border border-metal/50">
                <h3 className="font-semibold text-ink mb-2">Read-only access</h3>
                <p className="text-slate text-sm leading-relaxed">
                  We request view products and view locations only. No editing, no orders, no customer data.
                </p>
              </div>
              <div className="bg-surface rounded-lg p-6 border border-metal/50">
                <h3 className="font-semibold text-ink mb-2">Print what changed</h3>
                <p className="text-slate text-sm leading-relaxed">
                  Platen tracks which prices changed since your last print run. Reprint only what needs it.
                </p>
              </div>
              <div className="bg-surface rounded-lg p-6 border border-metal/50">
                <h3 className="font-semibold text-ink mb-2">No shelf pricing here</h3>
                <p className="text-slate text-sm leading-relaxed">
                  Platen is a press, not a price manager. Your Shopify admin stays the single place you set prices.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-surface-2 py-16 md:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-2xl md:text-3xl font-bold text-ink mb-4">
            Ready to print shelf tags?
          </h2>
          <p className="text-slate mb-8">
            Connect your store or start with a CSV export.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            {shopifyEnabled ? (
              <Link href="#connect" className="btn-press text-center">
                Connect Shopify
              </Link>
            ) : (
              <Link href="/signin" className="btn-press text-center">
                Start with CSV
              </Link>
            )}
            <Link
              href="/signin"
              className="btn-outline text-center"
            >
              Sign in
            </Link>
          </div>
        </div>
      </section>
    </MarketingLayout>
  );
}
