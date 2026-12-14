import type { Route } from 'next';
import type { ReactNode } from 'react';

export type WorkspaceHeading = {
  backHref: Route<string>;
  title: string;
  sessionName: string;
  description: string;
};

export type WorkspaceLayoutProps = {
  heading?: WorkspaceHeading | undefined;
  calendarSection: ReactNode;
  selectedTimeBlocksSection: ReactNode;
  sidebarSection: ReactNode;
  mobileSidebarOpen: boolean;
  onMobileSidebarOpenChange: (open: boolean) => void;
  stickyBar: ReactNode;
};
