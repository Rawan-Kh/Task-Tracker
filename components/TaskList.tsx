
import React, { useState, useMemo } from 'react';
import { Task, TaskStatus, Project, Resource } from '../types';
import { Icon } from './Icons';

interface TaskListProps {
  tasks: Task[];
  priorityTasks?: Task[];
  projects: Project[];
  title: string;
  canAddTask: boolean;
  selectedTaskId: string | null;
  selectedProjectId: string | null;
  onSelectTask: (id: string | null) => void;
  onAddTask: (title: string, projectId: string) => void;
  onUpdateTaskStatus: (id: string, status: TaskStatus) => void;
  onReorderTask: (taskId: string, targetTaskId: string, position: 'top' | 'bottom') => void;
  onSetTaskPriority?: (taskId: string, isPriority: boolean) => void;
  isProjectPanelCollapsed: boolean;
  onExpand: () => void;
  hideCompleted?: boolean;
  onToggleHideCompleted?: (checked: boolean) => void;
  discussionQueue: Set<string>;
  onToggleDiscussionQueue: (taskId: string) => void;
  onUpdateProject?: (projectId: string, newName: string, newTags?: string[], newResources?: Resource[]) => void;
}

interface TaskItemProps {
  task: Task;
  projectName?: string;
  isFavoriteProject?: boolean;
  isSelected: boolean;
  onSelect: () => void;
  onUpdateStatus: (status: TaskStatus) => void;
  onDragStartItem: (e: React.DragEvent, taskId: string) => void;
  onDragEndItem: () => void;
  onDragOverItem: (e: React.DragEvent, taskId: string) => void;
  onDropItem: (e: React.DragEvent, taskId: string) => void;
  onDragLeaveItem: () => void;
  isBeingDragged: boolean;
  dropPosition: 'top' | 'bottom' | null;
  isInDiscussion: boolean;
  onToggleDiscussion: () => void;
}

