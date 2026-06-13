import { FastifyBaseLogger } from 'fastify';

export class S3Service {
  private client: any = null;
  private bucket: string = '';

  constructor(private log: FastifyBaseLogger) {
    const endpoint = process.env.SPACES_ENDPOINT;
    const region = process.env.SPACES_REGION || 'us-east-1';
    const key = process.env.SPACES_KEY;
    const secret = process.env.SPACES_SECRET;
    this.bucket = process.env.SPACES_BUCKET || 'enrollapp';

    if (endpoint && key && secret) {
      try {
        // Dynamically import AWS SDK to prevent runtime crash if it is not installed or resolved
        const { S3Client } = require('@aws-sdk/client-s3');
        this.client = new S3Client({
          endpoint,
          region,
          credentials: {
            accessKeyId: key,
            secretAccessKey: secret,
          },
        });
        this.log.info('[S3 Service] DigitalOcean Spaces AWS Client initialized.');
      } catch (err) {
        this.log.warn('[S3 Service] Failed to load AWS SDK. Fallback mode active.');
      }
    } else {
      this.log.warn('[S3 Service] DigitalOcean Spaces credentials missing. Mock fallback mode active.');
    }
  }

  async uploadFile(
    filename: string,
    fileBuffer: Buffer,
    contentType: string
  ): Promise<string> {
    const uniqueKey = `uploads/${Date.now()}-${filename}`;

    if (!this.client) {
      this.log.warn(`[S3 Service] Mock uploading file: ${filename} (${contentType})`);
      try {
        const fs = require('fs');
        const path = require('path');
        const publicDir = path.resolve(__dirname, '../../public');
        const uploadDir = path.join(publicDir, 'uploads');
        
        if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });
        if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
        
        const fileBasename = `${Date.now()}-${filename}`;
        const filePath = path.join(uploadDir, fileBasename);
        fs.writeFileSync(filePath, fileBuffer);
        
        const apiPort = process.env.PORT || 4000;
        const apiHost = process.env.NEXT_PUBLIC_API_URL ? new URL(process.env.NEXT_PUBLIC_API_URL).hostname : 'localhost';
        return `http://${apiHost}:${apiPort}/public/uploads/${fileBasename}`;
      } catch (err) {
        this.log.error(`[S3 Service] Local file write failed: ${err}`);
      }
      return 'https://images.unsplash.com/photo-1546410531-bb4caa6b424d?w=120&h=120&fit=crop';
    }

    try {
      const { PutObjectCommand } = require('@aws-sdk/client-s3');
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: uniqueKey,
          Body: fileBuffer,
          ContentType: contentType,
          ACL: 'public-read',
        })
      );
      
      const endpointClean = (process.env.SPACES_ENDPOINT || '').replace(/\/$/, '');
      return `${endpointClean}/${this.bucket}/${uniqueKey}`;
    } catch (error) {
      this.log.error(`[S3 Service] File upload exception: ${error}`);
      throw error;
    }
  }
}
