import Link from "next/link";

export function MarketingFooter() {
  return (
    <footer className="bg-ink text-paper/70 py-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <h3 className="text-paper font-semibold text-lg mb-4">Platen</h3>
            <p className="text-sm leading-relaxed">
              Print-ready shelf tags from your catalog.
              <br />
              Correct price. Product identity. Done.
            </p>
            <p className="text-xs mt-4 text-paper/50">
              Platen Labs
            </p>
          </div>
          
          <div>
            <h4 className="text-paper font-medium mb-4">Product</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/shopify" className="hover:text-white transition-colors">
                  For Shopify stores
                </Link>
              </li>
              <li>
                <Link href="/distributors" className="hover:text-white transition-colors">
                  For distributors
                </Link>
              </li>
              <li>
                <Link href="/signin" className="hover:text-white transition-colors">
                  Sign in
                </Link>
              </li>
            </ul>
          </div>
          
        </div>
        
        <div className="border-t border-paper/10 mt-8 pt-8 text-xs text-paper/50">
          <p>&copy; {new Date().getFullYear()} Platen Labs. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
