"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import ComponentCard from "@/components/common/ComponentCard";
import Button from "@/components/ui/button/Button";
import { Modal } from "@/components/ui/modal";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import FeedbackBanner, {
  errorMessage,
  type Feedback,
} from "@/components/admin/FeedbackBanner";
import WeeklyGrid from "@/components/admin/timetable/WeeklyGrid";
import SlotForm from "@/components/admin/timetable/SlotForm";
import ExceptionForm from "@/components/admin/timetable/ExceptionForm";
import {
  createException,
  createSlot,
  deleteException,
  deleteSlot,
  listExceptions,
  listSlots,
  type CreateExceptionPayload,
  type CreateSlotPayload,
} from "@/services/scheduleService";
import { buildWeekView, toDateKey, type IndexedSlot } from "@/lib/timetable";
import type {
  DayOfWeek,
  OfferingException,
  ScheduleSlot,
  TeachingOffering,
} from "@/types/academics";

type SchedulePanelProps = {
  offering: TeachingOffering;
  allOfferings?: TeachingOffering[];
};

export default function SchedulePanel({
  offering,
  allOfferings = [],
}: SchedulePanelProps) {
  const [slots, setSlots] = useState<ScheduleSlot[]>([]);
  const [exceptions, setExceptions] = useState<OfferingException[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Cross-offering slot index for advisory clash detection
  const [crossIndex, setCrossIndex] = useState<IndexedSlot[]>([]);
  const [indexBuilding, setIndexBuilding] = useState(false);
  const [indexBuilt, setIndexBuilt] = useState(false);

  // Modal dialog states
  const [slotFormOpen, setSlotFormOpen] = useState(false);
  const [slotFormDay, setSlotFormDay] = useState<DayOfWeek>("Monday");
  const [slotSubmitting, setSlotSubmitting] = useState(false);
  const [slotServerError, setSlotServerError] = useState<string | null>(null);

  const [exceptionFormOpen, setExceptionFormOpen] = useState(false);
  const [exceptionSlot, setExceptionSlot] = useState<ScheduleSlot | null>(null);
  const [exceptionSubmitting, setExceptionSubmitting] = useState(false);
  const [exceptionServerError, setExceptionServerError] = useState<string | null>(null);

  const [pendingSlotDelete, setPendingSlotDelete] = useState<ScheduleSlot | null>(null);
  const [pendingExceptionDelete, setPendingExceptionDelete] = useState<OfferingException | null>(null);
  const [deleting, setDeleting] = useState(false);

  const offeringLabel = `${offering.course_code} · Sec ${offering.section}`;

  useEffect(() => {
    let alive = true;

    void (async () => {
      setLoading(true);
      setFetchError(null);
      try {
        const [slotData, exceptionData] = await Promise.all([
          listSlots(offering.id),
          listExceptions(offering.id),
        ]);
        if (!alive) return;
        setSlots(slotData);
        setExceptions(exceptionData);
      } catch (err) {
        if (!alive) return;
        setFetchError(errorMessage(err, "Failed to load class schedule."));
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [offering.id, reloadTick]);

  const view = useMemo(
    () => buildWeekView(slots, exceptions),
    [slots, exceptions],
  );

  const ensureCrossIndex = useCallback(async () => {
    if (indexBuilt || indexBuilding) return;
    setIndexBuilding(true);

    const otherOfferings = allOfferings.filter((o) => o.id !== offering.id);
    const accumulated: IndexedSlot[] = [];

    try {
      await Promise.all(
        otherOfferings.map(async (o) => {
          try {
            const remoteSlots = await listSlots(o.id);
            for (const s of remoteSlots) {
              accumulated.push({
                ...s,
                offering_label: `${o.course_code} · Sec ${o.section}`,
                teacher_id: o.teacher_id ?? null,
                teacher_email: null,
              });
            }
          } catch {
            // Advisory only
          }
        }),
      );
      setCrossIndex(accumulated);
      setIndexBuilt(true);
    } finally {
      setIndexBuilding(false);
    }
  }, [allOfferings, indexBuilt, indexBuilding, offering.id]);

  const openSlotForm = async (day: DayOfWeek) => {
    setSlotFormDay(day);
    setSlotServerError(null);
    setSlotFormOpen(true);
    await ensureCrossIndex();
  };

  const handleCreateSlot = async (payload: CreateSlotPayload) => {
    setSlotSubmitting(true);
    setSlotServerError(null);
    try {
      await createSlot(payload);
      setFeedback({
        variant: "success",
        title: "Weekly slot added",
        message: `${payload.day_of_week} ${payload.start_time}–${payload.end_time} is now scheduled.`,
      });
      setSlotFormOpen(false);
      setReloadTick((n) => n + 1);
    } catch (err) {
      setSlotServerError(
        errorMessage(err, "Could not add this schedule slot due to a conflict."),
      );
    } finally {
      setSlotSubmitting(false);
    }
  };

  const handleCreateException = async (payload: CreateExceptionPayload) => {
    setExceptionSubmitting(true);
    setExceptionServerError(null);
    try {
      await createException(payload);
      setFeedback({
        variant: "success",
        title: "Schedule exception saved",
        message: `${payload.exception_type} on ${payload.date} is recorded.`,
      });
      setExceptionFormOpen(false);
      setReloadTick((n) => n + 1);
    } catch (err) {
      setExceptionServerError(
        errorMessage(err, "Could not save this schedule exception."),
      );
    } finally {
      setExceptionSubmitting(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      if (pendingSlotDelete) {
        await deleteSlot(pendingSlotDelete.id);
        setFeedback({
          variant: "success",
          title: "Slot removed",
          message: `${pendingSlotDelete.day_of_week} ${pendingSlotDelete.start_time}–${pendingSlotDelete.end_time} was deleted.`,
        });
        setPendingSlotDelete(null);
      } else if (pendingExceptionDelete) {
        await deleteException(pendingExceptionDelete.id);
        setFeedback({
          variant: "success",
          title: "Exception removed",
          message: `The exception on ${toDateKey(pendingExceptionDelete.date)} was removed.`,
        });
        setPendingExceptionDelete(null);
      }
      setReloadTick((n) => n + 1);
    } catch (err) {
      setFeedback({
        variant: "error",
        title: "Deletion failed",
        message: errorMessage(err, "The server rejected the deletion request."),
      });
      setPendingSlotDelete(null);
      setPendingExceptionDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <FeedbackBanner feedback={feedback} />

      <ComponentCard
        title={`${offeringLabel} Timetable`}
        desc={
          loading
            ? "Loading class schedule…"
            : `${slots.length} recurring slot(s) · ${exceptions.length} exception(s)`
        }
      >
        <WeeklyGrid
          view={view}
          loading={loading}
          error={fetchError}
          onAddSlot={(day) => void openSlotForm(day)}
          onDeleteSlot={setPendingSlotDelete}
          onAddException={(slot) => {
            setExceptionSlot(slot);
            setExceptionServerError(null);
            setExceptionFormOpen(true);
          }}
          onDeleteException={setPendingExceptionDelete}
        />

        <div className="mt-4 flex justify-end gap-3">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setExceptionSlot(null);
              setExceptionServerError(null);
              setExceptionFormOpen(true);
            }}
          >
            + Add Extra Class
          </Button>
          <Button
            size="sm"
            onClick={() => void openSlotForm("Monday")}
          >
            + Add Weekly Slot
          </Button>
        </div>
      </ComponentCard>

      <Modal
        isOpen={slotFormOpen}
        onClose={() => setSlotFormOpen(false)}
        className="m-4 max-w-2xl p-6 lg:p-8"
      >
        <h2 className="mb-1 text-lg font-semibold text-gray-800 dark:text-white/90">
          Add Weekly Schedule Slot
        </h2>
        {indexBuilding && (
          <p className="mb-3 text-xs text-gray-500 dark:text-gray-400">
            Checking other classes for clashes…
          </p>
        )}
        <SlotForm
          offeringId={offering.id}
          offeringLabel={offeringLabel}
          teacherId={offering.teacher_id ?? null}
          teacherEmail={null}
          existingSlots={slots}
          crossOfferingIndex={crossIndex}
          indexUnavailable={indexBuilt && crossIndex.length === 0 && allOfferings.length > 1}
          defaultDay={slotFormDay}
          submitting={slotSubmitting}
          serverError={slotServerError}
          onSubmit={handleCreateSlot}
          onCancel={() => setSlotFormOpen(false)}
        />
      </Modal>

      <Modal
        isOpen={exceptionFormOpen}
        onClose={() => setExceptionFormOpen(false)}
        className="m-4 max-w-2xl p-6 lg:p-8"
      >
        <h2 className="mb-1 text-lg font-semibold text-gray-800 dark:text-white/90">
          {exceptionSlot ? "Cancel or Reschedule Slot" : "Add an Extra Class Session"}
        </h2>
        <ExceptionForm
          offeringId={offering.id}
          slot={exceptionSlot}
          existing={
            exceptionSlot
              ? exceptions.filter((e) => e.schedule_id === exceptionSlot.id)
              : exceptions.filter((e) => e.exception_type === "extra")
          }
          submitting={exceptionSubmitting}
          serverError={exceptionServerError}
          onSubmit={handleCreateException}
          onCancel={() => setExceptionFormOpen(false)}
        />
      </Modal>

      <ConfirmDialog
        open={pendingSlotDelete !== null || pendingExceptionDelete !== null}
        destructive
        busy={deleting}
        title={pendingSlotDelete ? "Delete this weekly slot?" : "Remove this exception?"}
        confirmLabel={pendingSlotDelete ? "Delete slot" : "Remove exception"}
        message={
          pendingSlotDelete ? (
            <>
              <p>
                The{" "}
                <strong className="text-gray-800 dark:text-white/90">
                  {pendingSlotDelete.day_of_week}
                </strong>{" "}
                slot ({pendingSlotDelete.start_time}–{pendingSlotDelete.end_time}) will be permanently removed.
              </p>
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                Any cancellations or reschedules attached to it will also be deleted, and changes are reflected immediately in the student app.
              </p>
            </>
          ) : (
            <p>
              The <strong>{pendingExceptionDelete?.exception_type}</strong> exception on{" "}
              {pendingExceptionDelete ? toDateKey(pendingExceptionDelete.date) : ""} will be removed, and the class will revert to its normal schedule.
            </p>
          )
        }
        onConfirm={handleDelete}
        onCancel={() => {
          setPendingSlotDelete(null);
          setPendingExceptionDelete(null);
        }}
      />
    </div>
  );
}
