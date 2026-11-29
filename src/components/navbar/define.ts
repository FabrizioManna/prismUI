import { PrismNavbar } from './prism-navbar.js';
import { PrismNavItem } from './prism-nav-item.js';
import { PrismNavGroup } from './prism-nav-group.js';

// Parent first: already-parsed children upgrade after their navbar, so the layout context reaches them.
PrismNavbar.define();
PrismNavGroup.define();
PrismNavItem.define();

export * from './prism-navbar.js';
export * from './prism-nav-item.js';
export * from './prism-nav-group.js';
