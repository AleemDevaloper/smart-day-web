export type TaskBucket = "tasks" | "sectasks" | "othtasks";

export type Task = {
  id: number;
  name: string;
  description: string;
  hasTimeline: boolean;
  from?: string;
  to?: string;
  isPermanent?: boolean;
  date?: string;
  completed?: boolean;
  /** Local date when this recurring task was marked complete. */
  completedDate?: string;
  /** Next time this task should ring, as a unix ms timestamp. */
  alarmAt?: number;
};

export type Settings = {
  dailyReminder: boolean;
  /** 24-hour "HH:MM" */
  dailyReminderTime: string;
  digestAt?: number;
};

export type AlarmMode = "alarm" | "notify";

export type ScheduledAlarm = {
  id: string;
  title: string;
  body: string;
  at: number;
  mode: AlarmMode;
  taskId?: number;
  storageKey?: TaskBucket;
  repeatDaily: boolean;
  /** Clock label used to compute the next day, e.g. "07:30 PM". */
  clock?: string;
};

export type Notice = {
  id: string;
  title: string;
  body: string;
  at: number;
};
