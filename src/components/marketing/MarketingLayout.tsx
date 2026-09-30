import { MarketingNav } from "./MarketingNav";
import { MarketingFooter } from "./MarketingFooter";

interface MarketingLayoutProps {
  children: React.ReactNode;
}

export function MarketingLayout({ children }: MarketingLayoutProps) {
  return (
    <div className="min-h-screen flex flex-col bg-paper">
      <MarketingNav />
      <main className="flex-1">
        {children}
      </main>
      <MarketingFooter />
    </div>
  );
}
