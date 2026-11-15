import { Badge } from "@/components/ui/badge";
import { FeaturesProps } from "./types";
import { mockFeatures } from "./mockData";
import { cn } from "@/lib/utils";

export default function Features({
  features = mockFeatures,
  className,
}: FeaturesProps) {
  return (
    <section
      id="features"
      className={cn(
        "py-20 md:py-32 bg-background border-t border-border/40 scroll-mt-20",
        className
      )}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto space-y-4 mb-16">
          <Badge variant="outline" className="px-3 py-1 text-xs font-semibold uppercase tracking-wider">
            Capabilities
          </Badge>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-foreground">
            Everything Modern Teams Need to Deliver 10x Faster
          </h2>
          <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
            TaskNova replaces fragmented project tools with an integrated
            workspace built around sprint velocity, meeting takeaways, and
            structured role governance.
          </p>
        </div>

        {/* 6-Card Feature Highlights Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.id}
                className="group relative rounded-2xl border border-border/70 bg-card p-7 shadow-xs transition-all duration-300 hover:shadow-xl hover:border-primary/50 hover:-translate-y-1 flex flex-col justify-between"
              >
                <div>
                  {/* Icon Container */}
                  <div className="size-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-5 transition-transform duration-300 group-hover:scale-110 group-hover:bg-primary group-hover:text-primary-foreground">
                    <Icon className="size-6" />
                  </div>

                  {/* Title & Description */}
                  <h3 className="text-xl font-bold tracking-tight text-foreground mb-2 group-hover:text-primary transition-colors">
                    {feature.title}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed mb-6">
                    {feature.description}
                  </p>
                </div>

                {/* Capability Tags */}
                <div className="flex flex-wrap gap-1.5 pt-4 border-t border-border/40">
                  {feature.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-muted text-muted-foreground group-hover:bg-primary/5 group-hover:text-foreground transition-colors"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
