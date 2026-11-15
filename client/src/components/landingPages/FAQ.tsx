import { useState } from "react";
import { ChevronDown, HelpCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { FAQProps } from "./types";
import { mockFAQs } from "./mockData";
import { cn } from "@/lib/utils";

export default function FAQ({
  items = mockFAQs,
  allowMultiple = false,
  className,
}: FAQProps) {
  // Support both single-open and multi-open modes
  const [openIds, setOpenIds] = useState<string[]>(
    items.length > 0 ? [items[0].id] : []
  );

  const toggleItem = (id: string) => {
    setOpenIds((prev) => {
      const isOpen = prev.includes(id);
      if (allowMultiple) {
        return isOpen ? prev.filter((item) => item !== id) : [...prev, id];
      }
      return isOpen ? [] : [id];
    });
  };

  return (
    <section
      id="faq"
      className={cn(
        "py-20 md:py-32 bg-muted/20 border-t border-border/40 scroll-mt-20",
        className
      )}
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto space-y-4 mb-16">
          <Badge
            variant="outline"
            className="px-3 py-1 text-xs font-semibold uppercase tracking-wider"
          >
            FAQ
          </Badge>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-foreground">
            Frequently Asked Questions
          </h2>
          <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
            Everything you need to know about TaskNova, workspace governance,
            sprint tools, and subscription billing.
          </p>
        </div>

        {/* Accordion List */}
        <div className="space-y-4">
          {items.map((item) => {
            const isOpen = openIds.includes(item.id);
            const questionId = `faq-question-${item.id}`;
            const answerId = `faq-answer-${item.id}`;

            return (
              <div
                key={item.id}
                className={cn(
                  "rounded-2xl border transition-all duration-200 bg-card overflow-hidden",
                  isOpen
                    ? "border-primary/50 shadow-md ring-1 ring-primary/10"
                    : "border-border/70 hover:border-border"
                )}
              >
                {/* Accordion Trigger Header */}
                <h3>
                  <button
                    type="button"
                    id={questionId}
                    aria-expanded={isOpen}
                    aria-controls={answerId}
                    onClick={() => toggleItem(item.id)}
                    className="w-full flex items-center justify-between gap-4 p-5 sm:p-6 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <div className="flex items-center gap-3">
                      <HelpCircle className="size-5 text-primary shrink-0 opacity-80" />
                      <span className="text-base sm:text-lg font-semibold text-foreground">
                        {item.question}
                      </span>
                    </div>
                    <div
                      className={cn(
                        "size-7 rounded-full bg-muted flex items-center justify-center shrink-0 transition-transform duration-300",
                        isOpen && "rotate-180 bg-primary/10 text-primary"
                      )}
                    >
                      <ChevronDown className="size-4" />
                    </div>
                  </button>
                </h3>

                {/* Accordion Content Panel (Smooth Grid Animation) */}
                <div
                  id={answerId}
                  role="region"
                  aria-labelledby={questionId}
                  className={cn(
                    "grid transition-all duration-300 ease-in-out",
                    isOpen
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0 pointer-events-none"
                  )}
                >
                  <div className="overflow-hidden">
                    <div className="px-5 sm:px-6 pb-6 pt-0 text-sm sm:text-base text-muted-foreground leading-relaxed pl-12 sm:pl-14">
                      {item.answer}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
