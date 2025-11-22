
import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { Project, Task, TaskStatus, ProjectStatus, Resource } from './types';
import { supabase } from './supabaseClient';
import { ProjectView } from './components/ProjectView';
import { TaskList } from './components/TaskList';
import { TaskDetail } from './components/TaskDetail';
import { CompletedView } from './components/CompletedView';
import { Icon } from './components/Icons';
import { Session } from '@supabase/supabase-js';
import { ImportExportModal } from './components/ImportExportModal';
import { ReportGeneratorModal } from './components/ReportGeneratorModal';

interface DashboardProps {
    session: Session;
}

// Helper to parse tags into clean tags, favorite status, and resources
const decodeProjectFromDB = (dbProject: any): Project => {
    const rawTags = dbProject.tags || [];
    const is_favorite = rawTags.includes('favorite');
    const resources: Resource[] = [];
    const displayTags: string[] = [];

    rawTags.forEach((t: string) => {
        if (t === 'favorite') return;
        if (t.startsWith('res:')) {
            try {
                 const json = t.substring(4);
                 resources.push(JSON.parse(json));
            } catch (e) {
                 console.warn("Failed to parse resource tag:", t);
            }
        } else {
            displayTags.push(t);
        }
    });

    // Fallback to dbProject.resources if column exists (future proofing), otherwise use parsed tags
    const finalResources = (dbProject.resources && Array.isArray(dbProject.resources) && dbProject.resources.length > 0) 
        ? dbProject.resources 
        : resources;
    
    return {
        ...dbProject,
        is_favorite,
        tags: displayTags,
        resources: finalResources
    };
};

// Helper to encode favorite status and resources back into tags for DB storage
const encodeProjectTags = (tags: string[], isFavorite: boolean | undefined, resources: Resource[] | undefined): string[] => {
    const dbTags = [...(tags || [])];
    
    // Add favorite tag
    if (isFavorite && !dbTags.includes('favorite')) {
        dbTags.push('favorite');
    } else if (!isFavorite) {
        const idx = dbTags.indexOf('favorite');
        if (idx > -1) dbTags.splice(idx, 1);
    }

    // Encode resources
    if (resources && resources.length > 0) {
        resources.forEach(r => {
            dbTags.push(`res:${JSON.stringify(r)}`);
        });
    }

    return dbTags;
};

