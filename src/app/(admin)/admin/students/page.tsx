"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import PageBreadcrumb from "@/components/common/PageBreadCrumb";
import ComponentCard from "@/components/common/ComponentCard";
import Input from "@/components/form/input/InputField";
import Button from "@/components/ui/button/Button";
import Badge from "@/components/ui/badge/Badge";
import Select from "@/components/form/Select";
import FeedbackBanner, {
  errorMessage,
  type Feedback,
} from "@/components/admin/FeedbackBanner";
import DataTable, { type Column } from "@/components/admin/DataTable";
import { listStudents, listStudentsBySemester, getStudentFilters } from "@/services/directoryService";
import { listDepartments } from "@/services/academicService";
import type { SemesterStudent, Student, PageMeta, Department } from "@/types/academics";

type Mode = "all" | "semester";

const SEMESTER_FILTER_OPTIONS = [
  { value: "", label: "All Semesters" },
  { value: "1", label: "Semester 1" },
  { value: "2", label: "Semester 2" },
  { value: "3", label: "Semester 3" },
  { value: "4", label: "Semester 4" },
  { value: "5", label: "Semester 5" },
  { value: "6", label: "Semester 6" },
  { value: "7", label: "Semester 7" },
  { value: "8", label: "Semester 8" },
];

const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "true", label: "Active" },
  { value: "false", label: "Inactive" },
];

const SORT_OPTIONS = [
  { value: "roll_number", label: "Sort by Roll Number" },
  { value: "name", label: "Sort by Name" },
  { value: "email", label: "Sort by Email" },
  { value: "batch", label: "Sort by Batch" },
  { value: "department", label: "Sort by Department" },
  { value: "current_semester", label: "Sort by Semester" },
  { value: "created_at", label: "Sort by Join Date" },
];

const SORT_ORDER_OPTIONS = [
  { value: "asc", label: "Ascending (A-Z, 1-9)" },
  { value: "desc", label: "Descending (Z-A, 9-1)" },
];

