
import React, { useState, useEffect, useMemo } from 'react';
import { Project, Task, TaskStatus } from '../types';
import { Icon } from './Icons';

interface DiscussionModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Project[];
  tasks: Task[];
  discussionQueue: Set<string>;
  onRemoveFromQueue: (taskId: string) => void;
  onClearQueue: () => void;
}

export const ReportGeneratorModal: React.FC<DiscussionModalProps> = ({
  isOpen,
  onClose,
  projects,
  tasks,
  discussionQueue,
  onRemoveFromQueue,
  onClearQueue,
}) => {
  const [reportText, setReportText] = useState('');

  // Get full task objects for items in the queue
  const selectedTasks = useMemo(() => {
    return tasks.filter(t => discussionQueue.has(t.id));
  }, [tasks, discussionQueue]);

  const groupedTasks = useMemo(() => {
    const groups: Record<string, Task[]> = {};
    selectedTasks.forEach(task => {
        const project = projects.find(p => p.id === task.project_id);
        const projectName = project ? project.name : 'Unknown Project';
        if (!groups[projectName]) groups[projectName] = [];
        groups[projectName].push(task);
    });
    return groups;
  }, [selectedTasks, projects]);

  // Auto-generate report text when selection changes
  useEffect(() => {
    if (selectedTasks.length === 0) {
        setReportText('No tasks gathered for discussion yet.\n\nUse the chat icon on tasks (active or completed) to flag them here.');
        return;
    }

    const dateStr = new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    let text = `📅 STATUS REPORT - ${dateStr}\n\n`;

    Object.entries(groupedTasks).forEach(([projectName, projectTasks]) => {
        // Split tasks into "Completed" and "Active/Discussion"
        const completedTasks = projectTasks.filter(t => t.status === TaskStatus.Done);
        const activeTasks = projectTasks.filter(t => t.status !== TaskStatus.Done);

        text += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
        text += `📁 PROJECT: ${projectName.toUpperCase()}\n`;
        text += `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`;
        
        // Section 1: Achievements
        if (completedTasks.length > 0) {
            text += `\n✅ COMPLETED / ACHIEVEMENTS\n`;
            completedTasks.forEach(task => {
                const dateClosed = task.closed_at 
                    ? new Date(task.closed_at).toLocaleDateString(undefined, {month:'numeric', day:'numeric'}) 
                    : '';
                text += `• ${task.title.trim()} (Done: ${dateClosed})\n`;
                
                // Include brief notes for completed tasks
                if (task.details && task.details.trim().length > 0) {
                     const cleanDetails = task.details.trim().split('\n')[0]; // First line only for brevity
                     text += `  └─ Note: ${cleanDetails}\n`;
                }

                // Explicit "To Discuss" section for completed tasks if they have pending follow-ups
                const pendingFollowUps = task.follow_ups.filter(f => !f.completed);
                if (pendingFollowUps.length > 0) {
                    text += `  👉 OPEN ACTION ITEMS (Follow-up):\n`;
                    pendingFollowUps.forEach(fu => {
                        text += `     [ ] ${fu.text}\n`;
                    });
                }
            });
        }

        // Section 2: Updates, Blockers, Discussion
        if (activeTasks.length > 0) {
            text += `\n🚧 UPDATES & DISCUSSION ITEMS\n`;
            activeTasks.forEach(task => {
                const isBlocker = task.status === TaskStatus.Waiting;
                const statusLabel = task.status === TaskStatus.InProgress ? 'IN PROGRESS' : task.status === TaskStatus.Waiting ? 'BLOCKED' : 'TODO';
                const priorityMarker = task.is_priority ? '⭐ ' : '';
                const blockerMarker = isBlocker ? '⛔ ' : '';
                
                text += `\n• ${blockerMarker}${priorityMarker}${task.title.trim()} [${statusLabel}]\n`;
                
                // Include Full Context (indented)
                if (task.details && task.details.trim()) {
                    const detailsLines = task.details.trim().split('\n');
                    text += `  📝 Context:\n`;
                    detailsLines.forEach(line => {
                        text += `     ${line}\n`;
                    });
                }

                // Explicit "To Discuss" section based on pending follow-ups
                const pendingFollowUps = task.follow_ups.filter(f => !f.completed);
                if (pendingFollowUps.length > 0) {
                    text += `  👉 OPEN ACTION ITEMS:\n`;
                    pendingFollowUps.forEach(fu => {
                        text += `     [ ] ${fu.text}\n`;
                    });
                }
            });
        }
        
        text += '\n\n';
    });

    setReportText(text);
  }, [groupedTasks, selectedTasks]);


  const copyToClipboard = () => {
    navigator.clipboard.writeText(reportText);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl flex flex-col max-h-[90vh] h-[800px] animate-fade-in overflow-hidden" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex justify-between items-center px-6 py-4 border-b border-slate-200 bg-white">
            <div className="flex items-center gap-3">
                <div className="bg-indigo-100 p-2 rounded-lg text-indigo-600">
                    <Icon name="chat" className="w-6 h-6" />
                </div>
                <div>
                    <h2 className="text-xl font-bold text-slate-900">Discussion & Updates</h2>
                    <p className="text-sm text-slate-500">Gather completed achievements and active blockers here.</p>
                </div>
            </div>
            <button onClick={onClose} className="p-2 rounded-full hover:bg-slate-100 text-slate-500 transition-colors">
                <Icon name="close" className="w-6 h-6" />
            </button>
        </div>

        <div className="flex flex-grow overflow-hidden">
            {/* Left Column: Selected Items List */}
            <div className="w-1/3 border-r border-slate-200 bg-slate-50/50 flex flex-col min-w-[320px]">
                <div className="px-4 py-3 border-b border-slate-200 flex justify-between items-center bg-slate-50">
                    <h3 className="font-semibold text-slate-700 text-sm uppercase tracking-wide">Selected Items ({selectedTasks.length})</h3>
                    {selectedTasks.length > 0 && (
                        <button onClick={onClearQueue} className="text-xs font-medium text-red-600 hover:text-red-800 hover:underline px-2 py-1 rounded hover:bg-red-50">
                            Clear All
                        </button>
                    )}
                </div>
                <div className="flex-grow overflow-y-auto p-4 space-y-4">
                    {selectedTasks.length === 0 ? (
                        <div className="text-center py-10 text-slate-400">
                            <Icon name="clipboard" className="w-12 h-12 mx-auto mb-2 opacity-50" />
                            <p className="text-sm">No items selected.</p>
                            <p className="text-xs mt-1">Click the chat icon on tasks to add them.</p>
                        </div>
                    ) : (
                        Object.entries(groupedTasks).map(([projectName, items]) => (
                            <div key={projectName} className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
                                <div className="bg-slate-100 px-3 py-2 border-b border-slate-200 flex items-start gap-2">
                                    <Icon name="folder" className="w-4 h-4 text-slate-500 mt-0.5" />
                                    <h4 className="font-bold text-slate-700 text-xs uppercase leading-tight line-clamp-2 break-words">{projectName}</h4>
                                </div>
                                <div className="divide-y divide-slate-100">
                                    {items.map(task => {
                                        const pendingCount = task.follow_ups.filter(f => !f.completed).length;
                                        const isDone = task.status === TaskStatus.Done;
                                        return (
                                            <div key={task.id} className="p-3 flex gap-2 group hover:bg-slate-50">
                                                <div className={`mt-0.5 ${isDone ? 'text-green-500' : 'text-indigo-500'}`}>
                                                    <Icon name={isDone ? "check" : "chat"} className="w-4 h-4" />
                                                </div>
                                                <div className="flex-grow min-w-0">
                                                    <div className="flex justify-between items-start gap-2">
                                                        <p className={`text-sm font-medium leading-snug line-clamp-2 ${isDone ? 'text-slate-500' : 'text-slate-800'}`}>
                                                            {task.title}
                                                        </p>
                                                        <button 
                                                            onClick={() => onRemoveFromQueue(task.id)}
                                                            className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 transition-all"
                                                            title="Remove from report"
                                                        >
                                                            <Icon name="close" className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                    {!isDone && (
                                                        <div className="flex flex-wrap gap-1 mt-1">
                                                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200">
                                                                {task.status === TaskStatus.Waiting ? 'Waiting' : task.status === TaskStatus.InProgress ? 'In Progress' : 'To Do'}
                                                            </span>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* Right Column: Generated Report Preview */}
            <div className="w-2/3 bg-slate-800 flex flex-col">
                 <div className="px-4 py-3 border-b border-slate-700 flex justify-between items-center bg-slate-800">
                    <h3 className="font-semibold text-slate-200 text-sm uppercase tracking-wide flex items-center gap-2">
                        <Icon name="sparkles" className="w-4 h-4 text-yellow-400" />
                        Generated Report Preview
                    </h3>
                    <button 
                        onClick={copyToClipboard}
                        className="flex items-center gap-2 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded shadow transition-colors"
                    >
                        <Icon name="clipboard" className="w-4 h-4" />
                        Copy to Clipboard
                    </button>
                </div>
                <div className="flex-grow p-6 overflow-y-auto custom-scrollbar">
                    <textarea
                        className="w-full h-full bg-transparent text-slate-300 font-mono text-sm resize-none focus:outline-none leading-relaxed"
                        value={reportText}
                        onChange={(e) => setReportText(e.target.value)}
                        spellCheck={false}
                    />
                </div>
            </div>
        </div>
      </div>
    </div>
  );
};
