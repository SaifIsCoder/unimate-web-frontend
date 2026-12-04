"use client";

import React, { useEffect, useState } from "react";
import ComponentCard from "@/components/common/ComponentCard";
import FeedbackBanner, { errorMessage, type Feedback } from "@/components/admin/FeedbackBanner";
import { useAuth } from "@/context/AuthContext";
import Input from "@/components/form/input/InputField";
import Label from "@/components/form/Label";
import Button from "@/components/ui/button/Button";
import { changePassword } from "@/services/authService";
import {
  getMyAdminRecord,
  getMyProfile,
  isAdminProfile,
  isTeacherProfile,
  type AdminRecord,
  type MeProfile,
} from "@/services/profileService";

const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super Admin",
  admin: "Administrator",
  teacher: "Teacher",
};

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {label}
      </dt>
      <dd className="mt-1 text-sm text-gray-800 dark:text-white/90">
        {value || <span className="text-gray-400 dark:text-gray-500">Not set</span>}
      </dd>
    </div>
  );
}

export default function ProfilePage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [adminRecord, setAdminRecord] = useState<AdminRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const isAdminRole = user?.role === "admin" || user?.role === "super_admin";

  // Async closure keeps setState off the synchronous effect path; `alive` stops
  // a late response writing to an unmounted page.
  useEffect(() => {
    let alive = true;

    void (async () => {
      try {
        // The admin record is optional context, so it is fetched alongside rather
        // than gating the page — getMyAdminRecord already swallows its own errors.
        const [me, record] = await Promise.all([
          getMyProfile(),
          isAdminRole ? getMyAdminRecord() : Promise.resolve(null),
        ]);

        if (!alive) return;
        setProfile(me);
        setAdminRecord(record);
        setFeedback(null);
      } catch (error) {
        if (alive) {
          setFeedback({
            variant: "error",
            title: "Could not load your account",
            message: errorMessage(error, "Please try again in a moment."),
          });
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [isAdminRole]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-800 dark:text-white/90">Profile</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Your identity as the UniMate API sees it.
        </p>
      </div>

      {/*
        This page is read-only by necessity, not by choice — the API has no
        endpoint that can back an edit form (BE-6 in
        dashboard_architecture_plan.md):
          - /auth/reset-password and /auth/set-password reject admins outright
            (403) and, for teachers, work exactly once — `password_changed`
            locks them out afterwards.
          - PATCH /teachers/:id is admin-only, so there is no self-service
            profile update for the person actually viewing this page.
        Saying so plainly beats rendering inputs that would fail on submit.
      */}
      <div
        role="note"
        className="flex gap-3 rounded-xl border border-blue-light-300 bg-blue-light-50 px-4 py-3 dark:border-blue-light-800 dark:bg-blue-light-500/10"
      >
        <svg
          className="mt-0.5 shrink-0 text-blue-light-500"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 16v-4m0-4h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <p className="text-sm text-blue-light-700 dark:text-blue-light-400">
          Account information is provisioned by your system administrator. You can update your password below.
        </p>
      </div>

      <FeedbackBanner feedback={feedback} />

      {loading ? (
        <ComponentCard title="Loading…">
          <div className="space-y-3" aria-hidden="true">
            {[0, 1, 2].map((row) => (
              <div
                key={row}
                className="h-4 w-full animate-pulse rounded bg-gray-100 dark:bg-gray-800"
              />
            ))}
          </div>
          <span className="sr-only">Loading your account details</span>
        </ComponentCard>
      ) : (
        <>
          <ComponentCard title="Profile">
            <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field label="Name" value={profile?.name} />
              <Field label="Email" value={profile?.personal?.email ?? user?.email} />
              <Field label="Role" value={ROLE_LABEL[user?.role ?? ""] ?? user?.role} />
              {profile && isTeacherProfile(profile) && (
                <Field label="Employee ID" value={profile.employeeId} />
              )}
              {profile && isAdminProfile(profile) && (
                <Field label="Admin ID" value={adminRecord?.admin_id ?? profile.adminId} />
              )}
              {adminRecord && (
                <Field
                  label="Department"
                  value={
                    adminRecord.department_name
                      ? `${adminRecord.department_name} (${adminRecord.department_code})`
                      : null
                  }
                />
              )}
            </dl>

            {isAdminRole && adminRecord && !adminRecord.department_id && (
              <p className="mt-5 rounded-lg border border-warning-300 bg-warning-50 px-4 py-3 text-sm text-warning-700 dark:border-warning-700 dark:bg-warning-500/10 dark:text-warning-400">
                No department is linked to this admin account. The API scopes
                announcements and community moderation by department, so both will
                be rejected until a department is assigned.
              </p>
            )}
          </ComponentCard>

          <PasswordChangeSection />
        </>
      )}
    </div>
  );
}

function PasswordChangeSection() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword || !confirmPassword) {
      setFeedback({
        variant: "error",
        title: "Validation Error",
        message: "All fields are required.",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setFeedback({
        variant: "error",
        title: "Validation Error",
        message: "New password and confirm password do not match.",
      });
      return;
    }

    const strongRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#$%^&*])/;
    if (newPassword.length < 8 || !strongRegex.test(newPassword)) {
      setFeedback({
        variant: "error",
        title: "Weak Password",
        message:
          "Password must be at least 8 characters long and contain at least one uppercase letter, one lowercase letter, one number, and one special character (!@#$%^&*).",
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      await changePassword(currentPassword, newPassword);
      setFeedback({
        variant: "success",
        title: "Password Changed",
        message: "Your password has been successfully updated.",
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      setFeedback({
        variant: "error",
        title: "Failed to Change Password",
        message: errorMessage(err, "Please check your current password and try again."),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ComponentCard title="Change Password">
      <form onSubmit={handleSubmit} className="space-y-4 max-w-lg">
        {feedback && <FeedbackBanner feedback={feedback} />}
        <div>
          <Label htmlFor="currentPassword">Current Password</Label>
          <Input
            id="currentPassword"
            type="password"
            placeholder="Enter your current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            disabled={submitting}
            required
          />
        </div>
        <div>
          <Label htmlFor="newPassword">New Password</Label>
          <Input
            id="newPassword"
            type="password"
            placeholder="Min 8 chars, uppercase, lowercase, number, symbol"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            disabled={submitting}
            required
          />
        </div>
        <div>
          <Label htmlFor="confirmPassword">Confirm New Password</Label>
          <Input
            id="confirmPassword"
            type="password"
            placeholder="Re-enter your new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={submitting}
            required
          />
        </div>
        <div className="pt-2">
          <Button type="submit" disabled={submitting}>
            {submitting ? "Updating Password…" : "Update Password"}
          </Button>
        </div>
      </form>
    </ComponentCard>
  );
}
