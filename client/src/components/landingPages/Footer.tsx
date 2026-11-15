import { useState, FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  AudioWaveform,
  Github,
  Twitter,
  Linkedin,
  CheckCircle2,
  Send,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FooterProps } from "./types";
import { cn } from "@/lib/utils";

const FOOTER_COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "Agile Kanban", href: "#features" },
      { label: "Sprint Roadmaps", href: "#features" },
      { label: "Meeting Notes", href: "#features" },
      { label: "Role Governance", href: "#features" },
      { label: "Pricing Tiers", href: "#pricing" },
      { label: "Live Demo", href: "#preview" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Documentation", href: "#" },
      { label: "API Reference", href: "#" },
      { label: "Community Guides", href: "#" },
      { label: "Release Notes", href: "#" },
      { label: "Security Whitepaper", href: "#" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About Us", href: "#" },
      { label: "Careers (We're Hiring)", href: "#" },
      { label: "Customer Stories", href: "#testimonials" },
      { label: "Engineering Blog", href: "#" },
      { label: "Contact Support", href: "#" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy Policy", href: "#" },
      { label: "Terms of Service", href: "#" },
      { label: "Security & Compliance", href: "#" },
      { label: "Cookie Preferences", href: "#" },
      { label: "Acceptable Use", href: "#" },
    ],
  },
];

export default function Footer({ className }: FooterProps) {
  const [email, setEmail] = useState("");
  const [isSubscribed, setIsSubscribed] = useState(false);

  const handleSubscribe = (e: FormEvent) => {
    e.preventDefault();
    if (email.trim().length > 3 && email.includes("@")) {
      setIsSubscribed(true);
      setEmail("");
    }
  };

  return (
    <footer
      className={cn(
        "border-t border-border/70 bg-card/60 backdrop-blur-sm text-foreground",
        className
      )}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-10 lg:gap-8 pb-12 border-b border-border/50">
          {/* Brand & Newsletter Column (spans 2 columns on lg) */}
          <div className="lg:col-span-2 space-y-5">
            <Link to="/" className="flex items-center gap-2.5 font-bold text-lg tracking-tight">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
                <AudioWaveform className="size-4" />
              </div>
              <span className="text-xl font-bold tracking-tight">TaskNova</span>
            </Link>

            <p className="text-sm text-muted-foreground leading-relaxed max-w-sm">
              The high-velocity SaaS workspace engineered for agile engineering
              and product squads. Track sprints, minutes, and tasks with zero
              overhead.
            </p>

            {/* Newsletter Subscription */}
            <div className="pt-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2.5">
                Subscribe to Product Updates
              </p>
              {isSubscribed ? (
                <div className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400 font-medium p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                  <CheckCircle2 className="size-4 shrink-0" />
                  <span>Thank you for subscribing to TaskNova updates!</span>
                </div>
              ) : (
                <form onSubmit={handleSubscribe} className="flex gap-2 max-w-sm">
                  <Input
                    type="email"
                    required
                    placeholder="name@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="h-9 text-xs"
                    aria-label="Email address for product newsletter"
                  />
                  <Button type="submit" size="sm" className="h-9 px-3 gap-1 shrink-0">
                    <Send className="size-3.5" />
                    <span>Join</span>
                  </Button>
                </form>
              )}
            </div>

            {/* Social Icons */}
            <div className="flex items-center gap-3 pt-2 text-muted-foreground">
              <a
                href="https://github.com"
                target="_blank"
                rel="noreferrer"
                className="size-8 rounded-lg bg-muted/60 hover:bg-primary hover:text-primary-foreground flex items-center justify-center transition-colors"
                aria-label="GitHub"
              >
                <Github className="size-4" />
              </a>
              <a
                href="https://twitter.com"
                target="_blank"
                rel="noreferrer"
                className="size-8 rounded-lg bg-muted/60 hover:bg-primary hover:text-primary-foreground flex items-center justify-center transition-colors"
                aria-label="Twitter"
              >
                <Twitter className="size-4" />
              </a>
              <a
                href="https://linkedin.com"
                target="_blank"
                rel="noreferrer"
                className="size-8 rounded-lg bg-muted/60 hover:bg-primary hover:text-primary-foreground flex items-center justify-center transition-colors"
                aria-label="LinkedIn"
              >
                <Linkedin className="size-4" />
              </a>
            </div>
          </div>

          {/* Navigation Link Columns */}
          {FOOTER_COLUMNS.map((column, idx) => (
            <div key={idx} className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                {column.title}
              </h4>
              <ul className="space-y-2">
                {column.links.map((link, linkIdx) => (
                  <li key={linkIdx}>
                    <a
                      href={link.href}
                      className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom Bar: Copyright & Operational Status */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <div>
            &copy; {new Date().getFullYear()} TaskNova Inc. All rights reserved. Built for high-velocity teams.
          </div>
          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-muted/50 border border-border/60">
            <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-medium text-foreground">
              All Systems Operational
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