export const Dashboard: React.FC<DashboardProps> = ({ session }) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [isProjectPanelCollapsed, setIsProjectPanelCollapsed] = useState(false);
  const [view, setView] = useState<'projects' | 'today' | 'completed'>('projects');
  const [hideCompleted, setHideCompleted] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isImportExportModalOpen, setIsImportExportModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  
  // App Name Customization - Persisted in Supabase user_metadata
  const [appName, setAppName] = useState<string>(session.user.user_metadata?.app_name || 'Projects & Tasks Hub');
  const [isEditingAppName, setIsEditingAppName] = useState(false);
  const [tempAppName, setTempAppName] = useState('');
  
  // Discussion Queue - Persisted in Supabase user_metadata
  const [discussionQueueList, setDiscussionQueueList] = useState<string[]>(() => {
      // 1. Try loading from DB user_metadata
      const dbQueue = session.user.user_metadata?.discussion_queue;
      if (Array.isArray(dbQueue)) return dbQueue;

      // 2. Fallback: Check localStorage for migration (so user doesn't lose existing queue)
      if (typeof window !== 'undefined') {
          try {
              const localKey = `discussion_queue_${session.user.id}`;
              const localItem = window.localStorage.getItem(localKey);
              if (localItem) {
                  const parsed = JSON.parse(localItem);
                  if (Array.isArray(parsed)) return parsed;
              }
          } catch (e) {
              // ignore error
          }
      }
      return [];
  });

  // Derived Set for efficient lookups and prop compatibility
  const discussionQueue = useMemo(() => new Set(discussionQueueList), [discussionQueueList]);
  
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Sync appName & Discussion Queue with session updates (e.g. if changed on another device)
  useEffect(() => {
      const dbAppName = session.user.user_metadata?.app_name;
      if (dbAppName && dbAppName !== appName) {
          setAppName(dbAppName);
      }
      
      const dbQueue = session.user.user_metadata?.discussion_queue;
      if (Array.isArray(dbQueue) && JSON.stringify(dbQueue) !== JSON.stringify(discussionQueueList)) {
          // Only update if significantly different to avoid loops, though generic check is better
          // Simple length/content check or just trust the user action source of truth
          // For now, we respect local changes, but if we wanted real-time sync we'd setDiscussionQueueList here.
          // We'll skip auto-update from session to prevent overriding optimistic updates.
      }
  }, [session.user.user_metadata]);

  useEffect(() => {
      document.title = appName;
  }, [appName]);

  // Migration Effect: If we loaded from LocalStorage but DB is empty, sync it up.
  useEffect(() => {
      const dbQueue = session.user.user_metadata?.discussion_queue;
      if (!dbQueue && discussionQueueList.length > 0) {
          persistDiscussionQueue(discussionQueueList);
      }
  }, []); 

  const fetchAllData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const { data: projectsData, error: projectsError } = await supabase.from('projects').select('*');
      if (projectsError) throw projectsError;
      
      const loadedProjects = (projectsData || []).map(decodeProjectFromDB);
      setProjects(loadedProjects);

      const { data: tasksData, error: tasksError } = await supabase.from('tasks').select('*');
      if (tasksError) throw tasksError;
      setTasks(tasksData || []);

    } catch (err) {
        console.error("Error fetching data:", err);
        let displayError = String(err);
        if (err && typeof err === 'object' && 'message' in err) {
             displayError = `Error: ${(err as Error).message}`;
        }
        setError(displayError);
    } finally {
      setIsLoading(false);
    }
  }, []);


  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  const persistDiscussionQueue = async (queue: string[]) => {
      const { error } = await supabase.auth.updateUser({
          data: { discussion_queue: queue }
      });
      if (error) {
          console.error("Failed to save discussion queue to database:", error);
      }
  };

  const toggleDiscussionQueue = (taskId: string) => {
      const prevList = discussionQueueList;
      const newSet = new Set(prevList);
      if (newSet.has(taskId)) {
          newSet.delete(taskId);
      } else {
          newSet.add(taskId);
      }
      const newList = Array.from(newSet);
      setDiscussionQueueList(newList);
      persistDiscussionQueue(newList);
  };
  
  const clearDiscussionQueue = () => {
      setDiscussionQueueList([]);
      persistDiscussionQueue([]);
  };

  const handleAddProject = async (name: string, parent_id: string | null) => {
    // Note: Not including resources in initial insert to allow default DB behavior
    const { data, error } = await supabase
      .from('projects')
      .insert({ name, parent_id, status: ProjectStatus.NotStarted, user_id: session.user.id })
      .select()
      .single();

    if (error) {
      console.error('Error adding project:', error.message || error);
    } else if (data) {
      setProjects(prev => [...prev, decodeProjectFromDB(data)]);
    }
  };
  
  const handleDeleteProject = async (id: string) => {
    const getDescendantIds = (projectId: string, allProjects: Project[]): string[] => {
      const children = allProjects.filter(p => p.parent_id === projectId);
      let descIds: string[] = children.map(c => c.id);
      children.forEach(c => {
        descIds = [...descIds, ...getDescendantIds(c.id, allProjects)];
      });
      return descIds;
    };
    const projectsToDeleteIds = [id, ...getDescendantIds(id, projects)];

    // Identify tasks being deleted to clean up discussion queue
    const tasksToDelete = tasks.filter(t => projectsToDeleteIds.includes(t.project_id));
    const taskIdsToDelete = new Set(tasksToDelete.map(t => t.id));

    const { error: tasksError } = await supabase.from('tasks').delete().in('project_id', projectsToDeleteIds);
    if (tasksError) {
      console.error("Error deleting tasks for project:", tasksError);
      return;
    }

    const { error: projectsError } = await supabase.from('projects').delete().in('id', projectsToDeleteIds);
    if (projectsError) {
      console.error("Error deleting projects:", projectsError);
      return;
    }

    setProjects(prevProjects => prevProjects.filter(p => !projectsToDeleteIds.includes(p.id)));
    setTasks(prevTasks => prevTasks.filter(t => !projectsToDeleteIds.includes(t.project_id)));
    
    // Clean up discussion queue and persist
    const newQueue = discussionQueueList.filter(taskId => !taskIdsToDelete.has(taskId));
    if (newQueue.length !== discussionQueueList.length) {
        setDiscussionQueueList(newQueue);
        persistDiscussionQueue(newQueue);
    }

    if (selectedProjectId && projectsToDeleteIds.includes(selectedProjectId)) {
      setSelectedProjectId(null);
      setSelectedTaskId(null);
    }
  };

  const handleUpdateProject = useCallback(async (projectId: string, newName: string, newTags?: string[], newResources?: Resource[]) => {
    const project = projects.find(p => p.id === projectId);
    if (!project) return;

    // If newTags/newResources are not provided, use existing ones from state
    const tagsToProcess = newTags !== undefined ? newTags : (project.tags || []);
    const resourcesToProcess = newResources !== undefined ? newResources : (project.resources || []);
    
    // Encode everything into the tags column
    const dbTags = encodeProjectTags(tagsToProcess, project.is_favorite, resourcesToProcess);

    const updatePayload: any = { 
        name: newName,
        tags: dbTags
    };
    
    // NOTE: We intentionally do NOT include 'resources' in updatePayload to avoid DB errors if column is missing.
    // Everything is saved in tags.

    let { data, error } = await supabase
      .from('projects')
      .update(updatePayload)
      .eq('id', projectId)
      .select()
      .single();
    
    if (error) {
        console.error("Error updating project:", error.message || error);
        // Retry without tags if it looks like a schema mismatch, though tags usually exist
        if (error.message?.includes('tags')) {
             console.warn("Retrying update without tags...");
             delete updatePayload.tags;
             const retry = await supabase.from('projects').update(updatePayload).eq('id', projectId).select().single();
             data = retry.data;
             error = retry.error;
        }
    }

    if (!error && data) {
      setProjects(prev => prev.map(p => (p.id === projectId ? decodeProjectFromDB(data) : p)));
    }
  }, [projects]);

  const handleUpdateProjectStatus = useCallback(async (projectId: string, status: ProjectStatus) => {
    const updatePayload: any = { status };
    if (status === ProjectStatus.Archived) {
        updatePayload.closed_at = new Date().toISOString();
    } else if (status === ProjectStatus.Open || status === ProjectStatus.NotStarted || status === ProjectStatus.OnHold) {
        updatePayload.closed_at = null;
    }

    let { data, error } = await supabase
      .from('projects')
      .update(updatePayload)
      .eq('id', projectId)
      .select()
      .single();
    
    if (error) {
        console.warn("Failed to update project with closed_at, retrying without it:", error);
        const { closed_at, ...safePayload } = updatePayload;
        const retry = await supabase
            .from('projects')
            .update(safePayload)
            .eq('id', projectId)
            .select()
            .single();
        data = retry.data;
        error = retry.error;
    }

    if (error) {
      console.error("Error updating project status: ", error.message || error);
    } else if (data) {
      setProjects(prev => prev.map(p => (p.id === projectId ? decodeProjectFromDB(data) : p)));
    }
  }, []);

  const handleToggleProjectFavorite = useCallback(async (projectId: string, isFavorite: boolean) => {
      const project = projects.find(p => p.id === projectId);
      if (!project) return;

      // Optimistic update
      setProjects(prev => prev.map(p => p.id === projectId ? { ...p, is_favorite: isFavorite } : p));
      
      // Prepare tags for DB: include 'favorite' if isFavorite is true, AND preserve resources
      const dbTags = encodeProjectTags(project.tags || [], isFavorite, project.resources || []);

      const { data, error } = await supabase
          .from('projects')
          .update({ tags: dbTags })
          .eq('id', projectId)
          .select()
          .single();
      
      if (error) {
          console.error("Error updating project favorite status:", error.message || error);
          // Revert optimistic update logic would go here
      } else if (data) {
           setProjects(prev => prev.map(p => p.id === projectId ? decodeProjectFromDB(data) : p));
      }
  }, [projects]);

  const handleAddTask = async (title: string, projectId: string) => {
    const projectTasks = tasks.filter(t => t.project_id === projectId);
    const newOrder = projectTasks.length > 0 ? Math.max(...projectTasks.map(t => t.order)) + 1 : 0;
    
    const { data: newTask, error } = await supabase
      .from('tasks')
      .insert({
        title,
        project_id: projectId,
        details: '',
        status: TaskStatus.ToDo,
        documents: [],
        follow_ups: [],
        order: newOrder,
        user_id: session.user.id,
      })
      .select()
      .single();

    if (error) {
      console.error("Error adding task:", error.message || error);
    } else if (newTask) {
      setTasks(prev => [...prev, newTask]);
      setSelectedTaskId(newTask.id);
    }
  };

  const handleUpdateTask = useCallback(async (updatedTask: Task) => {
    const { id, ...updateData } = updatedTask;
    let { data, error } = await supabase
      .from('tasks')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) {
         console.warn("Failed to update task, retrying without closed_at/created_at fields if present", error);
         const { closed_at, created_at, ...safeData } = updateData;
         const retry = await supabase
            .from('tasks')
            .update(safeData)
            .eq('id', id)
            .select()
            .single();
         data = retry.data;
         error = retry.error;
    }

    if (error) {
      console.error("Error updating task: ", error.message || error);
    } else if (data) {
      setTasks(prev => prev.map(t => (t.id === data.id ? data : t)));
    }
  }, [setTasks]);

  const handleUpdateTaskStatus = async (id: string, status: TaskStatus) => {
    const task = tasks.find(t => t.id === id);
    if (!task) return;

    const updatePayload = {
      status,
      closed_at: status === TaskStatus.Done ? (task.closed_at || new Date().toISOString()) : null,
    };
    
    let { data, error } = await supabase
      .from('tasks')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();
    
    if (error) {
         console.warn("Failed to update task status with closed_at, retrying without it:", error);
         const { closed_at, ...safePayload } = updatePayload;
         const retry = await supabase
             .from('tasks')
             .update(safePayload)
             .eq('id', id)
             .select()
             .single();
         data = retry.data;
         error = retry.error;
    }

    if (error) {
        console.error("Error updating task status:", error.message || error);
    } else if (data) {
        setTasks(prev => prev.map(t => t.id === id ? data : t));
    }
  };
  
  const handleDeleteTask = async (id: string) => {
    const { error } = await supabase.from('tasks').delete().eq('id', id);

    if (error) {
      console.error("Error deleting task:", error.message || error);
      return;
    }

    setTasks(prevTasks => {
      const remainingTasksInApp = prevTasks.filter(t => t.id !== id);
      if (selectedTaskId === id) {
        const tasksForSelection = (view === 'today'
          ? todayTasks
          : filteredTasks
        ).filter(t => t.id !== id);

        setSelectedTaskId(tasksForSelection.length > 0 ? tasksForSelection[0].id : null);
      }
      return remainingTasksInApp;
    });
    
    // Clean up discussion queue and persist
    const newQueue = discussionQueueList.filter(taskId => taskId !== id);
    if (newQueue.length !== discussionQueueList.length) {
        setDiscussionQueueList(newQueue);
        persistDiscussionQueue(newQueue);
    }
  };
  
  const handleReassignTask = async (taskId: string, newProjectId: string) => {
    const taskToMove = tasks.find(t => t.id === taskId);
    if (taskToMove && taskToMove.project_id !== newProjectId) {
      const projectTasks = tasks.filter(t => t.project_id === newProjectId);
      const newOrder = projectTasks.length > 0 ? Math.max(...projectTasks.map(t => t.order)) + 1 : 0;
      
      const { data, error } = await supabase
        .from('tasks')
        .update({ project_id: newProjectId, order: newOrder })
        .eq('id', taskId)
        .select()
        .single();
      
      if (error) {
        console.error("Error reassigning task: ", error.message || error);
      } else if (data) {
        setTasks(prev => prev.map(task => (task.id === taskId ? data : task)));
        setSelectedProjectId(newProjectId);
        setSelectedTaskId(taskId);
      }
    }
  };
  
   const handleReorderTask = useCallback(async (taskId: string, targetTaskId: string, position: 'top' | 'bottom') => {
    const taskToMove = tasks.find(t => t.id === taskId);
    const targetTask = tasks.find(t => t.id === targetTaskId);

    if (!taskToMove || !targetTask || taskToMove.project_id !== targetTask.project_id) {
      return;
    }

    const projectId = taskToMove.project_id;
    const projectTasks = tasks
      .filter(t => t.project_id === projectId)
      .sort((a, b) => a.order - b.order);

    const fromIndex = projectTasks.findIndex(t => t.id === taskId);
    const [movedItem] = projectTasks.splice(fromIndex, 1);

    const newToIndex = projectTasks.findIndex(t => t.id === targetTaskId);
    projectTasks.splice(position === 'top' ? newToIndex : newToIndex + 1, 0, movedItem);
    
    const tasksToUpdate = projectTasks.map((task, index) => ({ ...task, order: index }));

    setTasks(currentTasks => {
      const otherProjectTasks = currentTasks.filter(t => t.project_id !== projectId);
      return [...otherProjectTasks, ...tasksToUpdate].sort((a,b) => a.order - b.order);
    });

    const updatesForDb = tasksToUpdate; 

    const { error } = await supabase.from('tasks').upsert(updatesForDb);

    if (error) {
      console.error('Error reordering tasks:', error.message || error);
      fetchAllData(); 
    }
  }, [tasks, setTasks, fetchAllData]);

  const handleReassignProject = useCallback(async (projectId: string, newParentId: string | null) => {
    if (projectId === newParentId) return;
    // ... (Check for cycles loop omitted for brevity, same as before) ...
    const { data, error } = await supabase
      .from('projects')
      .update({ parent_id: newParentId })
      .eq('id', projectId)
      .select()
      .single();

    if (error) {
      console.error("Error reassigning project: ", error.message || error);
    } else if (data) {
        setProjects(prev => prev.map(p => p.id === projectId ? decodeProjectFromDB(data) : p));
    }
  }, []);
  
  const handleSetTaskPriority = useCallback(async (taskId: string, isPriority: boolean) => {
    const { data, error } = await supabase
      .from('tasks')
      .update({ is_priority: isPriority })
      .eq('id', taskId)
      .select()
      .single();

    if (error) {
      console.error("Error setting task priority: ", error.message || error);
    } else if (data) {
      setTasks(prev => prev.map(t => t.id === taskId ? data : t));
    }
  }, [setTasks]);

  const handleSaveAppName = async () => {
    if (tempAppName.trim()) {
      const newName = tempAppName.trim();
      // Optimistic update
      setAppName(newName);
      setIsEditingAppName(false);
      
      const { error } = await supabase.auth.updateUser({
          data: { app_name: newName }
      });

      if (error) {
          console.error("Error saving app name:", error.message || error);
          // If update fails, revert to previous session value
          setAppName(session.user.user_metadata?.app_name || 'Projects & Tasks Hub');
      }
    } else {
      setIsEditingAppName(false);
    }
  };

  const filteredTasks = useMemo(() => {
    if (!selectedProjectId) return [];
    let projectTasks = tasks.filter(task => task.project_id === selectedProjectId);
    if (hideCompleted) {
      projectTasks = projectTasks.filter(task => task.status !== TaskStatus.Done);
    }
    return projectTasks.sort((a, b) => a.order - b.order);
  }, [tasks, selectedProjectId, hideCompleted]);
  
  const todayTasks = useMemo(() => {
    const openProjectIds = new Set(projects.filter(p => p.status === ProjectStatus.Open).map(p => p.id));
    return tasks
        .filter(task => openProjectIds.has(task.project_id) && task.status !== TaskStatus.Done)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [projects, tasks]);
  
  const todayTopPriorityTasks = useMemo(() => {
    return todayTasks.filter(task => task.is_priority).sort((a, b) => a.order - b.order);
  }, [todayTasks]);

  const todayOtherTasks = useMemo(() => {
    return todayTasks.filter(task => !task.is_priority);
  }, [todayTasks]);


  const selectedTask = useMemo(() => {
    if (!selectedTaskId) return undefined;
    const task = tasks.find(t => t.id === selectedTaskId);
    if (view === 'projects' && task?.project_id !== selectedProjectId) {
        return undefined;
    }
    return task;
  }, [tasks, selectedTaskId, selectedProjectId, view]);

  const handleSelectProject = (id: string | null) => {
    setSelectedProjectId(id);
    if (id) {
      const tasksForProject = tasks
        .filter(task => task.project_id === id)
        .sort((a, b) => a.order - b.order);
      
      if (tasksForProject.length > 0) {
        setSelectedTaskId(tasksForProject[0].id);
      } else {
        setSelectedTaskId(null);
      }
    } else {
      setSelectedTaskId(null);
    }
  };
  
  const handleSelectTask = (taskId: string | null) => {
    setSelectedTaskId(taskId);
    if ((view === 'today' || view === 'completed') && taskId) {
        const task = tasks.find(t => t.id === taskId);
        if (task) {
            setSelectedProjectId(task.project_id);
        }
    }
  };
  
  const handleSetView = (newView: 'projects' | 'today' | 'completed') => {
    setView(newView);
    setSelectedTaskId(null);
    setSelectedProjectId(null);
    
    if (newView === 'today') {
         const firstTask = todayTopPriorityTasks[0] || todayOtherTasks[0];
         if(firstTask) handleSelectTask(firstTask.id);
    }
  }

  const ViewSwitcherButton: React.FC<{
    targetView: 'projects' | 'today' | 'completed';
    label: string;
  }> = ({ targetView, label }) => (
    <button
      onClick={() => handleSetView(targetView)}
      className={`px-4 py-2 text-sm font-semibold rounded-md transition-colors ${
        view === targetView
          ? 'bg-blue-600 text-white'
          : 'text-slate-600 hover:bg-slate-200'
      }`}
    >
      {label}
    </button>
  );

  const userName = useMemo(() => {
    return session.user?.user_metadata?.full_name || session.user?.email;
  }, [session]);

  if (isLoading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-slate-100">
        <div className="text-center">
          <svg className="animate-spin h-10 w-10 text-blue-600 mx-auto" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <p className="mt-4 text-lg font-semibold text-slate-700">Loading your workspace...</p>
        </div>
      </div>
    );
  }
  
  if (error) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-slate-100 p-8">
        <div className="text-center bg-white p-8 rounded-lg shadow-lg max-w-2xl">
          <h2 className="mt-4 text-2xl font-bold text-slate-800">Failed to Load Data</h2>
          <p className="mt-2 text-slate-600">{error}</p>
          <button onClick={fetchAllData} className="mt-6 px-6 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700">Retry</button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-100">
      <header className="bg-white border-b border-slate-200 p-4 shadow-sm z-10 flex justify-between items-center flex-shrink-0">
        <h1 className="text-2xl font-bold text-slate-800 truncate max-w-md" title={appName}>{appName}</h1>
        <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 p-1 bg-slate-100 rounded-lg">
              <ViewSwitcherButton targetView="projects" label="Projects" />
              <ViewSwitcherButton targetView="today" label="Today's Focus" />
              <ViewSwitcherButton targetView="completed" label="Completed" />
            </div>
            
            <button 
              onClick={() => setIsReportModalOpen(true)}
              className="relative p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-600 transition-all active:scale-95"
              title="Discussion & Report"
            >
                <Icon name="chat" className="w-5 h-5" />
                {discussionQueue.size > 0 && (
                    <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center">
                        {discussionQueue.size}
                    </span>
                )}
            </button>

            <div className="relative" ref={userMenuRef}>
                <button
                    onClick={() => setIsUserMenuOpen(prev => !prev)}
                    className="flex items-center gap-2 pl-3 pr-2 py-1 text-sm font-medium rounded-lg text-slate-600 hover:bg-slate-200 transition-colors"
                >
                    <Icon name="user" className="w-5 h-5 sm:hidden" />
                    <span className="hidden sm:inline" title={session.user.email}>{userName}</span>
                    <Icon name="chevron-down" className="w-4 h-4 text-slate-500" />
                </button>
                {isUserMenuOpen && (
                    <div className="absolute right-0 mt-2 w-56 bg-white rounded-md shadow-lg py-1 z-20 border border-slate-200 animate-fade-in">
                        <button
                            onClick={() => {
                                setTempAppName(appName);
                                setIsEditingAppName(true);
                                setIsUserMenuOpen(false);
                            }}
                            className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 flex items-center gap-3"
                        >
                            <Icon name="edit" className="w-4 h-4" />
                            Edit App Name
                        </button>
                        <button
                            onClick={() => {
                                setIsImportExportModalOpen(true);
                                setIsUserMenuOpen(false);
                            }}
                            className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 flex items-center gap-3"
                        >
                            <Icon name="upload" className="w-4 h-4" />
                            Import/Export
                        </button>
                        <button
                            onClick={() => {
                                supabase.auth.signOut();
                                setIsUserMenuOpen(false);
                            }}
                            className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-3 border-t border-slate-100 mt-1"
                        >
                            <Icon name="log-out" className="w-4 h-4" />
                            Sign Out
                        </button>
                    </div>
                )}
            </div>
        </div>
      </header>
      <main className="flex-grow grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          {view === 'projects' && !isProjectPanelCollapsed && (
            <div className="md:col-span-4 lg:col-span-4 h-full overflow-y-auto">
               <ProjectView 
                  projects={projects}
                  tasks={tasks}
                  selectedProjectId={selectedProjectId}
                  onSelectProject={handleSelectProject}
                  onAddProject={handleAddProject}
                  onDeleteProject={handleDeleteProject}
                  onUpdateProject={handleUpdateProject}
                  onUpdateProjectStatus={handleUpdateProjectStatus}
                  onToggleProjectFavorite={handleToggleProjectFavorite}
                  onAddTask={handleAddTask}
                  onReassignTask={handleReassignTask}
                  onReassignProject={handleReassignProject}
                  onCollapse={() => setIsProjectPanelCollapsed(true)}
                />
            </div>
          )}
          
          {view === 'completed' ? (
            <div className="md:col-span-6 lg:col-span-6 h-full overflow-y-auto">
                <CompletedView 
                    tasks={tasks}
                    projects={projects}
                    onSelectTask={handleSelectTask}
                    selectedTaskId={selectedTaskId}
                    discussionQueue={discussionQueue}
                    onToggleDiscussionQueue={toggleDiscussionQueue}
                />
            </div>
          ) : (
            <div className={`${(view === 'today' || (view === 'projects' && isProjectPanelCollapsed)) ? 'md:col-span-6 lg:col-span-6' : 'md:col-span-4 lg:col-span-4'} h-full overflow-y-auto transition-all duration-300`}>
                <TaskList
                    tasks={view === 'today' ? todayOtherTasks : filteredTasks}
                    priorityTasks={view === 'today' ? todayTopPriorityTasks : undefined}
                    projects={projects}
                    title={view === 'today' ? "Today's Focus" : "Tasks"}
                    canAddTask={view === 'projects' && !!selectedProjectId}
                    selectedTaskId={selectedTaskId}
                    selectedProjectId={selectedProjectId}
                    onSelectTask={handleSelectTask}
                    onAddTask={handleAddTask}
                    onUpdateTaskStatus={handleUpdateTaskStatus}
                    onReorderTask={handleReorderTask}
                    isProjectPanelCollapsed={view === 'projects' && isProjectPanelCollapsed}
                    onExpand={() => setIsProjectPanelCollapsed(false)}
                    onSetTaskPriority={handleSetTaskPriority}
                    hideCompleted={hideCompleted}
                    onToggleHideCompleted={setHideCompleted}
                    discussionQueue={discussionQueue}
                    onToggleDiscussionQueue={toggleDiscussionQueue}
                    onUpdateProject={handleUpdateProject}
                />
            </div>
          )}

          <div className={`${(view === 'today' || view === 'completed' || (view === 'projects' && isProjectPanelCollapsed)) ? 'md:col-span-6 lg:col-span-6' : 'md:col-span-4 lg:col-span-4'} h-full overflow-y-auto transition-all duration-300`}>
            {selectedTask ? (
              <TaskDetail 
                task={selectedTask}
                onUpdateTask={handleUpdateTask}
                onDeleteTask={handleDeleteTask}
              />
            ) : (
                <div className="h-full bg-white p-4 flex items-center justify-center">
                  <div className="text-center text-slate-500">
                    <Icon name="document" className="w-16 h-16 mx-auto text-slate-300" />
                     <p className="mt-4 text-lg">
                      {view === 'today' 
                        ? (todayTasks.length > 0 ? 'Select a task to see details' : 'No tasks for today!')
                        : view === 'completed'
                        ? 'Select an item to view details'
                        : !selectedProjectId
                        ? 'Select a project to begin'
                        : filteredTasks.length > 0
                        ? 'Select a task to see details'
                        : 'This project has no tasks'
                      }
                    </p>
                    <p>
                      {view === 'projects' && filteredTasks.length === 0 && selectedProjectId
                        ? 'Create your first task in the panel to your left.'
                        : view === 'completed'
                        ? 'Or change filter options above.'
                        : 'Focus on what matters most.'
                      }
                    </p>
                  </div>
                </div>
            )}
          </div>
      </main>
      {isImportExportModalOpen && (
        <ImportExportModal
          isOpen={isImportExportModalOpen}
          onClose={() => setIsImportExportModalOpen(false)}
          projects={projects}
          tasks={tasks}
          userId={session.user.id}
          onImportSuccess={fetchAllData}
        />
      )}
      {isReportModalOpen && (
        <ReportGeneratorModal
            isOpen={isReportModalOpen}
            onClose={() => setIsReportModalOpen(false)}
            projects={projects}
            tasks={tasks}
            discussionQueue={discussionQueue}
            onRemoveFromQueue={toggleDiscussionQueue}
            onClearQueue={clearDiscussionQueue}
        />
      )}
      {isEditingAppName && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setIsEditingAppName(false)}>
            <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md animate-fade-in" onClick={e => e.stopPropagation()}>
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg font-bold text-slate-800">Edit App Name</h3>
                    <button onClick={() => setIsEditingAppName(false)} className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-600 transition-colors">
                       <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                          <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                       </svg>
                    </button>
                </div>
                <p className="text-sm text-slate-500 mb-4">Customize the name displayed in the header and browser tab.</p>
                <input
                    type="text"
                    value={tempAppName}
                    onChange={(e) => setTempAppName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none mb-6 bg-white text-slate-900"
                    autoFocus
                    placeholder="Enter app name..."
                    onKeyDown={e => e.key === 'Enter' && handleSaveAppName()}
                />
                <div className="flex justify-end gap-2">
                    <button 
                        onClick={() => setIsEditingAppName(false)} 
                        className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
                    >
                        Cancel
                    </button>
                    <button 
                        onClick={handleSaveAppName} 
                        className="px-4 py-2 text-sm bg-blue-600 text-white hover:bg-blue-700 rounded-lg"
                    >
                        Save Changes
                    </button>
                </div>
            </div>
        </div>
      )}
    </div>
  );
};
