import type { CapturedScreenshot } from './exportTypes.js';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Google Drive session expired. Please reconnect Google Drive.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

type DriveFileMeta = {
  id: string;
  name: string;
  webViewLink?: string;
};

export type DriveExportResult = {
  folderId: string;
  folderName: string;
  folderUrl: string;
  uploadedCount: number;
};

function formatFolderTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}-${pad(date.getMinutes())}`;
}

async function dataUrlToPngBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

async function createDriveFolder(params: {
  accessToken: string;
  name: string;
  parentId?: string;
}): Promise<DriveFileMeta> {
  const metadata: Record<string, unknown> = {
    name: params.name,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (params.parentId) {
    metadata.parents = [params.parentId];
  }

  const res = await fetch(`${DRIVE_FILES_API}?fields=id,name,webViewLink`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(metadata),
  });

  if (res.status === 401) {
    throw new DriveAuthExpiredError();
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Could not create Google Drive folder (${res.status}). ${detail}`.trim());
  }

  return (await res.json()) as DriveFileMeta;
}

async function uploadPngFileToDrive(params: {
  accessToken: string;
  fileName: string;
  blob: Blob;
  parentId: string;
}): Promise<DriveFileMeta> {
  const boundary = `fw_drive_${Math.random().toString(36).slice(2)}_${Date.now()}`;
  const metadata = {
    name: params.fileName,
    parents: [params.parentId],
    mimeType: 'image/png',
  };

  const preamble =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: image/png\r\n\r\n`;
  const closing = `\r\n--${boundary}--`;

  const body = new Blob([preamble, params.blob, closing], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const res = await fetch(`${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,webViewLink`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
    },
    body,
  });

  if (res.status === 401) {
    throw new DriveAuthExpiredError();
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Upload failed for ${params.fileName} (${res.status}). ${detail}`.trim());
  }

  return (await res.json()) as DriveFileMeta;
}

export async function exportCapturesToGoogleDrive(params: {
  accessToken: string;
  captures: readonly CapturedScreenshot[];
  folderName?: string;
  onProgress?: (completed: number, total: number, currentLabel: string) => void;
}): Promise<DriveExportResult> {
  const { accessToken, captures, onProgress } = params;
  if (captures.length === 0) {
    throw new Error('No screenshots selected to upload.');
  }

  const rootFolderName =
    params.folderName?.trim() || `Fuseword Screenshots (${formatFolderTimestamp()})`;

  onProgress?.(0, captures.length, `Creating "${rootFolderName}" in Google Drive…`);
  const rootFolder = await createDriveFolder({
    accessToken,
    name: rootFolderName,
  });

  const distinctViewports = Array.from(new Set(captures.map((c) => c.viewport.id)));
  const parentByViewport = new Map<string, string>();

  if (distinctViewports.length > 1) {
    for (const capture of captures) {
      if (!parentByViewport.has(capture.viewport.id)) {
        const subFolder = await createDriveFolder({
          accessToken,
          name: capture.viewport.folderName,
          parentId: rootFolder.id,
        });
        parentByViewport.set(capture.viewport.id, subFolder.id);
      }
    }
  } else if (distinctViewports[0]) {
    parentByViewport.set(distinctViewports[0], rootFolder.id);
  }

  let completed = 0;
  const concurrency = 3;
  for (let i = 0; i < captures.length; i += concurrency) {
    const batch = captures.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (item) => {
        const blob = await dataUrlToPngBlob(item.dataUrl);
        const parentId = parentByViewport.get(item.viewport.id) ?? rootFolder.id;
        await uploadPngFileToDrive({
          accessToken,
          fileName: item.fileName,
          blob,
          parentId,
        });
        completed += 1;
        onProgress?.(completed, captures.length, `${item.viewport.shortLabel} · ${item.targetLabel}`);
      }),
    );
  }

  return {
    folderId: rootFolder.id,
    folderName: rootFolder.name,
    folderUrl:
      rootFolder.webViewLink || `https://drive.google.com/drive/folders/${rootFolder.id}`,
    uploadedCount: completed,
  };
}
