import { lazy, Suspense, useEffect, useRef, useState } from "react";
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
  Activity,
  BookOpen,
  Compass,
  Grid2X2,
  Network,
  Layers,
  PanelLeft,
  ChevronDown,
  LayoutDashboard,
  NotebookPen,
  ListTodo,
  Target,
  GraduationCap,
  Timer,
  Focus,
} from "lucide-react";
import { CapabilitiesPage } from "../features/capabilities/CapabilitiesPage";
import { ProjectPage } from "../features/project/ProjectPage";
import { ErrorBoundary } from "../ui/ErrorBoundary";
import {
  capabilities,
  learning,
  student,
  visibleCapabilities,
  activity,
  graph,
  overview,
  notes,
  tasks,
  planning,
  timing,
  focusRoom,
  directory,
  project,
  preview,
} from "./capabilities";
import { build } from "./build";
import { DesignPreviewPage } from "../features/preview/DesignPreviewPage";
import { Button, Dropdown } from "../ui/Primitives";
import { ApplicationUpdate } from "./ApplicationUpdate";
import { useAppearance } from "./appearance";
import { ShellControls } from "./ShellControls";
import { usePersonalization } from "./personalization";
import { Onboarding } from "../features/onboarding/Onboarding";

const GraphPage = lazy(async () => ({
  default: (await import("../features/graph/GraphPage")).GraphPage,
}));
const ActivityPage = lazy(async () => ({
  default: (await import("../features/activity/ActivityPage")).ActivityPage,
}));
const OverviewPage = lazy(async () => ({
  default: (await import("../features/overview/OverviewPage")).OverviewPage,
}));
const NotesPage = lazy(async () => ({
  default: (await import("../features/local-notes/NotesPage")).NotesPage,
}));
const PlanningPage = lazy(async () => ({
  default: (await import("../features/planning/PlanningPage")).PlanningPage,
}));
const StudentPage = lazy(async () => ({
  default: (await import("../features/student/StudentPage")).StudentPage,
}));
const TasksPage = lazy(async () => ({
  default: (await import("../features/tasks/TasksPage")).TasksPage,
}));
const TaskReminderNotice = lazy(async () => ({
  default: (await import("../features/tasks/TaskReminderNotice"))
    .TaskReminderNotice,
}));

const TimingPage = lazy(async () => ({
  default: (await import("../features/timing/TimingPage")).TimingPage,
}));
const FocusRoomPage = lazy(async () => ({
  default: (await import("../features/timing/TimingPage")).FocusRoomPage,
}));
const TimingRuntime = lazy(async () => ({
  default: (await import("../features/timing/TimingRuntime")).TimingRuntime,
}));

const LearningPage = lazy(async () => ({
  default: (await import("../features/learning/LearningPage")).LearningPage,
}));
const modules = {
  [learning.id]: { Page: LearningPage, Icon: Layers },
  [student.id]: { Icon: GraduationCap },
  [graph.id]: { Page: GraphPage, Icon: Network },
  [activity.id]: { Page: ActivityPage, Icon: Activity },
  [notes.id]: { Page: NotesPage, Icon: NotebookPen },
  [timing.id]: { Page: TimingPage, Icon: Timer },
  [focusRoom.id]: { Page: FocusRoomPage, Icon: Focus },
  [planning.id]: { Page: PlanningPage, Icon: Target },
  [tasks.id]: { Page: TasksPage, Icon: ListTodo },
  [overview.id]: { Page: OverviewPage, Icon: Grid2X2 },
  [directory.id]: { Page: CapabilitiesPage, Icon: Layers },
  [preview.id]: { Page: DesignPreviewPage, Icon: LayoutDashboard },
  [project.id]: { Page: ProjectPage, Icon: BookOpen },
} as const;

function Shell() {
  const personalization = usePersonalization();
  const { values, update } = personalization;
  const { noteSize } = values;
  const appearance = useAppearance(values, update);
  const [collapsed, setCollapsed] = useState(false);
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const previous = useRef(pathname);
  const destinations = visibleCapabilities(values.studentMode);
  const current = matchPath(student.path, pathname)
    ? student
    : capabilities.find((item) => matchPath(item.path, pathname));
  const inFocusRoom = current?.id === focusRoom.id;
  useEffect(() => {
    document.title = (current?.title ?? "Page not found") + " · " + build.name;
    if (previous.current !== pathname) {
      main.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
    previous.current = pathname;
  }, [current, pathname]);
  return (
    <div
      className="layout"
      data-collapsed={collapsed}
      data-focus-room={inFocusRoom}
    >
      <ErrorBoundary>
        <Suspense fallback={null}>
          <TimingRuntime />
        </Suspense>
      </ErrorBoundary>
      {values.onboarding === "pending" && (
        <Onboarding
          initial={values}
          deviceDark={appearance.deviceDark}
          onFinish={(change) => {
            update(change);
            main.current?.focus({ preventScroll: true });
          }}
        />
      )}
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
          {destinations.map((item) => {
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
        {!inFocusRoom && (
          <ShellControls
            key={pathname}
            personalization={personalization}
            appearance={appearance}
          />
        )}
        <main id="content" ref={main} tabIndex={-1}>
          {!inFocusRoom && <ApplicationUpdate />}
          {values.onboarding !== "pending" && (
            <ErrorBoundary>
              <Suspense fallback={null}>
                <TaskReminderNotice quiet={inFocusRoom} />
              </Suspense>
            </ErrorBoundary>
          )}
          {!inFocusRoom && personalization.saveFailed && (
            <p className="preference-notice" role="status">
              Personalization could not be saved. Your choices apply for this
              visit.
            </p>
          )}
          <ErrorBoundary key={pathname}>
            <Routes>
              {capabilities.map((item) => {
                const { Page } = modules[item.id];
                return (
                  <Route
                    key={item.id}
                    path={item.path}
                    element={
                      <Suspense fallback={<p role="status">Opening page…</p>}>
                        <Page
                          studentMode={values.studentMode}
                          noteSize={noteSize}
                          appearanceLabel={appearance.label}
                          appearance={appearance}
                        />
                      </Suspense>
                    }
                  />
                );
              })}
              <Route
                path={student.path}
                element={
                  values.studentMode ? (
                    <Suspense
                      fallback={<p role="status">Opening Student Mode…</p>}
                    >
                      <StudentPage />
                    </Suspense>
                  ) : (
                    <section className="card">
                      <h1>Student Mode</h1>
                      <p>
                        Organize courses, plan revision, and calculate
                        attendance and grades in your workspace.
                      </p>
                      <Button
                        className="primary"
                        onClick={() => update({ studentMode: true })}
                      >
                        Enable Student Mode
                      </Button>
                    </section>
                  )
                }
              />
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
