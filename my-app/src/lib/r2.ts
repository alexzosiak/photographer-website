import { FetchHttpHandler } from '@smithy/fetch-http-handler';
import { DeleteObjectsCommand, S3Client } from '@aws-sdk/client-s3';

export const r2 = new S3Client({
    region: 'auto',
    requestHandler: new FetchHttpHandler(),
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY!,
        secretAccessKey: process.env.R2_SECRET_KEY!,
    },
});

export async function deleteR2Keys(keys: string[]) {
    const uniqueKeys = [...new Set(keys.filter(Boolean))];
    for (let offset = 0; offset < uniqueKeys.length; offset += 1000) {
        const result = await r2.send(new DeleteObjectsCommand({
            Bucket: process.env.R2_BUCKET_NAME!,
            Delete: { Objects: uniqueKeys.slice(offset, offset + 1000).map((Key) => ({ Key })) },
        }));
        if (result.Errors?.length) throw new Error('Failed to delete image files');
    }
}
