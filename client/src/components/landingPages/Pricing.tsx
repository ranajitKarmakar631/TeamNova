import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BillingPeriod, PricingProps } from "./types";
import { mockPricingTiers } from "./mockData";
import { cn } from "@/lib/utils";

export default function Pricing({
  tiers = mockPricingTiers,
  defaultPeriod = "annual",
  onPlanSelect,
  className,
}: PricingProps) {
  const [billingPeriod, setBillingPeriod] = useState<BillingPeriod>(defaultPeriod);
  const isAnnual = billingPeriod === "annual";

  const toggleBilling = (period: BillingPeriod) => {
    setBillingPeriod(period);
  };

  return (
    <section
      id="pricing"
      className={cn(
        "py-20 md:py-32 bg-muted/20 border-t border-border/40 scroll-mt-20",
        className
      )}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto space-y-4 mb-12">
          <Badge
            variant="outline"
            className="px-3 py-1 text-xs font-semibold uppercase tracking-wider"
          >
            Transparent Pricing
          </Badge>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-foreground">
            Predictable Plans for High-Performance Teams
          </h2>
          <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
            Start free with your squad, then scale seamlessly as your projects,
            workflows, and governance requirements expand.
          </p>

          {/* Interactive Billing Period Toggle */}
          <div className="pt-6 flex items-center justify-center">
            <div
              className="inline-flex items-center p-1 rounded-xl bg-muted border border-border shadow-inner"
              role="group"
              aria-label="Billing frequency selection"
            >
              <button
                type="button"
                onClick={() => toggleBilling("monthly")}
                className={cn(
                  "px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer",
                  !isAnnual
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
                aria-pressed={!isAnnual}
              >
                Monthly Billing
              </button>
              <button
                type="button"
                onClick={() => toggleBilling("annual")}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer",
                  isAnnual
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
                aria-pressed={isAnnual}
              >
                <span>Annual Billing</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  Save 20%
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* 3 Tier Cards Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch pt-4">
          {tiers.map((tier) => {
            const price = isAnnual ? tier.annualPrice : tier.monthlyPrice;
            const annualBilledTotal = tier.annualPrice * 12;

            return (
              <div
                key={tier.id}
                className={cn(
                  "relative flex flex-col justify-between rounded-2xl bg-card p-8 border transition-all duration-300",
                  tier.popular
                    ? "border-primary shadow-xl ring-2 ring-primary/20 lg:-translate-y-2"
                    : "border-border/70 shadow-sm hover:shadow-md hover:border-border"
                )}
              >
                {/* Popular Pill */}
                {tier.popular && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold bg-primary text-primary-foreground shadow-md">
                      <Sparkles className="size-3" />
                      {tier.badge || "Most Popular"}
                    </span>
                  </div>
                )}

                <div>
                  {/* Tier Title & Description */}
                  <div className="mb-6">
                    <h3 className="text-2xl font-bold tracking-tight text-foreground">
                      {tier.name}
                    </h3>
                    <p className="text-sm text-muted-foreground mt-2 min-h-[40px] leading-relaxed">
                      {tier.description}
                    </p>
                  </div>

                  {/* Price Block */}
                  <div className="mb-6 pb-6 border-b border-border/50">
                    <div className="flex items-baseline gap-1">
                      <span className="text-4xl sm:text-5xl font-extrabold tracking-tight text-foreground">
                        ${price}
                      </span>
                      <span className="text-sm text-muted-foreground font-medium">
                        / user / month
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1.5">
                      {price === 0
                        ? "Free forever for small teams"
                        : isAnnual
                        ? `Billed annually ($${annualBilledTotal}/year per seat)`
                        : "Billed monthly, cancel anytime"}
                    </p>
                  </div>

                  {/* Feature Checklists */}
                  <div className="space-y-3 mb-8">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Included with {tier.name}:
                    </p>
                    <ul className="space-y-2.5">
                      {tier.features.map((feature, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 text-sm text-foreground">
                          <div className="mt-0.5 size-4 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                            <Check className="size-3" />
                          </div>
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Plan CTA */}
                <div className="pt-4 border-t border-border/40">
                  <Button
                    variant={tier.ctaVariant || (tier.popular ? "default" : "outline")}
                    size="lg"
                    className="w-full font-semibold"
                    asChild
                  >
                    <Link
                      to={tier.ctaHref}
                      onClick={() => onPlanSelect?.(tier.id, billingPeriod)}
                    >
                      {tier.ctaText}
                    </Link>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
