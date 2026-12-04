"use client";

import React, { useEffect, useState } from "react";
import MetricCard from "./MetricCard";
import { getMyAnalytics, type TeacherAnalyticsData } from "@/services/teachingService";
import { GridIcon, GroupIcon, CheckCircleIcon, TaskIcon } from "@/icons";

export default function TeacherAnalytics() {
  const [counts, setCounts] = useState<TeacherAnalyticsData>({
    total_classes: 0,
    total_students: 0,
    total_assignments: 0,
    avg_attendance: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;

    const loadCounts = async () => {
      try {
        const data = await getMyAnalytics();
        if (alive) {
          setCounts(data);
          setError(null);
        }
      } catch (err: any) {
        if (alive) {
          setError(err?.message || "Failed to load metrics");
        }
      } finally {
        if (alive) setLoading(false);
      }
    };

    void loadCounts();

    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="mb-8">
      <h3 className="mb-4 text-sm font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
        Your Overview
      </h3>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="My Classes"
          value={counts.total_classes}
          loading={loading}
          error={error}
          icon={<GridIcon className="size-6" />}
        />
        <MetricCard
          title="Total Students"
          value={counts.total_students}
          loading={loading}
          error={error}
          icon={<GroupIcon className="size-6" />}
        />
        <MetricCard
          title="Avg Attendance"
          value={`${counts.avg_attendance}%`}
          loading={loading}
          error={error}
          icon={<CheckCircleIcon className="size-6" />}
        />
        <MetricCard
          title="Total Assignments"
          value={counts.total_assignments}
          loading={loading}
          error={error}
          icon={<TaskIcon className="size-6" />}
        />
      </div>
    </div>
  );
}
