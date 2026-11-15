import {
  Columns3,
  CalendarRange,
  ShieldCheck,
  Video,
  BarChart3,
  Zap,
} from "lucide-react";
import {
  FeatureItem,
  PricingTier,
  TestimonialItem,
  MetricStat,
  FAQItem,
  MockKanbanColumn,
  MockKanbanTask,
} from "./types";

export const mockFeatures: FeatureItem[] = [
  {
    id: "agile-kanban",
    title: "Agile Kanban & Sprint Boards",
    description:
      "Visualize work in flight with customizable status workflows, task dependencies, priority tags, and real-time collaboration lanes.",
    icon: Columns3,
    tags: ["Custom Workflows", "Priority Flags", "Subtask Checklists"],
  },
  {
    id: "sprint-planning",
    title: "Sprint Planning & Roadmaps",
    description:
      "Organize multi-week sprint cycles with burndown trajectories, team velocity insights, and milestone dependency tracking.",
    icon: CalendarRange,
    tags: ["Sprint Velocity", "Milestones", "Release Roadmaps"],
  },
  {
    id: "role-governance",
    title: "Multi-Tier Role Governance",
    description:
      "Fine-grained RBAC permissions for Owners, Admins, Managers, and Employees with contextual Head, Lead, and Member team hierarchy.",
    icon: ShieldCheck,
    tags: ["Granular RBAC", "Team Associations", "Audit Logs"],
  },
  {
    id: "meeting-intelligence",
    title: "Meeting Agendas & Action Items",
    description:
      "Connect team discussions directly to sprint delivery. Create structured agendas, live notes, and 1-click action item task conversion.",
    icon: Video,
    tags: ["Agenda Sync", "Live Minutes", "Action Item Conversion"],
  },
  {
    id: "analytics-dashboards",
    title: "Executive Analytics & Dashboards",
    description:
      "Actionable velocity charts, workload balance heatmaps, and sprint completion metrics that give stakeholders instant transparency.",
    icon: BarChart3,
    tags: ["Velocity Reports", "Workload Heatmaps", "Cycle Time"],
  },
  {
    id: "automated-workflows",
    title: "Automated Workflows & Triggers",
    description:
      "Eliminate manual chore work with smart automation rules for task reassignments, status transitions, and real-time alerts.",
    icon: Zap,
    tags: ["Status Triggers", "Auto-Assignment", "Instant Alerts"],
  },
];

