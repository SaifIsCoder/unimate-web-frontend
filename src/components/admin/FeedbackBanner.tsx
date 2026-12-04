import React from "react";
import Alert from "@/components/ui/alert/Alert";

export type Feedback = {
  variant: "success" | "error";
  title: string;
  message: string;
} | null;

/** Renders the result of the last mutation, or nothing. */
export default function FeedbackBanner({ feedback }: { feedback: Feedback }) {
  if (!feedback) return null;

  return (
    <Alert
      variant={feedback.variant}
      title={feedback.title}
      message={feedback.message}
    />
  );
}

/** Turns an unknown throwable into a message worth showing a user. */
export const errorMessage = (error: unknown, fallback: string): string => {
  if (error instanceof Error && error.message && error.message !== "[object Object]") {
    return error.message;
  }
  const payload = (error as { payload?: { error?: { message?: string }; message?: string } })?.payload;
  if (typeof payload?.error?.message === "string") return payload.error.message;
  if (typeof payload?.message === "string") return payload.message;
  return fallback;
};
