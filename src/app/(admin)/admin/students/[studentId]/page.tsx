"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import PageBreadcrumb from "@/components/common/PageBreadCrumb";
import ComponentCard from "@/components/common/ComponentCard";
import Badge from "@/components/ui/badge/Badge";
import FeedbackBanner, {
  errorMessage,
  type Feedback,
} from "@/components/admin/FeedbackBanner";
import DataTable, { type Column } from "@/components/admin/DataTable";
import DetailField from "@/components/admin/DetailField";
import {
  getStudent,
  getStudentEnrollments,
  getStudentTranscript,
  getStudentSchedule,
  getStudentAttendance,
  getStudentAssignments,
  getStudentAssessments,
} from "@/services/directoryService";
import type {
  StudentDetail,
  StudentEnrollment,
  Transcript,
  TranscriptCourse,
  StudentTimetable,
  StudentAttendanceSummary,
  CourseAttendanceItem,
  StudentAssignmentItem,
  StudentAssessmentsResponse,
  CourseAssessments,
  AssessmentDetailItem,
} from "@/types/academics";
import { DAY_ORDER } from "@/types/academics";
import { toDisplayTime } from "@/lib/timetable";

type TabId =
  | "overview"
  | "personal"
  | "university"
  | "transcript"
  | "courses"
  | "timetable"
  | "attendance"
  | "assignments"
  | "grades";

interface TabConfig {
  id: TabId;
  label: string;
  badge?: string | number;
}

