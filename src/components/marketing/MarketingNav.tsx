import Link from "next/link";

export function MarketingNav() {
  return (
    <header className="bg-ink text-paper">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link 
            href="/" 
            className="text-xl font-semibold tracking-tight hover:text-white transition-colors"
            aria-label="Platen home"
          >
            Platen
          </Link>
          
          <nav className="flex items-center gap-6" aria-label="Main navigation">
            <Link 
              href="/shopify" 
              className="text-sm font-medium text-paper/80 hover:text-white transition-colors"
            >
              For Shopify
            </Link>
            <Link 
              href="/distributors" 
              className="text-sm font-medium text-paper/80 hover:text-white transition-colors"
            >
              For Distributors
            </Link>
            <Link 
              href="/signin" 
              className="text-sm font-medium bg-press text-white px-4 py-2 rounded-lg hover:bg-press/90 transition-colors focus:outline-none focus:ring-2 focus:ring-press focus:ring-offset-2 focus:ring-offset-ink"
            >
              Sign in
            </Link>
          </nav>
        </div>
      </div>
    </header>
  );
}
