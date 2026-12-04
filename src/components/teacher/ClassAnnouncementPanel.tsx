"use client";

import React, { useEffect, useMemo, useState } from "react";
import ComponentCard from "@/components/common/ComponentCard";
import Input from "@/components/form/input/InputField";
import TextArea from "@/components/form/input/TextArea";
import Checkbox from "@/components/form/input/Checkbox";
import Button from "@/components/ui/button/Button";
import FormRow from "@/components/admin/FormRow";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import FeedbackBanner, {
  errorMessage,
  type Feedback,
} from "@/components/admin/FeedbackBanner";
import {
  canEditAnnouncement,
  createAnnouncement,
  deleteAnnouncement,
  listAnnouncements,
  updateAnnouncement,
} from "@/services/communicationService";
import { useAuth } from "@/context/AuthContext";
import type { Announcement, TeachingOffering } from "@/types/academics";

type ClassAnnouncementPanelProps = {
  offering: TeachingOffering;
  /** The teacher's other classes, so one notice can span several sections. */
  allOfferings: TeachingOffering[];
};

export default function ClassAnnouncementPanel({
  offering,
  allOfferings,
}: ClassAnnouncementPanelProps) {
  const { user } = useAuth();

  // Announcement list state
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // Form / Composer state
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [selected, setSelected] = useState<string[]>([offering.id]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [reloadTick, setReloadTick] = useState(0);

  // Editing state
  const [editing, setEditing] = useState<Announcement | null>(null);

  // Deletion state
  const [pendingDelete, setPendingDelete] = useState<Announcement | null>(null);
  const [deleting, setDeleting] = useState(false);

  const others = useMemo(
    () => allOfferings.filter((entry) => entry.id !== offering.id),
    [allOfferings, offering.id],
  );

  useEffect(() => {
    let alive = true;

    void (async () => {
      setLoadingList(true);
      try {
        const res = await listAnnouncements({ offering_id: offering.id, limit: 50 });
        if (!alive) return;
        setAnnouncements(res.data);
        setListError(null);
      } catch (err) {
        if (!alive) return;
        setListError(errorMessage(err, "Failed to load announcements for this class."));
      } finally {
        if (alive) setLoadingList(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [offering.id, reloadTick]);

  const toggle = (id: string) => {
    setSelected((previous) =>
      previous.includes(id) ? previous.filter((entry) => entry !== id) : [...previous, id],
    );
    setErrors((previous) => ({ ...previous, targets: "" }));
  };

  const startEdit = (item: Announcement) => {
    setEditing(item);
    setTitle(item.title);
    setContent(item.content);
    setErrors({});
    setFeedback(null);
  };

  const cancelEdit = () => {
    setEditing(null);
    setTitle("");
    setContent("");
    setSelected([offering.id]);
    setErrors({});
  };

  const handleSubmit = async () => {
    setFeedback(null);
    const next: Record<string, string> = {};

    if (!title.trim()) next.title = "Title is required.";
    if (!content.trim()) next.content = "Message is required.";
    if (!editing && selected.length === 0) next.targets = "Select at least one class.";

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      if (editing) {
        await updateAnnouncement(editing.id, {
          title: title.trim(),
          content: content.trim(),
        });
        setFeedback({
          variant: "success",
          title: "Announcement updated",
          message: `"${title.trim()}" has been updated. Recipients have been notified of changes.`,
        });
        cancelEdit();
      } else {
        await createAnnouncement(title, content, {
          kind: "offerings",
          offering_ids: selected,
        });
        setFeedback({
          variant: "success",
          title: "Announcement sent",
          message: `Delivered to students enrolled in ${selected.length} class(es). Push notifications were dispatched.`,
        });
        setTitle("");
        setContent("");
        setSelected([offering.id]);
      }
      setReloadTick((n) => n + 1);
    } catch (error) {
      setFeedback({
        variant: "error",
        title: editing ? "Could not update announcement" : "Could not send announcement",
        message: errorMessage(error, "The server rejected the request."),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteAnnouncement(pendingDelete.id);
      setFeedback({
        variant: "success",
        title: "Announcement removed",
        message: `"${pendingDelete.title}" was deleted.`,
      });
      setPendingDelete(null);
      if (editing?.id === pendingDelete.id) {
        cancelEdit();
      }
      setReloadTick((n) => n + 1);
    } catch (err) {
      setFeedback({
        variant: "error",
        title: "Deletion failed",
        message: errorMessage(err, "The server rejected the deletion request."),
      });
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <FeedbackBanner feedback={feedback} />

      {/* Composer Card (Create / Edit) */}
      <ComponentCard
        title={editing ? `Edit Announcement: "${editing.title}"` : "Announce to this class"}
        desc={
          editing
            ? "Editing will re-notify recipients with updated content."
            : "Reaches students enrolled in the classes you select. Teachers can only broadcast to their assigned classes."
        }
      >
        <FormRow label="Title" htmlFor="ann_title" required error={errors.title}>
          <Input
            id="ann_title"
            placeholder="e.g. Midterm date or quiz schedule update"
            value={title}
            error={Boolean(errors.title)}
            onChange={(e) => {
              setTitle(e.target.value);
              setErrors((previous) => ({ ...previous, title: "" }));
            }}
          />
        </FormRow>

        <FormRow label="Message" htmlFor="ann_content" required error={errors.content}>
          <TextArea
            rows={5}
            placeholder="Write the announcement body…"
            value={content}
            error={Boolean(errors.content)}
            onChange={(value) => {
              setContent(value);
              setErrors((previous) => ({ ...previous, content: "" }));
            }}
          />
        </FormRow>

        {!editing && (
          <div>
            <p className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-400">
              Classes<span className="ml-0.5 text-error-500">*</span>
            </p>
            <div className="space-y-2 rounded-xl border border-gray-200 p-4 dark:border-gray-800">
              <Checkbox
                label={`${offering.course_code} · Section ${offering.section} (this class)`}
                checked={selected.includes(offering.id)}
                onChange={() => toggle(offering.id)}
              />
              {others.map((entry) => (
                <Checkbox
                  key={entry.id}
                  label={`${entry.course_code} · Section ${entry.section} — ${entry.semester}`}
                  checked={selected.includes(entry.id)}
                  onChange={() => toggle(entry.id)}
                />
              ))}
            </div>
            {errors.targets ? (
              <p className="mt-1.5 text-xs text-error-500">{errors.targets}</p>
            ) : (
              <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
                Only classes you teach are listed — the server verifies ownership of every selected class.
              </p>
            )}
          </div>
        )}

        <div className="flex justify-end gap-3">
          {editing && (
            <Button variant="outline" onClick={cancelEdit} disabled={submitting}>
              Cancel Edit
            </Button>
          )}
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting
              ? editing
                ? "Saving…"
                : "Sending…"
              : editing
              ? "Save Changes"
              : "Send announcement"}
          </Button>
        </div>
      </ComponentCard>

      {/* Announcements History Card */}
      <ComponentCard
        title="Class Announcements History"
        desc={`${offering.course_code} · Section ${offering.section}`}
      >
        {listError && (
          <div className="rounded-lg bg-error-50 p-4 text-sm text-error-600 dark:bg-error-500/10 dark:text-error-400">
            {listError}
          </div>
        )}

        {loadingList ? (
          <div className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
            Loading announcements…
          </div>
        ) : announcements.length === 0 ? (
          <div className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
            No announcements have been posted for this class yet.
          </div>
        ) : (
          <div className="space-y-4">
            {announcements.map((item) => {
              const isAuthor = canEditAnnouncement(item, user?.id);
              const dateStr = item.created_at
                ? new Date(item.created_at).toLocaleDateString(undefined, {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "Recent";

              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-gray-800 dark:bg-gray-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h4 className="text-base font-semibold text-gray-800 dark:text-white/90">
                        {item.title}
                      </h4>
                      <p className="mt-0.5 text-xs text-gray-400 dark:text-gray-500">
                        Posted on {dateStr}
                      </p>
                    </div>
                    {isAuthor && (
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => startEdit(item)}
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPendingDelete(item)}
                          className="text-error-600 hover:border-error-300 hover:bg-error-50 dark:text-error-400 dark:hover:bg-error-500/10"
                        >
                          Delete
                        </Button>
                      </div>
                    )}
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm text-gray-600 dark:text-gray-300">
                    {item.content}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </ComponentCard>

      {/* Delete Confirm Dialog */}
      <ConfirmDialog
        open={pendingDelete !== null}
        destructive
        busy={deleting}
        title="Delete this announcement?"
        confirmLabel="Delete Announcement"
        message={
          pendingDelete ? (
            <p>
              Are you sure you want to permanently delete{" "}
              <strong className="text-gray-800 dark:text-white/90">
                &quot;{pendingDelete.title}&quot;
              </strong>
              ? Students will no longer see this announcement in their mobile app.
            </p>
          ) : null
        }
        onConfirm={handleDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
