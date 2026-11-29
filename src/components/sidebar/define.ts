import { PrismSidebar } from './prism-sidebar.js';
import { PrismSidebarItem } from './prism-sidebar-item.js';
import { PrismSidebarGroup } from './prism-sidebar-group.js';

// Parent first: already-parsed children upgrade after their sidebar, so the layout context reaches them.
PrismSidebar.define();
PrismSidebarGroup.define();
PrismSidebarItem.define();

export * from './prism-sidebar.js';
export * from './prism-sidebar-item.js';
export * from './prism-sidebar-group.js';
