"use client";

import { useEffect, useMemo, useRef } from "react";
import { ImagePlus, Trash2, UploadCloud } from "lucide-react";

export default function ImageUploadDropzone({
  label,
  hint = "PNG, JPG or WebP up to 5MB",
  file,
  existingUrl,
  onChange,
  accent = "orange",
}: {
  label: string;
  hint?: string;
  file: File | null;
  existingUrl?: string | null;
  onChange: (file: File | null) => void;
  accent?: "orange" | "purple";
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const objectUrl = useMemo(() => {
    if (!file) return null;
    return URL.createObjectURL(file);
  }, [file]);

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  const previewUrl = objectUrl || existingUrl || null;
  const accentBtn =
    accent === "purple"
      ? "bg-purple-50 text-purple-700 hover:bg-purple-100"
      : "bg-orange-50 text-orange-700 hover:bg-orange-100";
  const accentBorder =
    accent === "purple"
      ? "hover:border-purple-300 hover:bg-purple-50/30"
      : "hover:border-orange-300 hover:bg-orange-50/30";

  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold text-slate-700">
        {label}
      </label>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0] || null;
          onChange(picked);
        }}
      />

      {previewUrl ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={previewUrl}
              alt={label}
              className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 bg-white object-cover"
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-slate-800">
                {file ? file.name : "Current image uploaded"}
              </p>
              <p className="text-[11px] text-slate-500">
                {file
                  ? `${Math.max(1, Math.round(file.size / 1024))} KB selected`
                  : "Click change to replace"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${accentBtn}`}
            >
              Change
            </button>
            {file && (
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  if (inputRef.current) inputRef.current.value = "";
                }}
                aria-label="Clear selected file"
                className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-500 transition hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={`flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-4 py-3 text-left transition ${accentBorder}`}
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-slate-500 shadow-2xs ring-1 ring-slate-200/80">
            <UploadCloud className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-700">
              Click to upload image
            </p>
            <p className="text-[11px] text-slate-500">{hint}</p>
          </div>
          <span
            className={`hidden items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold sm:inline-flex ${accentBtn}`}
          >
            <ImagePlus className="h-3.5 w-3.5" /> Browse
          </span>
        </button>
      )}
    </div>
  );
}
