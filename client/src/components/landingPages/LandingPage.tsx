import Navbar from "./Navbar";
import Hero from "./Hero";
import Features from "./Features";
import Pricing from "./Pricing";
import Testimonials from "./Testimonials";
import FAQ from "./FAQ";
import Footer from "./Footer";
import { LandingPageProps } from "./types";
import { cn } from "@/lib/utils";

export default function LandingPage({ className }: LandingPageProps) {
  return (
    <div
      className={cn(
        "min-h-screen bg-background text-foreground flex flex-col w-full selection:bg-primary selection:text-primary-foreground",
        className
      )}
    >
      <Navbar />
      <main className="flex-1">
        <Hero />
        <Features />
        <Pricing />
        <Testimonials />
        <FAQ />
      </main>
      <Footer />
    </div>
  );
}
