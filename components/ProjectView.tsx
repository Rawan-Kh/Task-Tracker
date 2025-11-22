
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Project, ProjectStatus, Task, TaskStatus } from '../types';
import { Icon } from './Icons';

interface ProjectViewProps {
  projects: Project[];
  tasks: Task[];
  selectedProjectId: string | null;
  onSelectProject: (id: string | null) => void;
  onAddProject: (name: string, parent_id: string | null) => void;
  onDeleteProject: (id: string) => void;
  onUpdateProject: (id: string, newName: string, tags?: string[]) => void;
  onUpdateProjectStatus: (id: string, status: ProjectStatus) => void;
  onToggleProjectFavorite: (id: string, isFavorite: boolean) => void;
  onAddTask: (title: string, projectId: string) => void;
  onReassignTask: (taskId: string, newProjectId: string) => void;
  onReassignProject: (projectId: string, newParent_id: string | null) => void;
  onCollapse: () => void;
}

const statusConfig: { [key in ProjectStatus]: { color: string; bg: string; label: string; icon: 'folder' | 'pause' | 'archive' } } = {
  [ProjectStatus.NotStarted]: { color: 'text-slate-500', bg: 'bg-slate-100', label: 'Not Started', icon: 'folder' },
  [ProjectStatus.Open]: { color: 'text-blue-600', bg: 'bg-blue-50', label: 'Open', icon: 'folder' },
  [ProjectStatus.OnHold]: { color: 'text-amber-600', bg: 'bg-amber-50', label: 'On Hold', icon: 'pause' },
  [ProjectStatus.Archived]: { color: 'text-gray-400', bg: 'bg-gray-100', label: 'Archived', icon: 'archive' },
};

const statusOrder: { [key in ProjectStatus]: number } = {
  [ProjectStatus.Open]: 0,
  [ProjectStatus.NotStarted]: 1,
  [ProjectStatus.OnHold]: 2,
  [ProjectStatus.Archived]: 3,
};

const sortProjects = (a: Project, b: Project): number => {
  // Favorites first
  if (a.is_favorite !== b.is_favorite) return a.is_favorite ? -1 : 1;
  
  const statusComparison = statusOrder[a.status] - statusOrder[b.status];
  if (statusComparison !== 0) {
    return statusComparison;
  }
  return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
};

const getAllUniqueTags = (projects: Project[]): string[] => {
  const tags = new Set<string>();
  projects.forEach(p => {
    p.tags?.forEach(t => tags.add(t));
  });
  return Array.from(tags).sort();
};

