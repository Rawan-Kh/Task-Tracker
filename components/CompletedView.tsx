
import React, { useState, useMemo } from 'react';
import { Task, Project, TaskStatus } from '../types';
import { Icon } from './Icons';
import { TaskDistributionChart } from './TaskDistributionChart';

interface CompletedViewProps {
  tasks: Task[];
  projects: Project[];
  onSelectTask: (taskId: string) => void;
  selectedTaskId: string | null;
  discussionQueue: Set<string>;
  onToggleDiscussionQueue: (taskId: string) => void;
}

type DateRangeOption = 'this-week' | 'last-week' | 'this-month' | 'last-month' | 'this-quarter' | 'last-quarter' | 'custom';

const DATE_RANGES: { label: string; value: DateRangeOption }[] = [
  { label: 'This Week', value: 'this-week' },
  { label: 'Last Week', value: 'last-week' },
  { label: 'This Month', value: 'this-month' },
  { label: 'Last Month', value: 'last-month' },
  { label: 'This Quarter', value: 'this-quarter' },
  { label: 'Last Quarter', value: 'last-quarter' },
  { label: 'Custom', value: 'custom' },
];

export const CompletedView: React.FC<CompletedViewProps> = ({ 
    tasks, 
    projects, 
    onSelectTask, 
    selectedTaskId,
    discussionQueue,
    onToggleDiscussionQueue
}) => {
  const [dateRange, setDateRange] = useState<DateRangeOption>('this-week');
  const [customStart, setCustomStart] = useState<string>('');
  const [customEnd, setCustomEnd] = useState<string>('');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [showChart, setShowChart] = useState(false);
  const [chartMode, setChartMode] = useState<'project' | 'tag'>('project');

  const getEffectiveDateRange = (): { start: Date | null; end: Date | null } => {
    const now = new Date();
    const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

    switch (dateRange) {
      case 'this-week': {
        // Assuming week starts on Monday
        const d = new Date(now);
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1); 
        const monday = new Date(d.setDate(diff));
        return { start: startOfDay(monday), end: endOfDay(now) };
      }
      case 'last-week': {
        const d = new Date(now);
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1) - 7;
        const lastMonday = new Date(d.setDate(diff));
        const lastSunday = new Date(lastMonday);
        lastSunday.setDate(lastMonday.getDate() + 6);
        return { start: startOfDay(lastMonday), end: endOfDay(lastSunday) };
      }
      case 'this-month': {
        const start = new Date(now.getFullYear(), now.getMonth(), 1);
        return { start: startOfDay(start), end: endOfDay(now) };
      }
      case 'last-month': {
        const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const end = new Date(now.getFullYear(), now.getMonth(), 0);
        return { start: startOfDay(start), end: endOfDay(end) };
      }
      case 'this-quarter': {
        const currQuarter = Math.floor(now.getMonth() / 3);
        const start = new Date(now.getFullYear(), currQuarter * 3, 1);
        return { start: startOfDay(start), end: endOfDay(now) };
      }
      case 'last-quarter': {
        const currQuarter = Math.floor(now.getMonth() / 3);
        const start = new Date(now.getFullYear(), (currQuarter - 1) * 3, 1);
        const end = new Date(now.getFullYear(), currQuarter * 3, 0);
        return { start: startOfDay(start), end: endOfDay(end) };
      }
      case 'custom': {
        return {
          start: customStart ? startOfDay(new Date(customStart)) : null,
          end: customEnd ? endOfDay(new Date(customEnd)) : null,
        };
      }
      default:
        return { start: null, end: null };
    }
  };

  const { start, end } = useMemo(() => getEffectiveDateRange(), [dateRange, customStart, customEnd]);

  const filteredTasks = useMemo(() => {
    return tasks.filter(task => {
      if (task.status !== TaskStatus.Done) return false;
      if (!task.closed_at) return false;
      
      const closedAt = new Date(task.closed_at);
      if (start && closedAt < start) return false;
      if (end && closedAt > end) return false;
      
      return true;
    }).sort((a, b) => new Date(b.closed_at!).getTime() - new Date(a.closed_at!).getTime());
  }, [tasks, start, end]);

  const getProjectName = (projectId: string) => {
    return projects.find(p => p.id === projectId)?.name || 'Unknown Project';
  };

  const groupedFilteredTasks = useMemo(() => {
    const groups: Record<string, Task[]> = {};
    filteredTasks.forEach(task => {
        const pid = task.project_id;
        if (!groups[pid]) groups[pid] = [];
        groups[pid].push(task);
    });
    return groups;
  }, [filteredTasks]);

  const sortedGroupKeys = useMemo(() => {
    return Object.keys(groupedFilteredTasks).sort((a, b) => {
        // Sort by most recent task completion in the group
        const tasksA = groupedFilteredTasks[a];
        const tasksB = groupedFilteredTasks[b];
        const dateA = tasksA[0]?.closed_at ? new Date(tasksA[0].closed_at).getTime() : 0;
        const dateB = tasksB[0]?.closed_at ? new Date(tasksB[0].closed_at).getTime() : 0;
        return dateB - dateA;
    });
  }, [groupedFilteredTasks]);

  const formatDate = (dateString?: string) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString(undefined, { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    });
  };

  const toggleGroup = (projectId: string) => {
    setCollapsedGroups(prev => {
        const newSet = new Set(prev);
        if (newSet.has(projectId)) {
            newSet.delete(projectId);
        } else {
            newSet.add(projectId);
        }
        return newSet;
    });
  };
  
  const hasTags = useMemo(() => {
      return projects.some(p => p.tags && p.tags.length > 0);
  }, [projects]);

  return (
    <div className="h-full bg-slate-50 flex flex-col border-r border-slate-200">
      {/* Header / Filter Bar */}
      <div className="bg-white border-b border-slate-200 p-4 space-y-4">
        <div className="flex items-center justify-between">
           <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <Icon name="archive" className="w-6 h-6 text-slate-600" />
            Completed Tasks ({filteredTasks.length})
          </h2>
          <div className="flex items-center gap-2">
              {showChart && (
                  <div className="flex bg-slate-100 rounded-lg p-1">
                      <button 
                          onClick={() => setChartMode('project')}
                          className={`px-3 py-1 text-xs font-medium rounded ${chartMode === 'project' ? 'bg-white shadow text-blue-600' : 'text-slate-500 hover:bg-slate-200'}`}
                      >
                          By Project
                      </button>
                      <button 
                          onClick={() => setChartMode('tag')}
                          disabled={!hasTags && chartMode !== 'tag'} // Disable if no tags exist, unless already selected
                          className={`px-3 py-1 text-xs font-medium rounded flex items-center gap-1 ${chartMode === 'tag' ? 'bg-white shadow text-blue-600' : 'text-slate-500 hover:bg-slate-200'} ${!hasTags ? 'opacity-50 cursor-not-allowed' : ''}`}
                          title={!hasTags ? "Assign tags to projects to enable this view" : ""}
                      >
                          By Tag
                      </button>
                  </div>
              )}
              <button 
                onClick={() => setShowChart(!showChart)}
                className={`p-2 rounded-lg border transition-colors flex items-center gap-2 text-sm font-medium ${showChart ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}
              >
                  <span className="w-5 h-5 flex items-center justify-center">
                    {/* Simple Bar Chart Icon */}
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                        <line x1="18" y1="20" x2="18" y2="10"></line>
                        <line x1="12" y1="20" x2="12" y2="4"></line>
                        <line x1="6" y1="20" x2="6" y2="14"></line>
                    </svg>
                  </span>
                  {showChart ? 'Hide Chart' : 'Show Chart'}
              </button>
          </div>
        </div>

        <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
                <Icon name="filter" className="w-4 h-4 text-slate-500" />
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Date Range</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <select
                    value={dateRange}
                    onChange={(e) => setDateRange(e.target.value as DateRangeOption)}
                    className="text-sm border border-slate-300 rounded-md px-2 py-1.5 focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white text-slate-700 shadow-sm"
                >
                    {DATE_RANGES.map(option => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                </select>

                {dateRange === 'custom' && (
                    <div className="flex items-center gap-2 animate-fade-in">
                        <input
                            type="date"
                            value={customStart}
                            onChange={(e) => setCustomStart(e.target.value)}
                            className="text-sm bg-white text-slate-700 border border-slate-300 rounded-md px-2 py-1.5 shadow-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                            placeholder="Start"
                        />
                        <span className="text-slate-400">-</span>
                        <input
                            type="date"
                            value={customEnd}
                            onChange={(e) => setCustomEnd(e.target.value)}
                            className="text-sm bg-white text-slate-700 border border-slate-300 rounded-md px-2 py-1.5 shadow-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
                            placeholder="End"
                        />
                    </div>
                )}
            </div>
        </div>
      </div>
      
      {/* Chart Section */}
      {showChart && (
          <div className="p-4 bg-white border-b border-slate-200 animate-fade-in">
              <TaskDistributionChart 
                tasks={filteredTasks} 
                projects={projects} 
                mode={chartMode} 
              />
          </div>
      )}

      {/* List Content */}
      <div className="flex-grow overflow-y-auto p-4 bg-slate-50">
            {filteredTasks.length > 0 ? (
                <div className="space-y-6">
                    {sortedGroupKeys.map(projectId => {
                        const groupTasks = groupedFilteredTasks[projectId];
                        const isCollapsed = collapsedGroups.has(projectId);
                        return (
                            <div key={projectId} className="animate-fade-in">
                                 <div 
                                    onClick={() => toggleGroup(projectId)}
                                    className="flex items-center gap-2 mb-2 px-2 py-1 sticky top-0 z-10 bg-slate-50/95 backdrop-blur-sm hover:bg-slate-100 cursor-pointer rounded transition-colors select-none"
                                 >
                                     <Icon name={isCollapsed ? "chevron-right" : "chevron-down"} className="w-4 h-4 text-slate-500" />
                                     <Icon name="folder" className="w-4 h-4 text-slate-400" />
                                     <h3 className="font-semibold text-slate-700 text-sm">{getProjectName(projectId)}</h3>
                                     <span className="text-xs bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full">{groupTasks.length}</span>
                                </div>
                                {!isCollapsed && (
                                    <div className="space-y-2 pl-3 border-l-2 border-slate-200 ml-2">
                                        {groupTasks.map(task => {
                                            const isInDiscussion = discussionQueue.has(task.id);
                                            return (
                                                <div 
                                                    key={task.id}
                                                    onClick={() => onSelectTask(task.id)}
                                                    className={`p-3 bg-white rounded-lg border cursor-pointer hover:shadow-md transition-all flex items-center justify-between group ${
                                                        selectedTaskId === task.id ? 'border-blue-500 ring-1 ring-blue-500 shadow-sm' : 'border-slate-200 shadow-sm'
                                                    } ${isInDiscussion ? 'bg-indigo-50/40' : ''}`}
                                                >
                                                    <div className="flex items-center gap-3 overflow-hidden flex-grow">
                                                        <div className="flex-shrink-0 text-green-500 bg-green-50 p-1 rounded-full">
                                                            <Icon name="check" className="w-4 h-4" />
                                                        </div>
                                                        <div className="min-w-0 flex-grow">
                                                            <p className={`font-medium truncate ${selectedTaskId === task.id ? 'text-blue-700' : 'text-slate-800'}`}>
                                                                {task.title}
                                                            </p>
                                                        </div>
                                                        
                                                        {/* Discussion Toggle Button - Only visible on hover or if active */}
                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); onToggleDiscussionQueue(task.id); }}
                                                            className={`p-1.5 rounded-md transition-all flex-shrink-0 ${
                                                                isInDiscussion 
                                                                ? 'bg-indigo-100 text-indigo-600 opacity-100' 
                                                                : 'text-slate-300 hover:text-indigo-600 hover:bg-indigo-50 opacity-0 group-hover:opacity-100'
                                                            }`}
                                                            title={isInDiscussion ? "Remove from discussion queue" : "Add to discussion report"}
                                                        >
                                                            <Icon name="chat" className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                    <div className="text-right flex-shrink-0 pl-2">
                                                        <p className="text-xs font-medium text-slate-600">
                                                            {formatDate(task.closed_at)}
                                                        </p>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="h-full flex flex-col items-center justify-center text-slate-400">
                    <Icon name="check" className="w-12 h-12 mb-2 opacity-50" />
                    <p className="text-sm">No completed tasks found for this period.</p>
                </div>
            )}
      </div>
    </div>
  );
};
