
import React, { useState, useMemo } from 'react';
import { 
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend, 
  BarChart, Bar, XAxis, YAxis, CartesianGrid 
} from 'recharts';
import { Task, Project } from '../types';
import { Icon } from './Icons';

interface TaskDistributionChartProps {
  tasks: Task[];
  projects: Project[];
  mode: 'project' | 'tag';
}

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#6366f1', '#14b8a6', '#f97316', '#84cc16'];

export const TaskDistributionChart: React.FC<TaskDistributionChartProps> = ({ tasks, projects, mode }) => {
  const [chartType, setChartType] = useState<'bar' | 'pie'>('bar');

  const rawData = useMemo(() => {
    const counts: Record<string, number> = {};

    // Create a map for efficient project lookup
    // Explicitly type Map and cast entries to tuples to prevent 'unknown' type inference
    const projectMap = new Map<string, Project>(projects.map(p => [p.id, p] as [string, Project]));

    const getEffectiveTags = (projectId: string): string[] => {
        let currentId: string | null | undefined = projectId;
        // Safety valve for max depth to prevent infinite loops in case of data corruption
        let depth = 0;
        const MAX_DEPTH = 20;

        while (currentId && depth < MAX_DEPTH) {
            const project = projectMap.get(currentId);
            if (!project) break;
            
            if (project.tags && project.tags.length > 0) {
                return project.tags;
            }
            currentId = project.parent_id;
            depth++;
        }
        return [];
    };

    if (mode === 'project') {
      tasks.forEach(task => {
        const project = projectMap.get(task.project_id);
        const name = project ? project.name : 'Unknown Project';
        counts[name] = (counts[name] || 0) + 1;
      });
    } else {
      tasks.forEach(task => {
        const tags = getEffectiveTags(task.project_id);
        
        if (tags.length > 0) {
          tags.forEach(tag => {
            counts[tag] = (counts[tag] || 0) + 1;
          });
        } else {
          counts['Untagged'] = (counts['Untagged'] || 0) + 1;
        }
      });
    }

    return Object.entries(counts)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [tasks, projects, mode]);

  // Group small items for Pie Chart to prevent clutter
  const pieData = useMemo(() => {
    if (rawData.length <= 6) return rawData;
    const topItems = rawData.slice(0, 6);
    const otherCount = rawData.slice(6).reduce((sum, item) => sum + item.value, 0);
    return [...topItems, { name: 'Others', value: otherCount }];
  }, [rawData]);

  const barData = rawData;

  if (barData.length === 0) {
    return (
        <div className="h-32 flex items-center justify-center text-slate-400 bg-slate-50/50 border-2 border-dashed border-slate-200 rounded-lg text-sm">
            No completed tasks in this range
        </div>
    );
  }

  // Reduced item height and min height
  const itemHeight = 35; 
  const barChartHeight = Math.max(200, barData.length * itemHeight);

  return (
    <div className="w-full bg-white p-3 rounded-xl shadow-sm border border-slate-200 relative">
      <div className="flex items-center justify-between mb-3">
         <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
            <Icon name="filter" className="w-3 h-3 text-slate-400" />
            {mode === 'project' ? 'Distribution by Project' : 'Distribution by Tag'}
         </h3>
         
         {/* Chart Type Toggles */}
         <div className="flex bg-slate-100 rounded-lg p-0.5 border border-slate-200">
            <button 
                onClick={() => setChartType('bar')} 
                className={`p-1 rounded-md transition-all ${chartType === 'bar' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}
                title="Bar Chart"
            >
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>
            </button>
            <button 
                onClick={() => setChartType('pie')} 
                className={`p-1 rounded-md transition-all ${chartType === 'pie' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}
                title="Pie Chart"
            >
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.21 15.89A10 10 0 1 1 8 2.83"></path><path d="M22 12A10 10 0 0 0 12 2v10z"></path></svg>
            </button>
         </div>
      </div>

      {/* Reduced max height to 300px to trigger scrolling earlier */}
      <div className="overflow-y-auto custom-scrollbar pr-2" style={{ maxHeight: '300px' }}>
        {chartType === 'pie' ? (
            <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                    <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={80}
                        paddingAngle={3}
                        dataKey="value"
                    >
                        {pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.name === 'Others' ? '#cbd5e1' : COLORS[index % COLORS.length]} stroke="fff" strokeWidth={2} />
                        ))}
                    </Pie>
                    <Tooltip 
                        contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} 
                    />
                    <Legend 
                        layout="vertical" 
                        verticalAlign="middle" 
                        align="right"
                        iconType="circle"
                        wrapperStyle={{ fontSize: '11px', color: '#475569' }}
                    />
                    </PieChart>
                </ResponsiveContainer>
            </div>
        ) : (
            <div style={{ height: barChartHeight, minHeight: '200px' }}>
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                        layout="vertical"
                        data={barData}
                        margin={{ top: 5, right: 30, left: 10, bottom: 5 }}
                    >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                    <XAxis type="number" hide />
                    <YAxis 
                        type="category" 
                        dataKey="name" 
                        width={130}
                        tick={{fontSize: 11, fill: '#475569', fontWeight: 500}}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(val) => val.length > 18 ? `${val.slice(0, 18)}...` : val}
                    />
                    <Tooltip 
                        cursor={{ fill: '#f8fafc' }}
                        contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                    />
                    <Bar dataKey="value" radius={[0, 3, 3, 0]} barSize={18} animationDuration={500}>
                         {barData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                         ))}
                    </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
        )}
      </div>
    </div>
  );
};
