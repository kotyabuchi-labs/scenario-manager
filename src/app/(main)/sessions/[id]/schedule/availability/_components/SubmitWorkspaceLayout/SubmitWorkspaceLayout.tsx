import { WorkspaceLayoutFrame } from '../WorkspaceLayoutFrame';
import * as styles from './styles';

import type { WorkspaceLayoutProps } from '../workspaceLayoutProps';

export const SubmitWorkspaceLayout = ({
  heading,
  calendarSection,
  selectedTimeBlocksSection,
  sidebarSection,
  mobileSidebarOpen,
  onMobileSidebarOpenChange,
  stickyBar,
}: WorkspaceLayoutProps) => (
  <WorkspaceLayoutFrame
    heading={heading}
    sidebarTitle="他の人のスケジュール"
    hideMobileTitle
    mobileSidebarOpen={mobileSidebarOpen}
    onMobileSidebarOpenChange={onMobileSidebarOpenChange}
    main={
      <>
        <div className={styles.workspacePanels}>
          {calendarSection}
          {selectedTimeBlocksSection}
        </div>
        {stickyBar}
      </>
    }
    sidebar={sidebarSection}
  />
);