export default function StudentDirectoryPage() {
  const [mode, setMode] = useState<Mode>("all");

  // Filter & Pagination States
  const [students, setStudents] = useState<Student[]>([]);
  const [meta, setMeta] = useState<PageMeta | undefined>();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [departmentId, setDepartmentId] = useState<string>("");
  const [batch, setBatch] = useState<string>("");
  const [semesterFilter, setSemesterFilter] = useState<string>("");
  const [isActiveFilter, setIsActiveFilter] = useState<string>("");
  const [sortBy, setSortBy] = useState<string>("roll_number");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  // Departments and Batches for dropdown
  const [departments, setDepartments] = useState<Department[]>([]);
  const [batches, setBatches] = useState<number[]>([]);

  // Semester Mode States
  const [semesterRoster, setSemesterRoster] = useState("");
  const [semesterRows, setSemesterRows] = useState<SemesterStudent[]>([]);
  const [semesterLoading, setSemesterLoading] = useState(false);
  const [semesterError, setSemesterError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);

  // Load departments and batches dynamically
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [deptRes, filtersRes] = await Promise.allSettled([
          listDepartments(1, 100),
          getStudentFilters(),
        ]);
        if (!alive) return;
        if (deptRes.status === "fulfilled" && deptRes.value?.data) {
          setDepartments(deptRes.value.data);
        }
        if (filtersRes.status === "fulfilled" && filtersRes.value?.batches) {
          setBatches(filtersRes.value.batches);
        }
      } catch {
        // Dropdowns failure is non-fatal
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Debounce search input to avoid firing an API request per keystroke
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Fetch students with server-side filters, pagination & sorting
  useEffect(() => {
    if (mode !== "all") return;
    let alive = true;

    void (async () => {
      setLoading(true);
      try {
        const response = await listStudents({
          page,
          limit,
          search: debouncedSearch || undefined,
          department_id: departmentId ? Number(departmentId) : undefined,
          batch: batch ? Number(batch) : undefined,
          semester: semesterFilter || undefined,
          is_active: isActiveFilter || undefined,
          sortBy: sortBy as any,
          sortOrder,
        });
        if (!alive) return;
        setStudents(response.data || []);
        setMeta(response.meta);
        setListError(null);
      } catch (error) {
        if (!alive) return;
        setStudents([]);
        setListError(errorMessage(error, "Could not load students."));
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [mode, page, limit, debouncedSearch, departmentId, batch, semesterFilter, isActiveFilter, sortBy, sortOrder]);

  const handleResetFilters = () => {
    setSearch("");
    setDepartmentId("");
    setBatch("");
    setSemesterFilter("");
    setIsActiveFilter("");
    setSortBy("roll_number");
    setSortOrder("asc");
    setPage(1);
  };

  const loadSemester = async () => {
    const value = semesterRoster.trim();
    if (!value) {
      setFeedback({
        variant: "error",
        title: "Semester required",
        message: "Enter a semester name, e.g. “Fall 2026”.",
      });
      return;
    }

    setFeedback(null);
    setSemesterLoading(true);
    try {
      const rows = await listStudentsBySemester(value);
      setSemesterRows(rows || []);
      setSemesterError(null);
    } catch (error) {
      setSemesterRows([]);
      setSemesterError(errorMessage(error, "Could not load roster for that semester."));
    } finally {
      setSemesterLoading(false);
    }
  };

  const nameCell = useCallback((row: Student) => (
    <div className="flex items-center gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
        {(row.name || row.roll_number || "S").slice(0, 2).toUpperCase()}
      </div>
      <div>
        <Link
          href={`/admin/students/${row.id}`}
          className="font-medium text-brand-500 hover:text-brand-600 hover:underline"
        >
          {row.roll_number}
        </Link>
        {row.name && (
          <div className="text-xs font-normal text-gray-500 dark:text-gray-400">
            {row.name}
          </div>
        )}
      </div>
    </div>
  ), []);

  const allColumns: Column<Student>[] = useMemo(() => [
    { key: "roll", header: "Student", render: nameCell },
    { key: "email", header: "Email", render: (row) => row.email },
    {
      key: "department",
      header: "Department",
      render: (row) => (
        <span className="inline-flex items-center gap-1">
          {row.department_code && (
            <Badge size="sm" color="light">
              {row.department_code}
            </Badge>
          )}
          <span>{row.department_name || "Unassigned"}</span>
        </span>
      ),
    },
    {
      key: "academic",
      header: "Program / Batch",
      render: (row) => (
        <div className="text-xs">
          <span className="font-medium text-gray-700 dark:text-gray-300">
            {row.program || "—"}
          </span>
          <span className="text-gray-400 dark:text-gray-500"> · Batch {row.batch ?? "—"}</span>
        </div>
      ),
    },
    {
      key: "semester",
      header: "Semester",
      render: (row) =>
        row.current_semester ? `Semester ${row.current_semester}` : "—",
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <Badge
          size="sm"
          color={row.is_active !== false ? "success" : "light"}
        >
          {row.is_active !== false ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <Link
          href={`/admin/students/${row.id}`}
          className="inline-flex items-center rounded-lg border border-brand-500/20 bg-brand-50/50 px-3 py-1.5 text-xs font-semibold text-brand-600 transition hover:bg-brand-50 hover:border-brand-500 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-400 dark:hover:bg-brand-500/20"
        >
          Master Profile →
        </Link>
      ),
    },
  ], [nameCell]);

  const semesterColumns: Column<SemesterStudent>[] = useMemo(() => [
    { key: "roll", header: "Student", render: nameCell },
    { key: "email", header: "Email", render: (row) => row.email },
    {
      key: "department",
      header: "Department",
      render: (row) => row.department_name ?? "—",
    },
    {
      key: "courses",
      header: "Enrolled courses",
      render: (row) => (
        <div className="flex flex-wrap gap-1.5">
          {row.enrollments?.map((enrollment) => (
            <Badge key={enrollment.offering_id} size="sm" color="light">
              {enrollment.course_code} · {enrollment.section}
            </Badge>
          )) ?? <span className="text-gray-400">None</span>}
        </div>
      ),
    },
    {
      key: "count",
      header: "Load",
      render: (row) => `${row.enrollments?.length ?? 0} course(s)`,
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <Link
          href={`/admin/students/${row.id}`}
          className="inline-flex items-center rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-white/5"
        >
          View Profile
        </Link>
      ),
    },
  ], [nameCell]);

  // Options for dropdowns
  const departmentOptions = useMemo(() => [
    { value: "", label: "All Departments" },
    ...departments.map((d) => ({
      value: String(d.id),
      label: `${d.name} (${d.code})`,
    })),
  ], [departments]);

  const batchOptions = useMemo(() => [
    { value: "", label: "All Batches" },
    ...batches.map((b) => ({
      value: String(b),
      label: `Batch ${b}`,
    })),
  ], [batches]);

  const semesterFilterOptions = SEMESTER_FILTER_OPTIONS;
  const statusOptions = STATUS_OPTIONS;
  const sortOptions = SORT_OPTIONS;
  const sortOrderOptions = SORT_ORDER_OPTIONS;

  return (
    <div className="space-y-6">
      <PageBreadcrumb pageTitle="Student Directory" />

      <FeedbackBanner feedback={feedback} />

      {/* Mode Switcher */}
      <div className="flex gap-2">
        {(
          [
            ["all", "All Students"],
            ["semester", "By Semester Roster"],
          ] as [Mode, string][]
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setMode(value)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              mode === value
                ? "bg-brand-500 text-white shadow-xs"
                : "border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-white/5"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "all" ? (
        <ComponentCard
          title="Students Directory"
          desc={
            loading
              ? "Loading directory..."
              : meta
              ? `Showing ${students.length} of ${meta.total} registered student(s)`
              : `${students.length} student(s)`
          }
        >
          {/* Comprehensive Filter Bar */}
          <div className="mb-6 space-y-4 rounded-xl border border-gray-200/80 bg-gray-50/50 p-4 dark:border-gray-800 dark:bg-gray-900/40">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {/* Search */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Search
                </label>
                <Input
                  id="student_search"
                  placeholder="Roll, name, email..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              {/* Department */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Department
                </label>
                <Select
                  options={departmentOptions}
                  value={departmentId}
                  onChange={(val) => {
                    setDepartmentId(val);
                    setPage(1);
                  }}
                />
              </div>

              {/* Batch */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Batch
                </label>
                <Select
                  options={batchOptions}
                  value={batch}
                  onChange={(val) => {
                    setBatch(val);
                    setPage(1);
                  }}
                />
              </div>

              {/* Semester */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Semester
                </label>
                <Select
                  options={semesterFilterOptions}
                  value={semesterFilter}
                  onChange={(val) => {
                    setSemesterFilter(val);
                    setPage(1);
                  }}
                />
              </div>

              {/* Status */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Status
                </label>
                <Select
                  options={statusOptions}
                  value={isActiveFilter}
                  onChange={(val) => {
                    setIsActiveFilter(val);
                    setPage(1);
                  }}
                />
              </div>

              {/* Sort By */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Sort By
                </label>
                <Select
                  options={sortOptions}
                  value={sortBy}
                  onChange={(val) => {
                    setSortBy(val);
                    setPage(1);
                  }}
                />
              </div>

              {/* Sort Order */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Order
                </label>
                <Select
                  options={sortOrderOptions}
                  value={sortOrder}
                  onChange={(val) => {
                    setSortOrder(val as "asc" | "desc");
                    setPage(1);
                  }}
                />
              </div>

              {/* Reset Action */}
              <div className="flex items-end">
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={handleResetFilters}
                >
                  Reset Filters
                </Button>
              </div>
            </div>
          </div>

          {/* Student Table */}
          <DataTable
            columns={allColumns}
            rows={students}
            rowKey={(row) => row.id}
            loading={loading}
            error={listError}
            emptyMessage={
              search || departmentId || batch || semesterFilter || isActiveFilter
                ? "No students match the current filters."
                : "No students registered yet."
            }
            pagination={meta}
            onPageChange={setPage}
          />
        </ComponentCard>
      ) : (
        <ComponentCard
          title="Students by Semester Roster"
          desc="Inspect cohort rosters enrolled in a specific semester."
        >
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label
                htmlFor="semester_roster_input"
                className="mb-1 block text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400"
              >
                Semester Name <span className="text-error-500">*</span>
              </label>
              <Input
                id="semester_roster_input"
                placeholder="e.g. Fall 2026, Spring 2025"
                value={semesterRoster}
                onChange={(e) => setSemesterRoster(e.target.value)}
              />
            </div>
            <div className="pb-0.5">
              <Button onClick={loadSemester} disabled={semesterLoading}>
                {semesterLoading ? "Loading Roster..." : "Load Roster"}
              </Button>
            </div>
          </div>

          <DataTable
            columns={semesterColumns}
            rows={semesterRows}
            rowKey={(row) => row.id}
            loading={semesterLoading}
            error={semesterError}
            emptyMessage="Enter a semester above and click 'Load Roster' to view enrolled students."
          />
        </ComponentCard>
      )}
    </div>
  );
}
