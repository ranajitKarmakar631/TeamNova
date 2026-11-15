import { Star, Quote } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TestimonialsProps } from "./types";
import {
  mockTestimonials,
  mockMetricStats,
  mockEnterpriseLogos,
} from "./mockData";
import { cn } from "@/lib/utils";

export default function Testimonials({
  testimonials = mockTestimonials,
  stats = mockMetricStats,
  className,
}: TestimonialsProps) {
  return (
    <section
      id="testimonials"
      className={cn(
        "py-20 md:py-32 bg-background border-t border-border/40 scroll-mt-20",
        className
      )}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Metric Statistics Bar */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 p-8 rounded-2xl bg-muted/40 border border-border/70 mb-20">
          {stats.map((stat, idx) => (
            <div key={idx} className="text-center space-y-1">
              <div className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">
                {stat.value}
              </div>
              <div className="text-sm font-semibold text-foreground">
                {stat.label}
              </div>
              {stat.sublabel && (
                <div className="text-xs text-muted-foreground">
                  {stat.sublabel}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto space-y-4 mb-16">
          <Badge
            variant="outline"
            className="px-3 py-1 text-xs font-semibold uppercase tracking-wider"
          >
            Social Proof
          </Badge>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-foreground">
            Trusted by High-Velocity Teams Worldwide
          </h2>
          <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
            Discover why engineering leaders, product managers, and agile squads
            rely on TaskNova for clear accountability and zero-overhead execution.
          </p>
        </div>

        {/* Testimonials Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-20">
          {testimonials.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-border/70 bg-card p-8 shadow-xs hover:shadow-lg transition-all duration-300 relative group"
            >
              <div>
                {/* Star Ratings */}
                <div className="flex items-center gap-1 mb-5">
                  {[...Array(item.rating)].map((_, i) => (
                    <Star
                      key={i}
                      className="size-4 fill-amber-400 text-amber-400"
                    />
                  ))}
                </div>

                {/* Quote Content */}
                <p className="text-sm sm:text-base text-foreground leading-relaxed italic mb-6">
                  &ldquo;{item.quote}&rdquo;
                </p>
              </div>

              {/* Author Info */}
              <div className="pt-6 border-t border-border/40 flex items-center gap-3">
                <div className="size-10 rounded-full bg-primary/10 text-primary font-bold text-sm flex items-center justify-center border border-primary/20 shrink-0">
                  {item.initials}
                </div>
                <div>
                  <div className="text-sm font-bold text-foreground">
                    {item.authorName}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {item.authorRole} • {item.authorCompany}
                  </div>
                </div>
              </div>

              {/* Subtle Quote Icon Watermark */}
              <Quote className="absolute top-6 right-6 size-8 text-muted/30 group-hover:text-primary/10 transition-colors pointer-events-none" />
            </div>
          ))}
        </div>

        {/* Enterprise Logo Cloud */}
        <div className="pt-8 border-t border-border/40 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-6">
            Powering ambitious teams across industry leaders
          </p>
          <div className="flex flex-wrap items-center justify-center gap-8 sm:gap-14 opacity-70 grayscale hover:grayscale-0 transition-all duration-300">
            {mockEnterpriseLogos.map((logo, idx) => (
              <span
                key={idx}
                className="text-sm sm:text-base font-bold tracking-tight text-foreground hover:text-primary transition-colors cursor-default"
              >
                {logo.symbol}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
