"use client";

import {
  useRef,
  useState,
  useTransition,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { unstable_rethrow } from "next/navigation";
import {
  acknowledgeSectionNote,
  markTaskDone,
  uploadTaskPhoto,
} from "./actions";
import { SubmitButton } from "@/components/submit-button";
import { compressImage } from "@/lib/compress-image";

export type SectionTask = {
  id: string;
  done: boolean;
  photo_url: string | null;
  photo_status: "none" | "uploaded" | "approved" | "rejected";
  signedUrl: string | null;
  checklist_templates: {
    label: "cleaning" | "inspection" | "security";
    item_text: string;
    requires_photo: boolean;
    sort_order: number;
  } | null;
};

const PHOTO_STATUS_LABEL: Record<string, string> = {
  uploaded: "Waiting for review",
  approved: "Approved",
  rejected: "Rejected — please re-upload",
};

const PHOTO_STATUS_STYLE: Record<string, string> = {
  uploaded: "bg-amber-100 text-amber-800",
  approved: "bg-green-100 text-green-800",
  rejected: "bg-red-100 text-red-800",
};

export function SectionCard({
  title,
  label,
  tasks,
  visitId,
  propertyId,
  note,
  acknowledged,
}: {
  title: string;
  label: "cleaning" | "inspection" | "security";
  tasks: SectionTask[];
  visitId: string;
  propertyId: string;
  note: string | null;
  acknowledged: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [openItemId, setOpenItemId] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, startUpload] = useTransition();
  const fileInputRef = useRef<HTMLInputElement>(null);

  function resetPhotoSelection() {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    setUploadError(null);
    setCompressing(true);
    try {
      const compressed = await compressImage(file);
      const dt = new DataTransfer();
      dt.items.add(compressed);
      input.files = dt.files;
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(compressed);
      });
    } finally {
      setCompressing(false);
    }
  }

  function handleUploadSubmit(
    e: FormEvent<HTMLFormElement>,
    taskRunId: string,
  ) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setUploadError(null);
    startUpload(async () => {
      try {
        await uploadTaskPhoto(propertyId, visitId, taskRunId, formData);
        resetPhotoSelection();
        setOpenItemId(null);
      } catch (err) {
        // redirect() inside uploadTaskPhoto throws Next's internal
        // navigation signal — let it through, it's not a failure.
        unstable_rethrow(err);
        setUploadError(
          "Upload failed — check your connection and try again.",
        );
      }
    });
  }

  const allDone = tasks.length > 0 && tasks.every((t) => t.done);
  const openItem = tasks.find((t) => t.id === openItemId) ?? null;
  const needsInterstitial = !!note && !acknowledged;

  return (
    <section className="overflow-hidden rounded border border-neutral-200 bg-white">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex w-full items-center justify-between px-4 py-3 text-left ${
          allDone ? "bg-green-50" : ""
        }`}
      >
        <span className="text-sm font-medium text-neutral-700">{title}</span>
        <span
          className={`text-xs font-medium ${
            allDone ? "text-green-700" : "text-neutral-500"
          }`}
        >
          {allDone
            ? "Complete"
            : `${tasks.filter((t) => t.done).length}/${tasks.length} done`}
        </span>
      </button>

      {open && (
        <div className="border-t border-neutral-100 p-4">
          {needsInterstitial ? (
            <div className="flex flex-col gap-3 rounded border border-red-200 bg-red-50 p-4">
              <p className="text-xs font-bold tracking-wide text-red-700 uppercase">
                !!! Attention !!!
              </p>
              <p className="text-sm font-medium text-red-900">{note}</p>
              <form action={acknowledgeSectionNote.bind(null, visitId, label)}>
                <SubmitButton className="w-fit rounded bg-red-700 px-4 py-2 text-sm font-medium text-white">
                  I&apos;ve read this
                </SubmitButton>
              </form>
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {tasks.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadError(null);
                      resetPhotoSelection();
                      setOpenItemId(t.id);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded border px-3 py-3 text-left ${
                      t.done
                        ? "border-green-200 bg-green-50"
                        : "border-neutral-100 bg-neutral-50"
                    }`}
                  >
                    <span className="line-clamp-2 text-base font-medium text-neutral-900">
                      {t.checklist_templates?.item_text}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                        t.done
                          ? "bg-green-100 text-green-800"
                          : "bg-neutral-200 text-neutral-600"
                      }`}
                    >
                      {t.done ? "Done" : "Open"}
                    </span>
                  </button>
                </li>
              ))}
              {tasks.length === 0 && (
                <p className="text-sm text-neutral-500">No items.</p>
              )}
            </ul>
          )}
        </div>
      )}

      {openItem && (
        <div className="fixed inset-0 z-50 flex flex-col bg-white">
          <div className="flex items-center justify-between border-b border-neutral-200 p-4">
            <span className="text-sm font-medium text-neutral-500">
              {title}
            </span>
            <button
              type="button"
              onClick={() => {
                resetPhotoSelection();
                setOpenItemId(null);
              }}
              className="text-sm font-medium text-neutral-500"
            >
              Close
            </button>
          </div>
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
            <p className="text-lg font-medium text-neutral-900">
              {openItem.checklist_templates?.item_text}
            </p>

            {!openItem.checklist_templates?.requires_photo ? (
              <form
                action={markTaskDone.bind(
                  null,
                  visitId,
                  openItem.id,
                  openItem.done,
                )}
                onSubmit={() => setOpenItemId(null)}
              >
                <SubmitButton
                  className={`rounded px-4 py-3 text-sm font-medium ${
                    openItem.done
                      ? "bg-green-100 text-green-800"
                      : "bg-neutral-900 text-white"
                  }`}
                >
                  {openItem.done ? "Done" : "Mark done"}
                </SubmitButton>
              </form>
            ) : (
              <div className="flex flex-col gap-3">
                {openItem.photo_status !== "none" && (
                  <span
                    className={`w-fit rounded-full px-3 py-1 text-xs font-medium ${PHOTO_STATUS_STYLE[openItem.photo_status]}`}
                  >
                    {PHOTO_STATUS_LABEL[openItem.photo_status]}
                  </span>
                )}
                {openItem.signedUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={openItem.signedUrl}
                    alt=""
                    className="h-48 w-48 rounded object-cover"
                  />
                )}
                {openItem.photo_status !== "approved" && (
                  <form
                    onSubmit={(e) => handleUploadSubmit(e, openItem.id)}
                    className="flex flex-col items-start gap-2"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      name="photo"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoChange}
                      className={previewUrl ? "hidden" : "text-sm"}
                    />
                    {previewUrl && (
                      <div className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={previewUrl}
                          alt="Photo to upload"
                          className="h-24 w-24 rounded object-cover"
                        />
                        <div className="flex flex-col gap-1">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="rounded bg-neutral-200 px-3 py-1 text-xs font-medium text-neutral-700"
                          >
                            Replace
                          </button>
                          <button
                            type="button"
                            onClick={resetPhotoSelection}
                            className="rounded bg-neutral-100 px-3 py-1 text-xs font-medium text-neutral-500"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={compressing || uploading || !previewUrl}
                      className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {compressing
                        ? "Preparing photo…"
                        : uploading
                          ? "Uploading…"
                          : "Upload"}
                    </button>
                    {uploadError && (
                      <p className="text-sm font-medium text-red-600">
                        {uploadError}
                      </p>
                    )}
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
