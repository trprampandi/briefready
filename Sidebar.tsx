import {
  FileCheck2,
  FolderKanban,
  History,
  Layers,
  LayoutDashboard,
  LogOut,
  Plus,
  X,
} from 'lucide-react';
import type { Project, User } from '../types.ts';

export type ActiveRoute =
  | { view: 'dashboard' }
  | { view: 'projects' }
  | { view: 'new-analysis' }
  | { view: 'history' }
  | { view: 'project'; projectId: string; analysisId?: string };

interface SidebarProps {
  user: User;
  projects: Project[];
  activeRoute: ActiveRoute;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (route: ActiveRoute) => void;
  onNewProject: () => void;
  onLogout: () => void;
}

export function Sidebar({
  user,
  projects,
  activeRoute,
  mobileOpen,
  onCloseMobile,
  onNavigate,
  onNewProject,
  onLogout,
}: SidebarProps) {
  const initials = user.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'BR';

  const navItems: Array<{
    id: ActiveRoute['view'];
    label: string;
    icon: typeof LayoutDashboard;
    route: ActiveRoute;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, route: { view: 'dashboard' } },
    { id: 'projects', label: 'Projects', icon: FolderKanban, route: { view: 'projects' } },
    { id: 'new-analysis', label: 'Analyze Document', icon: FileCheck2, route: { view: 'new-analysis' } },
    { id: 'history', label: 'Previous Analyses', icon: History, route: { view: 'history' } },
  ];

  function handleNavClick(route: ActiveRoute) {
    onNavigate(route);
    onCloseMobile();
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200 w-[264px]">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/80">
        <button
          type="button"
          onClick={() => handleNavClick({ view: 'dashboard' })}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md"
        >
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4 text-white" />
          </div>
          <span className="font-display text-lg font-semibold tracking-tight text-slate-900 whitespace-nowrap">
            BriefReady
          </span>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary Action */}
      <div className="px-4 pt-4 pb-2">
        <button
          type="button"
          onClick={() => {
            onNewProject();
            onCloseMobile();
          }}
          className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors whitespace-nowrap min-h-[40px]"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>New Project</span>
        </button>
      </div>

      {/* Main Nav Links */}
      <nav aria-label="Primary" className="px-3 py-2 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeRoute.view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.route)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap min-h-[40px] ${
                isActive
                  ? 'bg-indigo-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Recent Projects List */}
      <div className="mt-4 px-4 flex-1 overflow-y-auto">
        <div className="flex items-center justify-between px-1 mb-2">
          <span className="text-xs font-medium text-slate-500">Recent Projects</span>
          <span className="text-xs font-mono text-slate-400 tabular-nums">{projects.length}</span>
        </div>

        {projects.length === 0 ? (
          <p className="px-1 py-2 text-xs text-slate-400">
            No projects yet. Create one to begin.
          </p>
        ) : (
          <div className="space-y-0.5">
            {projects.slice(0, 7).map((project) => {
              const isSelected = activeRoute.view === 'project' && activeRoute.projectId === project.id;
              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => handleNavClick({ view: 'project', projectId: project.id })}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-sm transition-colors min-h-[38px] ${
                    isSelected
                      ? 'bg-violet-50 text-violet-900 font-medium'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="truncate">{project.name}</span>
                  <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
                    {project.analysisCount ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* User Profile Footer */}
      <div className="p-3 border-t border-slate-200 bg-slate-50/60">
        <div className="flex items-center gap-3 px-2 py-1.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-100 to-violet-100 border border-indigo-200 flex items-center justify-center text-xs font-semibold text-blue-800 shrink-0">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-900 truncate">{user.name}</p>
            <p className="text-xs text-slate-500 truncate">{user.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="mt-2 w-full flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 transition-colors min-h-[36px]"
        >
          <LogOut className="w-3.5 h-3.5 text-slate-500" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 no-print">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[264px]">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}