export const mockPricingTiers: PricingTier[] = [
  {
    id: "starter",
    name: "Starter",
    description:
      "Essential project tracking and agile Kanban for small squads and early-stage builders.",
    monthlyPrice: 0,
    annualPrice: 0,
    popular: false,
    ctaText: "Get Started Free",
    ctaHref: "/sign-up",
    ctaVariant: "outline",
    features: [
      "Up to 5 team members",
      "2 active workspaces",
      "Agile Kanban board with custom columns",
      "Basic meeting agendas and minutes",
      "Task subtasks and priority tags",
      "Community support & docs",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    description:
      "Full-throttle platform power for fast-moving engineering, product, and design organizations.",
    monthlyPrice: 15,
    annualPrice: 12,
    popular: true,
    badge: "Most Popular",
    ctaText: "Start 14-Day Free Trial",
    ctaHref: "/sign-up?plan=pro",
    ctaVariant: "default",
    features: [
      "Unlimited team members",
      "Unlimited active workspaces",
      "Granular multi-tier RBAC role governance",
      "Automated meeting-to-task action items",
      "Sprint roadmaps & burndown analytics",
      "Team chat and real-time collaboration",
      "Priority email & Slack support",
    ],
  },
  {
    id: "enterprise",
    name: "Enterprise",
    description:
      "Maximum compliance, governance, and personalized scale for enterprise organizations.",
    monthlyPrice: 39,
    annualPrice: 29,
    popular: false,
    ctaText: "Contact Enterprise Sales",
    ctaHref: "/sign-up?plan=enterprise",
    ctaVariant: "outline",
    features: [
      "Everything in Pro tier included",
      "SAML 2.0 & Okta / Google SSO integration",
      "Comprehensive compliance audit logs",
      "Custom roles and permissions engine",
      "Dedicated Customer Success Manager",
      "99.99% uptime SLA guarantee",
      "Custom contract & billing terms",
    ],
  },
];

export const mockMetricStats: MetricStat[] = [
  {
    value: "10,000+",
    label: "Active Agile Teams",
    sublabel: "Across 65+ countries worldwide",
  },
  {
    value: "2.5M+",
    label: "Completed Tasks",
    sublabel: "Shipped with zero downtime",
  },
  {
    value: "45%",
    label: "Cycle Time Reduction",
    sublabel: "From backlog kickoff to production",
  },
  {
    value: "99.98%",
    label: "Platform Uptime",
    sublabel: "Enterprise reliability guaranteed",
  },
];

export const mockTestimonials: TestimonialItem[] = [
  {
    id: "sarah-jenkins",
    quote:
      "TaskNova completely transformed how our 45-person engineering department operates. Connecting meeting minutes directly to Kanban action items saved us 6+ hours of administrative overhead every single week.",
    authorName: "Sarah Jenkins",
    authorRole: "VP of Engineering",
    authorCompany: "CloudScale Systems",
    rating: 5,
    initials: "SJ",
  },
  {
    id: "david-park",
    quote:
      "The granular RBAC permissions and clean Kanban clarity gave our executive stakeholders immediate visibility without interrupting engineers in deep work. It is hands-down the cleanest PM tool we have used.",
    authorName: "David Park",
    authorRole: "Head of Product",
    authorCompany: "NovaPay Financial",
    rating: 5,
    initials: "DP",
  },
  {
    id: "elena-rodriguez",
    quote:
      "Migrating our sprints from Jira to TaskNova took less than an afternoon. The interface is lightning fast, keyboard accessible, and free of the sluggish bloat that slows modern engineering teams down.",
    authorName: "Elena Rodriguez",
    authorRole: "Principal Architect",
    authorCompany: "Vertex Labs",
    rating: 5,
    initials: "ER",
  },
];

export const mockEnterpriseLogos = [
  { name: "CloudScale", symbol: "⚡ CloudScale" },
  { name: "NovaPay", symbol: "✦ NovaPay" },
  { name: "Vertex Labs", symbol: "▲ Vertex Labs" },
  { name: "NexaOps", symbol: "◆ NexaOps" },
  { name: "HyperPulse", symbol: "❖ HyperPulse" },
];

export const mockFAQs: FAQItem[] = [
  {
    id: "faq-free-plan",
    question: "Can my team start using TaskNova for free?",
    answer:
      "Yes! TaskNova offers a full-featured Starter plan for teams up to 5 members with unlimited tasks, 2 active workspaces, and agile Kanban boards. No credit card or commitment is required to get started.",
  },
  {
    id: "faq-rbac",
    question: "How does TaskNova handle team roles and permissions?",
    answer:
      "TaskNova features a two-dimensional governance model: Workspace roles (Owner, Admin, Manager, and Employee) control organizational permissions, while Team Association roles (Head, Lead, and Member) govern team-specific scope and assignment boundaries.",
  },
  {
    id: "faq-billing-switch",
    question: "Can we switch between monthly and annual billing anytime?",
    answer:
      "Absolutely. You can toggle between monthly and annual plans at any point directly inside your Workspace Settings. Switching to annual billing instantly applies a 20% savings discount, with prorated credit for remaining monthly balance.",
  },
  {
    id: "faq-meetings",
    question: "How does meeting management integrate with agile sprints?",
    answer:
      "TaskNova provides built-in meeting collaboration: you can build agendas, capture live minutes with your squad, and convert any discussion takeaway into a prioritized task with assignees and due dates in a single click.",
  },
  {
    id: "faq-security",
    question: "What security standards and encryption does TaskNova provide?",
    answer:
      "All data in transit is encrypted using TLS 1.3, and data at rest is secured with AES-256 encryption. Enterprise plans support SAML 2.0 Single Sign-On (Okta, Google, Azure AD) along with immutable compliance audit logging.",
  },
  {
    id: "faq-migration",
    question: "Can we import existing projects from Jira, Asana, or Trello?",
    answer:
      "Yes. TaskNova provides structured CSV and JSON import tools that allow you to import tasks, columns, tags, priorities, and descriptions seamlessly without losing task history or momentum.",
  },
];

export const mockKanbanColumns: MockKanbanColumn[] = [
  { id: "backlog", title: "Backlog", accentColor: "border-gray-300 dark:border-gray-700" },
  { id: "in_progress", title: "In Progress", accentColor: "border-yellow-400 dark:border-yellow-600" },
  { id: "in_review", title: "In Review", accentColor: "border-purple-400 dark:border-purple-600" },
  { id: "done", title: "Done", accentColor: "border-green-400 dark:border-green-600" },
];

export const mockKanbanTasks: MockKanbanTask[] = [
  {
    id: "task-1",
    title: "OAuth 2.0 PKCE Authorization Flow",
    priority: "HIGH",
    tag: "Security",
    assignee: { name: "Alex Chen", initials: "AC" },
    columnId: "backlog",
  },
  {
    id: "task-2",
    title: "Audit Dark Mode Theme Tokens",
    priority: "LOW",
    tag: "Design System",
    assignee: { name: "Maya Lin", initials: "ML" },
    columnId: "backlog",
  },
  {
    id: "task-3",
    title: "Real-Time WebSocket Sync Engine",
    priority: "HIGH",
    tag: "Core Infrastructure",
    assignee: { name: "Jordan Cole", initials: "JC" },
    columnId: "in_progress",
  },
  {
    id: "task-4",
    title: "Automated Sprint Burndown Metrics",
    priority: "MEDIUM",
    tag: "Analytics",
    assignee: { name: "Elena Rostova", initials: "ER" },
    columnId: "in_progress",
  },
  {
    id: "task-5",
    title: "Stripe Webhook Idempotency Verification",
    priority: "HIGH",
    tag: "Payments",
    assignee: { name: "Devon Vance", initials: "DV" },
    columnId: "in_review",
  },
  {
    id: "task-6",
    title: "RBAC Role Hierarchy Matrix",
    priority: "MEDIUM",
    tag: "Governance",
    assignee: { name: "Sarah Jenkins", initials: "SJ" },
    columnId: "done",
  },
  {
    id: "task-7",
    title: "SAML 2.0 SSO Identity Integration",
    priority: "LOW",
    tag: "Enterprise",
    assignee: { name: "Tariq Malik", initials: "TM" },
    columnId: "done",
  },
];
