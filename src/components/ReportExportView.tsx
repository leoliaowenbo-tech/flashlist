import React, { useState } from 'react';
import { Task } from '../types';
import { DailyReportView } from './DailyReportView';
import { WeeklyReportView } from './WeeklyReportView';
import { MonthlyReportView } from './MonthlyReportView';

export type ReportTabType = 'daily' | 'weekly' | 'monthly';

interface ReportExportViewProps {
  tasks: Task[];
  initialTab?: ReportTabType;
  onBackToTasks?: () => void;
}

export const ReportExportView: React.FC<ReportExportViewProps> = ({
  tasks,
  initialTab = 'daily',
  onBackToTasks,
}) => {
  const [activeTab, setActiveTab] = useState<ReportTabType>(initialTab);

  return (
    <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
      {activeTab === 'daily' ? (
        <DailyReportView
          tasks={tasks}
          onBackToTasks={onBackToTasks}
          onSwitchToWeekly={() => setActiveTab('weekly')}
          onSwitchToMonthly={() => setActiveTab('monthly')}
        />
      ) : activeTab === 'weekly' ? (
        <WeeklyReportView
          tasks={tasks}
          onBackToTasks={onBackToTasks}
          onSwitchToDaily={() => setActiveTab('daily')}
          onSwitchToMonthly={() => setActiveTab('monthly')}
        />
      ) : (
        <MonthlyReportView
          tasks={tasks}
          onBackToTasks={onBackToTasks}
          onSwitchToDaily={() => setActiveTab('daily')}
          onSwitchToWeekly={() => setActiveTab('weekly')}
        />
      )}
    </div>
  );
};
