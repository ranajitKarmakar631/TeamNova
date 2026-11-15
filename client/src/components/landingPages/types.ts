import React from "react";

export type BillingPeriod = "monthly" | "annual";

export interface FeatureItem {
  id: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  tags: string[];
}

export interface PricingTier {
  id: string;
  name: string;
  description: string;
  monthlyPrice: number;
  annualPrice: number;
  popular?: boolean;
  badge?: string;
  ctaText: string;
  ctaHref: string;
  ctaVariant?: "default" | "outline";
  features: string[];
}

export interface TestimonialItem {
  id: string;
  quote: string;
  authorName: string;
  authorRole: string;
  authorCompany: string;
  rating: number;
  avatarUrl?: string;
  initials: string;
}

export interface MetricStat {
  value: string;
  label: string;
  sublabel?: string;
}

export interface FAQItem {
  id: string;
  question: string;
  answer: string;
}

export interface MockKanbanTask {
  id: string;
  title: string;
  priority: "LOW" | "MEDIUM" | "HIGH";
  tag: string;
  assignee: {
    name: string;
    initials: string;
  };
  columnId: "backlog" | "in_progress" | "in_review" | "done";
}

export interface MockKanbanColumn {
  id: "backlog" | "in_progress" | "in_review" | "done";
  title: string;
  accentColor: string;
}

export interface NavbarProps {
  signInPath?: string;
  signUpPath?: string;
  className?: string;
}

export interface HeroProps {
  onGetStartedClick?: () => void;
  onExploreClick?: () => void;
  className?: string;
}

export interface FeaturesProps {
  features?: FeatureItem[];
  className?: string;
}

export interface PricingProps {
  tiers?: PricingTier[];
  defaultPeriod?: BillingPeriod;
  onPlanSelect?: (tierId: string, period: BillingPeriod) => void;
  className?: string;
}

export interface TestimonialsProps {
  testimonials?: TestimonialItem[];
  stats?: MetricStat[];
  className?: string;
}

export interface FAQProps {
  items?: FAQItem[];
  allowMultiple?: boolean;
  className?: string;
}

export interface FooterProps {
  className?: string;
}

export interface LandingPageProps {
  className?: string;
}