const TaskItem: React.FC<TaskItemProps> = ({ 
  task,
  projectName,
  isFavoriteProject,
  isSelected,
  onSelect,
  onUpdateStatus,
  onDragStartItem,
  onDragEndItem,
  onDragOverItem,
  onDropItem,
  onDragLeaveItem,
  isBeingDragged,
  dropPosition,
  isInDiscussion,
  onToggleDiscussion,
}) => {
  const statusConfig = {
    [TaskStatus.ToDo]: { color: 'bg-slate-400', label: 'To Do' },
    [TaskStatus.InProgress]: { color: 'bg-blue-500', label: 'In Progress' },
    [TaskStatus.Done]: { color: 'bg-green-500', label: 'Done' },
    [TaskStatus.Waiting]: { color: 'bg-amber-500', label: 'Waiting' },
  };

  const incompleteFollowUpsCount = task.follow_ups.filter(f => !f.completed).length;

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    e.stopPropagation();
    const newStatus = e.target.value as TaskStatus;
    onUpdateStatus(newStatus);
  };
  
  return (
    <div 
      className="relative"
      onDragOver={(e) => onDragOverItem(e, task.id)}
      onDrop={(e) => onDropItem(e, task.id)}
      onDragLeave={onDragLeaveItem}
    >
      {dropPosition === 'top' && (
        <div className="absolute top-0 left-0 right-0 h-1 bg-blue-500 rounded-full -mt-0.5 z-10" />
      )}
      <div
        onClick={onSelect}
        draggable
        onDragStart={(e) => onDragStartItem(e, task.id)}
        onDragEnd={onDragEndItem}
        className={`p-3 rounded-lg cursor-pointer border-l-4 transition-all group ${
          isBeingDragged ? 'opacity-40' : 'opacity-100'
        } ${
          isSelected
            ? 'bg-white shadow-md border-blue-500'
            : 'bg-slate-50 hover:bg-white border-transparent'
        } ${
            (!isSelected && isInDiscussion) ? 'bg-indigo-50/40' : ''
        }`}
      >
        <div className="flex justify-between items-start gap-2">
          <p
            className={`font-medium pr-2 flex-grow ${
              isSelected ? 'text-slate-800' : 'text-slate-700'
            }`}
          >
            {task.title}
          </p>
          <div className="flex items-center gap-2 flex-shrink-0">
             {/* Discussion Toggle Button */}
             <button
                onClick={(e) => { e.stopPropagation(); onToggleDiscussion(); }}
                className={`p-1.5 rounded-md transition-all ${
                    isInDiscussion 
                    ? 'bg-indigo-100 text-indigo-600' 
                    : 'text-slate-300 hover:text-indigo-600 hover:bg-indigo-50 opacity-0 group-hover:opacity-100'
                }`}
                title={isInDiscussion ? "Remove from discussion queue" : "Flag for discussion"}
             >
                 <Icon name="chat" className="w-4 h-4" />
             </button>

            <div className="relative" onClick={e => e.stopPropagation()}>
              <select
                value={task.status}
                onChange={handleStatusChange}
                className={`pl-3 pr-7 py-1 text-xs font-semibold rounded-full text-white appearance-none focus:outline-none cursor-pointer ${statusConfig[task.status].color}`}
              >
                {Object.values(TaskStatus).map(s => (
                  <option key={s} value={s}>
                    {statusConfig[s as TaskStatus].label}
                  </option>
                ))}
              </select>
              <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none">
                <svg
                  className="w-4 h-4 fill-current text-white opacity-70"
                  viewBox="0 0 20 20"
                >
                  <path d="M5.516 7.548c.436-.446 1.144-.446 1.58 0L10 10.43l2.904-2.882c.436-.446 1.144-.446 1.58 0 .436.446.436 1.17 0 1.615l-3.694 3.664c-.436.446-1.144.446-1.58 0L5.516 9.163c-.436-.446-.436-1.17 0-1.615z"></path>
                </svg>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex items-center flex-wrap gap-2 min-w-0">
            {projectName && (
                <p
                className={`text-xs font-medium px-2 py-0.5 rounded-full break-words whitespace-normal text-center leading-tight max-w-full border ${
                    isFavoriteProject 
                    ? 'bg-amber-100 text-amber-800 border-amber-200' 
                    : 'bg-slate-200 text-slate-600 border-transparent'
                }`}
                title={projectName}
                >
                {projectName}
                </p>
            )}
            {isInDiscussion && (
                <span className="flex-shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-700 uppercase tracking-wide border border-indigo-200">
                    <Icon name="chat" className="w-3 h-3" />
                    Discuss
                </span>
            )}
          </div>

          <div className="flex flex-col items-end flex-shrink-0">
            {task.status !== TaskStatus.Done && incompleteFollowUpsCount > 0 && (
              <p className="text-xs text-amber-700 font-medium">
                Pending on: {incompleteFollowUpsCount} follow-up
                {incompleteFollowUpsCount > 1 ? 's' : ''}
              </p>
            )}
          </div>
        </div>
      </div>
      {dropPosition === 'bottom' && (
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-blue-500 rounded-full -mb-0.5 z-10" />
      )}
    </div>
  );
};

