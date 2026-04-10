import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ContainerClient } from '@azure/storage-blob';

export interface BlobInfo {
  name: string;
  lastModified: Date;
  size: number;
}

const SPREADSHEET_EXTENSIONS = ['.xlsx', '.xls'];

@Injectable()
export class AzureBlobService {
  private readonly logger = new Logger(AzureBlobService.name);
  private readonly containerClient: ContainerClient;

  constructor(private readonly configService: ConfigService) {
    const sasUrl = this.configService.getOrThrow<string>('AZURE_BLOB_SAS_URL');
    this.containerClient = new ContainerClient(sasUrl);
  }

  /** List .xlsx/.xls blobs, sorted newest-first by lastModified. */
  async listSpreadsheets(): Promise<BlobInfo[]> {
    const blobs: BlobInfo[] = [];
    for await (const blob of this.containerClient.listBlobsFlat()) {
      const lower = blob.name.toLowerCase();
      if (SPREADSHEET_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
        blobs.push({
          name: blob.name,
          lastModified: blob.properties.lastModified ?? new Date(0),
          size: blob.properties.contentLength ?? 0,
        });
      }
    }
    blobs.sort((a, b) => b.lastModified.getTime() - a.lastModified.getTime());
    this.logger.log(
      `Found ${blobs.length} spreadsheet(s): ${blobs.map((b) => b.name).join(', ') || '(none)'}`,
    );
    return blobs;
  }

  /** Download a blob as a Buffer. */
  async downloadBlob(blobName: string): Promise<Buffer> {
    this.logger.log(`Downloading blob: ${blobName}`);
    const blobClient = this.containerClient.getBlobClient(blobName);
    const response = await blobClient.download();
    const chunks: Buffer[] = [];
    if (response.readableStreamBody) {
      for await (const chunk of response.readableStreamBody) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
    }
    const buffer = Buffer.concat(chunks);
    this.logger.log(`Downloaded ${blobName} (${buffer.length} bytes)`);
    return buffer;
  }
}
