/**
 * The admin console's tabs (phase1032: shared by `/admin` and `/review`,
 * which has its own gate so a reviewer can reach it and nothing else). The
 * tab history is in `app/admin/layout.tsx`.
 */
import {
  BarChart3,
  Building2,
  ClipboardCheck,
  Landmark,
  LayoutDashboard,
  ListVideo,
  MessageSquare,
  Monitor,
  Music,
  Users,
} from 'lucide-react';
import type { AdminNavTab } from './AdminNav';

export const ADMIN_TABS: AdminNavTab[] = [
  // The four used every day come first (owner 2026-12-24: 「四个常用放到最左侧」).
  {
    id: 'dashboard',
    label: 'Dashboard',
    href: '/admin/dashboard',
    icon: <LayoutDashboard size={15} />,
  },
  // phase1032: the storyboards several people review before a film renders.
  { id: 'review', label: 'Review', href: '/review', icon: <ClipboardCheck size={15} /> },
  // phase1264: buyers and agents, one by one and together; "Buyer pages" until then.
  { id: 'people', label: 'Buyers & agents', href: '/admin/people', icon: <Users size={15} /> },
  { id: 'fmls', label: 'FMLS', href: '/admin/fmls', icon: <BarChart3 size={15} /> },
  {
    id: 'community',
    label: 'Community',
    href: '/admin/pipeline/community-nearby',
    icon: <Building2 size={15} />,
    match: ['/admin/pipeline/poi-library'],
  },
  {
    id: 'city',
    label: 'City',
    href: '/admin/pipeline/city-tours',
    icon: <Landmark size={15} />,
  },
  {
    id: 'jobs',
    label: 'Jobs',
    href: '/admin/pipeline/bucket-jobs',
    icon: <ListVideo size={15} />,
  },
  { id: 'music', label: 'Music', href: '/admin/pipeline/bgm', icon: <Music size={15} /> },
  {
    id: 'mac-mini',
    label: 'Mac mini',
    href: '/admin/pipeline/worker-health',
    icon: <Monitor size={15} />,
  },
  {
    id: 'feedback',
    label: 'Feedback',
    href: '/admin/feedback',
    icon: <MessageSquare size={15} />,
  },
];

/** What a reviewer who is not an admin sees: Review alone. */
export const REVIEWER_TABS = ADMIN_TABS.filter((t) => t.id === 'review');