export const TaskList: React.FC<TaskListProps> = ({ 
  tasks,
  priorityTasks = [],
  projects,
  title,
  canAddTask,
  selectedTaskId,
  selectedProjectId,
  onSelectTask,
  onAddTask, 
  onUpdateTaskStatus,
  onReorderTask,
  onSetTaskPriority,
  isProjectPanelCollapsed,
  onExpand,
  hideCompleted,
  onToggleHideCompleted,
  discussionQueue,
  onToggleDiscussionQueue,
  onUpdateProject,
}) => {
  const [newTaskTitle, setNewTaskTitle] = React.useState('');
  const [draggedTaskId, setDraggedTaskId] = React.useState<string | null>(null);
  const [dropTarget, setDropTarget] = React.useState<{ id: string; position: 'top' | 'bottom' } | null>(null);
  const [isPriorityZoneDragOver, setIsPriorityZoneDragOver] = React.useState(false);
  const [isPendingZoneDragOver, setIsPendingZoneDragOver] = React.useState(false);
  const [isFullListZoneDragOver, setIsFullListZoneDragOver] = React.useState(false);
  const [filterProjectId, setFilterProjectId] = React.useState<string>('all');
  const [showPending, setShowPending] = React.useState(false);
  
  // Project Resources State
  const [isResourcesExpanded, setIsResourcesExpanded] = useState(false);
  const [isAddingResource, setIsAddingResource] = useState(false);
  const [newResourceName, setNewResourceName] = useState('');
  const [newResourceUrl, setNewResourceUrl] = useState('');

  const selectedProject = useMemo(() => 
    projects.find(p => p.id === selectedProjectId), 
  [projects, selectedProjectId]);

  const filteredFullListTasks = React.useMemo(() => {
      if (filterProjectId === 'all') return tasks;
      return tasks.filter(t => t.project_id === filterProjectId);
  }, [tasks, filterProjectId]);

  const availableProjects = React.useMemo(() => {
      const projectIds = new Set(tasks.map(t => t.project_id));
      return projects.filter(p => projectIds.has(p.id)).sort((a, b) => a.name.localeCompare(b.name));
  }, [tasks, projects]);

  const activePriorityTasks = React.useMemo(() => 
    priorityTasks.filter(t => t.status !== TaskStatus.Waiting),
  [priorityTasks]);

  const waitingPriorityTasks = React.useMemo(() => 
    priorityTasks.filter(t => t.status === TaskStatus.Waiting),
  [priorityTasks]);

  React.useEffect(() => {
      if (filterProjectId !== 'all') {
           const projectStillHasTasks = tasks.some(t => t.project_id === filterProjectId);
           if (!projectStillHasTasks) {
               setFilterProjectId('all');
           }
      }
  }, [tasks, filterProjectId]);

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (newTaskTitle.trim() && selectedProjectId) {
      onAddTask(newTaskTitle, selectedProjectId);
      setNewTaskTitle('');
    }
  };

  const handleAddResource = (e: React.FormEvent) => {
      e.preventDefault();
      if (newResourceName.trim() && newResourceUrl.trim() && selectedProject && onUpdateProject) {
          try {
              // Valid URL check (simple)
              new URL(newResourceUrl); 
              const newResource: Resource = {
                  id: `res_${Date.now()}_${Math.random()}`,
                  name: newResourceName.trim(),
                  url: newResourceUrl.trim()
              };
              const currentResources = selectedProject.resources || [];
              const updatedResources = [...currentResources, newResource];
              
              onUpdateProject(selectedProject.id, selectedProject.name, selectedProject.tags, updatedResources);
              
              setNewResourceName('');
              setNewResourceUrl('');
              setIsAddingResource(false);
          } catch(e) {
              alert('Please enter a valid URL (e.g. https://...)');
          }
      }
  };

  const handleDeleteResource = (resourceId: string) => {
      if (selectedProject && onUpdateProject) {
           const currentResources = selectedProject.resources || [];
           const updatedResources = currentResources.filter(r => r.id !== resourceId);
           onUpdateProject(selectedProject.id, selectedProject.name, selectedProject.tags, updatedResources);
      }
  };

  const handleDragStart = (e: React.DragEvent, taskId: string) => {
    e.dataTransfer.setData('taskId', taskId);
    e.dataTransfer.effectAllowed = 'move';
    setDraggedTaskId(taskId);
  };

  const handleDragEnd = () => {
    setDraggedTaskId(null);
    setDropTarget(null);
    setIsPriorityZoneDragOver(false);
    setIsFullListZoneDragOver(false);
    setIsPendingZoneDragOver(false);
  };

  const handleDragOver = (e: React.DragEvent, targetTaskId: string) => {
    e.preventDefault();
    if (targetTaskId === draggedTaskId) return;

    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
    const isOverTopHalf = e.clientY < rect.top + rect.height / 2;

    const newPosition = isOverTopHalf ? 'top' : 'bottom';
    if (dropTarget?.id !== targetTaskId || dropTarget?.position !== newPosition) {
      setDropTarget({
        id: targetTaskId,
        position: newPosition,
      });
    }
  };

  const handleDrop = (e: React.DragEvent, targetTaskId: string) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('taskId');
    if (taskId && taskId !== targetTaskId && dropTarget) {
      onReorderTask(taskId, targetTaskId, dropTarget.position);
    }
    handleDragEnd();
  };

  const handleDragLeave = () => {
    setDropTarget(null);
  };
  
  const handleActivePriorityDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('taskId');
    if (taskId) {
      if (onSetTaskPriority) {
         onSetTaskPriority(taskId, true);
      }
      // If task was waiting, set to ToDo to "activate" it in the list
      const task = tasks.find(t => t.id === taskId);
      if (task && task.status === TaskStatus.Waiting) {
          onUpdateTaskStatus(taskId, TaskStatus.ToDo);
      }
    }
    handleDragEnd();
  };

  const handlePriorityDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsPriorityZoneDragOver(true);
  };
  
  const handlePriorityDragLeave = () => {
    setIsPriorityZoneDragOver(false);
  };

  const handlePendingDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('taskId');
    if (taskId) {
      if (onSetTaskPriority) {
         onSetTaskPriority(taskId, true);
      }
      onUpdateTaskStatus(taskId, TaskStatus.Waiting);
    }
    handleDragEnd();
  };

  const handlePendingDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsPendingZoneDragOver(true);
  };

  const handlePendingDragLeave = () => {
    setIsPendingZoneDragOver(false);
  };

  const handleFullListDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('taskId');
    if (taskId && onSetTaskPriority) {
      const isPriority = priorityTasks.some(t => t.id === taskId);
      if (isPriority) {
        onSetTaskPriority(taskId, false);
      }
    }
    handleDragEnd();
  };

  const handleFullListDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsFullListZoneDragOver(true);
  };

  const handleFullListDragLeave = () => {
    setIsFullListZoneDragOver(false);
  };

  const renderTaskList = (list: Task[]) =>
    list.map(task => {
      const project = projects.find(p => p.id === task.project_id);
      return (
        <TaskItem 
          key={task.id}
          task={task}
          projectName={project?.name}
          isFavoriteProject={project?.is_favorite}
          isSelected={selectedTaskId === task.id}
          onSelect={() => onSelectTask(task.id)}
          onUpdateStatus={(status) => onUpdateTaskStatus(task.id, status)}
          onDragStartItem={handleDragStart}
          onDragEndItem={handleDragEnd}
          onDragOverItem={handleDragOver}
          onDropItem={handleDrop}
          onDragLeaveItem={handleDragLeave}
          isBeingDragged={draggedTaskId === task.id}
          dropPosition={dropTarget?.id === task.id ? dropTarget.position : null}
          isInDiscussion={discussionQueue.has(task.id)}
          onToggleDiscussion={() => onToggleDiscussionQueue(task.id)}
        />
      );
    });

  if (title === "Today's Focus") {
    return (
      <div className="h-full bg-slate-100 p-4 flex flex-col overflow-hidden">
        <div className="flex flex-col gap-6 h-full overflow-hidden">
          <section className="shrink-0 flex flex-col gap-4">
            <div className="flex flex-col">
                <div className="flex justify-between items-center mb-2 py-1">
                    <h3 className="font-semibold text-slate-600">Top Priorities</h3>
                     {waitingPriorityTasks.length > 0 && (
                        <button 
                            onClick={() => setShowPending(!showPending)}
                            className="text-xs flex items-center gap-1 text-slate-500 hover:text-blue-600 transition-colors"
                            title={showPending ? "Hide pending tasks" : "Show pending tasks"}
                        >
                            <Icon name={showPending ? "eye-off" : "eye"} className="w-3 h-3" />
                            {showPending ? "Hide Pending" : `Show Pending on Others (${waitingPriorityTasks.length})`}
                        </button>
                     )}
                </div>
                <div
                  onDrop={handleActivePriorityDrop}
                  onDragOver={handlePriorityDragOver}
                  onDragLeave={handlePriorityDragLeave}
                  className={`p-2 space-y-3 bg-slate-200/50 rounded-lg border-2 border-dashed transition-all duration-300
                    ${isPriorityZoneDragOver ? 'border-blue-500 bg-blue-50' : 'border-slate-300'}
                    overflow-y-auto
                    ${waitingPriorityTasks.length > 0 && showPending ? 'h-[12rem]' : 'h-[18rem]'}
                  `}
                >
                  {activePriorityTasks.length > 0 ? (
                    renderTaskList(activePriorityTasks)
                  ) : (
                    <div className="flex items-center justify-center h-full min-h-[64px] text-slate-500">
                      <p>Drag tasks here to prioritize</p>
                    </div>
                  )}
                </div>
            </div>

            {waitingPriorityTasks.length > 0 && showPending && (
                <div className="flex flex-col animate-fade-in">
                   <h3 className="font-semibold text-amber-600 mb-2 py-1 flex items-center gap-2 text-sm uppercase tracking-wide">
                     <Icon name="clock" className="w-4 h-4" /> Pending on Others
                   </h3>
                   <div
                     onDrop={handlePendingDrop}
                     onDragOver={handlePendingDragOver}
                     onDragLeave={handlePendingDragLeave}
                     className={`p-2 space-y-3 bg-amber-50/50 rounded-lg border-2 border-dashed transition-colors
                       ${isPendingZoneDragOver ? 'border-amber-500 bg-amber-100' : 'border-amber-200'}
                       overflow-y-auto h-[10rem]
                     `}
                   >
                      {renderTaskList(waitingPriorityTasks)}
                   </div>
                </div>
            )}
          </section>

          <section className="flex-1 min-h-0 flex flex-col">
            <div className="flex justify-between items-center mb-2 py-1">
                <h3 className="font-semibold text-slate-600">Full List</h3>
                <select 
                    value={filterProjectId} 
                    onChange={(e) => setFilterProjectId(e.target.value)}
                    className="text-xs border-slate-200 rounded-md text-slate-600 bg-white border focus:ring-2 focus:ring-blue-500 focus:outline-none px-2 py-1 max-w-[150px] truncate shadow-sm"
                >
                    <option value="all">All Folders</option>
                    {availableProjects.map(p => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                </select>
            </div>
            <div 
              onDrop={handleFullListDrop}
              onDragOver={handleFullListDragOver}
              onDragLeave={handleFullListDragLeave}
              className={`space-y-3 overflow-y-auto flex-1 p-2 rounded-lg border-2 border-dashed transition-colors ${
                isFullListZoneDragOver ? 'border-blue-500 bg-blue-50' : 'border-transparent'
              }`}
            >
              {filteredFullListTasks.length > 0 ? (
                renderTaskList(filteredFullListTasks)
              ) : (
                <div className="flex items-center justify-center h-full min-h-[64px] text-slate-500">
                  <p>{filterProjectId === 'all' ? 'No other tasks on your list.' : 'No tasks in this folder.'}</p>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    );
  }

  if (!selectedProjectId && canAddTask) {
    return (
      <div className="h-full bg-white border-r border-slate-200 p-4 flex items-center justify-center">
        <div className="text-center text-slate-500">
          <Icon name="folder" className="w-16 h-16 mx-auto text-slate-300" />
          <p className="mt-4 text-lg">Select a project to see tasks</p>
          <p>or create a new project to get started.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full bg-slate-100 border-r border-slate-200 p-4 flex flex-col">
      <div className="flex flex-col mb-4 gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              {isProjectPanelCollapsed && (
                <button
                  onClick={onExpand}
                  className="p-1 rounded-full hover:bg-slate-200 -ml-1 mr-2"
                  title="Expand projects panel"
                >
                  <Icon name="panel-left-open" className="w-5 h-5 text-slate-600" />
                </button>
              )}
              <h2 className="text-xl font-bold text-slate-800">{title}</h2>
            </div>
            {title === 'Tasks' && onToggleHideCompleted && (
              <div className="flex items-center gap-2">
                <input
                  id="hide-completed-toggle"
                  type="checkbox"
                  className="w-4 h-4 accent-blue-600 cursor-pointer"
                  checked={!!hideCompleted}
                  onChange={(e) => onToggleHideCompleted(e.target.checked)}
                />
                <label
                  htmlFor="hide-completed-toggle"
                  className="text-sm text-slate-600 cursor-pointer select-none"
                >
                  Hide completed
                </label>
              </div>
            )}
          </div>

          {/* Project Resources Section */}
          {selectedProject && (
              <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden transition-all">
                  <button 
                      onClick={() => setIsResourcesExpanded(!isResourcesExpanded)}
                      className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-50 hover:bg-slate-100"
                  >
                      <div className="flex items-center gap-2">
                          <Icon name="link" className="w-3.5 h-3.5 text-slate-500" />
                          Project Resources
                          {selectedProject.resources && selectedProject.resources.length > 0 && (
                              <span className="bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded-full text-[10px]">{selectedProject.resources.length}</span>
                          )}
                      </div>
                      <Icon name={isResourcesExpanded ? "chevron-down" : "chevron-right"} className="w-3 h-3 text-slate-400" />
                  </button>
                  
                  {isResourcesExpanded && (
                      <div className="p-3 bg-white border-t border-slate-100">
                          {selectedProject.resources && selectedProject.resources.length > 0 ? (
                              <div className="space-y-1.5 mb-3">
                                  {selectedProject.resources.map(res => (
                                      <div key={res.id} className="flex items-center justify-between group">
                                          <a href={res.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-blue-600 hover:underline truncate max-w-[200px]">
                                              <Icon name="link" className="w-3 h-3 flex-shrink-0" />
                                              {res.name}
                                          </a>
                                          <button 
                                              onClick={() => handleDeleteResource(res.id)}
                                              className="text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                              title="Delete Link"
                                          >
                                              <Icon name="trash" className="w-3 h-3" />
                                          </button>
                                      </div>
                                  ))}
                              </div>
                          ) : (
                              !isAddingResource && <p className="text-xs text-slate-400 italic mb-2">No links attached to this project.</p>
                          )}
                          
                          {isAddingResource ? (
                              <form onSubmit={handleAddResource} className="flex flex-col gap-2 bg-slate-50 p-2 rounded border border-slate-100">
                                  <input 
                                      type="text" 
                                      placeholder="Link Name" 
                                      className="text-xs p-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                      value={newResourceName}
                                      onChange={e => setNewResourceName(e.target.value)}
                                      autoFocus
                                  />
                                  <input 
                                      type="url" 
                                      placeholder="URL (https://...)" 
                                      className="text-xs p-2 border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                      value={newResourceUrl}
                                      onChange={e => setNewResourceUrl(e.target.value)}
                                  />
                                  <div className="flex justify-end gap-2">
                                      <button type="button" onClick={() => setIsAddingResource(false)} className="text-xs text-slate-500">Cancel</button>
                                      <button type="submit" className="text-xs bg-blue-600 text-white px-2 py-1 rounded">Save</button>
                                  </div>
                              </form>
                          ) : (
                              <button onClick={() => setIsAddingResource(true)} className="text-xs text-blue-600 flex items-center gap-1 hover:underline">
                                  <Icon name="plus" className="w-3 h-3" />
                                  Add Link
                              </button>
                          )}
                      </div>
                  )}
              </div>
          )}
      </div>

      {canAddTask && (
        <form onSubmit={handleAddTask} className="mb-4">
          <input
            type="text"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            placeholder="Add a new task..."
            className="w-full p-2 border bg-white border-slate-300 text-slate-900 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
          />
        </form>
      )}

      <div className="flex-grow overflow-y-auto space-y-3 pr-1">
        {tasks.length > 0 ? (
          renderTaskList(tasks)
        ) : (
          <div className="text-center text-slate-500 pt-16">
            <Icon name="circle" className="w-16 h-16 mx-auto text-slate-300" />
            <p className="mt-4">
              {title === "Today's Focus"
                ? 'No incomplete tasks in open projects.'
                : 'No tasks in this project.'}
            </p>
            <p>{canAddTask ? 'Add your first task above!' : 'Great job!'}</p>
          </div>
        )}
      </div>
    </div>
  );
};