export default function StudentMasterProfilePage() {
  const params = useParams<{ studentId: string }>();
  const studentId = params?.studentId;

  const [activeTab, setActiveTab] = useState<TabId>("overview");

  // Core Data States
  const [student, setStudent] = useState<StudentDetail | null>(null);
  const [enrollments, setEnrollments] = useState<StudentEnrollment[]>([]);
  const [transcript, setTranscript] = useState<Transcript | null>(null);
  const [timetable, setTimetable] = useState<StudentTimetable | null>(null);
  const [attendance, setAttendance] = useState<StudentAttendanceSummary | null>(null);
  const [assignments, setAssignments] = useState<StudentAssignmentItem[]>([]);
  const [assessmentsData, setAssessmentsData] = useState<StudentAssessmentsResponse | null>(null);

  // Loading & Error States
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [tabErrors, setTabErrors] = useState<Record<string, string | null>>({});

  // Fetch all live data in parallel
  useEffect(() => {
    if (!studentId) return;

    let alive = true;

    void (async () => {
      setLoading(true);

      const [
        studentRes,
        enrollmentsRes,
        transcriptRes,
        scheduleRes,
        attendanceRes,
        assignmentsRes,
        assessmentsRes,
      ] = await Promise.allSettled([
        getStudent(studentId),
        getStudentEnrollments(studentId),
        getStudentTranscript(studentId),
        getStudentSchedule(studentId),
        getStudentAttendance(studentId),
        getStudentAssignments(studentId),
        getStudentAssessments(studentId),
      ]);

      if (!alive) return;

      const nextErrors: Record<string, string | null> = {};

      if (studentRes.status === "fulfilled") {
        setStudent(studentRes.value);
        setFeedback(null);
      } else {
        setStudent(null);
        setFeedback({
          variant: "error",
          title: "Could not load student profile",
          message: errorMessage(studentRes.reason, "Student record not found."),
        });
      }

      if (enrollmentsRes.status === "fulfilled") {
        setEnrollments(enrollmentsRes.value || []);
      } else {
        setEnrollments([]);
        nextErrors.enrollments = errorMessage(enrollmentsRes.reason, "Failed to load course enrollments.");
      }

      if (transcriptRes.status === "fulfilled") {
        setTranscript(transcriptRes.value || null);
      } else {
        setTranscript(null);
        nextErrors.transcript = errorMessage(transcriptRes.reason, "Failed to load academic transcript.");
      }

      if (scheduleRes.status === "fulfilled") {
        setTimetable(scheduleRes.value || null);
      } else {
        setTimetable(null);
        nextErrors.timetable = errorMessage(scheduleRes.reason, "Failed to load weekly timetable.");
      }

      if (attendanceRes.status === "fulfilled") {
        setAttendance(attendanceRes.value || null);
      } else {
        setAttendance(null);
        nextErrors.attendance = errorMessage(attendanceRes.reason, "Failed to load attendance records.");
      }

      if (assignmentsRes.status === "fulfilled") {
        setAssignments(assignmentsRes.value || []);
      } else {
        setAssignments([]);
        nextErrors.assignments = errorMessage(assignmentsRes.reason, "Failed to load assignments.");
      }

      if (assessmentsRes.status === "fulfilled") {
        setAssessmentsData(assessmentsRes.value || null);
      } else {
        setAssessmentsData(null);
        nextErrors.assessments = errorMessage(assessmentsRes.reason, "Failed to load assessments.");
      }

      setTabErrors(nextErrors);
      setLoading(false);
    })();

    return () => {
      alive = false;
    };
  }, [studentId]);

  // Derived Metrics & Academic Standing
  const cgpaValue: number | null = transcript?.cgpa != null ? Number(transcript.cgpa) : null;
  const activeEnrollments = enrollments.filter((e) => e.status === "enrolled");

  const getAcademicStanding = (cgpa: number | null) => {
    if (cgpa === null || !transcript || transcript.courses.length === 0) {
      return { label: "—", color: "light" as const };
    }
    if (cgpa >= 3.7) {
      return { label: "Dean's List / Honors", color: "success" as const };
    }
    if (cgpa >= 2.0) {
      return { label: "Good Standing", color: "primary" as const };
    }
    if (cgpa >= 1.7) {
      return { label: "Academic Probation", color: "warning" as const };
    }
    return { label: "Critical Probation", color: "error" as const };
  };

  const standing = getAcademicStanding(cgpaValue);

  // Attendance Overview — no fake fallbacks
  const overallAttendancePct: number | null =
    attendance?.overall?.attendance_percentage != null
      ? Number(attendance.overall.attendance_percentage)
      : null;
  const isExamEligible: boolean | null =
    attendance?.overall?.eligible_for_exam != null
      ? Boolean(attendance.overall.eligible_for_exam)
      : null;

  // Assignment Metrics
  const pendingAssignmentsCount = assignments.filter(
    (a) => a.status === "pending" || a.status === "overdue"
  ).length;

  // Tabs Definition
  const tabs: TabConfig[] = [
    { id: "overview", label: "1. Overview" },
    { id: "personal", label: "2. Personal Info" },
    { id: "university", label: "3. University Info" },
    {
      id: "transcript",
      label: "4. Academic History & Transcript",
      badge: transcript?.courses.length ? `${transcript.courses.length} courses` : undefined,
    },
    {
      id: "courses",
      label: "5. Enrolled Courses",
      badge: activeEnrollments.length,
    },
    { id: "timetable", label: "6. Weekly Timetable" },
    {
      id: "attendance",
      label: "7. Attendance Records",
      badge: overallAttendancePct !== null ? `${overallAttendancePct}%` : undefined,
    },
    {
      id: "assignments",
      label: "8. Assignments & Submissions",
      badge: pendingAssignmentsCount > 0 ? `${pendingAssignmentsCount} due` : undefined,
    },
    { id: "grades", label: "9. Grades & Assessments" },
  ];

  // Group Transcript Courses by Semester
  const coursesBySemester = React.useMemo(() => {
    if (!transcript?.courses) return {};
    const map: Record<string, { courses: TranscriptCourse[]; credits: number; qp: number }> = {};
    for (const c of transcript.courses) {
      const sem = c.semester || "Other";
      if (!map[sem]) {
        map[sem] = { courses: [], credits: 0, qp: 0 };
      }
      map[sem].courses.push(c);
      map[sem].credits += Number(c.credit_hours) || 0;
      map[sem].qp += Number(c.quality_points) || 0;
    }
    return map;
  }, [transcript]);

  // Columns for Enrolled Courses Tab
  const enrollmentColumns: Column<StudentEnrollment>[] = [
    {
      key: "code",
      header: "Course Code",
      render: (row) => (
        <span className="font-semibold text-gray-900 dark:text-white">
          {row.course_code}
        </span>
      ),
    },
    {
      key: "title",
      header: "Title",
      render: (row) => row.course_title,
    },
    {
      key: "credits",
      header: "Credits",
      render: (row) => row.credit_hours ?? "—",
    },
    {
      key: "semester_section",
      header: "Semester · Section",
      render: (row) => `${row.semester} · Sec ${row.section}`,
    },
    {
      key: "instructor",
      header: "Instructor",
      render: (row) => (
        <div>
          <div className="font-medium text-gray-800 dark:text-gray-200">
            {row.teacher_name || "—"}
          </div>
          {row.teacher_email && (
            <div className="text-xs text-gray-400">{row.teacher_email}</div>
          )}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <Badge size="sm" color={row.status === "enrolled" ? "success" : "light"}>
          {row.status === "enrolled" ? "Active" : "Dropped"}
        </Badge>
      ),
    },
  ];

  // Columns for Attendance Records Tab
  const attendanceColumns: Column<CourseAttendanceItem>[] = [
    {
      key: "course",
      header: "Course",
      render: (row) => (
        <div>
          <span className="font-semibold text-gray-900 dark:text-white">
            {row.course_code}
          </span>
          <div className="text-xs text-gray-500 dark:text-gray-400">
            {row.course_title}
          </div>
        </div>
      ),
    },
    {
      key: "section",
      header: "Semester / Sec",
      render: (row) => `${row.semester} · ${row.section}`,
    },
    {
      key: "lectures",
      header: "Total Sessions",
      render: (row) => row.total_lectures,
    },
    {
      key: "present",
      header: "Attended",
      render: (row) => (
        <span className="font-medium text-success-600 dark:text-success-400">
          {row.present}
        </span>
      ),
    },
    {
      key: "absent",
      header: "Absences",
      render: (row) => (
        <span className="font-medium text-error-600 dark:text-error-400">
          {row.absent}
        </span>
      ),
    },
    {
      key: "late",
      header: "Late",
      render: (row) => row.late,
    },
    {
      key: "percentage",
      header: "Attendance %",
      render: (row) => {
        const pct = row.attendance_percentage;
        const colorClass =
          pct >= 85
            ? "text-success-600 dark:text-success-400"
            : pct >= 75
            ? "text-brand-600 dark:text-brand-400"
            : "text-error-600 dark:text-error-400";
        return (
          <div className="space-y-1">
            <span className={`font-bold ${colorClass}`}>{pct}%</span>
            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
              <div
                className={`h-full ${
                  pct >= 75 ? "bg-success-500" : "bg-error-500"
                }`}
                style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
              />
            </div>
          </div>
        );
      },
    },
    {
      key: "eligibility",
      header: "75% Exam Eligibility",
      render: (row) => (
        <Badge size="sm" color={row.eligible_for_exam ? "success" : "error"}>
          {row.eligible_for_exam ? "Eligible" : "Barred (<75%)"}
        </Badge>
      ),
    },
  ];

  // Columns for Assignments Tab
  const assignmentColumns: Column<StudentAssignmentItem>[] = [
    {
      key: "title",
      header: "Assignment & Subject",
      render: (row) => (
        <div>
          <div className="font-semibold text-gray-900 dark:text-white">{row.title}</div>
          <div className="text-xs text-gray-500 dark:text-gray-400">{row.subject}</div>
        </div>
      ),
    },
    {
      key: "type",
      header: "Type",
      render: (row) => (
        <span className="capitalize text-xs font-medium text-gray-600 dark:text-gray-300">
          {row.type}
        </span>
      ),
    },
    {
      key: "due",
      header: "Due Date",
      render: (row) => (
        <span className="text-xs text-gray-700 dark:text-gray-300">
          {row.due ? new Date(row.due).toLocaleDateString() : "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => {
        const color =
          row.status === "done"
            ? "success"
            : row.status === "submitted"
            ? "info"
            : row.status === "overdue"
            ? "error"
            : "warning";
        return (
          <Badge size="sm" color={color as any}>
            {row.status.toUpperCase()}
          </Badge>
        );
      },
    },
    {
      key: "submission",
      header: "Submission",
      render: (row) => (
        <div>
          {row.submitted_at ? (
            <div className="text-xs text-gray-500">
              Submitted: {new Date(row.submitted_at).toLocaleDateString()}
            </div>
          ) : (
            <span className="text-xs text-gray-400">Not submitted</span>
          )}
          {row.file_url && (
            <a
              href={row.file_url}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-medium text-brand-500 hover:underline"
            >
              View File ↗
            </a>
          )}
        </div>
      ),
    },
    {
      key: "score",
      header: "Marks",
      render: (row) => (
        <div className="font-medium text-gray-800 dark:text-gray-200">
          {row.marks !== null ? `${row.marks} / ${row.max_marks}` : `— / ${row.max_marks}`}
          {row.is_graded && (
            <span className="ml-1 text-xs text-success-600">(Graded)</span>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageBreadcrumb pageTitle={student?.roll_number ? `Student: ${student.roll_number}` : "Student Profile"} />

      {/* Top Navigation Backlink */}
      <div className="flex items-center justify-between">
        <Link
          href="/admin/students"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 transition hover:text-brand-500 dark:text-gray-400 dark:hover:text-brand-400"
        >
          ← Back to Student Directory
        </Link>
      </div>

      <FeedbackBanner feedback={feedback} />

      {/* Header Profile Master Card */}
      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-xs dark:border-gray-800 dark:bg-gray-900">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-xl font-bold text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
              {(student?.name || student?.roll_number || "S").slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-gray-900 dark:text-white">
                  {student?.name || "Student Profile"}
                </h1>
                <Badge size="sm" color="light">
                  {student?.roll_number || "—"}
                </Badge>
                <Badge
                  size="sm"
                  color={student?.is_active !== false ? "success" : "light"}
                >
                  {student?.is_active !== false ? "Active Account" : "Inactive"}
                </Badge>
                <Badge size="sm" color={standing.color}>
                  {standing.label}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                {student?.email} · {student?.department_name || "Department unassigned"} · {student?.program || "—"} (Batch {student?.batch ?? "—"})
              </p>
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="flex flex-wrap items-center gap-4 border-t border-gray-100 pt-4 md:border-t-0 md:pt-0">
            <div className="rounded-xl bg-gray-50 px-4 py-2 text-center dark:bg-gray-800/60">
              <span className="block text-xs font-semibold uppercase tracking-wider text-gray-400">
                CGPA
              </span>
              <span className="text-lg font-bold text-brand-600 dark:text-brand-400">
                {cgpaValue !== null ? cgpaValue.toFixed(2) : "—"}
              </span>
            </div>

            <div className="rounded-xl bg-gray-50 px-4 py-2 text-center dark:bg-gray-800/60">
              <span className="block text-xs font-semibold uppercase tracking-wider text-gray-400">
                Attendance
              </span>
              <span className={`text-lg font-bold ${overallAttendancePct !== null ? (overallAttendancePct >= 75 ? "text-success-600" : "text-error-600") : "text-gray-500"}`}>
                {overallAttendancePct !== null ? `${overallAttendancePct}%` : "—"}
              </span>
            </div>

            <div className="rounded-xl bg-gray-50 px-4 py-2 text-center dark:bg-gray-800/60">
              <span className="block text-xs font-semibold uppercase tracking-wider text-gray-400">
                Active Courses
              </span>
              <span className="text-lg font-bold text-gray-900 dark:text-white">
                {activeEnrollments.length}
              </span>
            </div>

            <div className="rounded-xl bg-gray-50 px-4 py-2 text-center dark:bg-gray-800/60">
              <span className="block text-xs font-semibold uppercase tracking-wider text-gray-400">
                Exam Status
              </span>
              <span className={`text-xs font-bold uppercase ${isExamEligible !== null ? (isExamEligible ? "text-success-600" : "text-error-600") : "text-gray-500"}`}>
                {isExamEligible !== null ? (isExamEligible ? "Eligible" : "Barred") : "—"}
              </span>
            </div>
          </div>
        </div>

        {/* 9 Tab Navigation Strip */}
        <div className="mt-6 flex overflow-x-auto border-b border-gray-200 dark:border-gray-800">
          <nav className="-mb-px flex space-x-2">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  type="button"
                  className={`flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-3 text-xs font-semibold transition ${
                    isActive
                      ? "border-brand-500 text-brand-600 dark:border-brand-400 dark:text-brand-400"
                      : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        isActive
                          ? "bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300"
                          : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Tab Contents */}
      {loading ? (
        <ComponentCard title="Loading student record...">
          <div className="space-y-4 py-8 text-center text-gray-400">
            <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-brand-500 border-r-transparent" />
            <p className="text-sm">Retrieving full academic and administrative records...</p>
          </div>
        </ComponentCard>
      ) : (
        <div>
          {/* TAB 1: OVERVIEW */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* Academic Standing & Eligibility Banner */}
              {isExamEligible !== null ? (
                <div
                  className={`flex flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                    isExamEligible
                      ? "border-success-200 bg-success-50/50 text-success-900 dark:border-success-500/20 dark:bg-success-500/10 dark:text-success-300"
                      : "border-error-200 bg-error-50/50 text-error-900 dark:border-error-500/20 dark:bg-error-500/10 dark:text-error-300"
                  }`}
                >
                  <div>
                    <div className="font-bold">
                      Examination Eligibility: {isExamEligible ? "Eligible" : "Attendance Shortage — Barred"}
                    </div>
                    <div className="text-xs opacity-90">
                      Overall student attendance is {overallAttendancePct !== null ? `${overallAttendancePct}%` : "—"}. Regulation requires minimum 75% for exam enrollment.
                    </div>
                  </div>
                  <div>
                    <Badge size="md" color={standing.color}>
                      Academic Standing: {standing.label}
                    </Badge>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-4 rounded-xl border border-gray-200 bg-gray-50/50 p-4 text-gray-700 dark:border-gray-800 dark:bg-gray-800/40 dark:text-gray-300 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="font-bold">Examination Eligibility: Records Pending</div>
                    <div className="text-xs opacity-90">
                      Attendance records have not been recorded or finalized for this student yet.
                    </div>
                  </div>
                  <div>
                    <Badge size="md" color={standing.color}>
                      Academic Standing: {standing.label}
                    </Badge>
                  </div>
                </div>
              )}

              {/* KPI Cards */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                  <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Cumulative GPA (CGPA)
                  </span>
                  <div className="mt-2 text-2xl font-bold text-brand-600 dark:text-brand-400">
                    {cgpaValue !== null ? cgpaValue.toFixed(2) : "—"}
                  </div>
                  <span className="mt-1 block text-xs text-gray-500">
                    Target: {student?.target_cgpa ? Number(student.target_cgpa).toFixed(2) : "—"}
                  </span>
                </div>

                <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                  <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Credits Completed
                  </span>
                  <div className="mt-2 text-2xl font-bold text-gray-800 dark:text-white">
                    {transcript?.total_credit_hours ?? 0} hrs
                  </div>
                  <span className="mt-1 block text-xs text-gray-500">
                    Official credit hours accrued
                  </span>
                </div>

                <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                  <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Current Semester
                  </span>
                  <div className="mt-2 text-2xl font-bold text-gray-800 dark:text-white">
                    {student?.current_semester ? `Semester ${student.current_semester}` : "—"}
                  </div>
                  <span className="mt-1 block text-xs text-gray-500">
                    Section {student?.section || "—"} · Batch {student?.batch ?? "—"}
                  </span>
                </div>

                <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
                  <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Assignments Status
                  </span>
                  <div className="mt-2 text-2xl font-bold text-gray-800 dark:text-white">
                    {assignments.length - pendingAssignmentsCount} / {assignments.length}
                  </div>
                  <span className="mt-1 block text-xs text-gray-500">
                    {pendingAssignmentsCount} pending or overdue
                  </span>
                </div>
              </div>

              {/* Current Enrolled Courses Summary */}
              {tabErrors.enrollments && (
                <div className="rounded-xl border border-error-200 bg-error-50/80 p-4 text-sm text-error-800 dark:border-error-500/20 dark:bg-error-500/10 dark:text-error-300">
                  ⚠️ {tabErrors.enrollments}
                </div>
              )}
              <ComponentCard
                title="Current Semester Enrollments"
                desc={`${activeEnrollments.length} actively enrolled course(s)`}
              >
                <DataTable
                  columns={enrollmentColumns}
                  rows={activeEnrollments}
                  rowKey={(r) => r.id}
                  emptyMessage="No active course enrollments recorded for this semester."
                />
              </ComponentCard>
            </div>
          )}

          {/* TAB 2: PERSONAL INFORMATION */}
          {activeTab === "personal" && (
            <ComponentCard
              title="Personal Information"
              desc="Student contact, emergency, and guardian records."
            >
              <dl className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                <DetailField label="Full Name" value={student?.name} />
                <DetailField label="Email Address" value={student?.email} />
                <DetailField label="Phone Number" value={student?.phone} />
                <DetailField
                  label="Date of Birth"
                  value={
                    student?.date_of_birth
                      ? new Date(student.date_of_birth).toLocaleDateString()
                      : null
                  }
                />
                <DetailField label="Gender" value={student?.gender} />
                <DetailField label="Residential Address" value={student?.address} />
                <DetailField label="Father's / Guardian Name" value={student?.father_name} />
                <DetailField label="Guardian Phone" value={student?.guardian_phone} />
                <DetailField label="Guardian Relationship" value={student?.guardian_relation} />
                <DetailField label="Emergency Phone" value={student?.emergency_phone} />
                <DetailField
                  label="Target CGPA"
                  value={student?.target_cgpa ? Number(student.target_cgpa).toFixed(2) : null}
                />
                <DetailField label="Study Intensity" value={student?.study_intensity} />
              </dl>
            </ComponentCard>
          )}

          {/* TAB 3: UNIVERSITY INFORMATION */}
          {activeTab === "university" && (
            <ComponentCard
              title="University & Academic Registry"
              desc="Official institutional identifiers, degree program, and enrolment details."
            >
              <dl className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                <DetailField label="Roll Number" value={student?.roll_number} />
                <DetailField label="Student System UUID" value={student?.id} />
                <DetailField
                  label="Department"
                  value={
                    student?.department_name
                      ? `${student.department_name}${student.department_code ? ` (${student.department_code})` : ""}`
                      : null
                  }
                />
                <DetailField label="Degree Program" value={student?.program} />
                <DetailField label="Batch Year" value={student?.batch ? String(student.batch) : null} />
                <DetailField label="Academic Session" value={student?.session} />
                <DetailField label="Section" value={student?.section} />
                <DetailField
                  label="Current Semester"
                  value={student?.current_semester ? `Semester ${student.current_semester}` : null}
                />
                <DetailField
                  label="Account Active Status"
                  value={
                    <Badge size="sm" color={student?.is_active !== false ? "success" : "light"}>
                      {student?.is_active !== false ? "Active" : "Inactive"}
                    </Badge>
                  }
                />
                <DetailField
                  label="Registered On"
                  value={student?.created_at ? new Date(student.created_at).toLocaleDateString() : null}
                />
              </dl>
            </ComponentCard>
          )}

          {/* TAB 4: ACADEMIC HISTORY & TRANSCRIPT */}
          {activeTab === "transcript" && (
            <div className="space-y-6">
              {tabErrors.transcript && (
                <div className="rounded-xl border border-error-200 bg-error-50/80 p-4 text-sm text-error-800 dark:border-error-500/20 dark:bg-error-500/10 dark:text-error-300">
                  ⚠️ {tabErrors.transcript}
                </div>
              )}

              {/* Transcript Header Stats */}
              <div className="rounded-xl border border-brand-500/20 bg-brand-50/40 p-5 dark:border-brand-500/30 dark:bg-brand-500/10">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-brand-700 dark:text-brand-300">
                      Official University Academic Record
                    </h2>
                    <p className="text-xs text-brand-600/80 dark:text-brand-400/80">
                      Evaluated according to official semester quality points and grade scales.
                    </p>
                  </div>
                  <div className="flex items-center gap-6">
                    <div>
                      <span className="block text-xs uppercase tracking-wider text-gray-500 dark:text-gray-400">
                        Total Credits
                      </span>
                      <span className="text-xl font-extrabold text-gray-900 dark:text-white">
                        {transcript?.total_credit_hours ?? 0}
                      </span>
                    </div>
                    <div>
                      <span className="block text-xs uppercase tracking-wider text-gray-500 dark:text-gray-400">
                        Cumulative CGPA
                      </span>
                      <span className="text-2xl font-black text-brand-600 dark:text-brand-400">
                        {cgpaValue !== null ? cgpaValue.toFixed(2) : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Semester Breakdown Cards */}
              {Object.keys(coursesBySemester).length === 0 ? (
                <ComponentCard title="Academic Transcript">
                  <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                    No graded semesters or courses recorded in the official transcript yet.
                  </p>
                </ComponentCard>
              ) : (
                Object.entries(coursesBySemester).map(([semName, semData]) => {
                  const sgpa = semData.credits > 0 ? (semData.qp / semData.credits).toFixed(2) : "0.00";
                  return (
                    <ComponentCard
                      key={semName}
                      title={`Semester: ${semName}`}
                      desc={`SGPA: ${sgpa} · Credit Hours: ${semData.credits} · Quality Points: ${semData.qp.toFixed(2)}`}
                    >
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm text-gray-700 dark:text-gray-300">
                          <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-500 dark:bg-gray-800 dark:text-gray-400">
                            <tr>
                              <th className="px-4 py-3">Course Code</th>
                              <th className="px-4 py-3">Course Title</th>
                              <th className="px-4 py-3 text-center">Credit Hrs</th>
                              <th className="px-4 py-3 text-center">Final Marks</th>
                              <th className="px-4 py-3 text-center">Letter Grade</th>
                              <th className="px-4 py-3 text-center">Grade Point</th>
                              <th className="px-4 py-3 text-center">Quality Points</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                            {semData.courses.map((c) => (
                              <tr key={c.offering_id || c.course_code}>
                                <td className="px-4 py-3 font-semibold text-gray-900 dark:text-white">
                                  {c.course_code}
                                </td>
                                <td className="px-4 py-3">{c.course}</td>
                                <td className="px-4 py-3 text-center">{c.credit_hours}</td>
                                <td className="px-4 py-3 text-center font-medium">
                                  {c.final_marks}
                                </td>
                                <td className="px-4 py-3 text-center">
                                  <Badge
                                    size="sm"
                                    color={
                                      c.letter_grade.startsWith("A")
                                        ? "success"
                                        : c.letter_grade.startsWith("B")
                                        ? "primary"
                                        : c.letter_grade.startsWith("C")
                                        ? "warning"
                                        : "error"
                                    }
                                  >
                                    {c.letter_grade}
                                  </Badge>
                                </td>
                                <td className="px-4 py-3 text-center">{Number(c.grade_point).toFixed(2)}</td>
                                <td className="px-4 py-3 text-center font-semibold">
                                  {Number(c.quality_points).toFixed(2)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </ComponentCard>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 5: ENROLLED COURSES */}
          {activeTab === "courses" && (
            <div className="space-y-6">
              {tabErrors.enrollments && (
                <div className="rounded-xl border border-error-200 bg-error-50/80 p-4 text-sm text-error-800 dark:border-error-500/20 dark:bg-error-500/10 dark:text-error-300">
                  ⚠️ {tabErrors.enrollments}
                </div>
              )}
              <ComponentCard
                title="Complete Course Enrollment History"
                desc={`All registered offerings: ${enrollments.length} total (${activeEnrollments.length} active)`}
              >
                <DataTable
                  columns={enrollmentColumns}
                  rows={enrollments}
                  rowKey={(r) => r.id}
                  emptyMessage="No course enrollments found for this student."
                />
              </ComponentCard>
            </div>
          )}

          {/* TAB 6: WEEKLY TIMETABLE */}
          {activeTab === "timetable" && (
            <div className="space-y-6">
              {tabErrors.timetable && (
                <div className="rounded-xl border border-error-200 bg-error-50/80 p-4 text-sm text-error-800 dark:border-error-500/20 dark:bg-error-500/10 dark:text-error-300">
                  ⚠️ {tabErrors.timetable}
                </div>
              )}
              <ComponentCard
                title="Weekly Class Timetable"
                desc="Student's weekly schedule across all enrolled offerings."
              >
                {!timetable?.days || Object.keys(timetable.days).length === 0 ? (
                  <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                    No recurring timetable slots found for enrolled courses this semester.
                  </p>
                ) : (
                  <div className="space-y-6">
                    {DAY_ORDER.map((day) => {
                      const slots = timetable.days[day];
                      if (!slots || slots.length === 0) return null;

                      return (
                        <div
                          key={day}
                          className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs dark:border-gray-800 dark:bg-gray-900"
                        >
                          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                            {day} ({slots.length} session{slots.length > 1 ? "s" : ""})
                          </h3>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {slots.map((slot) => (
                              <div
                                key={slot.schedule_id}
                                className="rounded-lg border border-gray-100 bg-gray-50/60 p-3.5 transition hover:border-brand-300 dark:border-gray-800 dark:bg-gray-800/40"
                              >
                                <div className="flex items-center justify-between text-xs font-semibold text-brand-600 dark:text-brand-400">
                                  <span>
                                    {toDisplayTime(slot.start_time)} – {toDisplayTime(slot.end_time)}
                                  </span>
                                  <Badge size="sm" color="light">
                                    {slot.room || "Room TBA"}
                                  </Badge>
                                </div>
                                <div className="mt-2 font-bold text-gray-900 dark:text-white">
                                  {slot.course_code}: {slot.course_title}
                                </div>
                                <div className="mt-1 text-xs text-gray-500">
                                  Section: {slot.section} · Instructor: {slot.teacher_name || slot.teacher_email || "—"}
                                </div>
                                {slot.exceptions && slot.exceptions.length > 0 && (
                                  <div className="mt-2 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-700 dark:bg-amber-900/20 dark:text-amber-400">
                                    ⚠ Has schedule exception notes
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </ComponentCard>
            </div>
          )}

          {/* TAB 7: ATTENDANCE RECORDS */}
          {activeTab === "attendance" && (
            <div className="space-y-6">
              {tabErrors.attendance && (
                <div className="rounded-xl border border-error-200 bg-error-50/80 p-4 text-sm text-error-800 dark:border-error-500/20 dark:bg-error-500/10 dark:text-error-300">
                  ⚠️ {tabErrors.attendance}
                </div>
              )}
              {/* Overall Attendance Summary Banner */}
              <div
                className={`rounded-xl border p-5 ${
                  isExamEligible !== null
                    ? isExamEligible
                      ? "border-success-200 bg-success-50/40 dark:border-success-500/20 dark:bg-success-500/10"
                      : "border-error-200 bg-error-50/40 dark:border-error-500/20 dark:bg-error-500/10"
                    : "border-gray-200 bg-gray-50/40 dark:border-gray-800 dark:bg-gray-800/20"
                }`}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
                      Overall Cumulative Attendance
                    </span>
                    <div className="mt-1 flex items-baseline gap-3">
                      <span className="text-3xl font-black text-gray-900 dark:text-white">
                        {overallAttendancePct !== null ? `${overallAttendancePct}%` : "—"}
                      </span>
                      {isExamEligible !== null ? (
                        <Badge size="md" color={isExamEligible ? "success" : "error"}>
                          {isExamEligible
                            ? "✓ Eligible for Final Examinations"
                            : "✕ Barred (<75% UOS Minimum Threshold)"}
                        </Badge>
                      ) : (
                        <Badge size="md" color="light">
                          Attendance Status Pending
                        </Badge>
                      )}
                    </div>
                  </div>

                  {attendance?.overall && (
                    <div className="flex flex-wrap gap-4 text-xs">
                      <div>
                        <span className="text-gray-400">Conducted:</span>{" "}
                        <strong className="text-gray-800 dark:text-gray-200">
                          {attendance.overall.total_lectures}
                        </strong>
                      </div>
                      <div>
                        <span className="text-gray-400">Present:</span>{" "}
                        <strong className="text-success-600">
                          {attendance.overall.present}
                        </strong>
                      </div>
                      <div>
                        <span className="text-gray-400">Absent:</span>{" "}
                        <strong className="text-error-600">
                          {attendance.overall.absent}
                        </strong>
                      </div>
                      <div>
                        <span className="text-gray-400">Late:</span>{" "}
                        <strong className="text-gray-700 dark:text-gray-300">
                          {attendance.overall.late}
                        </strong>
                      </div>
                      <div>
                        <span className="text-gray-400">Approved Leaves:</span>{" "}
                        <strong className="text-brand-600">
                          {attendance.overall.leaves}
                        </strong>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Subject-wise Detailed Breakdown */}
              <ComponentCard
                title="Subject-wise Attendance Breakdown"
                desc="Per-offering lecture counts, attendances, absences, and 75% exam eligibility verification."
              >
                <DataTable
                  columns={attendanceColumns}
                  rows={attendance?.courses || []}
                  rowKey={(r) => r.enrollment_id || r.offering_id}
                  emptyMessage="No attendance sessions recorded for this student's courses yet."
                />
              </ComponentCard>
            </div>
          )}

          {/* TAB 8: ASSIGNMENTS & SUBMISSIONS */}
          {activeTab === "assignments" && (
            <div className="space-y-6">
              {tabErrors.assignments && (
                <div className="rounded-xl border border-error-200 bg-error-50/80 p-4 text-sm text-error-800 dark:border-error-500/20 dark:bg-error-500/10 dark:text-error-300">
                  ⚠️ {tabErrors.assignments}
                </div>
              )}
              <ComponentCard
                title="Assignments & Coursework Submissions"
                desc={`${assignments.length} assignments tracked (${pendingAssignmentsCount} requiring attention)`}
              >
                <DataTable
                  columns={assignmentColumns}
                  rows={assignments}
                  rowKey={(r) => r.id}
                  emptyMessage="No assignments assigned to this student."
                />
              </ComponentCard>
            </div>
          )}

          {/* TAB 9: GRADES & ASSESSMENTS */}
          {activeTab === "grades" && (
            <div className="space-y-6">
              {tabErrors.assessments && (
                <div className="rounded-xl border border-error-200 bg-error-50/80 p-4 text-sm text-error-800 dark:border-error-500/20 dark:bg-error-500/10 dark:text-error-300">
                  ⚠️ {tabErrors.assessments}
                </div>
              )}
              {!assessmentsData?.courses || assessmentsData.courses.length === 0 ? (
                <ComponentCard title="Grades & Assessments Breakdown">
                  <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                    No graded assessments or offerings recorded for this student yet.
                  </p>
                </ComponentCard>
              ) : (
                assessmentsData.courses.map((course: CourseAssessments) => (
                  <ComponentCard
                    key={course.offering_id}
                    title={`${course.course_code}: ${course.course_title}`}
                    desc={`Semester: ${course.semester} · Section ${course.section} · Weights: Mid ${course.weights.mid_weight}% · Sessional ${course.weights.sessional_weight}% · Final ${course.weights.final_weight}%${course.has_practical ? ` · Practical ${course.weights.practical_weight}%` : ""}`}
                  >
                    {/* Course Grade Scorecard */}
                    <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-lg bg-gray-50 p-3 text-center dark:bg-gray-800">
                        <span className="block text-xs uppercase text-gray-400">Calculated Marks</span>
                        <span className="text-lg font-bold text-gray-900 dark:text-white">
                          {course.summary.raw_marks}
                        </span>
                      </div>
                      <div className="rounded-lg bg-gray-50 p-3 text-center dark:bg-gray-800">
                        <span className="block text-xs uppercase text-gray-400">Final (Ceil)</span>
                        <span className="text-lg font-bold text-brand-600 dark:text-brand-400">
                          {course.summary.final_marks}
                        </span>
                      </div>
                      <div className="rounded-lg bg-gray-50 p-3 text-center dark:bg-gray-800">
                        <span className="block text-xs uppercase text-gray-400">Letter Grade</span>
                        <span className="text-lg font-extrabold text-success-600">
                          {course.summary.letter_grade}
                        </span>
                      </div>
                      <div className="rounded-lg bg-gray-50 p-3 text-center dark:bg-gray-800">
                        <span className="block text-xs uppercase text-gray-400">Grade Point</span>
                        <span className="text-lg font-bold text-gray-900 dark:text-white">
                          {Number(course.summary.grade_point).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {/* Component Percentages */}
                    <div className="mb-4 flex flex-wrap gap-3 text-xs text-gray-500 dark:text-gray-400">
                      <span>Midterm: <strong>{course.summary.components.mid_term}%</strong></span>
                      <span>·</span>
                      <span>Sessional: <strong>{course.summary.components.sessional}%</strong></span>
                      <span>·</span>
                      <span>Final Exam: <strong>{course.summary.components.final_exam}%</strong></span>
                      {course.has_practical && (
                        <>
                          <span>·</span>
                          <span>Practical: <strong>{course.summary.components.practical}%</strong></span>
                        </>
                      )}
                    </div>

                    {/* Assessment Items Table */}
                    {course.assessments.length === 0 ? (
                      <p className="text-xs text-gray-400">No individual assessments graded yet.</p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-gray-100 dark:border-gray-800">
                        <table className="w-full text-left text-xs text-gray-700 dark:text-gray-300">
                          <thead className="bg-gray-50 font-semibold uppercase text-gray-500 dark:bg-gray-800/80">
                            <tr>
                              <th className="px-3 py-2">Assessment Type</th>
                              <th className="px-3 py-2">Title</th>
                              <th className="px-3 py-2 text-center">Score</th>
                              <th className="px-3 py-2 text-center">Max Score</th>
                              <th className="px-3 py-2 text-center">Percentage</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                            {course.assessments.map((item: AssessmentDetailItem) => (
                              <tr key={item.id}>
                                <td className="px-3 py-2 font-medium capitalize text-gray-900 dark:text-white">
                                  {item.assessment_type}
                                </td>
                                <td className="px-3 py-2">{item.title}</td>
                                <td className="px-3 py-2 text-center font-bold text-brand-600 dark:text-brand-400">
                                  {item.score}
                                </td>
                                <td className="px-3 py-2 text-center text-gray-400">{item.max_score}</td>
                                <td className="px-3 py-2 text-center font-semibold">
                                  {item.percentage}%
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </ComponentCard>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