const ProjectItem: React.FC<{
  project: Project;
  allProjects: Project[];
  availableTags: string[];
  level: number;
  onInitiateDelete: (project: Project) => void;
  searchQuery: string;
  statusFilter: ProjectStatus | null;
  directMatches: Set<string> | null;
} & Omit<ProjectViewProps, 'projects' | 'onCollapse' | 'tasks'>> = ({
  project,
  allProjects,
  availableTags,
  level,
  selectedProjectId,
  onSelectProject,
  onAddProject,
  onDeleteProject,
  onUpdateProject,
  onUpdateProjectStatus,
  onToggleProjectFavorite,
  onAddTask,
  onReassignTask,
  onReassignProject,
  onInitiateDelete,
  searchQuery,
  statusFilter,
  directMatches,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [isAddingSub, setIsAddingSub] = useState(false);
  const [newSubProjectName, setNewSubProjectName] = useState('');
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [newTaskName, setNewTaskName] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editedName, setEditedName] = useState(project.name);
  const [editedTags, setEditedTags] = useState<string[]>(project.tags || []);
  const [tagInput, setTagInput] = useState('');
  const [showTagSuggestions, setShowTagSuggestions] = useState(false);
  const [isStatusMenuOpen, setIsStatusMenuOpen] = useState(false);
  const statusMenuRef = useRef<HTMLDivElement>(null);

  // Expand if we are searching OR if a filter is active, so users see the matches
  const showExpanded = !!searchQuery || !!statusFilter || isExpanded;

  const childProjects = allProjects.filter(p => p.parent_id === project.id).sort(sortProjects);
  const hasChildren = childProjects.length > 0;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
        if (statusMenuRef.current && !statusMenuRef.current.contains(event.target as Node)) {
            setIsStatusMenuOpen(false);
        }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
        document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  useEffect(() => {
      setEditedTags(project.tags || []);
  }, [project.tags]);

  // Filter suggestions based on input and exclude already selected tags
  const tagSuggestions = useMemo(() => {
      if (!tagInput.trim()) return [];
      const lowerInput = tagInput.toLowerCase();
      return availableTags.filter(t => 
          t.toLowerCase().includes(lowerInput) && !editedTags.includes(t)
      );
  }, [tagInput, availableTags, editedTags]);

  const handleAddSubProject = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (newSubProjectName.trim()) {
      onAddProject(newSubProjectName.trim(), project.id);
      setNewSubProjectName('');
      setIsAddingSub(false);
      setIsExpanded(true);
    }
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (newTaskName.trim()) {
      onAddTask(newTaskName.trim(), project.id);
      setNewTaskName('');
      setIsAddingTask(false);
      if (selectedProjectId !== project.id) {
        onSelectProject(project.id);
      }
    }
  };
  
  const handleDelete = (e: React.MouseEvent) => {
      e.stopPropagation();
      onInitiateDelete(project);
  }
  
  const handleDragStart = (e: React.DragEvent) => {
    e.stopPropagation();
    e.dataTransfer.setData('projectId', project.id);
    e.dataTransfer.effectAllowed = 'move';
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    
    const taskId = e.dataTransfer.getData('taskId');
    if (taskId) {
        onReassignTask(taskId, project.id);
        return;
    }

    const projectId = e.dataTransfer.getData('projectId');
    if (projectId && projectId !== project.id) {
        onReassignProject(projectId, project.id);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };
  
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleSelectAndToggle = () => {
    if (isEditing) return;
    onSelectProject(project.id);
    if (hasChildren && !searchQuery && !statusFilter) {
      setIsExpanded(prev => !prev);
    }
  };

  const handleStartEditing = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditedName(project.name);
    setEditedTags(project.tags || []);
    setTagInput('');
    setIsEditing(true);
  };

  const handleUpdate = () => {
    let finalTags = [...editedTags];
    // If user left some text in the tag input, try to add it as a tag
    if (tagInput.trim() && !finalTags.includes(tagInput.trim())) {
        finalTags.push(tagInput.trim());
    }

    if (editedName.trim()) {
      onUpdateProject(project.id, editedName.trim(), finalTags);
    }
    setIsEditing(false);
    setTagInput('');
  };
  
  const handleCancelEdit = () => {
    setEditedName(project.name);
    setEditedTags(project.tags || []);
    setTagInput('');
    setIsEditing(false);
  };

  const handleEditFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleUpdate();
  };

  const handleAddTag = (tag: string) => {
      if (tag && !editedTags.includes(tag)) {
          setEditedTags([...editedTags, tag]);
      }
      setTagInput('');
      setShowTagSuggestions(false);
  };

  const handleRemoveTag = (tagToRemove: string) => {
      setEditedTags(editedTags.filter(t => t !== tagToRemove));
  };

  const handleTagInputKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          if (tagInput.trim()) {
              handleAddTag(tagInput.trim());
          } else {
              // If input is empty, enter key submits the form
              handleUpdate();
          }
      } else if (e.key === 'Backspace' && !tagInput && editedTags.length > 0) {
          // Remove last tag on backspace if input is empty
          handleRemoveTag(editedTags[editedTags.length - 1]);
      }
  };

  const config = statusConfig[project.status];
  const iconColor = selectedProjectId === project.id ? 'text-blue-800' : config.color;

  // If searching or filtering, dim items that aren't a direct match (parents of matches)
  const isDimmed = (!!searchQuery || !!statusFilter) && directMatches ? !directMatches.has(project.id) : false;

  return (
    <div>
      <div
        onClick={handleSelectAndToggle}
        draggable
        onDragStart={handleDragStart}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        className={`flex items-start justify-between p-2 rounded-lg cursor-pointer group transition-all duration-150
            ${isDragOver ? 'bg-blue-100 ring-2 ring-blue-400 ring-dashed' : 
            selectedProjectId === project.id ? 'bg-blue-200 text-blue-800' : 
            project.is_favorite ? 'bg-amber-50 hover:bg-amber-100' : 'hover:bg-slate-200'}
            ${(project.status === ProjectStatus.Archived || project.status === ProjectStatus.OnHold) ? 'opacity-80 hover:opacity-100' : ''}
            ${isDimmed ? 'opacity-50 hover:opacity-100' : ''}
            `}
        style={{ paddingLeft: `${level * 1.5 + 0.5}rem` }}
      >
        <div className="flex items-start gap-2 flex-grow min-w-0">
          <div className="mt-0.5 flex items-center">
            {hasChildren ? (
                <Icon name={showExpanded ? 'chevron-down' : 'chevron-right'} className="w-4 h-4 text-slate-500 flex-shrink-0" />
            ) : (
                <div className="w-4 flex-shrink-0"></div>
            )}
          </div>
          <Icon name={showExpanded && hasChildren ? 'folder-open' : config.icon} className={`w-5 h-5 ${iconColor} flex-shrink-0 mt-0.5`} />
          
          {isEditing ? (
            <form onSubmit={handleEditFormSubmit} className="flex-grow flex flex-col gap-2 mt-0.5 p-1 bg-white rounded shadow-sm border border-blue-200" onClick={e => e.stopPropagation()}>
              <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-0.5">Name</label>
                  <input
                    type="text"
                    value={editedName}
                    onChange={e => setEditedName(e.target.value)}
                    onKeyDown={e => e.key === 'Escape' && handleCancelEdit()}
                    autoFocus
                    placeholder="Project Name"
                    className="w-full bg-slate-50 border border-slate-300 rounded px-1 py-0.5 text-sm focus:ring-1 focus:ring-blue-500 focus:outline-none"
                  />
              </div>
              <div className="relative">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-0.5">Tags</label>
                  <div className="w-full bg-slate-50 border border-slate-300 rounded px-1 py-1 min-h-[28px] flex flex-wrap gap-1 items-center">
                      {editedTags.map(tag => (
                          <span key={tag} className="bg-blue-100 text-blue-800 text-[10px] px-1.5 py-0.5 rounded-full flex items-center gap-1">
                              {tag}
                              <button type="button" onClick={() => handleRemoveTag(tag)} className="hover:text-blue-900 focus:outline-none">
                                  <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                                      <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                  </svg>
                              </button>
                          </span>
                      ))}
                      <input
                        type="text"
                        value={tagInput}
                        onChange={e => {
                            setTagInput(e.target.value);
                            setShowTagSuggestions(true);
                        }}
                        onKeyDown={handleTagInputKeyDown}
                        onFocus={() => setShowTagSuggestions(true)}
                        onBlur={() => setTimeout(() => setShowTagSuggestions(false), 200)} // Delay to allow click
                        placeholder={editedTags.length === 0 ? "Add tags..." : ""}
                        className="bg-transparent outline-none flex-grow text-xs min-w-[60px] text-slate-700 placeholder-slate-400"
                      />
                  </div>
                  {showTagSuggestions && tagSuggestions.length > 0 && (
                      <ul className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded shadow-lg z-50 max-h-24 overflow-y-auto">
                          {tagSuggestions.map(suggestion => (
                              <li 
                                  key={suggestion}
                                  onMouseDown={(e) => { e.preventDefault(); handleAddTag(suggestion); }}
                                  className="px-2 py-1 text-xs hover:bg-blue-50 cursor-pointer text-slate-700"
                              >
                                  {suggestion}
                              </li>
                          ))}
                      </ul>
                  )}
              </div>
              <div className="flex gap-2 pt-1">
                  <button type="button" onClick={handleUpdate} className="text-xs bg-blue-500 text-white px-2 py-1 rounded hover:bg-blue-600">Save</button>
                  <button type="button" onClick={handleCancelEdit} className="text-xs bg-slate-100 text-slate-700 px-2 py-1 rounded hover:bg-slate-200">Cancel</button>
              </div>
            </form>
          ) : (
            <div className="flex flex-col min-w-0">
                 <div className="flex items-center gap-1">
                    <span className="flex-grow line-clamp-2 font-medium leading-tight break-words" title={project.name}>{project.name}</span>
                 </div>
                 {project.tags && project.tags.length > 0 && (
                     <div className="flex flex-wrap gap-1 mt-1">
                         {project.tags.map(tag => (
                             <span key={tag} className="text-[10px] bg-slate-100/50 border border-slate-300/50 px-1 rounded text-slate-500 truncate max-w-[100px]">
                                 {tag}
                             </span>
                         ))}
                     </div>
                 )}
            </div>
          )}
        </div>

        {!isEditing && (
             <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 self-start">
                <button onClick={(e) => { e.stopPropagation(); setIsAddingTask(true); }} className="p-1 rounded hover:bg-slate-300" title="Add task">
                    <Icon name="document-add" className="w-4 h-4" />
                </button>
                <button onClick={handleStartEditing} className="p-1 rounded hover:bg-slate-300" title="Edit name & tags">
                    <Icon name="edit" className="w-4 h-4" />
                </button>
                <button
                    onClick={(e) => { e.stopPropagation(); onToggleProjectFavorite(project.id, !project.is_favorite); }}
                    className={`p-1 rounded hover:bg-slate-300 ${project.is_favorite ? 'text-amber-400 opacity-100' : 'text-slate-400'}`}
                    title={project.is_favorite ? "Unmark importance" : "Mark as Important"}
                >
                    <Icon name="star" className={`w-4 h-4 ${project.is_favorite ? 'fill-current' : ''}`} />
                </button>
                <button onClick={(e) => { e.stopPropagation(); setIsAddingSub(true); }} className="p-1 rounded hover:bg-slate-300" title="Add sub-project">
                    <Icon name="plus" className="w-4 h-4" />
                </button>
                <button onClick={handleDelete} className="p-1 rounded hover:bg-red-200" title="Delete project">
                    <Icon name="trash" className="w-4 h-4 text-red-600" />
                </button>
                <div className="relative">
                    <button
                        onClick={(e) => {
                        e.stopPropagation();
                        setIsStatusMenuOpen(prev => !prev);
                        }}
                        className="p-1 rounded hover:bg-slate-300"
                        title="Change status"
                    >
                        <Icon name="dots-vertical" className="w-4 h-4" />
                    </button>
                    {isStatusMenuOpen && (
                        <div 
                        ref={statusMenuRef}
                        className="absolute right-0 top-full mt-1 z-20 w-40 bg-white rounded-md shadow-lg border border-slate-200"
                        >
                            <p className="px-3 py-1 text-xs font-semibold text-slate-500 border-b border-slate-100">Set status</p>
                            <ul>
                            {Object.values(ProjectStatus).map(status => (
                                <li key={status}>
                                <button
                                    onClick={(e) => {
                                    e.stopPropagation();
                                    onUpdateProjectStatus(project.id, status);
                                    setIsStatusMenuOpen(false);
                                    }}
                                    className="w-full text-left px-3 py-1.5 text-sm hover:bg-slate-100 flex items-center gap-2"
                                >
                                    <div className="w-4">
                                        {project.status === status && <Icon name="check" className="w-4 h-4 text-blue-500" />}
                                    </div>
                                    <span className="flex-1">{statusConfig[status].label}</span>
                                </button>
                                </li>
                            ))}
                            </ul>
                        </div>
                    )}
                    </div>
                </div>
        )}
      </div>
       {isAddingTask && (
        <form onSubmit={handleAddTask} style={{ paddingLeft: `${(level + 1) * 1.5 + 0.5}rem` }} className="py-1">
          <input
            type="text"
            autoFocus
            value={newTaskName}
            onChange={(e) => setNewTaskName(e.target.value)}
            onBlur={() => setIsAddingTask(false)}
            onKeyDown={e => e.key === 'Escape' && setIsAddingTask(false)}
            placeholder="New task..."
            className="w-full px-2 py-1 text-sm bg-white border rounded"
          />
        </form>
      )}
      {isAddingSub && (
        <form onSubmit={handleAddSubProject} style={{ paddingLeft: `${(level + 1) * 1.5 + 0.5}rem` }} className="py-1">
          <input
            type="text"
            autoFocus
            value={newSubProjectName}
            onChange={(e) => setNewSubProjectName(e.target.value)}
            onBlur={() => setIsAddingSub(false)}
            onKeyDown={e => e.key === 'Escape' && setIsAddingSub(false)}
            placeholder="New sub-project..."
            className="w-full px-2 py-1 text-sm bg-white border rounded"
          />
        </form>
      )}
      {showExpanded && hasChildren && (
        <div>
          {childProjects.map(child => (
            <ProjectItem
              key={child.id}
              project={child}
              allProjects={allProjects}
              availableTags={availableTags}
              level={level + 1}
              selectedProjectId={selectedProjectId}
              onSelectProject={onSelectProject}
              onAddProject={onAddProject}
              onDeleteProject={onDeleteProject}
              onUpdateProject={onUpdateProject}
              onUpdateProjectStatus={onUpdateProjectStatus}
              onToggleProjectFavorite={onToggleProjectFavorite}
              onAddTask={onAddTask}
              onReassignTask={onReassignTask}
              onReassignProject={onReassignProject}
              onInitiateDelete={onInitiateDelete}
              searchQuery={searchQuery}
              statusFilter={statusFilter}
              directMatches={directMatches}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const ProjectView: React.FC<ProjectViewProps> = ({ projects, tasks, onCollapse, ...props }) => {
  const [isAdding, setIsAdding] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [isRootDragOver, setIsRootDragOver] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | null>(null);

  const projectsById = useMemo(() => new Map(projects.map(p => [p.id, p])), [projects]);
  const availableTags = useMemo(() => getAllUniqueTags(projects), [projects]);

  // Calculate counts for each status, with specialized logic for 'Open'
  const projectCounts = useMemo(() => {
      const counts = {
          [ProjectStatus.Open]: 0,
          [ProjectStatus.NotStarted]: 0,
          [ProjectStatus.OnHold]: 0,
          [ProjectStatus.Archived]: 0,
      };
      projects.forEach(p => {
          if (p.status === ProjectStatus.Open) {
             // Open status count requires: active project AND incomplete tasks
             const hasIncomplete = tasks.some(t => t.project_id === p.id && t.status !== TaskStatus.Done);
             if (hasIncomplete) {
                 counts[ProjectStatus.Open]++;
             }
          } else if (counts[p.status] !== undefined) {
              counts[p.status]++;
          }
      });
      return counts;
  }, [projects, tasks]);

  const { projectsToDisplay, directMatches } = useMemo(() => {
    if (!searchQuery.trim() && !statusFilter) {
      return { projectsToDisplay: projects, directMatches: null };
    }
    
    const lowerCaseQuery = searchQuery.toLowerCase();
    const matchingIds = new Set<string>();
    
    for (const project of projects) {
      const matchesSearch = !searchQuery || project.name.toLowerCase().includes(lowerCaseQuery);
      let matchesFilter = !statusFilter;

      if (statusFilter) {
        if (statusFilter === ProjectStatus.Open) {
             // Open filter strictly requires: active project AND incomplete tasks
             const hasIncomplete = tasks.some(t => t.project_id === project.id && t.status !== TaskStatus.Done);
             matchesFilter = project.status === ProjectStatus.Open && hasIncomplete;
        } else {
             matchesFilter = project.status === statusFilter;
        }
      }

      if (matchesSearch && matchesFilter) {
        matchingIds.add(project.id);
      }
    }

    const displayIds = new Set<string>(matchingIds);
    // Expand parents for matched items so they are visible in the tree
    for (const id of matchingIds) {
      let current = projectsById.get(id);
      while (current && current.parent_id) {
        displayIds.add(current.parent_id);
        current = projectsById.get(current.parent_id);
      }
    }
    
    return { 
        projectsToDisplay: projects.filter(p => displayIds.has(p.id)), 
        directMatches: matchingIds 
    };
  }, [searchQuery, statusFilter, projects, projectsById, tasks]);
  
  const rootProjects = projectsToDisplay.filter(p => p.parent_id === null).sort(sortProjects);

  const isEmpty = rootProjects.length === 0 && !searchQuery.trim() && !statusFilter;

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (newProjectName.trim()) {
      props.onAddProject(newProjectName.trim(), null);
      setNewProjectName('');
      setIsAdding(false);
    }
  };

  const handleInitiateDelete = (project: Project) => {
    setProjectToDelete(project);
  };

  const confirmDelete = () => {
    if (projectToDelete) {
      props.onDeleteProject(projectToDelete.id);
      setProjectToDelete(null);
    }
  };

  const cancelDelete = () => {
    setProjectToDelete(null);
  };
  
  const handleRootDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsRootDragOver(false);
    const projectId = e.dataTransfer.getData('projectId');
    const taskId = e.dataTransfer.getData('taskId');
    if (projectId && !taskId) { // It's a project, not a task
        props.onReassignProject(projectId, null);
    }
  };

  const handleRootDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsRootDragOver(true);
  };
  
  const handleRootDragLeave = (e: React.DragEvent) => {
    setIsRootDragOver(false);
  };

  const toggleStatusFilter = (status: ProjectStatus) => {
      setStatusFilter(prev => prev === status ? null : status);
  };

  return (
    <div className="h-full bg-slate-50 border-r border-slate-200 p-4 flex flex-col">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-bold text-slate-800">Projects</h2>
        <button onClick={onCollapse} className="p-1 rounded-full hover:bg-slate-200 -mr-1" title="Collapse projects panel">
          <Icon name="panel-left-close" className="w-5 h-5 text-slate-600" />
        </button>
      </div>

      {/* Status Overview / Filters */}
      <div className="grid grid-cols-3 gap-2 mb-4">
          {[ProjectStatus.Open, ProjectStatus.NotStarted, ProjectStatus.OnHold].map(status => (
              <button
                key={status}
                onClick={() => toggleStatusFilter(status)}
                className={`flex flex-col items-center justify-center p-2 rounded-lg border transition-all
                    ${statusFilter === status 
                        ? `${statusConfig[status].bg} border-current ring-1` 
                        : 'bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                    }
                    ${statusFilter === status ? statusConfig[status].color : 'text-slate-600'}
                `}
                title={status === ProjectStatus.Open ? "Active projects with incomplete tasks" : ""}
              >
                  <span className="text-xs font-bold uppercase">{statusConfig[status].label}</span>
                  <span className="text-lg font-bold">{projectCounts[status]}</span>
              </button>
          ))}
      </div>

      <div className="mb-4 relative">
        <input
          type="text"
          placeholder="Search projects..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-8 pr-2 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
        />
        <div className="absolute inset-y-0 left-0 flex items-center pl-2.5 pointer-events-none">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
        </div>
      </div>

      {/* Active Filter Indicator */}
      {statusFilter && (
          <div className="mb-2 flex items-center justify-between text-xs bg-blue-50 text-blue-700 px-2 py-1 rounded border border-blue-100">
              <span>Filtering by: <strong>{statusConfig[statusFilter].label}</strong></span>
              <button onClick={() => setStatusFilter(null)} className="hover:text-blue-900 font-bold">Clear</button>
          </div>
      )}

      <div 
        className={`flex-grow overflow-y-auto space-y-1 p-1 -m-1 rounded-lg transition-colors ${isRootDragOver ? 'bg-blue-100 ring-2 ring-blue-400 ring-dashed' : ''}`}
        onDrop={handleRootDrop}
        onDragOver={handleRootDragOver}
        onDragLeave={handleRootDragLeave}
      >
        {rootProjects.length > 0 ? (
          rootProjects.map(project => (
            <ProjectItem 
              key={project.id} 
              project={project} 
              allProjects={projectsToDisplay} 
              availableTags={availableTags}
              level={0} 
              {...props} 
              onInitiateDelete={handleInitiateDelete}
              searchQuery={searchQuery}
              statusFilter={statusFilter}
              directMatches={directMatches}
            />
          ))
        ) : (
           <div className="text-center text-slate-500 pt-10">
            <p>
                {searchQuery || statusFilter ? 'No projects match your filter.' : 'Create a project to get started.'}
            </p>
          </div>
        )}
        {isAdding && (
          <form onSubmit={handleAddProject} className="mt-1">
            <input
              type="text"
              autoFocus
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              onBlur={() => setIsAdding(false)}
              onKeyDown={e => e.key === 'Escape' && setIsAdding(false)}
              placeholder="New project name..."
              className="w-full px-2 py-1 text-sm bg-white border rounded"
            />
          </form>
        )}
      </div>
       <button onClick={() => setIsAdding(true)} className={`mt-4 flex items-center justify-center gap-2 w-full p-2 text-sm font-semibold rounded-lg transition-colors ${isEmpty ? 'bg-blue-600 text-white hover:bg-blue-700 shadow' : 'text-slate-600 hover:bg-slate-200'}`}>
        <Icon name="plus" className="w-4 h-4" />
        Add Project
      </button>

      {projectToDelete && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-lg p-6 w-full max-w-sm">
            <div className="flex items-start gap-3">
              <div className="mt-1">
                <Icon name="trash" className="w-6 h-6 text-red-500" />
              </div>
              <div className="flex-1">
                <h2 className="text-lg font-semibold text-slate-900">Delete "{projectToDelete.name}"?</h2>
                <p className="mt-1 text-sm text-slate-600">
                  This will permanently delete this project, all its sub-projects, and all related tasks.
                  This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={cancelDelete}
                className="px-4 py-2 text-sm rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="px-4 py-2 text-sm rounded-lg bg-red-600 text-white hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
