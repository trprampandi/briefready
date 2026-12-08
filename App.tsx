import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Layers, Menu, Plus } from 'lucide-react';
import { AuthView } from './components/AuthView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { PreviousAnalysesView } from './components/PreviousAnalysesView.tsx';
import { ProjectModal } from './components/ProjectModal.tsx';
import { ProjectsView } from './components/ProjectsView.tsx';
import { ProjectWorkspaceView } from './components/ProjectWorkspaceView.tsx';
import { QuickAnalyzeView } from './components/QuickAnalyzeView.tsx';
import { Sidebar, type ActiveRoute } from './components/Sidebar.tsx';
import { api } from './lib/api.ts';
import type { DashboardSummary, Project, User } from './types.ts';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  const [projects, setProjects] = useState<Project[]>([]);
  const [dashboardSummary, setDashboardSummary] = useState<DashboardSummary | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const [activeRoute, setActiveRoute] = useState<ActiveRoute>({ view: 'dashboard' });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [creatingSample, setCreatingSample] = useState(false);

  const refreshWorkspace = useCallback(async () => {
    setLoadingWorkspace(true);
    try {
      const [projRes, dashRes] = await Promise.all([
        api.getProjects(),
        api.getDashboard(),
      ]);
      setProjects(projRes.projects);
      setDashboardSummary(dashRes);
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api
      .getSession()
      .then((res) => {
        if (active) setUser(res.user);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (user) {
      refreshWorkspace().catch((err) => {
        console.error('Workspace load error:', err);
      });
    } else {
      setProjects([]);
      setDashboardSummary(null);
    }
  }, [user, refreshWorkspace]);

  async function handleSaveProject(data: {
    name: string;
    description: string;
    clientOrTeam: string;
    status?: Project['status'];
  }) {
    if (editingProject) {
      await api.updateProject(editingProject.id, data);
      await refreshWorkspace();
    } else {
      const res = await api.createProject(data);
      await refreshWorkspace();
      setActiveRoute({ view: 'project', projectId: res.project.id });
    }
  }

  async function handleDeleteProject(projectId: string) {
    await api.deleteProject(projectId);
    if (activeRoute.view === 'project' && activeRoute.projectId === projectId) {
      setActiveRoute({ view: 'projects' });
    }
    await refreshWorkspace();
  }

  async function handleQuickCreateSample() {
    setCreatingSample(true);
    try {
      const res = await api.createProject({
        name: 'Customer Billing Portal v2',
        clientOrTeam: 'Growth Platform Team',
        description: 'Self-service B2B seat management, plan upgrades, invoicing, and CRM synchronization.',
      });
      await refreshWorkspace();
      setActiveRoute({ view: 'project', projectId: res.project.id });
    } finally {
      setCreatingSample(false);
    }
  }

  async function handleLogout() {
    await api.logout();
    setUser(null);
    setActiveRoute({ view: 'dashboard' });
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 flex items-center justify-center">
          <Layers className="w-5 h-5 text-white" />
        </div>
        <p className="text-sm font-medium text-slate-600">Loading BriefReady...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthView
        onSuccess={(authenticatedUser) => {
          setUser(authenticatedUser);
          setActiveRoute({ view: 'dashboard' });
        }}
      />
    );
  }

  const activeProject =
    activeRoute.view === 'project'
      ? projects.find((p) => p.id === activeRoute.projectId) ?? null
      : null;

  const breadcrumbLabel = (() => {
    switch (activeRoute.view) {
      case 'dashboard':
        return ['Dashboard'];
      case 'projects':
        return ['Projects'];
      case 'new-analysis':
        return ['Analyze Document'];
      case 'history':
        return ['Previous Analyses'];
      case 'project':
        return ['Projects', activeProject?.name ?? 'Workspace'];
    }
  })();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      <Sidebar
        user={user}
        projects={projects}
        activeRoute={activeRoute}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={(route) => setActiveRoute(route)}
        onNewProject={() => {
          setEditingProject(null);
          setProjectModalOpen(true);
        }}
        onLogout={handleLogout}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Mobile menu + Breadcrumb on left, 1 primary action on right */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
              <button
                type="button"
                onClick={() => setActiveRoute({ view: 'dashboard' })}
                className="text-slate-500 hover:text-slate-900 font-medium whitespace-nowrap shrink-0"
              >
                BriefReady
              </button>
              {breadcrumbLabel.map((segment, index) => (
                <div key={`${segment}-${index}`} className="flex items-center gap-1.5 min-w-0">
                  <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                  <span
                    className={`truncate ${
                      index === breadcrumbLabel.length - 1
                        ? 'font-semibold text-slate-900'
                        : 'text-slate-500 font-medium'
                    }`}
                  >
                    {segment}
                  </span>
                </div>
              ))}
            </nav>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingProject(null);
              setProjectModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>New Project</span>
          </button>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1320px] w-full mx-auto">
          {activeRoute.view === 'dashboard' && (
            <DashboardView
              user={user}
              summary={dashboardSummary}
              loading={loadingWorkspace}
              onNewProject={() => {
                setEditingProject(null);
                setProjectModalOpen(true);
              }}
              onQuickCreateSample={handleQuickCreateSample}
              creatingSample={creatingSample}
              onOpenProject={(projectId, analysisId) =>
                setActiveRoute({ view: 'project', projectId, analysisId })
              }
              onNavigateProjects={() => setActiveRoute({ view: 'projects' })}
              onNavigateAnalyze={() => setActiveRoute({ view: 'new-analysis' })}
              onNavigateHistory={() => setActiveRoute({ view: 'history' })}
            />
          )}

          {activeRoute.view === 'projects' && (
            <ProjectsView
              projects={projects}
              loading={loadingWorkspace}
              onNewProject={() => {
                setEditingProject(null);
                setProjectModalOpen(true);
              }}
              onEditProject={(project) => {
                setEditingProject(project);
                setProjectModalOpen(true);
              }}
              onDeleteProject={handleDeleteProject}
              onOpenProject={(projectId) => setActiveRoute({ view: 'project', projectId })}
            />
          )}

          {activeRoute.view === 'new-analysis' && (
            <QuickAnalyzeView
              projects={projects}
              onNewProject={() => {
                setEditingProject(null);
                setProjectModalOpen(true);
              }}
              onAnalysisCreated={async (projectId, analysisId) => {
                await refreshWorkspace();
                setActiveRoute({ view: 'project', projectId, analysisId });
              }}
            />
          )}

          {activeRoute.view === 'history' && (
            <PreviousAnalysesView
              onOpenAnalysis={(projectId, analysisId) =>
                setActiveRoute({ view: 'project', projectId, analysisId })
              }
              onAnalysisDeleted={refreshWorkspace}
            />
          )}

          {activeRoute.view === 'project' && activeProject && (
            <ProjectWorkspaceView
              project={activeProject}
              initialAnalysisId={activeRoute.analysisId}
              onBack={() => setActiveRoute({ view: 'projects' })}
              onEditProject={(project) => {
                setEditingProject(project);
                setProjectModalOpen(true);
              }}
              onProjectUpdated={refreshWorkspace}
            />
          )}

          {activeRoute.view === 'project' && !activeProject && !loadingWorkspace && (
            <div className="rounded-xl bg-white border border-slate-200 p-10 text-center">
              <p className="font-display text-lg font-semibold text-slate-900">
                Project not found
              </p>
              <button
                type="button"
                onClick={() => setActiveRoute({ view: 'projects' })}
                className="mt-4 inline-flex items-center rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-medium text-white"
              >
                Return to Projects
              </button>
            </div>
          )}
        </main>
      </div>

      {projectModalOpen && (
        <ProjectModal
          initialProject={editingProject}
          onClose={() => {
            setProjectModalOpen(false);
            setEditingProject(null);
          }}
          onSave={handleSaveProject}
        />
      )}
    </div>
  );
}
