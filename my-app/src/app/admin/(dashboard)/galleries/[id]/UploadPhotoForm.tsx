"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { preparePhotoUpload } from '@/lib/prepare-photo-upload';
import { readAdminApiResponse } from '@/lib/admin-api-response';
import styles from "./UploadPhotoForm.module.scss";

type Props = {
  galleryId: string;
};

export default function UploadPhotoForm({ galleryId }: Props) {
  const router = useRouter();
  const [isUploading, setIsUploading] = useState(false);
  const [uploadedCount, setUploadedCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [currentFileName, setCurrentFileName] = useState("");

  function setPhotoUploadLock(isLocked: boolean) {
    window.dispatchEvent(
      new CustomEvent("gallery-photo-upload", {
        detail: { isUploading: isLocked },
      })
    );
  }

  async function handleUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    const input = event.currentTarget;

    if (files.length === 0) return;

    setIsUploading(true);
    setUploadedCount(0);
    setTotalCount(files.length);
    setCurrentFileName(files[0]?.name || "");
    setPhotoUploadLock(true);

    try {
      const failures: string[] = [];
      for (const file of files) {
        setCurrentFileName(file.name);
        try {
          const formData = new FormData();
          formData.append("file", await preparePhotoUpload(file));
          formData.append("galleryId", galleryId);
          formData.append("type", "photo");
          const uploadRes = await fetch("/api/upload", {
            method: "POST",
            body: formData,
          });
          await readAdminApiResponse(uploadRes);
          setUploadedCount((count) => count + 1);
        } catch (error) {
          failures.push(`${file.name}: ${error instanceof Error ? error.message : 'Upload failed'}`);
        }
      }
      if (failures.length) alert(failures.join('\n'));
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Unable to upload photos. Please try again.');
    } finally {
      router.refresh();
      setIsUploading(false);
      setCurrentFileName("");
      setPhotoUploadLock(false);
      input.value = "";
    }
  }

  const progress = totalCount > 0 ? Math.round((uploadedCount / totalCount) * 100) : 0;

  return (
    <div className={styles.upload}>
      <div>
        <h3 className={styles.title}>Upload photo</h3>
        <p className={styles.text}>Add a new image to this gallery.</p>
      </div>

      <input
        className={styles.input}
        type="file"
        accept="image/*"
        multiple
        disabled={isUploading}
        onChange={handleUpload}
      />

      {isUploading && (
        <div className={styles.progressArea}>
          <div className={styles.progressHeader}>
            <span>Uploading {uploadedCount} / {totalCount}</span>
            <span>{progress}%</span>
          </div>
          <div className={styles.progressTrack} aria-hidden="true">
            <div
              className={styles.progressBar}
              style={{ width: `${progress}%` }}
            />
          </div>
          {currentFileName && (
            <p className={styles.status}>{currentFileName}</p>
          )}
        </div>
      )}
    </div>
  );
}
