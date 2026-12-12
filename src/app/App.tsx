import { useEffect, useRef, useState } from "react";
import {
  BrowserRouter,
  matchPath,
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
} from "react-router";
import {
  BookOpen,
  Compass,
  Grid2X2,
  Layers,
  PanelLeft,
  ChevronDown,
  LayoutDashboard,
} from "lucide-react";
import { OverviewPage } from "../features/overview/OverviewPage";
import { CapabilitiesPage } from "../features/capabilities/CapabilitiesPage";
import { ProjectPage } from "../features/project/ProjectPage";
import { ErrorBoundary } from "../ui/ErrorBoundary";
import {
  capabilities,
  overview,
  directory,
  project,
  preview,
} from "./capabilities";
import { build } from "./build";
import { DesignPreviewPage } from "../features/preview/DesignPreviewPage";
import { Button, Dropdown } from "../ui/Primitives";
import { useAppearance } from "./appearance";
import { ShellControls } from "./ShellControls";

const noteSizeKey = "anice.note-text-size";

function readNoteSize() {
  try {
    const size = Number(localStorage.getItem(noteSizeKey));
    if (Number.isInteger(size) && size >= 15 && size <= 24) return size;
  } catch {
    // Some browsing contexts block local storage.
  }
  return 17;
}

const modules = {
  [overview.id]: { Page: OverviewPage, Icon: Grid2X2 },
  [directory.id]: { Page: CapabilitiesPage, Icon: Layers },
  [preview.id]: { Page: DesignPreviewPage, Icon: LayoutDashboard },
  [project.id]: { Page: ProjectPage, Icon: BookOpen },
} as const;

function Shell() {
  const appearance = useAppearance();
  const [collapsed, setCollapsed] = useState(false);
  const [noteSize, setNoteSize] = useState(readNoteSize);
  function updateNoteSize(size: number) {
    setNoteSize(size);
    try {
      localStorage.setItem(noteSizeKey, String(size));
    } catch {
      // The preference remains active for this visit.
    }
  }
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const previous = useRef(pathname);
  const current = capabilities.find((item) => matchPath(item.path, pathname));
  useEffect(() => {
    document.title = (current?.title ?? "Page not found") + " · " + build.name;
    if (previous.current !== pathname) {
      main.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    previous.current = pathname;
  }, [current, pathname]);
  return (
    <div className="layout" data-collapsed={collapsed}>
      <a href="#content" className="skip">
        Skip to content
      </a>
      <aside className="sidebar">
        <div className="sidebar-heading">
          <Link to="/" className="brand" aria-label={build.name + " overview"}>
            <span className="brand-mark" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
            <span className="brand-name">
              {build.name}
              <span className="brand-period">.</span>
            </span>
          </Link>
          <Button
            className="icon-button sidebar-toggle"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            aria-controls="workspace-nav"
            onClick={() => setCollapsed(!collapsed)}
          >
            <PanelLeft size={18} aria-hidden="true" />
          </Button>
        </div>
        <Dropdown
          resetKey={pathname}
          accessibleLabel={
            current?.id === preview.id
              ? "Switch workspace view, Design Preview"
              : "Switch workspace view, Personal workspace"
          }
          label={
            <>
              <span className="workspace-initial" aria-hidden="true">
                {current?.id === preview.id ? "D" : "P"}
              </span>
              <span className="workspace-name">
                {current?.id === preview.id
                  ? "Design Preview"
                  : "Personal workspace"}
              </span>
              <ChevronDown size={16} aria-hidden="true" />
            </>
          }
        >
          <Link to="/">Personal workspace</Link>
          <Link to={preview.path}>Design Preview</Link>
        </Dropdown>
        <nav id="workspace-nav" aria-label="Workspace">
          <div className="nav-label">Workspace</div>
          {capabilities.map((item) => {
            const { Icon } = modules[item.id];
            return (
              <NavLink
                to={item.path}
                end
                key={item.id}
                aria-label={item.navLabel}
                title={item.navLabel}
              >
                <Icon size={19} aria-hidden="true" />
                <span>{item.navLabel}</span>
              </NavLink>
            );
          })}
        </nav>
        <div className="sidebar-foot">{appearance.label}</div>
      </aside>
      <div className="workspace">
        <ShellControls
          key={pathname}
          noteSize={noteSize}
          setNoteSize={updateNoteSize}
          appearance={appearance}
        />
        <main id="content" ref={main} tabIndex={-1}>
          <ErrorBoundary key={pathname}>
            <Routes>
              {capabilities.map((item) => {
                const { Page } = modules[item.id];
                return (
                  <Route
                    key={item.id}
                    path={item.path}
                    element={
                      <Page
                        noteSize={noteSize}
                        appearanceLabel={appearance.label}
                        appearance={appearance}
                      />
                    }
                  />
                );
              })}
              <Route
                path="*"
                element={
                  <section className="error-panel">
                    <Compass size={30} />
                    <h1>Page not found</h1>
                    <p>This address doesn’t match a page in this workspace.</p>
                    <Link className="action" to="/">
                      Return to overview
                    </Link>
                  </section>
                }
              />
            </Routes>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </ErrorBoundary>
  );
}
